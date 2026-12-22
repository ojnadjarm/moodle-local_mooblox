import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, RingGeometry, SphereGeometry, type Texture } from 'three';
import type { Destination } from '../domain/destination';
import { STAND_OFF } from '../world/plot-route';
import type { Plot } from '../world/layout';
import { portPoint, type Harbour } from './ports';

/** The student's own colour: the compass pennant, the chart flag, this flag's pole bands, ring and light. */
export const OWN_TEAL = 0x2fa39a;

/** Where the own flag stands on a port's quay: metres out from the rim and to the right of the slip (clear of the stair and the breakwater). */
const QUAY_SPOT = { u: 0.6, v: 5.4 } as const;
/** Metres in front of an activity's prop, toward where the kid stands to open it. */
const PAD_SPOT = STAND_OFF + 0.9;

/**
 * Where the student's own flag stands for `dest` in course `course`: on the activity once ashore on its island, else on the
 * port of its island; null for a mark beyond this sea (the arch is its sign) or an island this sea does not have.
 */
export function ownFlagSpot(
  dest: Destination | null,
  course: number,
  here: { readonly walking: boolean; readonly current: number },
  islandOf: (section: number) => number,
  plotOf: (activity: number) => Plot | null,
  ports: readonly Pick<Harbour, 'x' | 'z' | 'yaw'>[],
): { readonly x: number; readonly z: number; readonly island: number; readonly pad: boolean } | null {
  if (!dest || (dest.kind !== 'island' && dest.kind !== 'activity') || dest.course !== course) return null;
  const island = islandOf(dest.section);
  const port = ports[island];
  if (island < 0 || !port) return null;
  const plot = dest.kind === 'activity' && here.walking && here.current === island ? plotOf(dest.activity) : null;
  if (plot) return { x: plot.x + Math.sin(plot.facing) * PAD_SPOT, z: plot.z + Math.cos(plot.facing) * PAD_SPOT, island, pad: true };
  return { ...portPoint(port, QUAY_SPOT.u, QUAY_SPOT.v), island, pad: false };
}

const POLE = { h: 6.4, r: 0.09, bands: 3 } as const;
const CLOTH = { w: 2.3, h: 1.7, cols: 10, rows: 5 } as const;
const LIGHT = { h: 46, r: 0.4 } as const;
/** Seconds the cloth takes to run up the pole when hoisted, and how far below the top it starts (m). */
const HOIST = { s: 1.4, drop: POLE.h - CLOTH.h - 0.7 } as const;

