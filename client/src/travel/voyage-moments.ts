import { ARCH } from '../hub/rainbow-arch-plan';

/** Metres from an arch inside which no beat is told (the arch and the crossing stay plain, D23). */
export const ARCH_CLEAR = 30;
/** Seconds the arrival's sky tint is held before it lets go. */
export const TINT_HOLD = 9;
/** Where the pick's flag stands: in the water this far outside the arch's right foot (m) and this far on the harbour side. */
const FLAG = { out: 4, front: 4 } as const;

/** The pick's flag beside `arch` (never on it): outside its right foot seen from the harbour, a little on the harbour side. */
export function flagBeside(arch: { readonly x: number; readonly z: number; readonly yaw: number }): { x: number; z: number } {
  const across = ARCH.r + FLAG.out;
  const s = Math.sin(arch.yaw);
  const c = Math.cos(arch.yaw);
  return { x: arch.x - c * across + s * FLAG.front, z: arch.z + s * across + c * FLAG.front };
}

/** The sky tint a course's arrival eases into: its own of the sea's three, so each course greets in its colour. */
export function arrivalTint(course: number): number {
  return Math.abs(course) % 3;
}

/** Holds the arrival's sky tint `index` for `TINT_HOLD` seconds, then lets it go. */
export function tintFor(sea: { tint(index: number | null): void }, index: number): void {
  sea.tint(index);
  window.setTimeout(() => sea.tint(null), TINT_HOLD * 1000);
}
