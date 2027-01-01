import type { RareMemory } from './rare/rare';
import { dueShow, toldShow, type Due, type Part, type Shown } from './finish/memory';

/** What the sea remembers per course: woken islands, lit guardians, hauled treasures (section ids), taken finds (ids) and the HUD counts. */
export interface SeaMemory {
  awake: number[];
  lit: number[];
  hauled: number[];
  taken: number[];
  counts: Record<string, number>;
  /** Finished sections the Timekeeper's bell has rung for; none noted yet in a memory from before the bell. */
  rung?: number[];
  /** The finish shows played; none noted yet in a memory from before them. */
  shown?: Shown;
  /** The rare moments met here, and how long until the next may come. */
  rare?: RareMemory;
}

type SeaList = 'awake' | 'lit' | 'hauled' | 'taken';
const LISTS: readonly SeaList[] = ['awake', 'lit', 'hauled', 'taken'];

/** Per-course sea memory in localStorage (a session-only copy when storage is blocked). */
export class SeaSave {
  readonly data: SeaMemory;
  private readonly key: string;

  constructor(
    courseId: number,
    private readonly store: Pick<Storage, 'getItem' | 'setItem'> | null,
    fresh = false,
  ) {
    this.key = `mooblox-sea-${courseId}`;
    this.data = { awake: [], lit: [], hauled: [], taken: [], counts: {} };
    if (fresh) return;
    try {
      const raw = JSON.parse(store?.getItem(this.key) ?? '{}') as Partial<SeaMemory>;
      for (const k of LISTS) if (Array.isArray(raw[k])) this.data[k] = raw[k]!.filter((n) => typeof n === 'number');
      if (Array.isArray(raw.rung)) this.data.rung = raw.rung.filter((n) => typeof n === 'number');
      if (Array.isArray(raw.shown?.done) && Array.isArray(raw.shown.open)) this.data.shown = { done: raw.shown.done, open: raw.shown.open };
      if (raw.rare && typeof raw.rare.wait === 'number' && typeof raw.rare.visit === 'number' && raw.rare.seen && typeof raw.rare.seen === 'object') this.data.rare = raw.rare;
      if (raw.counts && typeof raw.counts === 'object') for (const [id, n] of Object.entries(raw.counts)) if (typeof n === 'number') this.data.counts[id] = n;
    } catch {
      // Unreadable memory: start fresh.
    }
  }

  has(list: SeaList, id: number): boolean {
    return this.data[list].includes(id);
  }

  add(list: SeaList, id: number): void {
    if (this.has(list, id)) return;
    this.data[list].push(id);
    this.write();
  }

  /** Adds one to HUD count `id` and returns the new count. */
  count(id: string): number {
    this.data.counts[id] = (this.data.counts[id] ?? 0) + 1;
    this.write();
    return this.data.counts[id];
  }

  /** Notes the finished sections; whether the bell is due for one of them. What was finished before the first note stays quiet. */
  ring(finished: readonly number[]): boolean {
    const before = this.data.rung;
    const fresh = finished.filter((id) => !before?.includes(id));
    if (before && !fresh.length) return false;
    this.data.rung = [...(before ?? []), ...fresh];
    this.write();
    return !!before && fresh.length > 0;
  }

  /** The finish show due for these sections, kept until `told`; with none due they are noted at once. */
  show(now: readonly Part[]): Due | null {
    const due = dueShow(this.data.shown, now);
    if (!due) this.told(now);
    return due;
  }

  /** The show for these sections has begun. */
  told(now: readonly Part[]): void {
    const shown = toldShow(this.data.shown, now);
    if (JSON.stringify(shown) === JSON.stringify(this.data.shown)) return;
    this.data.shown = shown;
    this.write();
  }

  /** Keeps what is known of the rare moments. */
  keepRare(rare: RareMemory): void {
    this.data.rare = rare;
    this.write();
  }

  private write(): void {
    try {
      this.store?.setItem(this.key, JSON.stringify(this.data));
    } catch {
      // Blocked storage: remembered for this visit only.
    }
  }
}
