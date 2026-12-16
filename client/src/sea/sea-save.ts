/** What the sea remembers per course: woken islands, lit lighthouses, hauled treasures (section ids), taken finds (ids) and the HUD counts. */
export interface SeaMemory {
  awake: number[];
  lit: number[];
  hauled: number[];
  taken: number[];
  counts: Record<string, number>;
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

  private write(): void {
    try {
      this.store?.setItem(this.key, JSON.stringify(this.data));
    } catch {
      // Blocked storage: remembered for this visit only.
    }
  }
}
