import { seededRandom } from '../world/random';
import type { SeaContext, SeaSystem } from './sea-life';

/** Seconds afloat, and the boat speed, before a surprise may start. */
const AFTER = 6;
const MOVING = 3;

/** One sea event the director can run: it starts near the boat, plays out and says when it is over. */
export interface Surprise {
  readonly name: string;
  readonly weight: number;
  /** Whether it fits here and now (open water, enough speed). */
  canStart(ctx: SeaContext): boolean;
  start(ctx: SeaContext): void;
  /** Plays one step; false once it is over. */
  update(ctx: SeaContext, dt: number): boolean;
  dispose(): void;
}

/** The surprise for one crossing among those that fit: weighted, seeded, never the last one again; null when none fits. */
export function pickSurprise(fit: readonly { readonly name: string; readonly weight: number }[], seed: number, last: string | null): string | null {
  const pool = fit.length > 1 ? fit.filter((s) => s.name !== last) : fit;
  const total = pool.reduce((t, s) => t + s.weight, 0);
  if (total <= 0) return null;
  let r = seededRandom(seed)() * total;
  for (const s of pool) if ((r -= s.weight) < 0) return s.name;
  return pool[pool.length - 1]!.name;
}

/**
 * The director: one surprise per crossing, out on open water and never in the quiet before a dock (the hidden load has the
 * stage). The first crossing of a visit opens with `first`; after that the pick is seeded by course, day and crossing.
 */
export class Surprises implements SeaSystem {
  private afloat = 0;
  private crossing = 0;
  private started = false;
  private running: Surprise | null = null;
  private last: string | null = null;
  private forced: string | null = null;

  constructor(
    private readonly list: readonly Surprise[],
    private readonly seed: number,
    private first: string | null,
  ) {}

  /** Runs `name` next, as soon as it fits (dev and probes). */
  force(name: string): void {
    this.forced = name;
    this.started = false;
  }

  update(ctx: SeaContext, dt: number): void {
    if (this.running && !this.running.update(ctx, dt)) this.running = null;
    if (!ctx.afloat) {
      if (this.afloat > 0) this.crossing++;
      this.afloat = 0;
      this.started = false;
      return;
    }
    this.afloat += dt;
    if (this.started || this.running || ctx.quiet || ctx.boat.speed < MOVING || (this.afloat < AFTER && !this.forced)) return;
    const fit = this.list.filter((s) => s.canStart(ctx));
    const want = this.forced ?? this.first;
    const name = want && fit.some((s) => s.name === want) ? want : pickSurprise(fit, this.seed + this.crossing * 7919, this.last);
    const s = fit.find((x) => x.name === name);
    if (!s) return;
    this.first = null;
    this.forced = null;
    this.started = true;
    this.last = s.name;
    this.running = s;
    s.start(ctx);
  }

  dispose(): void {
    for (const s of this.list) s.dispose();
  }
}
