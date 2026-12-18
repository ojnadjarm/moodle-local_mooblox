import type { Rewards } from '../domain/rewards';
import type { WorldData } from '../domain/types';

/** A course as `local_mooblox_enter_course` hands it over: everything its place needs to be built at once. */
export interface CourseEntry {
  readonly world: WorldData;
  readonly rewards: Rewards;
  /** The course's stored sea progress (JSON), '' when none. */
  readonly sea: string;
  /** The island to land on (section id), 0 for the central island. */
  readonly sectionid: number;
  readonly urls: { readonly play: string; readonly course: string };
}

/** One island (section) of a course as `local_mooblox_get_course_islands` lists it. */
export interface CourseIsland {
  readonly id: number;
  readonly number: number;
  readonly name: string;
  readonly done: number;
  readonly total: number;
  readonly available: boolean;
  readonly reason: string;
}

export interface EntryGateway {
  enterCourse(courseid: number, sectionid?: number): Promise<CourseEntry>;
}

/** One load: its result, and dropping it. */
export interface Load {
  readonly course: number;
  readonly ready: Promise<CourseEntry>;
  abort(): void;
}

/**
 * Fetches the picked course while the student sails to its arch, so it is ready when they cross: one load at a time, a new
 * pick drops the last, clearing the pick drops it. A dropped load's answer is let go (the request itself is not stopped).
 */
export class PlaceLoader {
  private current: (Load & { dropped: boolean; done: boolean }) | null = null;

  constructor(private readonly gateway: EntryGateway) {}

  /** The course loading or loaded, null when none. */
  get course(): number | null {
    return this.current?.course ?? null;
  }

  /** Whether the load of `course` is in and kept. */
  ready(course: number): boolean {
    return this.current?.course === course && this.current.done;
  }

  /** Loads `course` (keeping a load of it already running), or drops the load when null. */
  want(course: number | null): void {
    if (course === this.current?.course) return;
    this.current?.abort();
    this.current = course === null ? null : this.load(course);
  }

  /** The load of `course`: the running one when it is that course, else a new one. */
  take(course: number): Promise<CourseEntry> {
    this.want(course);
    return this.current!.ready;
  }

  /** Starts loading `course`, to land on island `section` (0: the central island). */
  load(course: number, section = 0): Load & { dropped: boolean; done: boolean } {
    const load = {
      course,
      dropped: false,
      done: false,
      ready: section ? this.gateway.enterCourse(course, section) : this.gateway.enterCourse(course),
      abort: () => {
        load.dropped = true;
        if (this.current === load) this.current = null;
      },
    };
    // A dropped or failed load is nobody's error until someone takes it.
    load.ready.then(() => (load.done = true), () => undefined);
    return load;
  }
}
