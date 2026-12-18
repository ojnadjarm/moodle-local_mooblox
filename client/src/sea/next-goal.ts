import type { Destination } from '../domain/destination';
import type { Plot } from '../world/layout';
import type { Harbour } from './ports';

/** Where the Next mark points and what it calls it; `island` is the island that place leads to. */
export interface MarkGoal {
  readonly x: number;
  readonly z: number;
  readonly name: string;
  readonly island: number;
}

/** A Go there trip under way: its island, and the plot and activity it ends at. */
export interface Trip {
  readonly island: number;
  readonly plot: Plot | null;
  readonly activity: string | null;
}

/** What the Next mark sees: on foot or afloat, the island underfoot, the next step's island, plot and activity, the moored boat, a trip under way. */
export interface MarkState {
  readonly walking: boolean;
  readonly current: number;
  readonly next: number | null;
  readonly plot: Plot | null;
  readonly activity: string | null;
  readonly moored: Harbour | null;
  readonly ports: readonly Harbour[];
  readonly name: (island: number) => string;
  readonly trip?: Trip | null;
}

/** The activity itself once ashore on its island; on foot elsewhere the boat (to that island); afloat its port. A trip stands in for the next step while it runs. */
export function markGoal(state: MarkState): MarkGoal | null {
  const s = state.trip ? { ...state, next: state.trip.island, plot: state.trip.plot, activity: state.trip.activity } : state;
  if (s.next === null) return null;
  const island = s.next;
  if (s.walking && s.current === island && s.plot && s.activity !== null) return { x: s.plot.x, z: s.plot.z, name: s.activity, island };
  if (s.walking && s.moored && s.moored.island !== island) return { ...s.moored.step, name: `Boat to ${s.name(island)}`, island };
  return { x: s.ports[island]!.mouth.x, z: s.ports[island]!.mouth.z, name: s.name(island), island };
}

/** The student's mark as a trip in course `course`: its island and, for an activity, its plot and name; null when it lies outside this course's sea. */
export function ownTrip(
  dest: Destination | null,
  course: number,
  islandOf: (section: number) => number,
  plotOf: (activity: number) => Plot | null,
  activityName: (activity: number) => string | null,
): Trip | null {
  if (!dest || (dest.kind !== 'island' && dest.kind !== 'activity') || dest.course !== course) return null;
  const island = islandOf(dest.section);
  if (island < 0) return null;
  if (dest.kind === 'island') return { island, plot: null, activity: null };
  const plot = plotOf(dest.activity);
  return { island, plot, activity: plot ? activityName(dest.activity) : null };
}
