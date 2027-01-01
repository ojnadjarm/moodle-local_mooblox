import { BufferAttribute, BufferGeometry, CanvasTexture, LineBasicMaterial, LineSegments, Mesh, PlaneGeometry, SRGBColorSpace, type Material } from 'three';
import { UI_FONT } from '../ui/style';
import { DECK_Y, WATER_Y } from '../world/dressing';
import { bands, box, lathe } from '../world/landmarks/shapes';
import { limb, tag } from '../world/loft';
import type { Lamp } from '../world/night';
import { PropColour } from '../world/props/prop-shapes';
import { Surface } from '../world/surfaces';
import { mergeParts } from './creatures';
import { ARCH, BOLLARD, gateLift } from './port-art';
import { PORT, portPoint, type Harbour } from './ports';
import { Herd, type SeaContext, type SeaEnv, type SeaSystem } from './sea-life';

/** Channel buoys stand this far out on the approach (in the Lobby's lagoon in its mouth), this far either side of the slip axis. */
const BUOY = { walled: 32, lobby: 54, v: 5.5 } as const;
/** A buoy's float bottom rides this low: the float half under, the band and all above in the air. */
export const BUOY_Y = WATER_Y - 0.2;
/** Bow cleats in the boat's frame (x across, y up, z along the bow). */
const CLEAT = { x: 0.62, y: 0.85, z: 2.1 } as const;
const BOARD_PX = { w: 512, h: 112 } as const;

/**
 * What makes a port feel lived in, beyond its stone and planks: the name board on the arch (painted per island with a name, readable
 * from sea and land), red and green channel buoys bobbing at the approach, and the mooring ropes from the bow to the
 * bollards while the boat is tied up.
 */
export class HarbourLife implements SeaSystem {
  private readonly red: Herd;
  private readonly green: Herd;
  readonly boards: Mesh[][] = [];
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
    this.red = new Herd(mergeParts(buoyParts('red').map((b) => tag(b.geometry, Surface.metal))), env.kit.sceneryInstanced, ports.length);
    this.green = new Herd(mergeParts(buoyParts('green').map((b) => tag(b.geometry, Surface.metal))), env.kit.sceneryInstanced, ports.length);
    env.add(this.red.mesh);
    env.add(this.green.mesh);
    for (const h of ports) {
      const name = names[h.island] ?? '';
      if (!name) {
        this.boards.push([]);
        continue;
      }
      const tex = new CanvasTexture(paintBoard(name));
      tex.colorSpace = SRGBColorSpace;
      const material = textured(tex);
      const plane = new PlaneGeometry(ARCH.board.w - 0.08, ARCH.board.h - 0.08);
      const faces = [0, Math.PI].map((turn) => {
        const m = new Mesh(plane, material);
        const p = portPoint(h, ARCH.u + (turn ? -0.06 : 0.06), 0);
        m.position.set(p.x, DECK_Y + gateLift(h) + ARCH.board.y, p.z);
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
      // A walled port's towers mark its channel.
      const buoys = on && h.kind !== 'walled';
      for (const [herd, side] of [[this.red, -1], [this.green, 1]] as const) {
        if (!buoys) {
          herd.hide(i);
          continue;
        }
        const p = portPoint(h, BUOY[h.kind], side * BUOY.v);
        const bob = Math.sin(t * 1.3 + i + side) * 0.1;
        herd.set(i, p.x, BUOY_Y + bob, p.z, h.yaw + t * 0.1, Math.sin(t * 1.1 + i) * 0.08, Math.cos(t * 0.9 + side) * 0.08);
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
      const post = portPoint(h, PORT.stageEnd - 0.35, -side * BOLLARD);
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

/** The red and the green light of port `h`'s channel buoys, on their own paint and the water round them. */
export const buoyLamps = (h: Harbour): Lamp[] => (h.kind === 'walled' ? [] : [[-1, [1, 0.16, 0.08]], [1, [0.08, 0.85, 0.3]]] as const).map(([side, light]) => {
  const p = portPoint(h, BUOY[h.kind as 'lobby'], side * BUOY.v);
  return { x: p.x, y: BUOY_Y + 1.9, z: p.z, reach: 6.5, light, first: 30 };
});

/** Channel buoy parts in their own frame (y 0 = float bottom): a round hull, a white fender standing proud of it, the body (red a
 * drum, green a cone) with its ladder, and on the pole the lantern under its topmark, the body's shape again. */
export function buoyParts(kind: 'red' | 'green'): { geometry: BufferGeometry; role: 'float' | 'band' | 'body' | 'pole' | 'mark' }[] {
  const red = kind === 'red';
  const [colour, dark] = red ? [0xe2473a, 0xa82c2a] : [0x2fae5a, 0x1d7a44];
  const body = red ? [[0.5, 0.55], [0.5, 0.78], [0.55, 0.8], [0.55, 0.86], [0.5, 0.88], [0.5, 1.3], [0.55, 1.32], [0.55, 1.4], [0.42, 1.44], [0, 1.44]] : [[0.58, 0.55], [0.49, 0.8], [0.53, 0.82], [0.51, 0.88], [0.46, 0.9], [0.29, 1.34], [0.33, 1.36], [0.3, 1.44], [0, 1.46]];
  const slope = red ? 0 : 0.3;
  const spin = (profile: readonly (readonly number[])[], c: number, y = 0, sides = 10): BufferGeometry => lathe(profile as [number, number][], sides, c, 0, y, 0, false);
  return [
    { geometry: bands(spin([[0.5, 0], [0.75, 0.2], [0.8, 0.34], [0.78, 0.5], [0.6, 0.56], [0, 0.56]], colour, 0, 12), [[0.2, 0x3f5a4a]]), role: 'float' },
    { geometry: spin([[0.78, 0.38], [0.89, 0.43], [0.89, 0.52], [0.78, 0.57]], 0xfdfaf2, 0, 12), role: 'band' },
    { geometry: bands(spin(body, colour), [[0.775, colour], [0.895, 0xfdfaf2]]), role: 'body' },
    ...[0, 1, 2].map((i) => ({ geometry: box(0.3, 0.035, 0.05, dark, 0, 0.98 + i * 0.14, 0.53 - slope * (0.43 + i * 0.14)), role: 'body' as const })),
    { geometry: limb([[0, 1.4, 0, 0.055], [0, 2.62, 0, 0.04]], 0x3a4250, 6), role: 'pole' },
    { geometry: spin([[0, 1.62], [0.2, 1.62], [0.22, 1.67], [0.1, 1.68]], dark, 0, 8), role: 'mark' },
    { geometry: spin([[0.12, 1.68], [0.155, 1.74], [0.155, 1.9], [0.12, 1.95]], PropColour.lamp, 0, 8), role: 'mark' },
    { geometry: spin([[0, 1.94], [0.22, 1.95], [0.08, 2.08], [0, 2.1]], dark, 0, 8), role: 'mark' },
    { geometry: red ? spin([[0, 2.24], [0.24, 2.24], [0.24, 2.66], [0, 2.66]], colour) : spin([[0, 2.2], [0.3, 2.2], [0.02, 2.74], [0, 2.74]], colour), role: 'mark' },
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
