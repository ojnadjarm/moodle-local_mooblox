import type { LandPacer } from '../../world/land-pacer';
import type { Pacer } from '../pacer';

/**
 * How rare a rare moment is, in visits: before the first may come, from one to the next, and how many more before the very same one
 * comes again, and at the most before one met more often than the others does; and the seconds the child has been free and the world quiet before one starts, and a menu may stay open in one.
 */
export const RARE = { first: 2, gap: [3, 4], again: 4, often: 3, quiet: 3, menu: 5 } as const;

/** What a course's sea remembers of its rare moments. */
export interface RareMemory {
  /** Visits to go until one may come; below zero it is overdue. */
  wait: number;
  /** The visit counted last. */
  visit: number;
  /** The one met last. */
  last?: string;
  /** How often each was met. */
  seen: Record<string, number>;
  /** Islands that were finished when the Reader last came. */
  read?: number;
}

/** One rare moment: what sets it off, and how it goes. */
export interface RareMoment {
  readonly id: string;
  /** Whether its own cause is there now. */
  cause(): boolean;
  /** Whether the sky is right for it, the place not yet: smaller moments wait. */
  soon?(): boolean;
  begin(): void;
  /** One frame of it; `leave`: the child is off to something else, it comes to a soft end. False once it is over and the world is as before. */
  step(dt: number, leave: boolean): boolean;
  /** The child has seen it: a visit has one. */
  readonly met: boolean;
  /** The place is left in the middle: everything is put back at once. */
  drop(): void;
}

/** The child and the world around as a moment asks after them. */
export interface RareNow {
  /** A menu, a page or an activity is open. */
  readonly busy: boolean;
  /** Beside a port. */
  readonly port: boolean;
  /** Something else has the stage: a finish show, a keeper's hop, a trip on its own, an animal's game, a sea moment. */
  readonly taken: boolean;
}

/** Counts `visit` in, once; a first look at the sea waits `RARE.first` visits. */
export function countVisit(m: RareMemory | undefined, visit: number): RareMemory {
  if (!m) return { wait: RARE.first - 1, visit, seen: {} };
  return m.visit === visit ? m : { ...m, visit, wait: m.wait - 1 };
}

/** Whether the time for moment `id` has come; one met more often than the least met of `all` leaves the others the first visits. */
export function mayCome(m: RareMemory, id: string, all: readonly string[] = [id]): boolean {
  const met = (i: string): number => m.seen[i] ?? 0;
  return m.wait <= -Math.max(id === m.last ? RARE.again : 0, Math.min(RARE.often, met(id) - Math.min(...all.map(met))));
}

/** The memory once `id` was met. */
export function metOnce(m: RareMemory, id: string, rand: () => number): RareMemory {
  const [a, b] = RARE.gap;
  return { ...m, last: id, seen: { ...m.seen, [id]: (m.seen[id] ?? 0) + 1 }, wait: a + Math.floor(rand() * (b - a + 1)) };
}

/**
 * The rare moments' stage manager: at most one a visit, whichever it is, many visits apart, each from its own cause and the one met
 * least first. While one runs both pacers are held, so nothing else starts on land or at sea. Pure.
 */
export class RareMoments {
  running: RareMoment | null = null;
  private quiet = 0;
  private menu = 0;
  private told = false;
  private gone = false;

  constructor(
    private readonly moments: readonly RareMoment[],
    private readonly memory: { get(): RareMemory; set(m: RareMemory): void },
    /** Whether this visit had its moment, in any course. */
    private readonly visit: { had(): boolean; take(): void },
    private readonly land: LandPacer,
    private readonly sea: Pacer,
    private readonly rand: () => number = Math.random,
  ) {}

  step(dt: number, now: RareNow): void {
    const one = this.running;
    this.sea.held = one !== null || (!this.visit.had() && this.moments.some((m) => m.soon?.() && mayCome(this.memory.get(), m.id, this.ids)));
    if (!one) {
      this.quiet = now.busy || now.taken || this.land.running || this.sea.running ? 0 : this.quiet + dt;
      if (this.quiet >= RARE.quiet && !now.port && !this.visit.had()) this.look();
      // It looks once a second.
      if (this.quiet >= RARE.quiet) this.quiet -= 1;
      return;
    }
    // Landing lets go of the sea's pacer.
    this.sea.running = one.id;
    this.menu = now.busy ? this.menu + dt : 0;
    const on = one.step(dt, now.port || now.taken || this.menu > RARE.menu || this.gone);
    this.gone = false;
    if (one.met && !this.told) {
      this.told = true;
      this.visit.take();
      this.memory.set(metOnce(this.memory.get(), one.id, this.rand));
    }
    if (!on) this.end();
  }

  /** Starts moment `id` now, whatever the time (probes). */
  force(id: string): void {
    const one = this.moments.find((m) => m.id === id);
    if (one && !this.running) this.begin(one);
  }

  /** The child comes back after `seconds` in an activity or another tab, in which the world stood still: what ran comes to its end. */
  back(seconds: number): void {
    this.gone = this.running !== null && seconds > RARE.menu;
  }

  /** The place is left. */
  drop(): void {
    this.running?.drop();
    this.running = null;
  }

  private get ids(): string[] {
    return this.moments.map((m) => m.id);
  }

  private look(): void {
    const memory = this.memory.get();
    const met = (m: RareMoment): number => memory.seen[m.id] ?? 0;
    const one = this.moments.filter((m) => mayCome(memory, m.id, this.ids)).sort((a, b) => met(a) - met(b)).find((m) => m.cause());
    if (one) this.begin(one);
  }

  private begin(one: RareMoment): void {
    this.running = one;
    this.told = false;
    this.menu = 0;
    this.land.begin(one.id);
    this.sea.begin(one.id);
    one.begin();
  }

  private end(): void {
    const { id } = this.running!;
    this.running = null;
    this.quiet = 0;
    this.land.end(id);
    this.sea.end(id);
  }
}
