/** Preference holding the student's one mark (D25). */
export const MARK_PREFERENCE = 'local_mooblox_mark';

/** Where a student can choose to go: the hub, a course, one of its islands (section id), or an activity on that island. */
export type Destination =
  | { readonly kind: 'hub' }
  | { readonly kind: 'course'; readonly course: number }
  | { readonly kind: 'island'; readonly course: number; readonly section: number }
  | { readonly kind: 'activity'; readonly course: number; readonly section: number; readonly activity: number };

/** Where the student is: the hub, or a course's island (section id), on foot or afloat, and the activity pad they stand at. */
export type Where =
  | { readonly place: 'hub' }
  | { readonly place: 'course'; readonly course: number; readonly section: number; readonly walking: boolean; readonly at?: number | null };

/**
 * The next leg to a mark: `gate` the Rainbow Gate to another course or the hub, `port` the own flag on an island's port in
 * this course, `pad` the own flag on an activity of the island underfoot, `arrived` the mark is reached and clears.
 */
export type Leg =
  | { readonly kind: 'gate'; readonly to: number | 'hub' }
  | { readonly kind: 'port'; readonly section: number }
  | { readonly kind: 'pad'; readonly section: number; readonly activity: number }
  | { readonly kind: 'arrived' };

/** The one resolver for flag, chip, chart and gate: the leg from `where` to `dest`; null with no mark. */
export function legFor(dest: Destination | null, where: Where): Leg | null {
  if (!dest) return null;
  if (dest.kind === 'hub') return where.place === 'hub' ? { kind: 'arrived' } : { kind: 'gate', to: 'hub' };
  if (where.place === 'hub' || where.course !== dest.course) return { kind: 'gate', to: dest.course };
  if (dest.kind === 'course') return { kind: 'arrived' };
  if (!where.walking || where.section !== dest.section) return { kind: 'port', section: dest.section };
  if (dest.kind === 'island' || where.at === dest.activity) return { kind: 'arrived' };
  return { kind: 'pad', section: dest.section, activity: dest.activity };
}

/** The mark as its preference value; '' for none. */
export function encodeMark(dest: Destination | null): string {
  return dest ? JSON.stringify(dest) : '';
}

/** The mark from its preference value; null for none or anything unreadable. */
export function decodeMark(value: string | null | undefined): Destination | null {
  let raw: unknown;
  try {
    raw = JSON.parse(value || 'null');
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = (k: string): number | null => (Number.isInteger(r[k]) && (r[k] as number) > 0 ? (r[k] as number) : null);
  const course = id('course');
  const section = id('section');
  const activity = id('activity');
  if (r.kind === 'hub') return { kind: 'hub' };
  if (course === null) return null;
  if (r.kind === 'course') return { kind: 'course', course };
  if (section === null) return null;
  if (r.kind === 'island') return { kind: 'island', course, section };
  if (r.kind === 'activity' && activity !== null) return { kind: 'activity', course, section, activity };
  return null;
}

/** The student's one mark, kept in `local_mooblox_mark`: setting another replaces it (D25), arriving clears it. */
export class MarkStore {
  private current: Destination | null;
  private readonly listeners = new Set<(mark: Destination | null) => void>();

  constructor(
    stored: string | null | undefined,
    private readonly save: (value: string) => Promise<void>,
  ) {
    this.current = decodeMark(stored);
  }

  get mark(): Destination | null {
    return this.current;
  }

  /** Marks `dest`, replacing any earlier mark. */
  set(dest: Destination): void {
    this.replace(dest);
  }

  clear(): void {
    this.replace(null);
  }

  /** The leg to the mark from `where`; arriving clears the mark and still returns `arrived` once. */
  leg(where: Where): Leg | null {
    const leg = legFor(this.current, where);
    if (leg?.kind === 'arrived') this.clear();
    return leg;
  }

  /** Calls `fn` on every change; returns the unsubscribe. */
  onChange(fn: (mark: Destination | null) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private replace(dest: Destination | null): void {
    const value = encodeMark(dest);
    if (value === encodeMark(this.current)) return;
    this.current = decodeMark(value);
    for (const fn of this.listeners) fn(this.current);
    this.save(value).catch((e: unknown) => console.warn('mooblox: saving the mark failed', e));
  }
}
