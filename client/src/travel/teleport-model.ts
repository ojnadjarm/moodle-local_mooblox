import type { PathStop } from './path-voyage';

/** One island of this course as the keeper's menu sees it. */
export interface IslandEntry {
  readonly island: number;
  readonly name: string;
  readonly done: number;
  readonly total: number;
  /** Moodle's reason when the island's section is closed, else null. */
  readonly locked: string | null;
}

/** The guide's next activity as the menu names it. */
export interface NextActivity {
  readonly id: number;
  readonly name: string;
}

/** What the menu is built from: the islands, where the kid is, the kid's mark, the guide's next island and activity and whether there is a guide. */
export interface MenuInput {
  readonly islands: readonly IslandEntry[];
  readonly here: number;
  readonly mark: number | null;
  readonly next: number | null;
  readonly nextActivity?: NextActivity | null;
  /** The course's guide (`get_world.guide`): null = no flow and the "Guide to activities" setting off. */
  readonly guide: unknown;
}

/** A menu row: a hop to `island`, `here` when the kid stands on it, `locked` with Moodle's reason; the Next row names its activity. */
export interface Row extends IslandEntry {
  readonly kind: 'mark' | 'next' | 'island';
  readonly here: boolean;
  readonly activity: NextActivity | null;
}

/** The keeper's menu top down: Your mark (when set), Next activity (only with a guide), then every island of this course. */
export function rows(m: MenuInput): Row[] {
  const row = (kind: Row['kind'], e: IslandEntry, activity: NextActivity | null = null): Row => ({ ...e, kind, here: e.island === m.here, activity });
  const find = (i: number | null): IslandEntry | undefined => (i === null ? undefined : m.islands.find((e) => e.island === i));
  const mark = find(m.mark);
  const next = m.guide && m.nextActivity ? find(m.next) : undefined;
  return [...(mark ? [row('mark', mark)] : []), ...(next ? [row('next', next, m.nextActivity!)] : []), ...m.islands.map((e) => row('island', e))];
}

/** Whether a tap on `r` hops: not where the kid stands and not locked. */
export function hops(r: Row): boolean {
  return !r.here && r.locked === null;
}

/** What a tap on `r` does: hop there; on the Next row, also mark the activity ('show' when it is on this island); null when locked or here. */
export function act(r: Row): 'hop' | 'show' | null {
  if (r.locked !== null) return null;
  if (r.kind === 'next') return r.here ? 'show' : 'hop';
  return r.here ? null : 'hop';
}

/** A row beyond this sea: the hub (course 0) or another course (its central island, section 0). */
export interface AwayRow {
  readonly kind: 'hub' | 'course';
  readonly course: number;
  readonly section: number;
  readonly name: string;
  /** Progress: a course's percent (-1 untracked). */
  readonly percent: number;
  readonly done: number;
  readonly total: number;
  /** Why it cannot be reached now (Moodle's or Path flow's reason), else null. */
  readonly locked: string | null;
  /** The path's Next course from the course the kid is in (plan LP). */
  readonly next?: boolean;
}

/** A course as the keeper lists it (the hub payload's row). */
export interface AwayCourse {
  readonly id: number;
  readonly fullname: string;
  readonly progress: number;
  readonly state: 'open' | 'locked' | 'done';
  readonly reason: string;
}

/**
 * The menu's rows beyond this sea: the hub (unless the kid is there, `here` 0), the path's Next course(s) (grey with Path
 * flow's reason while Moodle keeps the kid out), then every other course in site order.
 */
export function awayRows(courses: readonly AwayCourse[], here: number, hubName: string, next: readonly PathStop[] = []): AwayRow[] {
  const hub: AwayRow[] = here === 0 ? [] : [{ kind: 'hub', course: 0, section: 0, name: hubName, percent: -1, done: 0, total: 0, locked: null }];
  return [
    ...hub,
    ...next.map((n): AwayRow => ({ kind: 'course', course: n.course, section: 0, name: n.name, percent: courses.find((c) => c.id === n.course)?.progress ?? -1, done: 0, total: 0, locked: n.enter ? null : n.reason || 'Locked', next: true })),
    ...courses
      .filter((c) => c.id !== here)
      .map((c): AwayRow => ({ kind: 'course', course: c.id, section: 0, name: c.fullname, percent: c.progress, done: 0, total: 0, locked: c.state === 'locked' ? c.reason || 'Locked' : null })),
  ];
}

/** The keeper menu's tabs: this course's islands first, then the harbour and other courses; a single tab shows no tab bar. */
export function menuTabs(local: readonly Row[], away: readonly AwayRow[]): ('course' | 'away')[] {
  return [...(local.length ? ['course' as const] : []), ...(away.length ? ['away' as const] : [])];
}
