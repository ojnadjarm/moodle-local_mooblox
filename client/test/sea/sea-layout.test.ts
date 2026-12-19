import { describe, expect, it } from 'vitest';
import { CompletionState, CompletionTracking, type Activity, type Section, type WorldData } from '../../src/domain/types';
import { IslandLayout } from '../../src/world/island-layout';
import { sameSea, SeaLayout } from '../../src/sea/sea-layout';

const sea = new SeaLayout(new IslandLayout());

function activity(id: number, sectionId: number): Activity {
  return {
    id, sectionId, modname: 'page', name: `A${id}`, url: '', purpose: 'content', iconUrl: '', available: true,
    availableInfo: '', lock: '', dates: [], media: null,
    completion: { tracking: CompletionTracking.None, state: CompletionState.Incomplete, automatic: false },
  };
}

/** A course with `shown` activities per section, each section room for `slots` of them. */
function world(shown: number[], slots: number[]): WorldData {
  let next = 1;
  const sections: Section[] = shown.map((count, i) => ({
    id: 100 + i, number: i, name: `S${i}`, available: count > 0, availableInfo: '', lock: '', slots: slots[i]!,
    activities: Array.from({ length: count }, () => activity(next++, 100 + i)),
  }));
  return { courseId: 7, courseName: 'C', firstName: 'Mia', sections, nextChange: 0, guide: null };
}

describe('sameSea', () => {
  it('holds when a lock opens on the same islands (only plots change)', () => {
    const before = sea.layout(world([1, 2, 0, 3], [1, 2, 4, 3]));
    const after = sea.layout(world([1, 2, 4, 3], [1, 2, 4, 3]));
    expect(after.zones[2]!.plots).toHaveLength(4);
    expect(sameSea(before, after)).toBe(true);
  });

  it('fails when a section is added or taken away', () => {
    const three = sea.layout(world([1, 2, 3], [1, 2, 3]));
    const four = sea.layout(world([1, 2, 3, 1], [1, 2, 3, 1]));
    expect(sameSea(three, four)).toBe(false);
    expect(sameSea(four, three)).toBe(false);
  });

  it('fails when an island grows past its room', () => {
    expect(sameSea(sea.layout(world([1, 1, 1], [1, 1, 1])), sea.layout(world([1, 9, 1], [1, 9, 1])))).toBe(false);
  });
});
