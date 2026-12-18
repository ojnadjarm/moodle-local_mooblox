import type { WorldData } from '../domain/types';
import type { HubRow } from '../hub/courses';

/** An island (section) or a voyage (course) as the student sees it now: open or locked. */
export interface Lockable {
  readonly id: number;
  readonly name: string;
  readonly locked: boolean;
}

/** Preference prefix of the ids last seen locked: `0` for the World's courses, a course id for its sections. */
export const SEEN_PREFERENCE = 'local_mooblox_locked_';

/** What opened since `seen` (the ids locked when last seen; null: never looked, nothing fires) and what is locked now. */
export function diffUnlocks(seen: readonly number[] | null, now: readonly Lockable[]): { opened: Lockable[]; locked: number[] } {
  return { opened: seen ? now.filter((x) => !x.locked && seen.includes(x.id)) : [], locked: now.filter((x) => x.locked).map((x) => x.id) };
}

/** The stored ids, or null when never stored or not a list of ids. */
export function decodeSeen(value: string | null): number[] | null {
  if (!value) return null;
  try {
    const v: unknown = JSON.parse(value);
    return Array.isArray(v) && v.every((x) => Number.isInteger(x)) ? (v as number[]) : null;
  } catch {
    return null;
  }
}

/** Watches one scope's locks: each check fires what opened since the last one (or the last visit) once, and keeps what is locked. */
export class UnlockWatch {
  private seen: Promise<number[] | null> | null = null;
  private chain: Promise<void> = Promise.resolve();

  constructor(
    private readonly d: {
      load(): Promise<string | null>;
      save(value: string): Promise<void>;
      fire(opened: Lockable[]): void;
    },
  ) {}

  /** Compares `now` with what was seen; checks run one after another. */
  check(now: readonly Lockable[]): Promise<void> {
    return (this.chain = this.chain.then(() => this.run(now)).catch(() => undefined));
  }

  private async run(now: readonly Lockable[]): Promise<void> {
    const seen = await (this.seen ??= this.d.load().then(decodeSeen, () => null));
    const { opened, locked } = diffUnlocks(seen, now);
    if (opened.length) this.d.fire(opened);
    const value = JSON.stringify(locked);
    this.seen = Promise.resolve(locked);
    if (seen === null || JSON.stringify(seen) !== value) await this.d.save(value);
  }
}

/** Notices shown one at a time in arrival order; a repeat of one shown or waiting is dropped. */
export class UnlockQueue<T extends { readonly key: string }> {
  private readonly items: T[] = [];

  get current(): T | null {
    return this.items[0] ?? null;
  }

  get waiting(): number {
    return Math.max(0, this.items.length - 1);
  }

  /** Queues `item`; returns whether it is the one to show now. */
  add(item: T): boolean {
    if (this.items.some((x) => x.key === item.key)) return false;
    this.items.push(item);
    return this.items.length === 1;
  }

  /** The current one is over: the next comes up. */
  done(): T | null {
    this.items.shift();
    return this.current;
  }
}

/** A course's sections as islands to unlock: open when Moodle lets the student in. */
export function islandLockables(world: WorldData): Lockable[] {
  return world.sections.map((s) => ({ id: s.id, name: s.name, locked: !s.available }));
}

/** The student's courses as voyages to unlock: locked by a course path. */
export function courseLockables(courses: readonly Pick<HubRow, 'id' | 'fullname' | 'state'>[]): Lockable[] {
  return courses.map((c) => ({ id: c.id, name: c.fullname, locked: c.state === 'locked' }));
}

/** The watch over one scope (0: the World's courses, else that course's sections), its seen state a user preference. */
export function unlockWatch(
  gateway: { getPreference(name: string): Promise<string | null>; savePreference(name: string, value: string): Promise<void> },
  scope: number,
  fire: (opened: Lockable[]) => void,
): UnlockWatch {
  const name = `${SEEN_PREFERENCE}${scope}`;
  return new UnlockWatch({ load: () => gateway.getPreference(name), save: (v) => gateway.savePreference(name, v), fire });
}
