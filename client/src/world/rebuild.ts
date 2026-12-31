import type { WorldData } from '../domain/types';

/** What the island layout depends on: the sections and their activities, in order. */
export function structureKey(world: WorldData): string {
  return world.sections.map((s) => `${s.id}:${s.activities.map((a) => a.id).join(',')}`).join('|');
}
