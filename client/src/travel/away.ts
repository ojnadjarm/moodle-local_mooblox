import type { HubData } from '../hub/courses';
import type { TravelTo } from '../shell/place';
import type { CourseIsland, PlaceLoader } from '../shell/place-loader';
import { awayRows, islandRows, type AwayRow } from './teleport-model';

/** A keeper's hop beyond this sea: loading, then `go` crosses there; `abort` drops the load. */
export interface AwayLoad {
  readonly ready: boolean;
  readonly failed: boolean;
  go(): void;
  abort(): void;
}

/** The keeper's reach beyond this sea: the hub and every other course with its islands (D27). */
export interface AwayHops {
  rows(): Promise<readonly AwayRow[]>;
  islands(course: number): Promise<readonly AwayRow[]>;
  start(row: AwayRow): AwayLoad;
}

/** What the hops need from the place they run in. */
export interface AwayDeps {
  /** The hub payload (the student's courses), fetched once for the place. */
  readonly hub: () => Promise<HubData>;
  /** The course the kid is in, 0 in the hub. */
  readonly here: number;
  readonly hubName: string;
  readonly islands: (course: number) => Promise<readonly CourseIsland[]>;
  readonly loader: PlaceLoader;
  readonly travel: (to: TravelTo) => void;
}

/** The keeper's hops from this place: the hub is ready at once (it builds under the white-out), a course once `enter_course` answered. */
export function awayHops(d: AwayDeps): AwayHops {
  return {
    rows: async () => awayRows((await d.hub()).courses, d.here, d.hubName),
    islands: async (course) => islandRows(course, await d.islands(course)),
    start: (row) => {
      if (row.kind === 'hub') return { ready: true, failed: false, go: () => d.travel({ kind: 'hub', foot: true }), abort: () => undefined };
      const load = d.loader.load(row.course, row.section);
      const state = { ready: false, failed: false };
      load.ready.then(
        () => (state.ready = true),
        () => (state.failed = true),
      );
      return {
        get ready() {
          return state.ready;
        },
        get failed() {
          return state.failed;
        },
        go: () => d.travel({ kind: 'course', course: row.course, entry: load.ready, foot: true }),
        abort: () => load.abort(),
      };
    },
  };
}
