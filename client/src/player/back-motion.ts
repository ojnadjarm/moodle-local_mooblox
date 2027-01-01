import type { Object3D } from 'three';
import type { AvatarState } from './clips';

/** What swings on a kid's back: seconds lived, then the eased cape angle, cape length, tail lift, and how far the wings are folded. */
const B = { time: 0, cape: 1, length: 2, tail: 3, fold: 4 } as const;
/** How fast each follows (1/s). */
const EASE = 7;
/** Angles (rad): the cape's reach in the wind, the tail over a bench, and the wings open, and folded back so that the way ahead stays in view. */
const CAPE = { rest: 0.03, perSpeed: 0.045, run: 0.45, fall: 1.05, sit: 0.35, sail: 0.6 } as const;
const TAIL = { walk: 0.12, sit: 0.95 } as const;
const WING = { open: 0.18, folded: 1.3, glide: -0.05 } as const;
/** A cape is this much shorter on a seat. */
const SEATED = 0.78;

/** The cape, tail and wings of one kid, turned each frame by what the kid does; allocates nothing. */
export class BackMotion {
  private readonly b = new Float64Array([0, 0, 1, 0, WING.open]);
  private readonly cape: Object3D | undefined;
  private readonly tail: Object3D | undefined;
  private readonly left: Object3D | undefined;
  private readonly right: Object3D | undefined;

  constructor(root: Object3D, phase: number) {
    this.b[B.time] = phase * 10;
    [this.cape, this.tail, this.left, this.right] = ['cape', 'tail', 'wing-left', 'wing-right'].map((name) => root.getObjectByName(name));
  }

  /** `speed` and `rise` in m/s (NaN: none told). */
  update(state: AvatarState, speed: number, rise: number, dt: number): void {
    if (!this.cape || !this.tail || !this.left || !this.right) return;
    const b = this.b;
    const t = (b[B.time] = b[B.time]! + dt);
    const moving = state === 'walk' || state === 'run';
    const sits = state === 'sit';
    const air = state === 'jump' || state === 'fall';
    const v = speed === speed ? speed : state === 'run' ? 10 : state === 'walk' ? 6 : 0;
    const wind = moving || sits ? Math.min(1, v / 10) : 0;
    const k = 1 - Math.exp(-EASE * dt);
    const cape = air ? (rise < 0 || state === 'fall' ? CAPE.fall : CAPE.rest) : sits ? Math.min(CAPE.sail, CAPE.sit + v * 0.03) : moving ? Math.min(CAPE.run, v * CAPE.perSpeed) : CAPE.rest;
    const fold = air ? WING.glide : moving || sits ? WING.folded : WING.open;
    b[B.cape] = b[B.cape]! + (cape - b[B.cape]!) * k;
    b[B.length] = b[B.length]! + ((sits ? SEATED : 1) - b[B.length]!) * k;
    b[B.tail] = b[B.tail]! + ((sits ? TAIL.sit : moving ? TAIL.walk : 0) - b[B.tail]!) * k;
    b[B.fold] = b[B.fold]! + (fold - b[B.fold]!) * k;
    this.cape.rotation.x = b[B.cape]! + 0.025 * Math.sin(t * 1.3) + 0.05 * wind * Math.sin(t * 9);
    this.cape.scale.y = b[B.length]!;
    this.tail.rotation.x = b[B.tail]!;
    this.tail.rotation.y = moving ? 0.22 * Math.sin(t * 7) : 0.14 * Math.sin(t * 1.6);
    const beat = air ? 0.3 * Math.sin(t * 15) : 0.05 * Math.sin(t * 1.1);
    this.left.rotation.y = b[B.fold]! + beat;
    this.right.rotation.y = -b[B.fold]! - beat;
  }
}
