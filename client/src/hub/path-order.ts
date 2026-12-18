import { readPaths } from '../sea/world-chart-plan';
import type { HubData, HubRow } from './courses';

/** A path course's tag: the path's next course, or a later one that is already open (Open lock). */
export type PathTag = 'next' | 'later';

/** The hub's courses as the course paths order them. */
export interface PathOrder {
  /** Path courses first, in path order (path by path), then the rest in site order. */
  readonly courses: HubRow[];
  /** Each path's `upnext` course, in path order. */
  readonly next: readonly number[];
  readonly tags: ReadonlyMap<number, PathTag>;
}

/** Orders the hub's courses by its paths (pure); without a path the site order stays and nothing is tagged. */
export function pathOrder(hub: Pick<HubData, 'courses' | 'paths'>): PathOrder {
  const byId = new Map(hub.courses.map((c) => [c.id, c]));
  const first: HubRow[] = [];
  const next: number[] = [];
  const tags = new Map<number, PathTag>();
  for (const p of readPaths(hub.paths)) {
    for (const step of [...p.steps].sort((a, b) => a.order - b.order)) {
      const c = byId.get(step.course);
      if (!c) continue;
      if (!first.includes(c)) first.push(c);
      if (step.state === 'upnext' && !next.includes(c.id)) {
        next.push(c.id);
        tags.set(c.id, 'next');
      } else if (step.state === 'waiting' && c.state === 'open' && !tags.has(c.id)) tags.set(c.id, 'later');
    }
  }
  return { courses: [...first, ...hub.courses.filter((c) => !first.includes(c))], next, tags };
}
