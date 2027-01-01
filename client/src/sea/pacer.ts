import type { QualityTier } from '../perf/quality';

/** How sea moments are spaced on one tier: metres sailed and seconds between two, the most per crossing, the first after. */
export interface Pace {
  readonly gapM: number;
  readonly gapS: number;
  readonly perCrossing: number;
  readonly firstM: number;
}

/** Calm by default (FLAWS4 #4): a moment, then open sea; the low tier gets fewer. */
export const PACE: Readonly<Record<QualityTier, Pace>> = {
  low: { gapM: 130, gapS: 16, perCrossing: 2, firstM: 70 },
  medium: { gapM: 110, gapS: 13, perCrossing: 3, firstM: 60 },
  high: { gapM: 100, gapS: 12, perCrossing: 3, firstM: 60 },
  xhigh: { gapM: 90, gapS: 11, perCrossing: 4, firstM: 55 },
};

/**
 * The sea's stage manager: one moment at a time (dolphins, a surprise), each only after enough open water and time since
 * the last, never in the quiet near a port, at most a few per crossing. Systems ask `may`, then `begin` and `end`. Pure.
 */
export class Pacer {
  /** Metres sailed and seconds afloat this crossing. */
  sailed = 0;
  time = 0;
  /** Moments run this crossing, and the one running now. */
  count = 0;
  running: string | null = null;
  /** The sky is kept for a rare moment that is due: nothing else may start. */
  held = false;
  private lastM = 0;
  private lastS = -Infinity;
  private afloat = false;

  constructor(readonly pace: Pace) {}

  /** Advances one frame: `moved` metres this step; landing ends the crossing. */
  step(dt: number, moved: number, afloat: boolean): void {
    if (afloat && !this.afloat) {
      this.sailed = 0;
      this.time = 0;
      this.count = 0;
      this.lastM = this.pace.firstM - this.pace.gapM;
      this.lastS = -Infinity;
    }
    this.afloat = afloat;
    if (!afloat) {
      this.running = null;
      return;
    }
    this.sailed += moved;
    this.time += dt;
  }

  /** Whether a new moment may start now. */
  may(quiet: boolean): boolean {
    return this.afloat && !this.held && !quiet && this.running === null && this.count < this.pace.perCrossing && this.sailed - this.lastM >= this.pace.gapM && this.time - this.lastS >= this.pace.gapS;
  }

  begin(name: string): void {
    this.running = name;
    this.count++;
  }

  /** The running moment `name` is over: the gap counts from here. */
  end(name: string): void {
    if (this.running !== name) return;
    this.running = null;
    this.lastM = this.sailed;
    this.lastS = this.time;
  }
}
