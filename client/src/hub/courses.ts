import type { EarnedPart } from '../domain/rewards';
import type { EggState } from './dragon-egg';

/** A badge the user holds in a course. */
export interface HubTrophy {
  readonly badgeid: number;
  readonly name: string;
  readonly image: string;
  readonly timeissued: number;
}

/** One course the user can enter, as `local_mooblox_get_courses` returns it. */
export interface HubCourse {
  readonly id: number;
  readonly fullname: string;
  readonly summary: string;
  /** Course image URL, '' when none. */
  readonly image: string;
  /** Activities done in percent, -1 when completion is not tracked. */
  readonly progress: number;
  readonly completed: boolean;
  /** Last visit (epoch s), 0 when never. */
  readonly lastaccess: number;
  /** The course world (play.php). */
  readonly url: string;
  readonly xp: number;
  readonly level: number;
  readonly gems: number;
  readonly gemstotal: number;
  readonly crystals: number;
  readonly stars: number;
  readonly trophies: readonly HubTrophy[];
}

/** Transport for the hub. */
export interface CourseListGateway {
  getCourses(): Promise<HubCourse[]>;
}

/** A course row of `local_mooblox_get_hub`: open, done, or locked by a course path with Path flow's reason. */
export interface HubRow extends HubCourse {
  readonly state: 'open' | 'locked' | 'done';
  readonly reason: string;
}

/** A badge the user holds, site (course 0) or course. */
export interface HubBadge extends HubTrophy {
  readonly courseid: number;
}

/** The hub payload: courses in site order, the course paths as sent (read by later tickets), badges, the stored mark. */
export interface HubData {
  readonly courses: readonly HubRow[];
  readonly paths: readonly unknown[];
  readonly badges: readonly HubBadge[];
  readonly boats: readonly EarnedPart[];
  readonly kids: readonly EarnedPart[];
  readonly mark: string;
  /** What the child has of the dragon's egg for good. */
  readonly egg: EggState;
}

/** Transport for the hub island. */
export interface HubGateway {
  getHub(): Promise<HubData>;
}

type Kind = 'number' | 'string' | 'boolean';

const FIELDS: Readonly<Record<Exclude<keyof HubCourse, 'trophies'>, Kind>> = {
  id: 'number',
  fullname: 'string',
  summary: 'string',
  image: 'string',
  progress: 'number',
  completed: 'boolean',
  lastaccess: 'number',
  url: 'string',
  xp: 'number',
  level: 'number',
  gems: 'number',
  gemstotal: 'number',
  crystals: 'number',
  stars: 'number',
};

const TROPHY: Readonly<Record<keyof HubTrophy, Kind>> = { badgeid: 'number', name: 'string', image: 'string', timeissued: 'number' };

/** Copies the `fields` of `row`, checking each type; throws naming the first bad one. */
function pick<T>(row: unknown, fields: Readonly<Record<string, Kind>>, at: string): T {
  if (typeof row !== 'object' || row === null) throw new Error(`${at} is not an object`);
  const o = row as Record<string, unknown>;
  for (const [key, type] of Object.entries(fields)) {
    if (typeof o[key] !== type) throw new Error(`${at}.${key} must be a ${type}`);
  }
  return Object.fromEntries(Object.keys(fields).map((k) => [k, o[k]])) as T;
}

/** Validates the wire list, kept in its order (the site's course order: one pad per course, the same on every visit); throws an Error naming the first bad field. */
export function toHubCourses(dto: unknown): HubCourse[] {
  if (!Array.isArray(dto)) throw new Error('courses is not a list');
  return dto.map((row: unknown, i) => {
    const course = pick<Omit<HubCourse, 'trophies'>>(row, FIELDS, `courses[${i}]`);
    const trophies = (row as { trophies?: unknown }).trophies;
    if (!Array.isArray(trophies)) throw new Error(`courses[${i}].trophies must be a list`);
    return { ...course, trophies: trophies.map((t: unknown, k) => pick<HubTrophy>(t, TROPHY, `courses[${i}].trophies[${k}]`)) };
  });
}

/** Validates the `local_mooblox_get_hub` payload; throws an Error naming the first bad field. */
export function toHubData(dto: unknown): HubData {
  if (typeof dto !== 'object' || dto === null) throw new Error('hub is not an object');
  const o = dto as Record<string, unknown>;
  const rows = Array.isArray(o['courses']) ? o['courses'] : null;
  if (!rows) throw new Error('courses is not a list');
  const courses = toHubCourses(rows).map((c, i): HubRow => {
    const { state, reason } = pick<{ state: string; reason: string }>(rows[i], { state: 'string', reason: 'string' }, `courses[${i}]`);
    if (state !== 'open' && state !== 'locked' && state !== 'done') throw new Error(`courses[${i}].state is ${state}`);
    return { ...c, state, reason };
  });
  if (!Array.isArray(o['paths'])) throw new Error('paths is not a list');
  if (!Array.isArray(o['badges'])) throw new Error('badges is not a list');
  const badges = o['badges'].map((b: unknown, i) => pick<HubBadge>(b, { ...TROPHY, courseid: 'number' }, `badges[${i}]`));
  const earned = (key: 'boats' | 'kids'): EarnedPart[] => {
    const list = o[key];
    if (!Array.isArray(list)) throw new Error(`${key} is not a list`);
    return list.map((b: unknown, i) => pick<EarnedPart>(b, { part: 'string', owned: 'boolean', left: 'number' }, `${key}[${i}]`));
  };
  if (typeof o['mark'] !== 'string') throw new Error('mark must be a string');
  const egg = o['egg'];
  if (egg !== '' && egg !== 'ready' && egg !== 'hatched') throw new Error(`egg is ${String(egg)}`);
  return { courses, paths: o['paths'], badges, boats: earned('boats'), kids: earned('kids'), mark: o['mark'], egg };
}

/** What the show-off area displays: every trophy (oldest first) and the totals over all courses. */
export interface HubTotals {
  readonly trophies: readonly HubTrophy[];
  readonly gems: number;
  readonly crystals: number;
  readonly stars: number;
  readonly xp: number;
  /** The player level of the summed XP on the course level curve. */
  readonly level: number;
}

/** Level reached with `xp` on the rewards curve (level n needs 25·n·(n+1) XP, as `rewards\level_curve`). */
export function levelFor(xp: number): number {
  let n = 0;
  while (25 * (n + 1) * (n + 2) <= xp) n++;
  return n;
}

/** Sums every course's rewards. */
export function hubTotals(courses: readonly HubCourse[]): HubTotals {
  const sum = (key: 'gems' | 'crystals' | 'stars' | 'xp') => courses.reduce((n, c) => n + c[key], 0);
  const trophies = courses.flatMap((c) => c.trophies).sort((a, b) => a.timeissued - b.timeissued || a.badgeid - b.badgeid);
  const xp = sum('xp');
  return { trophies, gems: sum('gems'), crystals: sum('crystals'), stars: sum('stars'), xp, level: levelFor(xp) };
}
