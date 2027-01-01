import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';
import { ofTheDay } from '../world/climate-look';
import { limb } from '../world/loft';
import type { BoatState } from './boat-motion';
import { INK, LAMP, Role, type Add } from './boat-planks';
import type { BoatPlan } from './boat-types';

/** Most in the air at once, seconds between two and in the air, how fast one rises and goes aside (m/s), its size (m). */
const PUFFS = { most: 6, every: 0.55, life: 2.4, rise: 0.9, size: 0.42, aside: 1.1 } as const;
/** How much of the boat's way they keep: the wind takes them along. */
const CARRIED = 0.8;
/** How far from the chimney (m) they start to shrink and are gone, short of the camera behind. */
const FAR = [2.4, 4.6] as const;
const HEART: readonly (readonly [number, number])[] = [[0, 0.55], [0.32, 0.95], [0.75, 0.9], [1, 0.45], [0.8, -0.1], [0, -0.95], [-0.8, -0.1], [-1, 0.45], [-0.75, 0.9], [-0.32, 0.95]];
const STAR: readonly (readonly [number, number])[] = Array.from({ length: 10 }, (_, i) => {
  const [a, r] = [(i / 10) * Math.PI * 2, i % 2 ? 0.48 : 1.05];
  return [Math.sin(a) * r, Math.cos(a) * r] as const;
});
/** Not the gold of the stars to collect. */
const PINK = [1, 0.13, 0.32] as const;
const SKY = [0.1, 0.72, 1] as const;
/** The light on a facet, by where its edge faces: from above on the left. */
const lit = (x: number, y: number): number => 0.78 + 0.32 * ((y - x) / Math.max(0.01, Math.hypot(x, y)) / Math.SQRT2);

/** A cut stone in the outline `rim`, a ridge to its middle on both faces, its facets lit in its paint. */
function gem(pos: number[], col: number[], rim: readonly (readonly [number, number])[], paint: readonly number[]): void {
  rim.forEach(([x, y], i) => {
    const [u, v] = rim[(i + 1) % rim.length]!;
    pos.push(0, 0, 0.42, u, v, 0, x, y, 0, 0, 0, -0.42, x, y, 0, u, v, 0);
    const k = lit((x + u) / 2 + (v - y) * 0.5, (y + v) / 2 + (x - u) * 0.5);
    for (let n = 0; n < 6; n++) col.push(...paint.map((c) => c * k + (k > 1 ? (k - 1) * 0.8 : 0)));
  });
}

/** Hearts and stars by turns out of a boat's chimney while it sails: each swells as it leaves, turns, drifts behind and shrinks away. */
export class Puffs {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly rest: Float32Array;
  /** Of each: where it left, how fast it goes, when, and its own chance. */
  private readonly born = Array.from({ length: PUFFS.most }, () => ({ x: 0, y: 0, z: 0, vx: 0, vz: 0, at: -Infinity, luck: 0 }));
  private next = 0;
  private wait = 0;
  private t = 0;
  private readonly from = new Vector3();

  constructor() {
    const [pos, col]: [number[], number[]] = [[], []];
    this.born.forEach((_, i) => gem(pos, col, i % 2 ? STAR : HEART, i % 2 ? SKY : PINK));
    this.rest = Float32Array.from(pos);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.rest.slice(), 3));
    g.setAttribute('color', new BufferAttribute(Float32Array.from(col), 3));
    this.mesh = new Mesh(g, ofTheDay(new MeshBasicMaterial({ vertexColors: true })));
    this.mesh.name = 'puffs';
    this.mesh.frustumCulled = false;
    this.mesh.matrixWorldAutoUpdate = false;
    this.place();
  }

  /** One frame on `boat` at `s`. */
  update(boat: Object3D, s: Readonly<BoatState>, dt: number, { puff }: BoatPlan): void {
    this.t += dt;
    this.wait -= dt;
    boat.updateMatrixWorld();
    boat.localToWorld(this.from.set(...puff.at));
    if (s.speed > 2 && this.wait <= 0) {
      this.wait = PUFFS.every;
      const p = this.born[this.next]!;
      this.next = (this.next + 1) % PUFFS.most;
      Object.assign(p, { x: this.from.x, y: this.from.y, z: this.from.z, vx: Math.sin(s.yaw) * s.speed * CARRIED, vz: Math.cos(s.yaw) * s.speed * CARRIED, at: this.t, luck: Math.random() * 2 - 1 });
    }
    this.place();
  }

  /** As they rise over a boat under way, for a picture of one standing still. */
  pose({ puff: { at: [x, y, z] } }: BoatPlan): void {
    this.t = 0;
    this.from.set(x, y, z);
    this.born.forEach((p, i) => Object.assign(p, { x, y, z, vx: 0, vz: -0.55, at: i < 4 ? -0.3 - i * 0.55 : -Infinity, luck: [0.1, -0.5, 0.4, -0.2][i] ?? 0 }));
    this.mesh.matrixWorldAutoUpdate = true;
    this.place();
  }

  private place(): void {
    const g = this.mesh.geometry;
    const pos = g.getAttribute('position') as BufferAttribute;
    const each = pos.count / PUFFS.most;
    this.mesh.visible = false;
    this.born.forEach((p, i) => {
      const age = Math.min(PUFFS.life, this.t - p.at);
      const u = age / PUFFS.life;
      // Face on as it leaves, seen from behind; it sways, never edge on.
      const turned = Math.atan2(p.vx, p.vz);
      // Hearts to one side, stars to the other, clear of the kid.
      const side = (i % 2 ? 1 : -1) * PUFFS.aside * (1 + p.luck * 0.4);
      const turn = turned + Math.sin(age * 2.2 + p.luck * 3) * 0.6;
      const [s, c] = [Math.sin(turn), Math.cos(turn)];
      const [x, y, z] = [p.x + p.vx * age + side * Math.cos(turned) * age, p.y + 0.15 + PUFFS.rise * age, p.z + p.vz * age - side * Math.sin(turned) * age];
      const near = (FAR[1] - Math.hypot(x - this.from.x, z - this.from.z)) / (FAR[1] - FAR[0]);
      const size = u < 1 ? PUFFS.size * Math.min(1, 0.35 + age * 1.3) * Math.max(0, Math.min(1, (1 - u) * 2.5, near)) : 0;
      if (size > 0) this.mesh.visible = true;
      for (let v = i * each; v < (i + 1) * each; v++) {
        const [a, b, d] = [this.rest[v * 3]! * size, this.rest[v * 3 + 1]! * size, this.rest[v * 3 + 2]! * size];
        pos.setXYZ(v, x + a * c + d * s, y + b, z - a * s + d * c);
      }
    });
    pos.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** The little iron chimney the puffs come out of, on a boat without one of its own. */
export function chimney(add: Add, { at: [x, y, z], pipe }: BoatPlan['puff']): void {
  if (pipe === undefined) return;
  add(Role.fixed, limb([[x, pipe, z, 0.24], [x, pipe + 0.4, z, 0.26]], INK, 6), limb([[x, pipe + 0.4, z, 0.11], [x, y - 0.18, z, 0.11]], INK, 6), limb([[x, pipe + 0.2, z + 0.2, 0.1], [x, pipe + 0.2, z + 0.27, 0.1]], LAMP, 6));
  add(Role.trim, limb([[x, y - 0.26, z, 0.13], [x, y - 0.04, z, 0.21]], 0xffffff, 6), limb([[x, pipe + 0.38, z, 0.29], [x, pipe + 0.46, z, 0.29]], 0xffffff, 6));
}
