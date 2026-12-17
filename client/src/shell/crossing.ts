/** The crossing through a portal, as steps in time: the veil closes, the place is swapped under it, the veil opens. */

export type Phase = 'idle' | 'swallow' | 'tunnel' | 'emerge';

/** Seconds of each step (the tunnel's is its least: it lasts as long as the swap); calm = reduced motion, a short fade. */
export const TIMES = { swallow: 0.25, tunnel: 0.3, emerge: 0.4 } as const;
export const CALM_TIMES = { swallow: 0.2, tunnel: 0, emerge: 0.3 } as const;

/** What a crossing drives: the veil, a painted frame, and the clock. */
export interface CrossingFx {
  close(seconds: number): Promise<void>;
  open(seconds: number): Promise<void>;
  /** Resolves once a frame with what is on screen now has been painted. */
  painted(): Promise<void>;
  now(): number;
  wait(ms: number): Promise<void>;
}

/** Runs one crossing at a time: swallow, the swap inside the tunnel (never shorter than its least), emerge; a failed swap still emerges. */
export class Crossing {
  private step: Phase = 'idle';

  constructor(
    private readonly fx: CrossingFx,
    private readonly times: { readonly swallow: number; readonly tunnel: number; readonly emerge: number } = TIMES,
  ) {}

  get phase(): Phase {
    return this.step;
  }

  /** Crosses with `swap` run under the veil; false when a crossing is already running. Rethrows what `swap` threw, after emerging. */
  async run(swap: () => Promise<void>): Promise<boolean> {
    if (this.step !== 'idle') return false;
    this.step = 'swallow';
    try {
      await this.fx.close(this.times.swallow);
      await this.fx.painted();
      this.step = 'tunnel';
      const t0 = this.fx.now();
      try {
        await swap();
      } finally {
        await this.fx.painted();
        const left = this.times.tunnel * 1000 - (this.fx.now() - t0);
        if (left > 0) await this.fx.wait(left);
        this.step = 'emerge';
        await this.fx.open(this.times.emerge);
      }
    } finally {
      this.step = 'idle';
    }
    return true;
  }
}
