/** Keeper hop timing (s) and the walk-away distance (m) that cancels a cast. */
export const HOP = { cast: 1.2, whiteIn: 0.3, whiteOut: 0.5, walkAway: 2.5 } as const;

export type HopPhase = 'cast' | 'white' | 'clear' | 'done' | 'cancelled';

/**
 * One keeper hop to island `to`: the umbrella twirls at least `HOP.cast` and until the island is built, the screen whites out,
 * the kid lands (`step` returns 'land' once), the white clears. Walking `HOP.walkAway` from where the kid picked cancels the cast. Pure.
 */
export class Hop {
  phase: HopPhase = 'cast';
  private t = 0;

  constructor(
    readonly to: number,
    private readonly from: { readonly x: number; readonly z: number },
  ) {}

  /** Advances by `dt`; `built` = the destination island is built, (x, z) = where the kid stands. */
  step(dt: number, built: boolean, x: number, z: number): 'land' | null {
    this.t += dt;
    if (this.phase === 'cast') {
      if (Math.hypot(x - this.from.x, z - this.from.z) > HOP.walkAway) this.phase = 'cancelled';
      else if (this.t >= HOP.cast && built) this.next('white');
    } else if (this.phase === 'white' && this.t >= HOP.whiteIn) {
      this.next('clear');
      return 'land';
    } else if (this.phase === 'clear' && this.t >= HOP.whiteOut) this.next('done');
    return null;
  }

  /** Stops a cast (the menu closed again, a voyage started); a hop already whiting out runs on. */
  cancel(): void {
    if (this.phase === 'cast') this.phase = 'cancelled';
  }

  /** The white-out's opacity now (0 clear, 1 white). */
  get white(): number {
    if (this.phase === 'white') return Math.min(1, this.t / HOP.whiteIn);
    if (this.phase === 'clear') return Math.max(0, 1 - this.t / HOP.whiteOut);
    return 0;
  }

  /** Whether the hop still holds the destination island's build (casting or whiting out). */
  get pinning(): boolean {
    return this.phase === 'cast' || this.phase === 'white';
  }

  get over(): boolean {
    return this.phase === 'done' || this.phase === 'cancelled';
  }

  private next(p: HopPhase): void {
    this.phase = p;
    this.t = 0;
  }
}
