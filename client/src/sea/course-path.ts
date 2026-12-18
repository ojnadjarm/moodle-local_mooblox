import { CompletionTracking, isDone, type WorldData } from '../domain/types';

/** A section island on the course's flow path: open, finished (every tracked activity done) or locked. */
export interface PathStop {
  readonly island: number;
  readonly state: 'open' | 'locked' | 'done';
}

/** The course's section path in Path flow's order, each flow section with an island once; [] without a guided flow. */
export function coursePath(world: WorldData, islandOf: (section: number) => number): PathStop[] {
  if (world.guide?.source !== 'flow') return [];
  const stops: PathStop[] = [];
  for (const id of world.guide.sections ?? []) {
    const s = world.sections.find((x) => x.id === id);
    const island = islandOf(id);
    if (!s || island < 0 || stops.some((p) => p.island === island)) continue;
    const tracked = s.activities.filter((a) => a.completion.tracking !== CompletionTracking.None);
    const state = !s.available ? 'locked' : tracked.length && tracked.every((a) => isDone(a.completion)) ? 'done' : 'open';
    stops.push({ island, state });
  }
  return stops;
}
