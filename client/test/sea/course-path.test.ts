import { describe, expect, it } from 'vitest';
import { CompletionState, CompletionTracking, type Activity, type Section, type WorldData } from '../../src/domain/types';
import { coursePath } from '../../src/sea/course-path';
import { legendLabels } from '../../src/sea/sea-map';

const act = (id: number, sectionId: number, done: boolean, tracking = CompletionTracking.Manual): Activity => ({
  id,
  sectionId,
  modname: 'page',
  name: `Page ${id}`,
  url: '',
  purpose: 'content',
  iconUrl: '',
  available: true,
  availableInfo: '',
  lock: '',
  completion: { tracking, state: done ? CompletionState.Complete : CompletionState.Incomplete, automatic: false },
  dates: [],
  media: null,
});
const sec = (id: number, activities: Activity[], available = true): Section => ({
  id,
  number: id - 10,
  name: `S${id}`,
  available,
  availableInfo: available ? '' : 'Not available unless: …',
  lock: available ? '' : 'Finish S11 first',
  activities,
});
const sections = [sec(10, []), sec(11, [act(1, 11, true), act(2, 11, true), act(3, 11, false, CompletionTracking.None)]), sec(12, [act(4, 12, false)]), sec(13, [act(5, 13, false)], false)];
const world = (guide: WorldData['guide']): WorldData => ({ courseId: 7, courseName: 'C', firstName: 'M', sections, nextChange: 0, guide });
/** Islands 0..3 hold sections 10..13; section 99 has none. */
const islandOf = (id: number): number => (id >= 10 && id <= 13 ? id - 10 : -1);

describe('course chart section path (T2770)', () => {
  it('follows the flow order: finished gold, locked grey, open normal', () => {
    const w = world({ source: 'flow', next: 4, sections: [11, 13, 99, 12, 10] });
    expect(coursePath(w, islandOf)).toEqual([
      { island: 1, state: 'done' },
      { island: 3, state: 'locked' },
      { island: 2, state: 'open' },
      { island: 0, state: 'open' },
    ]);
  });

  it('keeps the General section (number 0) on the path: finished gold, locked grey', () => {
    const general = (s: Section): WorldData => ({ ...world({ source: 'flow', next: null, sections: [10, 12] }), sections: [s, sections[2]!] });
    expect(coursePath(general(sec(10, [act(9, 10, true)])), islandOf)[0]).toEqual({ island: 0, state: 'done' });
    expect(coursePath(general(sec(10, [act(9, 10, false)], false)), islandOf)[0]).toEqual({ island: 0, state: 'locked' });
  });

  it('is empty without a guided flow', () => {
    expect(coursePath(world({ source: 'sequence' }), islandOf)).toEqual([]);
    expect(coursePath(world(null), islandOf)).toEqual([]);
  });

  it('keys finished, locked and the path in the legend only with a path', () => {
    expect(legendLabels(null, true)).toEqual(expect.arrayContaining(['Finished', 'Locked', 'Your path']));
    expect(legendLabels(null, false)).not.toContain('Your path');
  });
});
