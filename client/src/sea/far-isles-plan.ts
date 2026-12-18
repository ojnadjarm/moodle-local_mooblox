import { seededRandom } from '../world/random';

/** The far isles (D22): decoration land on the far horizon, the same 16 for every student. Pure. */

const DEG = Math.PI / 180;
/** Isle count, ring distance (m), size (m) and the seed every sea uses. */
export const FAR = { count: 16, min: 360, max: 460, width: [40, 90], height: [12, 30], nudge: 3.5 * DEG, seed: 2782 } as const;
/** Water kept clear each side of the hub's course arc, and round a raised placeholder. */
export const ARC_MARGIN = 10 * DEG;
export const RAISED_MARGIN = 15 * DEG;

/** One far isle: its yaw from the ring centre (world frame, as a boat's yaw), distance, turn and size. */
export interface Isle {
  readonly id: number;
  readonly yaw: number;
  readonly distance: number;
  readonly spin: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
}

/** A sector of yaws: its middle and half-width. */
export interface Sector {
  readonly yaw: number;
  readonly half: number;
}

/** The 16 isles: one every 22.5°, each nudged up to 3.5° and sized by the seed. */
export function plan(seed: number = FAR.seed): Isle[] {
  const rand = seededRandom(seed);
  const step = (2 * Math.PI) / FAR.count;
  return Array.from({ length: FAR.count }, (_, id) => {
    const yaw = id * step + (rand() * 2 - 1) * FAR.nudge;
    const width = lerp(FAR.width[0], FAR.width[1], rand());
    return {
      id,
      yaw,
      distance: lerp(FAR.min, FAR.max, rand()),
      spin: rand() * 2 * Math.PI,
      width,
      depth: width * lerp(0.45, 0.8, rand()),
      height: lerp(FAR.height[0], FAR.height[1], rand()),
    };
  });
}

/** The hub's course arc as seen from the harbour mouth: the yaws its placeholders stand at. */
export function courseArc(slots: readonly { readonly x: number; readonly z: number }[], mouth: { readonly x: number; readonly z: number; readonly yaw: number }): Sector | null {
  if (!slots.length) return null;
  const offs = slots.map((s) => wrap(Math.atan2(s.x - mouth.x, s.z - mouth.z) - mouth.yaw));
  const lo = Math.min(...offs);
  const hi = Math.max(...offs);
  return { yaw: mouth.yaw + (lo + hi) / 2, half: (hi - lo) / 2 };
}

/** The isles to lower: inside `arc` ± 10°, or within 15° of the `raised` placeholder's yaw. */
export function hidden(isles: readonly Isle[], arc: Sector | null, raised: number | null): number[] {
  return isles
    .filter((i) => (arc && Math.abs(wrap(i.yaw - arc.yaw)) <= arc.half + ARC_MARGIN) || (raised !== null && Math.abs(wrap(i.yaw - raised)) < RAISED_MARGIN))
    .map((i) => i.id);
}

/** An angle folded into -π..π. */
function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
