/** The voyage's moments, in crossing order: three on the way out to the arch, three once past it. */
export type Beat = 'reveal' | 'beam' | 'skip' | 'tint' | 'card' | 'port';
export const BEATS: readonly Beat[] = ['reveal', 'beam', 'skip', 'tint', 'card', 'port'];
const OUT: ReadonlySet<Beat> = new Set(['reveal', 'beam', 'skip']);
/** Least seconds between two beats, so each reads as its own moment. */
export const BEAT_GAP = 1.2;

/** Where a voyage is: none, sailing out to its arch, or past it in the new place. */
export type Leg = 'idle' | 'out' | 'in';

/**
 * One voyage's beats (plan L11): each at most once, in crossing order (one asked for behind a beat already told is dropped),
 * those of the way out only before the crossing and the others only after, and none while the boat is at an arch or crossing.
 */
export class VoyageBeats {
  private state: Leg = 'idle';
  private dest: string | null = null;
  private readonly told = new Set<Beat>();
  private last = -1;
  private readonly waiting = new Map<Beat, () => void>();
  private since = Infinity;
  /** Every beat told, with its voyage's destination (probes). */
  readonly log: { readonly to: string; readonly beat: Beat }[] = [];
  /** Called as a beat is told (the demo's captions). */
  onBeat: ((beat: Beat, to: string) => void) | null = null;

  get leg(): Leg {
    return this.state;
  }

  /** Where the voyage goes ('hub' or 'course:<id>'), null when none. */
  get to(): string | null {
    return this.dest;
  }

  /** A pick of `to`: a new voyage unless one is already sailing out there; `quiet` (a pick found standing at load) counts its reveal as told. */
  begin(to: string, quiet = false): void {
    if (this.state === 'out' && this.dest === to) return;
    this.reset('out', to);
    if (quiet) this.mark('reveal', false);
  }

  /** The pick was cleared: a voyage still sailing out ends; one already past its arch keeps going. */
  end(): void {
    if (this.state === 'out') this.reset('idle', null);
  }

  /** The boat crossed the arch: what was left of the way out is dropped. */
  cross(): void {
    if (this.state !== 'out') return;
    this.state = 'in';
    for (const b of [...this.waiting.keys()]) if (OUT.has(b)) this.waiting.delete(b);
  }

  /** Whether the voyage arriving now is the one to `to`. */
  arriving(to: string): boolean {
    return this.state === 'in' && this.dest === to;
  }

  /** Whether `beat` was told on this voyage. */
  has(beat: Beat): boolean {
    return this.told.has(beat);
  }

  /** Asks for `beat`, `run` playing it when its turn comes; false when it cannot come on this leg any more. */
  request(beat: Beat, run: () => void): boolean {
    if (!this.open(beat)) return false;
    this.waiting.set(beat, run);
    return true;
  }

  /** One frame: the first beat waiting is told once the boat is `clear` of the arch and the last beat has had its time. */
  step(dt: number, clear: boolean): Beat | null {
    this.since += dt;
    if (!clear || this.since < BEAT_GAP) return null;
    for (const beat of BEATS) {
      const run = this.waiting.get(beat);
      if (!run) continue;
      this.waiting.delete(beat);
      if (!this.open(beat)) continue;
      this.mark(beat);
      this.since = 0;
      run();
      this.onBeat?.(beat, this.dest!);
      return beat;
    }
    return null;
  }

  /** Whether `beat` may still be told on this voyage now. */
  private open(beat: Beat): boolean {
    if (this.state === 'idle' || this.told.has(beat) || BEATS.indexOf(beat) < this.last) return false;
    return OUT.has(beat) === (this.state === 'out');
  }

  private mark(beat: Beat, log = true): void {
    this.told.add(beat);
    this.last = BEATS.indexOf(beat);
    if (log) this.log.push({ to: this.dest!, beat });
  }

  private reset(state: Leg, to: string | null): void {
    this.state = state;
    this.dest = to;
    this.told.clear();
    this.waiting.clear();
    this.last = -1;
    this.since = Infinity;
  }
}
