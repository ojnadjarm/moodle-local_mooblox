import { FISH } from './creatures';

/** One line in a voyage: what happened and how many times in a row. */
export interface LogEntry {
  readonly kind: 'spot' | 'catch' | 'find' | 'arrive' | 'light' | 'wake';
  readonly name: string;
  n: number;
  /** A catch's size in metres (the biggest of the run). */
  size?: number;
}

/** One trip from a port: where from, where it ended (null while at sea) and what was logged on the way. */
export interface Voyage {
  readonly n: number;
  readonly from: string;
  to: string | null;
  readonly entries: LogEntry[];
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
  ...['Message in a bottle', 'Treasure chest', 'Gem'].map((name) => ({ name, group: 'Finds' as const })),
];

/** Voyages kept, and lines per voyage. */
const KEEP = { voyages: 20, entries: 24 } as const;

interface LogData {
  voyages: Voyage[];
  seen: Record<string, number>;
  best: { name: string; size: number } | null;
}

/**
 * The kid's logbook for one course, kept on this device: a voyage per trip with what was spotted, caught and found on the
 * way (a sighting once per voyage, a run of catches or finds one line with a count), how often each sticker was met, and the biggest catch.
 */
export class Logbook {
  private readonly data: LogData = { voyages: [], seen: {}, best: null };
  private readonly key: string;

  constructor(
    courseId: number,
    private readonly store: Pick<Storage, 'getItem' | 'setItem'> | null,
    fresh = false,
  ) {
    this.key = `mooblox-sea-log-${courseId}`;
    if (fresh) return;
    try {
      const raw = JSON.parse(store?.getItem(this.key) ?? '{}') as Partial<LogData>;
      if (Array.isArray(raw.voyages)) this.data.voyages = raw.voyages.filter((v) => v && typeof v.from === 'string' && Array.isArray(v.entries)).slice(-KEEP.voyages);
      if (raw.seen && typeof raw.seen === 'object') this.data.seen = raw.seen;
      if (raw.best && typeof raw.best.size === 'number') this.data.best = raw.best;
    } catch {
      // Unreadable log: a new book.
    }
  }

  get voyages(): readonly Voyage[] {
    return this.data.voyages;
  }

  get best(): { readonly name: string; readonly size: number } | null {
    return this.data.best;
  }

  /** How many times `name` was met. */
  seen(name: string): number {
    return this.data.seen[name] ?? 0;
  }

  /** Stickers met at least once. */
  get collected(): number {
    return STICKERS.filter((s) => this.seen(s.name) > 0).length;
  }

  /** Starts a voyage from the port of `from`. */
  setSail(from: string): void {
    const last = this.data.voyages[this.data.voyages.length - 1];
    this.data.voyages.push({ n: (last?.n ?? 0) + 1, from, to: null, entries: [] });
    if (this.data.voyages.length > KEEP.voyages) this.data.voyages.shift();
    this.save();
  }

  /** Ends the voyage at sea in the port of `to`. */
  arrive(to: string): void {
    const v = this.data.voyages[this.data.voyages.length - 1];
    if (!v || v.to !== null) return;
    v.to = to;
    this.save();
  }

  /** Logs a line on the current voyage (or ashore, the last one); true when it is a sticker met for the first time. */
  note(kind: LogEntry['kind'], name: string, size?: number): boolean {
    let v = this.data.voyages[this.data.voyages.length - 1];
    if (!v) {
      this.setSail('Home');
      v = this.data.voyages[this.data.voyages.length - 1]!;
    }
    // A sighting is written once per voyage and counted once ever: the book collects, it does not tally.
    if (kind === 'spot' && v.entries.some((e) => e.kind === 'spot' && e.name === name)) return false;
    const last = v.entries[v.entries.length - 1];
    if (last && last.kind === kind && last.name === name) {
      last.n++;
      if (size !== undefined) last.size = Math.max(last.size ?? 0, size);
    } else if (v.entries.length < KEEP.entries) v.entries.push(size === undefined ? { kind, name, n: 1 } : { kind, name, n: 1, size });
    const first = STICKERS.some((s) => s.name === name) && !this.data.seen[name];
    if (kind === 'spot') this.data.seen[name] = Math.max(1, this.data.seen[name] ?? 0);
    else if (kind !== 'arrive' && kind !== 'light' && kind !== 'wake') this.data.seen[name] = (this.data.seen[name] ?? 0) + 1;
    if (kind === 'catch' && size !== undefined && size > 0 && (!this.data.best || size > this.data.best.size)) this.data.best = { name, size };
    this.save();
    return first;
  }

  private save(): void {
    try {
      this.store?.setItem(this.key, JSON.stringify(this.data));
    } catch {
      // Blocked storage: kept for this visit only.
    }
  }
}
