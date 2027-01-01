import { FISH } from './creatures';

/** One line in the log: the first time a thing was met. */
export interface LogEntry {
  readonly kind: 'spot' | 'catch' | 'find' | 'arrive' | 'light' | 'wake';
  readonly name: string;
  /** A first catch's size in metres. */
  readonly size?: number;
}

/** A sticker in the collection: the things a kid can meet at sea, by their name in the game. */
export interface Sticker {
  readonly name: string;
  readonly group: 'Sea life' | 'Fish' | 'Sights' | 'Finds';
}

export const STICKERS: readonly Sticker[] = [
  ...['Dolphins', 'Sea turtle', 'Whale', 'Flying fish'].map((name) => ({ name, group: 'Sea life' as const })),
  ...[...FISH.map((f) => f.name as string), 'Golden Guppy', 'Old Boot'].map((name) => ({ name, group: 'Fish' as const })),
  ...['Palm Sandbar', 'Old Wreck', 'Rock Arch', 'Rainbow'].map((name) => ({ name, group: 'Sights' as const })),
  ...['Message in a bottle', 'Treasure chest', 'Gem', 'Lost page', 'Fallen star', 'Moon pearl'].map((name) => ({ name, group: 'Finds' as const })),
];

interface LogData {
  entries: LogEntry[];
  seen: Record<string, number>;
  best: { name: string; size: number } | null;
}

const KINDS: readonly string[] = ['spot', 'catch', 'find', 'arrive', 'light', 'wake'] satisfies LogEntry['kind'][];

/** A log saved before T2674: lines grouped per voyage, a run of the same thing one line with a count. */
interface OldVoyage {
  readonly to?: unknown;
  readonly entries?: unknown;
}

/**
 * The kid's logbook for one course, kept on this device: each thing met (spotted, caught, found, docked at, lit, woken) written
 * once ever, the first time; how often each sticker was met, and the biggest catch.
 */
export class Logbook {
  private readonly data: LogData = { entries: [], seen: {}, best: null };
  private readonly key: string;

  constructor(
    courseId: number,
    private readonly store: Pick<Storage, 'getItem' | 'setItem'> | null,
    fresh = false,
  ) {
    this.key = `mooblox-sea-log-${courseId}`;
    if (fresh) return;
    try {
      const raw = JSON.parse(store?.getItem(this.key) ?? '{}') as Partial<LogData> & { voyages?: unknown };
      const lines: unknown[] = Array.isArray(raw.entries) ? raw.entries : [];
      if (Array.isArray(raw.voyages)) {
        for (const v of raw.voyages as OldVoyage[]) {
          if (Array.isArray(v?.entries)) lines.push(...(v.entries as unknown[]));
          if (typeof v?.to === 'string') lines.push({ kind: 'arrive', name: v.to });
        }
      }
      for (const e of lines as Partial<LogEntry>[]) {
        // A port's light was a lighthouse before T3307.
        if (e && KINDS.includes(e.kind as string) && typeof e.name === 'string') this.add(e.kind!, e.kind === 'light' ? e.name.replace(/'s lighthouse$/, "'s guardians") : e.name, e.size);
      }
      if (raw.seen && typeof raw.seen === 'object') this.data.seen = raw.seen;
      for (const e of this.data.entries) if (e.kind === 'spot') this.data.seen[e.name] = 1;
      if (raw.best && typeof raw.best.size === 'number') this.data.best = raw.best;
    } catch {
      // Unreadable log: a new book.
    }
  }

  /** What was met, oldest first, each thing once. */
  get entries(): readonly LogEntry[] {
    return this.data.entries;
  }

  get best(): { readonly name: string; readonly size: number } | null {
    return this.data.best;
  }

  /** How many times `name` was met (a sight counts once). */
  seen(name: string): number {
    return this.data.seen[name] ?? 0;
  }

  /** Stickers met at least once. */
  get collected(): number {
    return STICKERS.filter((s) => this.seen(s.name) > 0).length;
  }

  /** Different things spotted. */
  get spotted(): number {
    return this.data.entries.filter((e) => e.kind === 'spot').length;
  }

  /** Docks in the port of `to`. */
  arrive(to: string): void {
    this.note('arrive', to);
  }

  /** Logs `name` if it was never met before; true when it is a sticker met for the first time. */
  note(kind: LogEntry['kind'], name: string, size?: number): boolean {
    this.add(kind, name, size);
    const first = STICKERS.some((s) => s.name === name) && !this.data.seen[name];
    if (kind === 'spot') this.data.seen[name] = 1;
    else if (kind !== 'arrive' && kind !== 'light' && kind !== 'wake') this.data.seen[name] = (this.data.seen[name] ?? 0) + 1;
    if (kind === 'catch' && size !== undefined && size > 0 && (!this.data.best || size > this.data.best.size)) this.data.best = { name, size };
    this.save();
    return first;
  }

  private add(kind: LogEntry['kind'], name: string, size?: number): void {
    if (this.data.entries.some((e) => e.kind === kind && e.name === name)) return;
    this.data.entries.push(typeof size === 'number' ? { kind, name, size } : { kind, name });
  }

  private save(): void {
    try {
      this.store?.setItem(this.key, JSON.stringify(this.data));
    } catch {
      // Blocked storage: kept for this visit only.
    }
  }
}
