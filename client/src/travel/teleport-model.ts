/** One island of this course as the keeper's menu sees it. */
export interface IslandEntry {
  readonly island: number;
  readonly name: string;
  readonly done: number;
  readonly total: number;
  /** Moodle's reason when the island's section is closed, else null. */
  readonly locked: string | null;
}

/** What the menu is built from: the islands, where the kid is, the kid's mark, the guide's next island and whether there is a guide. */
export interface MenuInput {
  readonly islands: readonly IslandEntry[];
  readonly here: number;
  readonly mark: number | null;
  readonly next: number | null;
  /** The course's guide (`get_world.guide`): null = no flow and the "Guide to activities" setting off. */
  readonly guide: unknown;
}

/** A menu row: a hop to `island`, `here` when the kid stands on it, `locked` with Moodle's reason. */
export interface Row extends IslandEntry {
  readonly kind: 'mark' | 'next' | 'island';
  readonly here: boolean;
}

/** The keeper's menu top down: Your mark (when set), Next (only with a guide), then every island of this course. */
export function rows(m: MenuInput): Row[] {
  const row = (kind: Row['kind'], e: IslandEntry): Row => ({ ...e, kind, here: e.island === m.here });
  const find = (i: number | null): IslandEntry | undefined => (i === null ? undefined : m.islands.find((e) => e.island === i));
  const mark = find(m.mark);
  const next = m.guide ? find(m.next) : undefined;
  return [...(mark ? [row('mark', mark)] : []), ...(next ? [row('next', next)] : []), ...m.islands.map((e) => row('island', e))];
}

/** Whether a tap on `r` hops: not where the kid stands and not locked. */
export function hops(r: Row): boolean {
  return !r.here && r.locked === null;
}