/** The cloth: a grid flying along +x off the pole top, uv over the student's drawing (left edge at the pole). */
function clothGeometry(): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let r = 0; r <= CLOTH.rows; r++) {
    for (let c = 0; c <= CLOTH.cols; c++) {
      pos.push((c / CLOTH.cols) * CLOTH.w + POLE.r, POLE.h - 0.25 - (r / CLOTH.rows) * CLOTH.h, 0);
      uv.push(c / CLOTH.cols, 1 - r / CLOTH.rows);
    }
  }
  for (let r = 0; r < CLOTH.rows; r++) {
    for (let c = 0; c < CLOTH.cols; c++) {
      const a = r * (CLOTH.cols + 1) + c;
      idx.push(a, a + CLOTH.cols + 1, a + 1, a + 1, a + CLOTH.cols + 1, a + CLOTH.cols + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A slim column of light from the ground up, fading out as it rises (vertex alpha). */
function lightGeometry(colour: Color): CylinderGeometry {
  const g = new CylinderGeometry(LIGHT.r * 0.6, LIGHT.r, LIGHT.h, 10, 6, true);
  g.translate(0, LIGHT.h / 2, 0);
  const pos = g.getAttribute('position');
  const rgba = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) rgba.set([colour.r, colour.g, colour.b, 0.5 * (1 - pos.getY(i) / LIGHT.h) ** 1.6], i * 4);
  g.setAttribute('color', new BufferAttribute(rgba, 4));
  return g;
}

/**
 * The student's own flag where they chose to go: a cream pole in teal bands flying the flag they drew in the boatyard, a teal
 * ring on the ground and a slim teal light seen across the sea. Never orange: orange is the guide's Next.
 */
export class OwnFlag {
  readonly group = new Group();
  private readonly cloth: Mesh;
  private readonly ring: Mesh;
  private readonly light: Mesh;
  private readonly solid: (MeshBasicMaterial | MeshLambertMaterial)[];
  private clear = false;
  private readonly rest: Float32Array;
  private readonly owned: (BufferGeometry | MeshBasicMaterial | MeshLambertMaterial)[] = [];
  private t = 0;
  private hoisted: number = HOIST.s;

  constructor(drawing: Texture) {
    this.group.name = 'own-flag';
    this.group.visible = false;
    const cream = new MeshLambertMaterial({ color: 0xfff4e6, flatShading: true });
    const teal = new MeshLambertMaterial({ color: OWN_TEAL, emissive: 0x0d4a45, flatShading: true });
    const pole = new CylinderGeometry(POLE.r, POLE.r * 1.3, POLE.h, 6);
    pole.translate(0, POLE.h / 2, 0);
    const parts: Mesh[] = [new Mesh(pole, cream)];
    for (let k = 0; k < POLE.bands; k++) {
      const band = new CylinderGeometry(POLE.r * 1.25, POLE.r * 1.25, 0.32, 6);
      band.translate(0, 0.6 + k * 0.9, 0);
      parts.push(new Mesh(band, teal));
      this.owned.push(band);
    }
    const knob = new SphereGeometry(0.2, 8, 6);
    knob.translate(0, POLE.h + 0.12, 0);
    parts.push(new Mesh(knob, teal));
    const clothMat = new MeshBasicMaterial({ map: drawing, side: DoubleSide });
    this.cloth = new Mesh(clothGeometry(), clothMat);
    this.rest = (this.cloth.geometry.getAttribute('position').array as Float32Array).slice();
    const ringMat = new MeshBasicMaterial({ color: OWN_TEAL, transparent: true, opacity: 0.85, depthWrite: false, side: DoubleSide });
    this.ring = new Mesh(new RingGeometry(1.2, 1.65, 24), ringMat);
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.position.y = 0.07;
    const lightMat = new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, side: DoubleSide, blending: AdditiveBlending });
    const light = (this.light = new Mesh(lightGeometry(new Color(0x5ed8d2)), lightMat));
    for (const m of [this.ring, light]) m.renderOrder = 2;
    this.group.add(...parts, this.cloth, this.ring, light);
    this.solid = [cream, teal, clothMat, ringMat];
    this.owned.push(pole, knob, cream, teal, clothMat, this.cloth.geometry, ringMat, this.ring.geometry, lightMat, light.geometry);
  }

  /** Stands the flag at (x, y, z) `scale` times its size (its light column keeps its own), or takes it down with null; `clear`: seen through the sea haze. */
  place(at: { readonly x: number; readonly y: number; readonly z: number } | null, scale = 1, clear = false): void {
    this.group.visible = at !== null;
    if (at) this.group.position.set(at.x, at.y, at.z);
    this.group.scale.setScalar(scale);
    this.light.scale.setScalar(1 / scale);
    if (clear === this.clear) return;
    this.clear = clear;
    for (const m of this.solid) {
      m.fog = !clear;
      m.needsUpdate = true;
    }
  }

  /** Runs the cloth up the pole from near its foot (a pick's flag going up). */
  hoist(): void {
    this.hoisted = 0;
  }

  /** How far the cloth is up its pole (0..1) (probes). */
  get up(): number {
    return Math.min(1, this.hoisted / HOIST.s);
  }

  /** The cloth flies in the wind turned broadside to the camera at (`eyeX`, `eyeZ`), the ring breathes; call once per frame. */
  update(dt: number, eyeX: number, eyeZ: number): void {
    if (!this.group.visible) return;
    this.t += dt;
    this.group.rotation.y = Math.atan2(eyeX - this.group.position.x, eyeZ - this.group.position.z);
    const pos = this.cloth.geometry.getAttribute('position') as BufferAttribute;
    const a = pos.array as Float32Array;
    for (let i = 0; i < pos.count; i++) {
      const along = this.rest[i * 3]! - POLE.r;
      a[i * 3 + 2] = Math.sin(this.t * 5 - along * 2.6) * 0.16 * along;
    }
    pos.needsUpdate = true;
    this.hoisted += dt;
    const k = this.up;
    this.cloth.position.y = -HOIST.drop * (1 - k) ** 3;
    const s = 1 + 0.1 * Math.sin(this.t * 3);
    this.ring.scale.set(s, s, 1);
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const o of this.owned) o.dispose();
  }
}
