import { BufferAttribute, BufferGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, LineBasicMaterial, LineSegments, Mesh, PlaneGeometry, SRGBColorSpace, type Material } from 'three';
import { UI_FONT } from '../ui/style';
import { DECK_Y, paintPlace, WATER_Y } from '../world/dressing';
import { mergeParts } from './creatures';
import { ARCH } from './port-art';
import { PORT, portPoint, type Harbour } from './ports';
import { Herd, type SeaContext, type SeaEnv, type SeaSystem } from './sea-life';

/** Channel buoys stand this far out on the approach, this far either side of the slip axis. */
const BUOY = { u: PORT.mouth + 5, v: 5.5 } as const;
/** Bow cleats in the boat's frame (x across, y up, z along the bow). */
const CLEAT = { x: 0.42, y: 0.55, z: 2.2 } as const;
const BOARD_PX = { w: 512, h: 112 } as const;

/**
 * What makes a port feel lived in, beyond its stone and planks: the name board on the arch (painted per island, readable
 * from sea and land), red and green channel buoys bobbing at the approach, and the mooring ropes from the bow to the
 * bollards while the boat is tied up.
 */
export class HarbourLife implements SeaSystem {
  private readonly red: Herd;
  private readonly green: Herd;
  private readonly boards: Mesh[][] = [];
  private readonly ropes: LineSegments;
  private readonly rope = new Float32Array(12);
  private moored: Harbour | null = null;

  constructor(
    env: SeaEnv,
    private readonly ports: readonly Harbour[],
    names: readonly string[],
    textured: (t: CanvasTexture) => Material,
    private readonly shows: (island: number) => boolean,
  ) {
    this.red = new Herd(mergeParts(canBuoy(0xe2473a)), env.kit.sceneryInstanced, ports.length);
    this.green = new Herd(mergeParts(coneBuoy(0x2fae5a)), env.kit.sceneryInstanced, ports.length);
    env.add(this.red.mesh);
    env.add(this.green.mesh);
    for (const h of ports) {
      const tex = new CanvasTexture(paintBoard(names[h.island] ?? ''));
      tex.colorSpace = SRGBColorSpace;
      const material = textured(tex);
      const plane = new PlaneGeometry(ARCH.board.w - 0.08, ARCH.board.h - 0.08);
      const faces = [0, Math.PI].map((turn) => {
        const m = new Mesh(plane, material);
        const p = portPoint(h, 0.15 + (turn ? -0.06 : 0.06), 0);
        m.position.set(p.x, DECK_Y + ARCH.board.y, p.z);
        m.rotation.y = h.yaw + turn;
        env.add(m);
        return m;
      });
      this.boards.push(faces);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.rope, 3));
    this.ropes = new LineSegments(g, new LineBasicMaterial({ color: 0xd9c38f }));
    this.ropes.frustumCulled = false;
    this.ropes.visible = false;
    env.add(this.ropes);
  }

  /** The port the boat is tied up at, or null while it sails. */
  moor(h: Harbour | null): void {
    this.moored = h;
    this.ropes.visible = h !== null;
  }

  update(ctx: SeaContext): void {
    const t = ctx.time;
    this.ports.forEach((h, i) => {
      const on = this.shows(h.island);
      for (const b of this.boards[i]!) b.visible = on;
      for (const [herd, side] of [[this.red, -1], [this.green, 1]] as const) {
        if (!on) {
          herd.hide(i);
          continue;
        }
        const p = portPoint(h, BUOY.u, side * BUOY.v);
        const bob = Math.sin(t * 1.3 + i + side) * 0.1;
        herd.set(i, p.x, WATER_Y - 0.25 + bob, p.z, h.yaw + t * 0.1, Math.sin(t * 1.1 + i) * 0.08, Math.cos(t * 0.9 + side) * 0.08);
      }
    });
    this.red.commit();
    this.green.commit();
    const h = this.moored;
    if (!h) return;
    const b = ctx.boat;
    const s = Math.sin(b.yaw);
    const c = Math.cos(b.yaw);
    for (const side of [-1, 1]) {
      const k = side < 0 ? 0 : 6;
      const bow = { x: b.x + s * CLEAT.z + c * side * CLEAT.x, z: b.z + c * CLEAT.z - s * side * CLEAT.x };
      // The boat lies bow in: its left cleat goes to the port's right-hand bollard.
      const post = portPoint(h, PORT.stageEnd - 0.35, -side * 1.9);
      this.rope.set([bow.x, WATER_Y + CLEAT.y + Math.sin(t * 1.6) * 0.04, bow.z, post.x, PORT.stageY + 0.4, post.z], k);
    }
    (this.ropes.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.red.dispose();
    this.green.dispose();
    this.ropes.removeFromParent();
    this.ropes.geometry.dispose();
    for (const faces of this.boards) for (const m of faces) m.removeFromParent();
  }
}

