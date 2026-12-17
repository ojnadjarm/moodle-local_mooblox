import type { Destination } from '../domain/destination';
import { CompletionTracking, isDone, type WorldData } from '../domain/types';
import { bookModel, type RowStatus } from '../ui/book-model';
import { activityTarget, islandTarget, type MarkTarget } from '../marks/mark-target';

/** An activity row of the hub book: its mark target and status, and whether it is the mark. */
export interface GlobalRow {
  readonly target: MarkTarget;
  readonly status: RowStatus;
  readonly purpose: string;
  readonly iconUrl: string;
  readonly marked: boolean;
}

/** An island of a course in the hub book: its mark target, tracked activities done of total, and its activity rows. */
export interface GlobalIsland {
  readonly target: MarkTarget;
  readonly done: number;
  readonly total: number;
  readonly marked: boolean;
  readonly rows: readonly GlobalRow[];
}

/** Whether `mark` is exactly `dest`. */
export function isMark(mark: Destination | null, dest: Destination): boolean {
  return !!mark && JSON.stringify(mark) === JSON.stringify(dest);
}

/** Whether `mark` lies in course `course` (the course itself or one of its islands or activities). */
export function markIn(mark: Destination | null, course: number): boolean {
  return !!mark && mark.kind !== 'hub' && mark.course === course;
}

/** A course's islands as the hub book lists them, in course order, each locked one with Moodle's reason. */
export function globalIslands(world: WorldData, mark: Destination | null): GlobalIsland[] {
  return bookModel(world).sections.map((s) => {
    const target = islandTarget(world, s.id)!;
    const tracked = world.sections.find((x) => x.id === s.id)!.activities.filter((a) => a.completion.tracking !== CompletionTracking.None);
    return {
      target,
      done: tracked.filter((a) => isDone(a.completion)).length,
      total: tracked.length,
      marked: isMark(mark, target.dest),
      rows: s.rows.map((r) => {
        const t = activityTarget(world, r.id)!;
        return { target: t, status: r.status, purpose: r.purpose, iconUrl: r.iconUrl, marked: isMark(mark, t.dest) };
      }),
    };
  });
}

