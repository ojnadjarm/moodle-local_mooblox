import { TIERS, type QualityTier } from './quality';

/** What the page gives up to stay smooth: the share of its pixels a side it keeps, and the least time (ms) between two frames. */
export interface Ease {
  readonly sharp: number;
  readonly gap: number;
}

/** Even pace: every second frame of a 60 Hz screen, the third of 90, the fourth of 120. */
const EVEN = 26;
/** Sharp, softer, softest; softest at an even 30, and sharp at an even 30 where a softer picture did not help. */
export const EASE: readonly Ease[] = [
  { sharp: 1, gap: 0 },
  { sharp: 0.84, gap: 0 },
  { sharp: 0.7, gap: 0 },
  { sharp: 0.7, gap: EVEN },
  { sharp: 1, gap: EVEN },
];
const SOFTEST = 2;
const LAST = 3;
const PACED = 4;
/** The step tried again from each one. */
const BETTER = [0, 0, 1, 2, 0] as const;

/**
 * Frames are judged in looks of this length (ms); a look is slow when more than `share` of them came late (ms, free and at the even pace).
 * The even pace halves the frames, so the softest step keeps the free one up to `shareEven`: some 45 a second.
 */
const LOOK = { ms: 1500, share: 0.12, shareEven: 0.35, late: 22, lateEven: 45 } as const;
/** Slow looks (less the smooth ones between) before the first step, and before each further one. */
const SLOW = { first: 3, next: 2 } as const;
/** A gap this long (ms) is a tab in the background, not a slow frame. */
const AWAY = 500;
/** Nothing is judged this long (ms) after a place opens, and after a step. */
const SETTLE = { place: 3000, step: 500 } as const;
/** The softer picture helped when frames come in less than this share of the time before. */
const HELPED = 0.9;
/** Smooth time (ms) before a better picture is tried again; each failed try makes it `grow` times longer, up to `most`. */
const RETRY = { first: 60_000, grow: 4, most: 3_600_000, trial: 20_000 } as const;
const WEEK = 7 * 86_400_000;
const KEY = 'mooblox-smooth';

interface Saved {
  readonly level: number;
  readonly wait: number;
  readonly tier?: QualityTier;
  readonly until?: number;
}

/**
 * Keeps the game smooth on a device that turns out slower than it looked: late frames over several seconds make the picture a
 * little softer, in two steps, then even out the pace. A better picture is tried again after a long smooth time, ever more rarely.
 * Where even the last step was needed, the next place opens one quality level lower. Remembered between visits.
 */
export class Steady {
  private level = 0;
  private wait: number = RETRY.first;
  private tier: QualityTier | null = null;
  private until = 0;
  private rest: number = SETTLE.place;
  private n = 0;
  private late = 0;
  private sum = 0;
  private slow = 0;
  private smooth = 0;
  /** Mean frame time (ms) before the first step. */
  private before = Infinity;
  /** The step a better picture is being tried from. */
  private from: number | null = null;

  /** `store` null: nothing is remembered; `pinned`: the page asked for one level and keeps it. */
  constructor(
    private readonly store: Pick<Storage, 'getItem' | 'setItem'> | null,
    private readonly pinned = false,
    private readonly now: () => number = Date.now,
  ) {
    if (pinned) return;
    const s = this.read();
    if (!s) return;
    if (EASE[s.level] && s.level !== PACED) this.level = s.level;
    if (s.wait >= RETRY.first && s.wait <= RETRY.most) this.wait = s.wait;
    if (s.tier && TIERS.includes(s.tier) && (s.until ?? 0) > this.now()) [this.tier, this.until] = [s.tier, s.until!];
  }

  get ease(): Ease {
    return EASE[this.level]!;
  }

  /** The level a place opens at on a device `picked` for: one lower than the last where that was still too slow. */
  open(picked: QualityTier): QualityTier {
    if (this.pinned) return picked;
    const at = TIERS.indexOf(this.tier && TIERS.indexOf(this.tier) < TIERS.indexOf(picked) ? this.tier : picked);
    const to = this.level === LAST && at > 0 ? at - 1 : at;
    if (to < at) {
      [this.tier, this.until] = [TIERS[to]!, this.now() + WEEK];
      this.go(0);
    }
    this.look(SETTLE.place);
    return TIERS[to]!;
  }

  /** One frame, `ms` after the last (0: none before it); `calm` false while the world is still being built. True when `ease` changed. */
  frame(ms: number, calm: boolean): boolean {
    if (this.pinned || ms <= 0) return false;
    if (ms > AWAY) {
      this.look(SETTLE.step);
      return false;
    }
    if (this.rest > 0) {
      this.rest -= ms;
      return false;
    }
    if (!calm) return false;
    this.n++;
    this.sum += ms;
    if (ms > (this.ease.gap ? LOOK.lateEven : LOOK.late)) this.late++;
    if (this.sum < LOOK.ms) return false;
    const { n, sum } = this;
    const slow = this.late > n * (this.level === SOFTEST ? LOOK.shareEven : LOOK.share);
    this.look(0);
    return slow ? this.worse(sum / n) : this.better(sum);
  }

  private worse(mean: number): boolean {
    this.smooth = 0;
    if (++this.slow < (this.level || this.from !== null ? SLOW.next : SLOW.first)) return false;
    if (this.from !== null) {
      this.wait = Math.min(RETRY.most, this.wait * RETRY.grow);
      return this.go(this.from);
    }
    if (this.level === LAST) return false;
    if (this.level === 0) this.before = mean;
    return this.go(this.level === SOFTEST && mean > this.before * HELPED ? PACED : this.level === PACED ? LAST : this.level + 1);
  }

  private better(ms: number): boolean {
    this.slow = Math.max(0, this.slow - 1);
    this.smooth += ms;
    if (this.from !== null && this.smooth >= RETRY.trial) {
      this.from = null;
      this.save();
    }
    if (this.level === 0 || this.smooth < this.wait) return false;
    const from = this.level;
    this.go(BETTER[from]!);
    this.from = from;
    return true;
  }

  private go(level: number): boolean {
    this.level = level;
    this.from = null;
    this.slow = this.smooth = 0;
    this.look(SETTLE.step);
    this.save();
    return true;
  }

  /** Starts a new look after `rest` ms. */
  private look(rest: number): void {
    this.n = this.late = this.sum = 0;
    this.rest = Math.max(this.rest, rest);
  }

  private read(): Saved | null {
    try {
      return JSON.parse(this.store?.getItem(KEY) ?? 'null') as Saved | null;
    } catch {
      return null;
    }
  }

  private save(): void {
    const s: Saved = { level: this.level === PACED ? 0 : this.level, wait: this.wait, ...(this.tier ? { tier: this.tier, until: this.until } : {}) };
    try {
      this.store?.setItem(KEY, JSON.stringify(s));
    } catch {
      // A full or blocked store: this visit still adapts.
    }
  }
}