/** A red can buoy: drum, white band, flat top with a lamp. */
function canBuoy(colour: number): BufferGeometry[] {
  return [
    paintPlace(new CylinderGeometry(0.5, 0.62, 1.1, 8), colour, 0, 0.55, 0, 0),
    paintPlace(new CylinderGeometry(0.52, 0.52, 0.18, 8), 0xfdfaf2, 0, 0.75, 0, 0),
    paintPlace(new CylinderGeometry(0.36, 0.48, 0.5, 8), colour, 0, 1.35, 0, 0),
    paintPlace(new CylinderGeometry(0.1, 0.1, 0.3, 6), 0x2f3440, 0, 1.75, 0, 0),
  ];
}

/** A green cone buoy: drum, white band, cone top. */
function coneBuoy(colour: number): BufferGeometry[] {
  return [
    paintPlace(new CylinderGeometry(0.5, 0.62, 1.1, 8), colour, 0, 0.55, 0, 0),
    paintPlace(new CylinderGeometry(0.52, 0.52, 0.18, 8), 0xfdfaf2, 0, 0.75, 0, 0),
    paintPlace(new ConeGeometry(0.5, 0.9, 8), colour, 0, 1.55, 0, 0),
  ];
}

/** The arch board: a painted plank with the island's name in the HUD font, cream with a dark outline, anchors either side. */
function paintBoard(name: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = BOARD_PX.w;
  c.height = BOARD_PX.h;
  const g = c.getContext('2d');
  if (!g) return c;
  g.fillStyle = '#2d6c8f';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = 'rgba(255,255,255,.18)';
  g.lineWidth = 2;
  for (const y of [28, 56, 84]) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(c.width, y);
    g.stroke();
  }
  g.strokeStyle = '#f6e7c1';
  g.lineWidth = 6;
  g.strokeRect(8, 8, c.width - 16, c.height - 16);
  let size = 64;
  g.font = `900 ${size}px ${UI_FONT}`;
  while (g.measureText(name).width > c.width - 150 && size > 26) g.font = `900 ${(size -= 2)}px ${UI_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 8;
  g.strokeStyle = '#173a4f';
  g.strokeText(name, c.width / 2, c.height / 2 + 3);
  g.fillStyle = '#fff6dc';
  g.fillText(name, c.width / 2, c.height / 2 + 3);
  for (const x of [46, c.width - 46]) anchorGlyph(g, x, c.height / 2, 30);
  return c;
}

/** A small anchor drawn with strokes (no font glyph): ring, shank, stock and curved arms. */
function anchorGlyph(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.save();
  g.translate(x, y);
  g.lineCap = 'round';
  for (const [w, colour] of [[s * 0.28, '#173a4f'], [s * 0.14, '#fff6dc']] as const) {
    g.lineWidth = w;
    g.strokeStyle = colour;
    g.beginPath();
    g.arc(0, -s * 0.62, s * 0.14, 0, Math.PI * 2);
    g.moveTo(0, -s * 0.48);
    g.lineTo(0, s * 0.62);
    g.moveTo(-s * 0.32, -s * 0.3);
    g.lineTo(s * 0.32, -s * 0.3);
    g.moveTo(-s * 0.55, s * 0.2);
    g.quadraticCurveTo(-s * 0.45, s * 0.7, 0, s * 0.66);
    g.quadraticCurveTo(s * 0.45, s * 0.7, s * 0.55, s * 0.2);
    g.stroke();
  }
  g.restore();
}
