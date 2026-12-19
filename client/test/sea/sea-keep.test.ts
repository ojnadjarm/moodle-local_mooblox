import { describe, expect, it } from 'vitest';
import { CompletionState, CompletionTracking, type Activity, type Section, type WorldData } from '../../src/domain/types';
import { IslandLayout } from '../../src/world/island-layout';
import { SeaLayout } from '../../src/sea/sea-layout';
import { ghostZones, keepSea, mergeDressing, sameZone } from '../../src/sea/sea-keep';

const sea = new SeaLayout(new IslandLayout());

function activity(id: number, sectionId: number): Activity {
  return {
    id, sectionId, modname: 'page', name: `A${id}`, url: '', purpose: 'content', iconUrl: '', available: true,
    availableInfo: '', lock: '', dates: [], media: null,
    completion: { tracking: CompletionTracking.None, state: CompletionState.Incomplete, automatic: false },
  };
}

/** A course of sections `ids` with `shown` activities each (ids 1000 * section + n), each section room for `slots` of them. */
function world(ids: number[], shown: number[], slots = shown): WorldData {
  const sections: Section[] = ids.map((id, i) => ({
    id, number: i, name: `S${id}`, available: shown[i]! > 0, availableInfo: '', lock: '', slots: slots[i]!,
    activities: Array.from({ length: shown[i]! }, (_, n) => activity(id * 1000 + n, id)),
  }));
  return { courseId: 7, courseName: 'C', firstName: 'Mia', sections, nextChange: 0, guide: null };
}

const spot = (l: ReturnType<typeof sea.layout>, id: number) => {
  const z = l.zones.find((x) => x.sectionId === id)!;
  return { x: z.x, z: z.z, radius: z.radius };
};

describe('keepSea', () => {
  it('keeps every island when a lock opens (only the opened island has new plots)', () => {
    const before = sea.layout(world([1, 2, 3, 4], [1, 2, 0, 3], [1, 2, 4, 3]));
    const after = keepSea(before, sea.layout(world([1, 2, 3, 4], [1, 2, 4, 3], [1, 2, 4, 3])));
    expect(after.zones.map((z) => z.sectionId)).toEqual([1, 2, 3, 4]);
    expect(after.zones[2]!.plots).toHaveLength(4);
    for (const k of [0, 1, 3]) expect(sameZone(after.zones[k]!, before.zones[k]!)).toBe(true);
    expect(sameZone(after.zones[2]!, before.zones[2]!)).toBe(false);
  });

  it('appends a section revealed in the middle, the islands after it stay where they were', () => {
    const before = sea.layout(world([1, 2, 4], [2, 2, 3]));
    const after = keepSea(before, sea.layout(world([1, 2, 3, 4], [2, 2, 1, 3])));
    expect(after.zones.map((z) => z.sectionId)).toEqual([1, 2, 4, 3]);
    for (const id of [1, 2, 4]) expect(spot(after, id)).toEqual(spot(before, id));
    const added = after.zones[3]!;
    for (const z of after.zones.slice(0, 3)) expect(Math.hypot(added.x - z.x, added.z - z.z)).toBeGreaterThan(added.radius + z.radius);
    expect(added.plots).toHaveLength(1);
    expect(Math.hypot(added.plots[0]!.x - added.x, added.plots[0]!.z - added.z)).toBeLessThan(added.radius);
  });

  it('leaves a removed section as an empty ghost in its slot, the others in place', () => {
    const before = sea.layout(world([1, 2, 3], [1, 2, 3]));
    const next = world([1, 3], [1, 3]);
    const after = keepSea(before, sea.layout(next));
    expect(after.zones.map((z) => z.sectionId)).toEqual([1, 2, 3]);
    expect(after.zones[1]!.plots).toHaveLength(0);
    expect([...ghostZones(after, next.sections)]).toEqual([2]);
    for (const id of [1, 3]) expect(spot(after, id)).toEqual(spot(before, id));
  });

  it('keeps an island its size when more activities come than it had room for', () => {
    const before = sea.layout(world([1, 2, 3], [1, 1, 1]));
    const after = keepSea(before, sea.layout(world([1, 2, 3], [1, 9, 1])));
    expect(spot(after, 2)).toEqual(spot(before, 2));
    expect(after.zones[1]!.plots).toHaveLength(9);
  });
});

describe('mergeDressing', () => {
  it('takes the rebuilt spots from the fresh design and keeps the rest', () => {
    const old = { obstacles: [{ x: 0, z: 0, r: 1 }, { x: 100, z: 0, r: 1 }], paths: [{ ax: 100, az: 0, bx: 1, bz: 1 }], focus: { x: 1, z: 1 } };
    const fresh = { obstacles: [{ x: 1, z: 0, r: 2 }, { x: 101, z: 0, r: 2 }], paths: [], focus: { x: 9, z: 9 } };
    const near = (x: number) => x > 50;
    const m = mergeDressing(old, fresh, near);
    expect(m.obstacles).toEqual([{ x: 0, z: 0, r: 1 }, { x: 101, z: 0, r: 2 }]);
    expect(m.paths).toEqual([]);
    expect(m.focus).toEqual({ x: 1, z: 1 });
  });
});
