import { FISH } from './creatures';

/** Fishing as a small game: cast, wait for a bite, strike in time, then reel while easing off when the fish tugs. */
export type FishingPhase = 'idle' | 'cast' | 'wait' | 'bite' | 'reel' | 'caught' | 'lost';

/** What can bite: the four species, a rare golden one and, now and then, an old boot. */
export const CATCHES = [
  ...FISH.map((f) => ({ id: f.id as string, name: f.name as string, weight: 10 })),
  { id: 'golden', name: 'Golden Guppy', weight: 1.2 },
  { id: 'boot', name: 'Old Boot', weight: 2 },
] as const;

/** Timings (s) and rates (per s). */
export const ROD = { cast: 0.7, waitMin: 1.4, waitMax: 3.6, bite: 1.3, reel: 0.32, slack: 0.06, tugMin: 1.1, tugMax: 2.4, tug: 0.8, strain: 1.6, ease: 1.2, shown: 2.4 } as const;

export class Fishing {
  phase: FishingPhase = 'idle';
  /** Seconds in the current phase. */
  t = 0;
  /** Reel progress 0..1 and line strain 0..1 (1 snaps the line, the fish swims off). */
  progress = 0;
  strain = 0;
  /** True while the fish is tugging: holding then strains the line. */
  tugging = false;
  catch: { id: string; name: string; size: number } | null = null;
  private wait = 0;
  private nextTug = 0;

  constructor(private readonly rand: () => number) {}

  cast(): void {
    if (this.phase !== 'idle' && this.phase !== 'caught' && this.phase !== 'lost') return;
    this.go('cast');
    this.progress = this.strain = 0;
    this.catch = null;
  }

  /** Pressing the button: strike on a bite (holding is read by `step`). */
  press(): void {
    if (this.phase === 'bite') {
      this.go('reel');
      this.nextTug = this.span(ROD.tugMin, ROD.tugMax);
    } else if (this.phase === 'wait') this.go('idle');
  }

  stop(): void {
    this.go('idle');
  }

  /** Advances by dt with the reel button `hold`; returns the phase. */
  step(dt: number, hold: boolean): FishingPhase {
    this.t += dt;
    switch (this.phase) {
      case 'cast':
        if (this.t >= ROD.cast) {
          this.go('wait');
          this.wait = this.span(ROD.waitMin, ROD.waitMax);
        }
        break;
      case 'wait':
        if (this.t >= this.wait) this.go('bite');
        break;
      case 'bite':
        if (this.t >= ROD.bite) this.go('lost');
        break;
      case 'reel': {
        this.nextTug -= dt;
        if (this.nextTug <= 0) {
          this.tugging = !this.tugging;
          this.nextTug = this.tugging ? ROD.tug : this.span(ROD.tugMin, ROD.tugMax);
        }
        if (hold && !this.tugging) this.progress += ROD.reel * dt;
        else if (!hold) this.progress = Math.max(0, this.progress - ROD.slack * dt);
        this.strain = Math.max(0, this.strain + (hold && this.tugging ? ROD.strain : -ROD.ease) * dt);
        if (this.strain >= 1) this.go('lost');
        else if (this.progress >= 1) {
          this.catch = this.pick();
          this.go('caught');
        }
        break;
      }
      case 'caught':
      case 'lost':
        if (this.t >= ROD.shown) this.go('idle');
        break;
    }
    return this.phase;
  }

  private go(p: FishingPhase): void {
    this.phase = p;
    this.t = 0;
    this.tugging = false;
    if (p !== 'reel') this.strain = 0;
  }

  private span(a: number, b: number): number {
    return a + this.rand() * (b - a);
  }

  private pick(): { id: string; name: string; size: number } {
    const total = CATCHES.reduce((s, c) => s + c.weight, 0);
    let r = this.rand() * total;
    for (const c of CATCHES) {
      r -= c.weight;
      if (r <= 0) return { id: c.id, name: c.name, size: Math.round((0.2 + this.rand() * 0.9) * 100) / 100 };
    }
    return { id: CATCHES[0]!.id, name: CATCHES[0]!.name, size: 0.4 };
  }
}
