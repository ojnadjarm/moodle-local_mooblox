import type { Slot } from '../hub/horizon-plan';
import type { Pose } from './ports';

/** The world chart (pure): the hub and its horizon of placeholders from above, on `horizon-plan`'s own slots, and the course paths. */

/** One course step of a path as the chart reads it. */
export interface ChartPathStep {
  readonly course: number;
  readonly order: number;
  /** Path flow's state: done, upnext, open or waiting ('' when not sent). */
  readonly state: string;
}

/** A course path the student takes: its steps and the links between them. */
export interface ChartPath {
  readonly name: string;
  readonly steps: readonly ChartPathStep[];
  readonly links: readonly { readonly from: number; readonly to: number }[];
}

/** A course on the world chart: where its placeholder stands, its bearing from the harbour mouth (rad), and its state. */
export interface WorldStop {
  readonly course: number;
  /** Site order (the flag colour). */
  readonly index: number;
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly bearing: number;
  readonly state: 'open' | 'locked' | 'done';
  /** Path flow's reason a locked course waits. */
  readonly reason: string;
}

/** What the world level draws: the hub island, its harbour mouth, a stop per course, and each path as legs between points. */
export interface ChartWorld {
  readonly hub: { readonly x: number; readonly z: number; readonly radius: number };
  readonly mouth: Pose;
  readonly stops: readonly WorldStop[];
  readonly routes: readonly (readonly { readonly x: number; readonly z: number }[])[];
}

/** The course rows the chart needs from `get_hub`. */
export interface ChartCourse {
  readonly id: number;
  readonly fullname: string;
  readonly state: 'open' | 'locked' | 'done';
  readonly reason: string;
}

/** The paths of `get_hub` as the chart reads them; anything malformed is left out. */
export function readPaths(raw: readonly unknown[]): ChartPath[] {
  const out: ChartPath[] = [];
  for (const p of raw) {
    if (!p || typeof p !== 'object') continue;
    const o = p as Record<string, unknown>;
    const steps = (Array.isArray(o['steps']) ? o['steps'] : []).flatMap((s: unknown) => {
      const r = s as Record<string, unknown> | null;
      return r && Number.isInteger(r['courseid']) && Number.isInteger(r['order']) ? [{ course: r['courseid'] as number, order: r['order'] as number, state: typeof r['state'] === 'string' ? r['state'] : '' }] : [];
    });
    const links = (Array.isArray(o['links']) ? o['links'] : []).flatMap((l: unknown) => {
      const r = l as Record<string, unknown> | null;
      return r && Number.isInteger(r['from']) && Number.isInteger(r['to']) ? [{ from: r['from'] as number, to: r['to'] as number }] : [];
    });
    out.push({ name: typeof o['name'] === 'string' ? o['name'] : '', steps, links });
  }
  return out;
}

/** The bearing of (x, z) from the harbour mouth (rad): 0 straight out to sea, + to the right, as `horizon-plan`'s slots. */
export function bearingFrom(mouth: Pose, p: { readonly x: number; readonly z: number }): number {
  const fx = Math.sin(mouth.yaw);
  const fz = Math.cos(mouth.yaw);
  const dx = p.x - mouth.x;
  const dz = p.z - mouth.z;
  return Math.atan2(dx * fz - dz * fx, dx * fx + dz * fz);
}

/**
 * The world level from the hub payload and the hub's slots: one stop per course with a slot (a course the path hides is in
 * neither), and per path the voyage from the harbour mouth to its first course, then along its links (path order without them).
 */
export function plan(hub: { readonly courses: readonly ChartCourse[]; readonly paths: readonly unknown[] }, slots: readonly Slot[], home: ChartWorld['hub'], mouth: Pose): ChartWorld {
  const slotOf = new Map(slots.map((s) => [s.course, s]));
  const stops = hub.courses.flatMap((c): WorldStop[] => {
    const s = slotOf.get(c.id);
    return s ? [{ course: c.id, index: s.index, name: c.fullname, x: s.x, z: s.z, bearing: bearingFrom(mouth, s), state: c.state, reason: c.reason }] : [];
  });
  const at = new Map(stops.map((s) => [s.course, { x: s.x, z: s.z }]));
  const routes: { x: number; z: number }[][] = [];
  for (const p of readPaths(hub.paths)) {
    const order = [...p.steps].sort((a, b) => a.order - b.order).filter((s) => at.has(s.course));
    if (!order.length) continue;
    routes.push([{ x: mouth.x, z: mouth.z }, at.get(order[0]!.course)!]);
    const legs = p.links.length ? p.links.map((l) => [l.from, l.to] as const) : order.slice(1).map((s, i) => [order[i]!.course, s.course] as const);
    for (const [a, b] of legs) if (at.has(a) && at.has(b)) routes.push([at.get(a)!, at.get(b)!]);
  }
  return { hub: home, mouth, stops, routes };
}

/** The stops whose name holds `q` (any case, accents ignored), in site order; all of them for an empty query. */
export function search(stops: readonly WorldStop[], q: string): WorldStop[] {
  const fold = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const k = fold(q.trim());
  return k ? stops.filter((s) => fold(s.name).includes(k)) : [...stops];
}

/** Most names the world level shows past 10 courses. */
export const NAMED_MAX = 12;

/** The courses named on a world chart of over 10: the found ones (at most NAMED_MAX), the marked one and the one the student is in. */
export function named(stops: readonly WorldStop[], q: string, marked: number | null, here: number | null): Set<number> {
  const out = new Set(q.trim() ? search(stops, q).slice(0, NAMED_MAX).map((s) => s.course) : []);
  for (const c of [marked, here]) if (c !== null && stops.some((s) => s.course === c)) out.add(c);
  return out;
}
