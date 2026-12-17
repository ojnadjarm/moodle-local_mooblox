/** What the Next mark shows this frame: the angle off the bow, the bar end it is pinned to, green dead ahead, here, the metres shown. */
export interface SteadyMark {
  readonly off: number;
  readonly edge: -1 | 0 | 1;
  readonly ahead: boolean;
  readonly here: boolean;
  readonly metres: number;
}

/** What the mark points at; `near` is the here radius (m, 4 on foot). */
export interface SteadyTarget {
  readonly bearing: number;
  readonly name: string;
  readonly metres: number;
  readonly near?: number;
}

/**
 * Bearing easing (1/s) and top turn speed (rad/s); here within `near` m, let go past `near` × `leave`; a pinned end lets go
 * `back` rad inside the bar and swaps ends only `astern` rad past dead astern; green within `aheadIn`, off past `aheadOut` (rad);
 * the metres shown change `slack` of a step past the rounding boundary.
 */
export const STEADY = { rate: 6, turn: 4, near: 4, leave: 1.6, back: 0.12, astern: 0.6, aheadIn: 0.08, aheadOut: 0.16, slack: 0.15 } as const;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const rounded = (m: number): number => (m < 1000 ? Math.max(10, Math.round(m / 10) * 10) : Math.round(m / 100) * 100);

/**
 * Keeps the Next mark calm on the way in: the target's bearing eased and turn-capped (a camera turn still moves the pill at
 * once), hysteresis on the bar ends, the green and the metres, and a here state close by that holds the bearing instead of
 * spinning round the spot. A new target snaps.
 */
export class MarkSteady {
  private name = '';
  private bearing = 0;
  private edge: -1 | 0 | 1 = 0;
  private ahead = false;
  private here = false;
  private metres = 0;

  /** Forgets the target: the next one snaps. */
  reset(): void {
    this.name = '';
  }

  step(dt: number, target: SteadyTarget, heading: number, half: number): SteadyMark {
    const near = target.near ?? STEADY.near;
    const fresh = target.name !== this.name;
    if (fresh) {
      this.name = target.name;
      this.bearing = target.bearing;
      this.here = target.metres < near;
      this.metres = rounded(target.metres);
    }
    this.here = this.here ? target.metres < near * STEADY.leave : target.metres < near;
    if (!this.here && !fresh) {
      const gap = wrap(target.bearing - this.bearing);
      const ease = gap * (1 - Math.exp(-STEADY.rate * dt));
      const cap = STEADY.turn * dt;
      this.bearing = wrap(this.bearing + Math.max(-cap, Math.min(cap, ease)));
    }
    const off = wrap(this.bearing - heading);
    this.edge = fresh ? (Math.abs(off) <= half ? 0 : off > 0 ? -1 : 1) : this.pin(off, half);
    const a = Math.abs(off);
    this.ahead = this.here || (fresh ? a < STEADY.aheadIn : this.ahead ? a < STEADY.aheadOut : a < STEADY.aheadIn);
    const step = target.metres < 1000 ? 10 : 100;
    if (Math.abs(target.metres - this.metres) > step * (0.5 + STEADY.slack)) this.metres = rounded(target.metres);
    return { off, edge: this.edge, ahead: this.ahead, here: this.here, metres: this.metres };
  }

  /** The bar end for `off` rad off the bow, with hysteresis: in from an end `back` inside, ends swapped `astern` past astern. */
  private pin(off: number, half: number): -1 | 0 | 1 {
    if (this.edge === 0) return Math.abs(off) <= half ? 0 : off > 0 ? -1 : 1;
    if (Math.abs(off) < half - STEADY.back) return 0;
    const own = this.edge < 0 ? off : -off;
    return own < 0 && own > -Math.PI + STEADY.astern ? (this.edge < 0 ? 1 : -1) : this.edge;
  }
}
