import type { Destination, Where } from '../domain/destination';
import type { WorldData } from '../domain/types';
import type { HubRow } from '../hub/courses';

/** Something the student can mark: its destination, its name, and why it is locked ('' when open). */
export interface MarkTarget {
  readonly dest: Destination;
  readonly name: string;
  readonly locked: string;
}

/** A course of the hub payload; a path-locked one carries Path flow's reason. */
export function courseTarget(c: Pick<HubRow, 'id' | 'fullname' | 'state' | 'reason'>): MarkTarget {
  return { dest: { kind: 'course', course: c.id }, name: c.fullname, locked: c.state === 'locked' ? c.reason || 'Locked' : '' };
}

/** An island (section) of a course world; a closed section carries Moodle's reason. */
export function islandTarget(world: WorldData, section: number): MarkTarget | null {
  const s = world.sections.find((x) => x.id === section);
  if (!s) return null;
  return { dest: { kind: 'island', course: world.courseId, section }, name: s.name, locked: s.available ? '' : s.lock || s.availableInfo || 'Locked' };
}

/** An activity of a course world; locked when it or its section is closed, with Moodle's reason. */
export function activityTarget(world: WorldData, activity: number): MarkTarget | null {
  for (const s of world.sections) {
    const a = s.activities.find((x) => x.id === activity);
    if (!a) continue;
    const locked = !s.available ? s.lock || s.availableInfo || 'Locked' : a.available ? '' : a.lock || a.availableInfo || 'Locked';
    return { dest: { kind: 'activity', course: world.courseId, section: s.id, activity }, name: a.name, locked };
  }
  return null;
}

/** The name a mark goes by: the hub, its course, or its island or activity when that course's world is known. */
export function markName(dest: Destination, courses: (id: number) => string | null, world: (id: number) => WorldData | null, hub = 'Hub'): string {
  if (dest.kind === 'hub') return hub;
  const w = world(dest.course);
  const t = w && dest.kind === 'activity' ? activityTarget(w, dest.activity) : w && dest.kind === 'island' ? islandTarget(w, dest.section) : null;
  return t?.name ?? w?.courseName ?? courses(dest.course) ?? '';
}

/** Where the student is in a course: the island under the boat or the kid (its section), on foot or afloat, and the pad at hand. */
export function whereInCourse(
  course: number,
  islands: readonly { readonly x: number; readonly z: number; readonly radius: number; readonly section: { readonly id: number } | null }[],
  x: number,
  z: number,
  walking: boolean,
  at: number | null,
): Where {
  let best = -1;
  let bestD = Infinity;
  for (const i of islands) {
    const d = Math.hypot(i.x - x, i.z - z) - i.radius;
    if (i.section && d < bestD) {
      best = i.section.id;
      bestD = d;
    }
  }
  return { place: 'course', course, section: best, walking, at };
}

/**
 * Whether the student can still reach `dest`: an island or activity of `world` that is gone or locked, or a course the hub
 * payload lists locked or no longer lists, cannot; null while the data to tell is not there.
 */
export function reachable(dest: Destination, world: WorldData | null, courses: readonly Pick<HubRow, 'id' | 'fullname' | 'state' | 'reason'>[] | null): boolean | null {
  if (dest.kind === 'hub') return true;
  if (world && world.courseId === dest.course) {
    const t = dest.kind === 'activity' ? activityTarget(world, dest.activity) : dest.kind === 'island' ? islandTarget(world, dest.section) : null;
    if (dest.kind !== 'course') return !!t && !t.locked;
  }
  if (!courses) return null;
  const row = courses.find((c) => c.id === dest.course);
  return !!row && row.state !== 'locked';
}
