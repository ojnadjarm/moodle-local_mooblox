import { describe, expect, it } from 'vitest';
import type { HubRow } from '../../src/hub/courses';
import { DEFAULT_HUB_STRINGS as s } from '../../src/hub/hub-strings';
import { hubBookRows, isMark, markIn } from '../../src/book/global-book-model';

const base: HubRow = {
  id: 3, fullname: 'Volcanoes', summary: '', image: '', progress: 50, completed: false, lastaccess: 10, url: 'https://m/local/mooblox/play.php?id=3',
  xp: 80, level: 1, gems: 2, gemstotal: 5, crystals: 1, stars: 0, trophies: [], state: 'open', reason: '',
};
const row = (id: number, more: Partial<HubRow> = {}): HubRow => ({ ...base, id, fullname: `Course ${id}`, ...more });

describe('the hub book lists courses only (T2751)', () => {
  const courses = [row(1), row(2, { state: 'done', completed: true }), row(3, { state: 'locked', reason: 'Finish Course 1 first' })];

  it('one row per course, nothing else: no islands, no activities', () => {
    const rows = hubBookRows(courses, s, null);
    expect(rows.map((r) => r.id)).toEqual([1, 2, 3]);
    expect(rows.every((r) => Object.keys(r).sort().join() === 'id,marked,meta,name,state,tag')).toBe(true);
  });

  it('open and done courses can be gone to; a locked one keeps Path flow’s reason', () => {
    const rows = hubBookRows(courses, s, null);
    expect(rows.map((r) => r.state)).toEqual(['open', 'done', 'locked']);
    expect(rows[0]!.meta).toBe('50% done');
    expect(rows[2]!.meta).toBe('Finish Course 1 first');
  });

  it('the row of the marked course holds the mark (a mark inside it counts too)', () => {
    expect(hubBookRows(courses, s, { kind: 'course', course: 2 }).map((r) => r.marked)).toEqual([false, true, false]);
    expect(hubBookRows(courses, s, { kind: 'activity', course: 1, section: 4, activity: 9 }).map((r) => r.marked)).toEqual([true, false, false]);
  });

  it('the search filters rows past ten courses', () => {
    expect(hubBookRows([row(1, { fullname: 'Ocean' }), row(2, { fullname: 'Volcanoes' })], s, null, 'volc').map((r) => r.id)).toEqual([2]);
  });

  it('tells a mark exactly and a mark inside a course', () => {
    expect(isMark({ kind: 'course', course: 3 }, { kind: 'course', course: 3 })).toBe(true);
    expect(isMark({ kind: 'course', course: 3 }, { kind: 'course', course: 4 })).toBe(false);
    expect(isMark(null, { kind: 'hub' })).toBe(false);
    expect(markIn({ kind: 'activity', course: 3, section: 1, activity: 2 }, 3)).toBe(true);
    expect(markIn({ kind: 'hub' }, 3)).toBe(false);
  });
});
