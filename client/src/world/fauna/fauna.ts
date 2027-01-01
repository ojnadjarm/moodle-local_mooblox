import type { Material } from 'three';
import type { BeastKind } from '../beasts';
import { climate } from '../climate';
import type { LandPacer } from '../land-pacer';
import { BREEDS, FAMILY } from './breeds';
import { denPoint, type Den } from './den';
import { Family, type Visitor, type World } from './family';
import { FamilyRig } from './rig';
import type { Air } from './scenes';

/** Within this far (m) of the eye a family is drawn; it lets go a little later. */
const DRAW = { rich: 44, low: 34, more: 4 } as const;
/** Nearer than this (m) a family is there at once, farther it grows in over this long (s). */
const GROW = { near: 26, take: 0.7 } as const;
/** A game waits for a child who is this near (m), and who has stopped this long (s) or comes closer than `close`. */
const WATCH = { far: 24, close: 11, stop: 1.2 } as const;
/** Every family is drawn this many frames deep under the sea (m) as the world opens: its buffers and its shadow's program are ready before it is met. */
const WARM = { frames: 3, deep: 300 } as const;
/** The land's pacer knows the animals' games by this name. */
export const ANIMALS = 'animals';

/** What the animals need of the world about them. */
export interface Ground {
  /** The sea's surface (y). */
  readonly water: number;
  /** White puffs: water or snow. */
  puff(x: number, y: number, z: number, n: number, s: number): void;
  /** How near (m) the painted way comes to a spot, and where it lies there. */
  way(x: number, z: number, at: { x: number; z: number }): number;
  /** Something wonderful on the ground (world x, z): the family that lives there comes to look at it. */
  wonder?: { readonly x: number; readonly z: number } | null;
  /** Whether the spot is before the camera. */
  seen(x: number, y: number, z: number, r: number): boolean;
}

const AT = { x: 0, z: 0 };
const NOW: { -readonly [K in keyof Air]: Air[K] } = { night: false, wet: false, snow: false, windy: false, season: 'summer' };

/** The section islands' own animals: one family for each beast of the course, living in the den nearest the child, one draw; none far off or out at sea. */
export class Fauna {
  readonly rigs: ReadonlyMap<BeastKind, FamilyRig>;
  family: Family | null = null;
  private readonly kid: Visitor = { near: false, x: 0, z: 0, v: 0 };
  private stopped = 0;
  private warm: number = WARM.frames;

  constructor(private readonly dens: readonly Den[], material: Material, private readonly low: boolean, private readonly pacer: LandPacer | undefined, private readonly ground: Ground) {
    this.rigs = new Map([...new Set(dens.map((d) => d.kind))].map((k) => [k, new FamilyRig(material, BREEDS[k](), this.count(k))]));
    // The probes find the running family by its mesh.
    for (const r of this.rigs.values()) r.mesh.userData = { fauna: this }, r.mesh.matrix.makeTranslation(0, -WARM.deep, 0);
  }

  private count(k: BeastKind): number {
    return this.low ? FAMILY[k].low : FAMILY[k].sizes.length;
  }

  /** The air as the animals feel it; dusk and dawn, a shower's first drops: late to come, late to go. */
  private air(): Air {
    const { dark, rain, snow, lying, wind } = climate.now;
    NOW.night = dark > (NOW.night ? 0.4 : 0.6);
    NOW.wet = rain > (NOW.wet ? 0.06 : 0.25);
    NOW.snow = lying > (NOW.snow ? 0.35 : 0.5) || snow > 0.5;
    NOW.windy = wind > (NOW.windy ? 0.62 : 0.75);
    NOW.season = climate.season;
    return NOW;
  }

  /** One frame: the eye, and the child on foot (`near` false when there is none). */
  step(dt: number, eye: { readonly x: number; readonly z: number }, child: Visitor): void {
    if (this.warm > 0) {
      if (--this.warm === 0) for (const r of this.rigs.values()) r.mesh.visible = false;
      return;
    }
    let [den, far]: [Den | null, number] = [null, Infinity];
    for (const d of this.dens) {
      const f = Math.hypot(d.x - eye.x, d.z - eye.z) - (d === this.family?.den ? DRAW.more : 0);
      if (f < far) far = f, den = d;
    }
    if (!den || far > (this.low ? DRAW.low : DRAW.rich)) return this.leave();
    const air = this.air();
    if (this.family?.den !== den) this.enter(den, far, air);
    const f = this.family!;
    f.grown = Math.min(1, f.grown + dt / GROW.take);
    const [c, s, dx, dz] = [Math.cos(den.yaw), Math.sin(den.yaw), child.x - den.x, child.z - den.z];
    const { kid } = this;
    kid.near = child.near, kid.v = child.v;
    kid.x = dx * c - dz * s, kid.z = dx * s + dz * c;
    const w = this.ground.wonder;
    f.wonder = w ? { x: (w.x - den.x) * c - (w.z - den.z) * s, z: (w.x - den.x) * s + (w.z - den.z) * c } : null;
    this.stopped = child.near && child.v < 0.4 ? this.stopped + dt : 0;
    const d = child.near ? Math.hypot(dx, dz) : Infinity;
    if (this.pacer?.may && d < WATCH.far && (d < WATCH.close || this.stopped > WATCH.stop) && this.ground.seen(den.x, den.kind === 'whale' ? this.ground.water : 0.8, den.z, -2) && f.play(air)) this.pacer.begin(ANIMALS);
    f.step(dt, air, kid);
    if (!f.scene) this.pacer?.end(ANIMALS);
  }

  private enter(den: Den, far: number, air: Air): void {
    this.leave();
    const rig = this.rigs.get(den.kind)!;
    const y = den.kind === 'whale' ? this.ground.water : 0;
    const world: World = {
      puff: (x, h, z, n, s) => {
        const p = denPoint(den, x, z);
        if (den.kind === 'whale' || h < 0 || climate.now.lying > 0.4 || climate.now.wet > 0.4) this.ground.puff(p.x, y + h, p.z, n, s);
      },
      clear: (p) => {
        const q = denPoint(den, p.x, p.z);
        const d = this.ground.way(q.x, q.z, AT);
        if (d >= 1.3) return;
        const [dx, dz] = [AT.x - den.x, AT.z - den.z];
        const [c, s] = [Math.cos(den.yaw), Math.sin(den.yaw)];
        const [x, z] = [dx * c - dz * s, dx * s + dz * c];
        const k = 1.3 / Math.max(0.05, d);
        p.x = x + (p.x - x) * k, p.z = z + (p.z - z) * k;
      },
    };
    this.family = new Family(den, rig, this.count(den.kind), world);
    this.family.grown = far < GROW.near ? 1 : 0.01;
    this.family.settle(air);
    rig.mesh.position.set(den.x, y, den.z);
    rig.mesh.rotation.y = den.yaw;
    rig.mesh.updateMatrix();
    rig.mesh.visible = true;
  }

  private leave(): void {
    if (!this.family) return;
    this.rigs.get(this.family.den.kind)!.mesh.visible = false;
    this.family = null;
    this.pacer?.end(ANIMALS);
  }

  dispose(): void {
    this.leave();
    for (const r of this.rigs.values()) r.dispose();
  }
}
