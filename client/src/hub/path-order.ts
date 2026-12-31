import { readPaths } from '../sea/world-chart-plan';
import type { HubData, HubRow } from './courses';

/** A path course's tag: the path's next course, or a later one that is already open (Open lock). */
export type PathTag = 'next' | 'later';

/** The hub's courses as the course paths order them. */
export interface PathOrder {
  /** Path courses first, in path order (path by path), then the rest in site order. */
  readonly courses: HubRow[];
  /** Each path's `upnext` course, the path the student was last on first. */
  readonly next: readonly number[];
  readonly tags: ReadonlyMap<number, PathTag>;
}

/** Orders the hub's courses by its paths (pure); without a path the site order stays and nothing is tagged. */
export function pathOrder(hub: Pick<HubData, 'courses' | 'paths'>): PathOrder {
  const byId = new Map(hub.courses.map((c) => [c.id, c]));
  const first: HubRow[] = [];
  const next = new Map<number, number>();
  const tags = new Map<number, PathTag>();
  for (const p of readPaths(hub.paths)) {
    const last = Math.max(0, ...p.steps.map((s) => byId.get(s.course)?.lastaccess ?? 0));
    for (const step of [...p.steps].sort((a, b) => a.order - b.order)) {
      const c = byId.get(step.course);
      if (!c) continue;
      if (!first.includes(c)) first.push(c);
      if (step.state === 'upnext') {
        next.set(c.id, Math.max(last, next.get(c.id) ?? 0));
        tags.set(c.id, 'next');
      } else if (step.state === 'waiting' && c.state === 'open' && !tags.has(c.id)) tags.set(c.id, 'later');
    }
  }
  const recent = [...next].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  return { courses: [...first, ...hub.courses.filter((c) => !first.includes(c))], next: recent, tags };
}
