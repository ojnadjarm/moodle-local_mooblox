import type { Harbour } from './ports';

/** Dock offer: reach round a port's mouth (m), the slowest boat it waits for (m/s), the hysteresis kept once shown, and the
 * speed under which the port just left is offered again. */
export const DOCK_REACH = { mouth: 24, slow: 11, keepM: 4, keepSlow: 2, stop: 2 } as const;
/** Set-sail offer on foot: reach from the landing step or the moored hull (m), and the hysteresis kept once shown. */
export const BOARD_REACH = { near: 3, keepM: 0.8, hull: 2.4 } as const;

/** Metres the boat at (x, z) lies outside port `h`'s dock reach (0 or less: inside, from off the mouth to alongside the stage). */
export function dockDistance(h: Pick<Harbour, 'mouth'>, x: number, z: number): number {
  return Math.hypot(h.mouth.x - x, h.mouth.z - z) - DOCK_REACH.mouth;
}

/** Metres from (x, z) to where a kid can board port `h`'s moored boat: the landing step or alongside the hull. */
export function boardDistance(h: Pick<Harbour, 'step' | 'berth'>, x: number, z: number): number {
  const s = Math.sin(h.berth.yaw);
  const c = Math.cos(h.berth.yaw);
  const along = Math.max(-BOARD_REACH.hull, Math.min(BOARD_REACH.hull, (x - h.berth.x) * s + (z - h.berth.z) * c));
  const hull = Math.hypot(x - (h.berth.x + s * along), z - (h.berth.z + c * along));
  return Math.min(Math.hypot(x - h.step.x, z - h.step.z), hull);
}

/**
 * Which port a prompt is offered for, with hysteresis: a port is offered once inside its reach and kept until a margin past
 * it, so the prompt never flickers at the edge. Pure.
 */
export class Offer<T> {
  private held: T | null = null;

  /** The offered item: the held one while `keep(it)`, else the first that `enter`s, else null. */
  pick(items: readonly T[], enter: (it: T) => boolean, keep: (it: T) => boolean): T | null {
    if (this.held !== null && items.includes(this.held) && keep(this.held)) return this.held;
    this.held = items.find(enter) ?? null;
    return this.held;
  }

  clear(): void {
    this.held = null;
  }
}
