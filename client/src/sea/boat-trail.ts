import { BufferAttribute, BufferGeometry, Color, Mesh, MeshBasicMaterial } from 'three';
import { ofTheDay } from '../world/climate-look';
import { RAINBOW } from '../travel/keeper';
import { WATER_Y } from '../world/dressing';
import { WATER_ORDER } from '../world/water';
import type { BoatState } from './boat-motion';
import type { BoatPlan } from './boat-types';
import type { SeaSurface } from './swell';

/** Cuts across the ribbon, the metres between two, seconds one lasts, how far it opens past the hull and then widens (m, m/s), its strength at the boat, its height over the water. */
const TRAIL = { cuts: 40, step: 0.9, life: 3.4, open: 0.75, widen: 0.2, alpha: 0.92, up: 0.06 } as const;
const BANDS = RAINBOW.length;
/** Under the shoulders of a usual hull: from there it shows on both sides and behind. */
const USUAL = { z: 1.2, half: 0.95 } as const;

/** A rainbow on the water: seven bands that part from the hull as its wake does, lie along the way the boat went and fade. */
export class RainbowTrail {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  /** The way sailed, a ring of cuts: x, z, heading, when, strength. */
  private readonly way = new Float32Array(TRAIL.cuts * 5);
  private head = 0;
  private count = 0;
  private t = 0;
  private readonly pos = new Float32Array(TRAIL.cuts * BANDS * 6);
  private readonly col = new Float32Array(TRAIL.cuts * BANDS * 8);

  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    g.setAttribute('color', new BufferAttribute(this.col, 4));
    const index: number[] = [];
    for (let i = 0; i + 1 < TRAIL.cuts; i++) {
      for (let k = 0; k < BANDS; k++) {
        const [a, b] = [(i * BANDS + k) * 2, ((i + 1) * BANDS + k) * 2];
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    g.setIndex(index);
    const c = new Color();
    for (let i = 0; i < TRAIL.cuts * BANDS * 2; i++) {
      c.set(RAINBOW[(i >> 1) % BANDS]!);
      this.col.set([c.r, c.g, c.b], i * 4);
    }
    g.setDrawRange(0, 0);
    this.mesh = new Mesh(g, ofTheDay(new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: 2 })));
    this.mesh.name = 'rainbow-trail';
    this.mesh.renderOrder = WATER_ORDER + 0.1;
    this.mesh.frustumCulled = false;
    this.mesh.matrixWorldAutoUpdate = false;
  }

  /** One frame behind the boat at `s`; off, what is there still fades. */
  update(s: Readonly<BoatState>, dt: number, { wake = USUAL }: BoatPlan, surface?: SeaSurface): void {
    this.t += dt;
    const { way } = this;
    const [f, c] = [Math.sin(s.yaw), Math.cos(s.yaw)];
    const [x, z] = [s.x + f * wake.z, s.z + c * wake.z];
    const strength = s.hop > 0.25 ? 0 : Math.min(1, Math.max(0, (s.speed - 1) / 5));
    const last = this.head * 5;
    const gone = this.count ? Math.hypot(x - way[last]!, z - way[last + 1]!) : Infinity;
    // Put down somewhere else: nothing was sailed in between.
    if (gone > 8) this.count = 0;
    if ((gone > TRAIL.step && strength > 0) || gone > 8) {
      this.head = (this.head + 1) % TRAIL.cuts;
      this.count = Math.min(TRAIL.cuts - 1, this.count + 1);
      way.set([x, z, s.yaw, this.t, strength], this.head * 5);
    }
    let cuts = 0;
    this.cut(cuts++, x, z, s.yaw, 0, wake.half, strength, surface);
    for (let i = 0; i < this.count; i++) {
      const at = ((this.head - i + TRAIL.cuts) % TRAIL.cuts) * 5;
      const age = this.t - way[at + 3]!;
      this.cut(cuts++, way[at]!, way[at + 1]!, way[at + 2]!, age, wake.half, way[at + 4]!, surface);
      if (age > TRAIL.life) {
        this.count = i;
        break;
      }
    }
    this.draw(cuts);
  }

  /** As it lies behind a boat under way, for a picture of one standing still. */
  pose({ wake = USUAL }: BoatPlan): void {
    const cuts = 16;
    for (let i = 0; i < cuts; i++) this.cut(i, 0, wake.z - i * 0.55, 0, (i / (cuts - 1)) ** 2 * TRAIL.life + i * 0.02, wake.half, 1);
    this.pos.forEach((v, i) => i % 3 === 1 && (this.pos[i] = v - WATER_Y + 0.16));
    this.mesh.matrixWorldAutoUpdate = true;
    this.draw(cuts);
  }

  private cut(i: number, x: number, z: number, yaw: number, age: number, half: number, strength: number, surface?: SeaSurface): void {
    const [wx, wz] = [Math.cos(yaw), -Math.sin(yaw)];
    const w = half + TRAIL.open * (1 - Math.exp(-age * 2.5)) + age * TRAIL.widen;
    const left = surface?.height(x - wx * w, z - wz * w) ?? 0;
    const right = surface?.height(x + wx * w, z + wz * w) ?? 0;
    const alpha = TRAIL.alpha * strength * Math.max(0, 1 - age / TRAIL.life);
    for (let k = 0; k < BANDS; k++) {
      for (let e = 0; e < 2; e++) {
        const u = (k + e) / BANDS;
        const v = (i * BANDS + k) * 2 + e;
        const o = (u * 2 - 1) * w;
        this.pos[v * 3] = x + wx * o;
        this.pos[v * 3 + 1] = WATER_Y + TRAIL.up + left + (right - left) * u;
        this.pos[v * 3 + 2] = z + wz * o;
        this.col[v * 4 + 3] = alpha;
      }
    }
  }

  private draw(cuts: number): void {
    const g = this.mesh.geometry;
    g.setDrawRange(0, (cuts - 1) * BANDS * 6);
    g.getAttribute('position').needsUpdate = g.getAttribute('color').needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
