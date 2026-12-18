import type { Destination } from '../domain/destination';
import type { HubRow } from '../hub/courses';
import { boardRows } from '../hub/departure-board';
import type { HubStrings } from '../hub/hub-strings';
import type { PathTag } from '../hub/path-order';

/** A course row of the hub book: open (Go there), done or locked (with Path flow's reason), and whether it holds the mark. */
export interface HubBookRow {
  readonly id: number;
  readonly name: string;
  /** Progress words, or the lock reason on a locked course. */
  readonly meta: string;
  readonly state: 'open' | 'done' | 'locked';
  readonly marked: boolean;
  /** Next or Later on a course path, '' off a path. */
  readonly tag: PathTag | '';
}

/** Whether `mark` is exactly `dest`. */
export function isMark(mark: Destination | null, dest: Destination): boolean {
  return !!mark && JSON.stringify(mark) === JSON.stringify(dest);
}

/** Whether `mark` lies in course `course` (the course itself or one of its islands or activities). */
export function markIn(mark: Destination | null, course: number): boolean {
  return !!mark && mark.kind !== 'hub' && mark.course === course;
}

/** The hub book: the student's courses only (no islands or activities: those are each course's own book), board order, filtered by `query`. */
export function hubBookRows(courses: readonly HubRow[], s: HubStrings, mark: Destination | null, query = '', tags?: ReadonlyMap<number, PathTag>): HubBookRow[] {
  return boardRows(courses, s, query, tags).map((r) => ({
    id: r.id,
    name: r.name,
    meta: r.state === 'locked' ? r.reason || r.status : r.status,
    state: r.state === 'locked' ? 'locked' : r.state === 'done' ? 'done' : 'open',
    marked: markIn(mark, r.id),
    tag: r.tag,
  }));
}
