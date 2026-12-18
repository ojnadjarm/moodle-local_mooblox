/** Full sail on a Go there voyage: how much faster the trip runs, and the key that toggles it. */
export const FULL_SAIL = { factor: 2.5, key: 'KeyF' } as const;

/** The kid's full-sail toggle: offered only while a voyage sails, dropped when it ends. */
export class FullSail {
  on = false;
  offered = false;

  /** Each frame: whether a voyage is under sail now; when it is not, full sail drops. */
  offer(sailing: boolean): void {
    this.offered = sailing;
    if (!sailing) this.on = false;
  }

  toggle(): void {
    if (this.offered) this.on = !this.on;
  }

  get pace(): number {
    return this.on ? FULL_SAIL.factor : 1;
  }
}

/** One frame's sailing at `pace` x the voyage's `warp`: as many steps as normal pace takes per frame, so the route stays the same. */
export function paceSteps(dt: number, warp: number, pace: number): { n: number; dt: number } {
  const n = Math.max(1, Math.ceil(pace));
  return { n, dt: (dt * warp * pace) / n };
}

/** How far ahead of the boat islands start building at `pace`, so full sail keeps the normal-pace build window (m). */
export function streamLead(keep: number, view: number, pace: number): number {
  return (keep - view) * (pace - 1);
}
