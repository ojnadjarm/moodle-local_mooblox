/** Metres from an arch inside which no beat is told (the arch and the crossing stay plain, D23). */
export const ARCH_CLEAR = 30;
/** Seconds the arrival's sky tint is held before it lets go. */
export const TINT_HOLD = 9;

/** The sky tint a course's arrival eases into: its own of the sea's three, so each course greets in its colour. */
export function arrivalTint(course: number): number {
  return Math.abs(course) % 3;
}

/** Holds the arrival's sky tint `index` for `TINT_HOLD` seconds, then lets it go. */
export function tintFor(sea: { tint(index: number | null): void }, index: number): void {
  sea.tint(index);
  window.setTimeout(() => sea.tint(null), TINT_HOLD * 1000);
}
