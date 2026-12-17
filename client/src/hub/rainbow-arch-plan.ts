import type { Slot } from './horizon-plan';

/** Where each course's rainbow arch stands and how the hub reads it. Pure: no three.js, no DOM. */

/** Up to this many courses every course has its arch; past it only the picked course's (else the Next course's) stands. */
export const ALL_ARCHES = 10;
/** The arch (m): outer radius, band width, bands, thickness front to back, and how far its centre sits under the water line. */
export const ARCH = { r: 17, band: 1.25, bands: 6, depth: 1.6, sink: 1.2 } as const;
/** Radius (m) of the open water under the arch. */
export const INNER_R = ARCH.r - ARCH.band * ARCH.bands;
/** Collision circle round each foot (m): the boat sails between the feet, never through one. */
export const FOOT_R = (ARCH.band * ARCH.bands) / 2 + 0.6;
/** Camera tilt the look-up eases to near an arch ahead (camera height per metre of distance; level is about 0.21): a little above level, so the name stands clear under the compass. */
export const LOOK_UP_TILT = 0.14;
/** The same on a portrait view, whose compass steps aside near the marked arch: higher, so the name stands clear above the Map row. */
export const LOOK_UP_TILT_TALL = 0.25;
/** Distances (m, camera to arch) over which the look-up comes in: none past `far`, all of it inside `near`. */
const LOOK_UP = { far: 210, near: 110 } as const;
/** Angles off the bow (rad) over which the look-up comes in: all of it inside `on`, none past `off`. */
const LOOK_ON = (20 * Math.PI) / 180;
const LOOK_OFF = (45 * Math.PI) / 180;

/** A standing arch: its course, centre on the water and the way it faces (to the harbour mouth). */
export interface ArchSpot {
  readonly course: number;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

/** The courses whose arch stands: all up to 10; over 10 the picked one, else the Next one, else none. */
export function archCourses(slots: readonly Slot[], picked: number | null, next: number | null): number[] {
  if (slots.length <= ALL_ARCHES) return slots.map((s) => s.course);
  const one = [picked, next].find((c) => c !== null && slots.some((s) => s.course === c));
  return one === undefined || one === null ? [] : [one];
}

/** The arch on `slot`, turned to face `mouth`. */
export function archSpot(slot: Pick<Slot, 'course' | 'x' | 'z'>, mouth: { readonly x: number; readonly z: number }): ArchSpot {
  return { course: slot.course, x: slot.x, z: slot.z, yaw: Math.atan2(mouth.x - slot.x, mouth.z - slot.z) };
}

/** A world point in the arch's frame: `across` along its span (+ to the right seen from the mouth), `along` out of its front. */
export function local(a: ArchSpot, p: { readonly x: number; readonly z: number }): { across: number; along: number } {
  const dx = p.x - a.x;
  const dz = p.z - a.z;
  const s = Math.sin(a.yaw);
  const c = Math.cos(a.yaw);
  return { across: -(dx * c - dz * s), along: dx * s + dz * c };
}

/** The two feet of an arch as collision circles. */
export function feet(a: ArchSpot): { x: number; z: number; radius: number }[] {
  const mid = ARCH.r - (ARCH.band * ARCH.bands) / 2;
  const rx = Math.cos(a.yaw);
  const rz = -Math.sin(a.yaw);
  return [-1, 1].map((side) => ({ x: a.x + rx * mid * side, z: a.z + rz * mid * side, radius: FOOT_R }));
}

/**
 * Whether the step from `from` to `to` passed under arch `a`: +1 sailing out (front to back), -1 sailing back, 0 not under
 * it. The hook for entering a course on crossing (plan L5).
 */
export function crossed(a: ArchSpot, from: { readonly x: number; readonly z: number }, to: { readonly x: number; readonly z: number }): -1 | 0 | 1 {
  const p = local(a, from);
  const q = local(a, to);
  if ((p.along > 0) === (q.along > 0) || p.along === q.along) return 0;
  const t = p.along / (p.along - q.along);
  const across = p.across + (q.across - p.across) * t;
  if (Math.abs(across) >= INNER_R) return 0;
  return p.along > 0 ? 1 : -1;
}

/** How much (0-1) the camera at `eye`, looking along `yaw`, should look up to frame an arch ahead of it. */
export function lookUp(eye: { readonly x: number; readonly z: number }, yaw: number, arches: readonly ArchSpot[]): number {
  let best = 0;
  for (const a of arches) {
    const dx = a.x - eye.x;
    const dz = a.z - eye.z;
    const d = Math.hypot(dx, dz);
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw)));
    best = Math.max(best, ease((LOOK_UP.far - d) / (LOOK_UP.far - LOOK_UP.near)) * ease((LOOK_OFF - off) / (LOOK_OFF - LOOK_ON)));
  }
  return best;
}

/** Smoothstep of t clamped to 0-1. */
const ease = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
