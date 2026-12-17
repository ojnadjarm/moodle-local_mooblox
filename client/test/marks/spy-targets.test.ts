import { describe, expect, it } from 'vitest';
import e2e from '../fixtures/get_world_e2e90.json';
import { toWorld } from '../../src/domain/mapper';
import { spyTargets } from '../../src/marks/course-marking';

const world = toWorld(e2e);
const islands = world.sections.map((section, i) => ({ index: i + 1, x: i * 100, z: 0, radius: 20, section }));

describe('spyglass targets (T2745 carry-over)', () => {
  it('names only islands drawn: one still hidden in the sea haze is not a target', () => {
    const hidden = new Set([2, 3]);
    const t = spyTargets(world, islands, (i) => !hidden.has(i));
    expect(t.map((x) => x.target.dest)).toEqual(islands.filter((i) => !hidden.has(i.index)).map((i) => ({ kind: 'island', course: 90, section: i.section.id })));
    expect(spyTargets(world, islands, () => false)).toEqual([]);
    expect(spyTargets(world, islands, () => true)).toHaveLength(islands.length);
  });
});
