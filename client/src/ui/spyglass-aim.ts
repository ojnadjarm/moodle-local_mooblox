/** Something the spyglass can be aimed at, on the water plane, `r` m across its middle (an island's radius). */
export interface SpyPoint {
  readonly x: number;
  readonly z: number;
  readonly r?: number;
}

/** Half the spyglass's cone (rad): about 7°, the lens circle. */
export const SPY_CONE = 0.12;
/** A named target stays named until it is this many cones off (hysteresis: the boat rolls on). */
export const SPY_KEEP = 2;
/** The farthest a target can be told (m). */
export const SPY_RANGE = 600;

/**
 * The target the spyglass looks at from `eye` along `dir` (horizontal): the one whose edge is the smallest angle off the line
 * of sight inside `cone`, the nearer on a tie, none behind or past `range`, none the eye stands inside (the island underfoot);
 * `held`, the target named last, stays while it is within SPY_KEEP cones.
 */
export function spyAim(eye: SpyPoint, dir: SpyPoint, targets: readonly SpyPoint[], cone = SPY_CONE, range = SPY_RANGE, held: number | null = null): number | null {
  const len = Math.hypot(dir.x, dir.z);
  if (len === 0) return null;
  const fx = dir.x / len;
  const fz = dir.z / len;
  const off = (t: SpyPoint): number | null => {
    const dx = t.x - eye.x;
    const dz = t.z - eye.z;
    const d = Math.hypot(dx, dz);
    if (d <= (t.r ?? 0) || d > range) return null;
    return Math.max(0, Math.acos(Math.min(1, Math.max(-1, (dx * fx + dz * fz) / d))) - Math.atan((t.r ?? 0) / d));
  };
  const kept = held !== null && targets[held] ? off(targets[held]) : null;
  if (kept !== null && kept <= cone * SPY_KEEP) return held;
  let best: number | null = null;
  let bestA = Infinity;
  let bestD = Infinity;
  targets.forEach((t, i) => {
    const a = off(t);
    if (a === null || a > cone) return;
    const d = Math.hypot(t.x - eye.x, t.z - eye.z);
    if (a < bestA - 1e-6 || (Math.abs(a - bestA) <= 1e-6 && d < bestD)) {
      best = i;
      bestA = a;
      bestD = d;
    }
  });
  return best;
}
