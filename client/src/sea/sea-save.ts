/** What the sea remembers per course on this device: woken islands, lit lighthouses and hauled treasures (section ids). */
export interface SeaMemory {
  awake: number[];
  lit: number[];
  hauled: number[];
}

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
    this.data = { awake: [], lit: [], hauled: [] };
    if (fresh) return;
    try {
      const raw = JSON.parse(store?.getItem(this.key) ?? '{}') as Partial<SeaMemory>;
      for (const k of ['awake', 'lit', 'hauled'] as const) if (Array.isArray(raw[k])) this.data[k] = raw[k]!.filter((n) => typeof n === 'number');
    } catch {
      // Unreadable memory: start fresh.
    }
  }

  has(list: keyof SeaMemory, id: number): boolean {
    return this.data[list].includes(id);
  }

  add(list: keyof SeaMemory, id: number): void {
    if (this.has(list, id)) return;
    this.data[list].push(id);
    try {
      this.store?.setItem(this.key, JSON.stringify(this.data));
    } catch {
      // Blocked storage: remembered for this visit only.
    }
  }
}
