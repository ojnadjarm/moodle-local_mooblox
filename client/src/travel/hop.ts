/** Keeper hop timing (s) and the walk-away distance (m) that cancels a cast. */
export const HOP = { cast: 1.2, veil: 0.3, clear: 0.5, ride: 2, walkAway: 2.5 } as const;

export type HopPhase = 'cast' | 'veil' | 'land' | 'done' | 'cancelled';

/**
 * One keeper hop to island `to`: the umbrella twirls at least `HOP.cast` and until the island is built, the sky closes over the
 * screen, the kid lands (`step` returns 'land' once), the sky clears; with `rides` the kid comes down the rainbow meanwhile.
 * Walking `HOP.walkAway` from where the kid picked cancels the cast. Pure.
 */
export class Hop {
  phase: HopPhase = 'cast';
  private t = 0;

  constructor(
    readonly to: number,
    private readonly from: { readonly x: number; readonly z: number },
    private readonly rides = false,
  ) {}

  /** The end of a hop from another place: the kid is on this one's rainbow already (the shell clears the sky). */
  static landing(to: number): Hop {
    const h = new Hop(to, { x: 0, z: 0 }, true);
    h.phase = 'land';
    return h;
  }

  /** Advances by `dt`; `built` = the destination island is built, (x, z) = where the kid stands. */
  step(dt: number, built: boolean, x: number, z: number): 'land' | null {
    this.t += dt;
    if (this.phase === 'cast') {
      if (Math.hypot(x - this.from.x, z - this.from.z) > HOP.walkAway) this.phase = 'cancelled';
      else if (this.t >= HOP.cast && built) this.next('veil');
    } else if (this.phase === 'veil' && this.t >= HOP.veil) {
      this.next('land');
      return 'land';
    } else if (this.phase === 'land' && this.t >= (this.rides ? HOP.ride : HOP.clear)) this.next('done');
    return null;
  }

  /** Stops a cast (the menu closed again, a voyage started); a hop already under the sky runs on. */
  cancel(): void {
    if (this.phase === 'cast') this.phase = 'cancelled';
  }

  /** How much of the screen's view the sky covers now (0 clear, 1 all). */
  get veil(): number {
    if (this.phase === 'veil') return Math.min(1, this.t / HOP.veil);
    if (this.phase === 'land') return Math.max(0, 1 - this.t / HOP.clear);
    return 0;
  }

  /** How far down the rainbow the kid is (0 up on it, 1 on the stone), null when not riding. */
  get down(): number | null {
    return this.rides && this.phase === 'land' ? Math.min(1, this.t / HOP.ride) : null;
  }

  /** Whether the hop still holds the destination island's build (casting or under the sky). */
  get pinning(): boolean {
    return this.phase === 'cast' || this.phase === 'veil';
  }

  get over(): boolean {
    return this.phase === 'done' || this.phase === 'cancelled';
  }

  private next(p: HopPhase): void {
    this.phase = p;
    this.t = 0;
  }
}
