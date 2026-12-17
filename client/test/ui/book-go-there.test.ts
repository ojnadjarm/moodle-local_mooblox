import { describe, expect, it } from 'vitest';
import e2e from '../fixtures/get_world_e2e90.json';
import { toWorld } from '../../src/domain/mapper';
import type { MarkTarget } from '../../src/marks/mark-target';
import { goThere } from '../../src/ui/book-controller';

const world = toWorld(e2e);

describe('the course book’s Go there is the mark (T2751)', () => {
  const rig = () => {
    const offered: MarkTarget[] = [];
    const went: number[] = [];
    const marking = { mark: () => null, offer: (t: MarkTarget) => (offered.push(t), !t.locked) };
    return { offered, went, marking, go: (id: number) => went.push(id) };
  };

  it('marks the activity, then starts the trip', () => {
    const r = rig();
    expect(goThere(world, 922, r.marking, r.go)).toBe(true);
    expect(r.offered.map((t) => t.dest)).toEqual([{ kind: 'activity', course: 90, section: 421, activity: 922 }]);
    expect(r.went).toEqual([922]);
  });

  it('a locked activity is refused with its reason and no trip starts', () => {
    const r = rig();
    expect(goThere(world, 932, r.marking, r.go)).toBe(false);
    expect(r.offered[0]!.locked).toMatch(/^Not available unless/);
    expect(r.went).toEqual([]);
  });

  it('without marking (no mark store) it still goes', () => {
    const r = rig();
    expect(goThere(world, 915, null, r.go)).toBe(true);
    expect(r.went).toEqual([915]);
  });
});
