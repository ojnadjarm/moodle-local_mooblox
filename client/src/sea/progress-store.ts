/** Preference holding one course's sea progress (the course id follows). */
export const SEA_PREFERENCE = 'local_mooblox_sea_';

/**
 * The sea's memory and logbook kept in one Moodle user preference per course: a Storage-shaped map of key to JSON that
 * starts from the stored value and saves the whole map `delayMs` after the last change.
 */
export class ProgressStore implements Pick<Storage, 'getItem' | 'setItem'> {
  private readonly data: Record<string, unknown> = {};
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    stored: string,
    private readonly save: (value: string) => Promise<void>,
    private readonly delayMs = 800,
  ) {
    try {
      const raw: unknown = JSON.parse(stored || '{}');
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) Object.assign(this.data, raw);
    } catch {
      // Unreadable progress: a fresh sea.
    }
  }

  getItem(key: string): string | null {
    return key in this.data ? JSON.stringify(this.data[key]) : null;
  }

  setItem(key: string, value: string): void {
    this.data[key] = JSON.parse(value);
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), this.delayMs);
  }

  /** Saves now if a change is waiting. */
  flush(): void {
    if (this.timer === null) return;
    clearTimeout(this.timer);
    this.timer = null;
    this.save(JSON.stringify(this.data)).catch((e: unknown) => console.warn('mooblox: saving the sea progress failed', e));
  }
}
