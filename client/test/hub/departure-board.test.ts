import { describe, expect, it } from 'vitest';
import { toHubData, type HubRow } from '../../src/hub/courses';
import { boardCount, boardRows, SEARCH_PAST } from '../../src/hub/departure-board';
import { DEFAULT_HUB_STRINGS as s } from '../../src/hub/hub-strings';

const trophy = { badgeid: 7, name: 'Quiz whiz', image: 'https://m/badge.png', timeissued: 50 };
const base: HubRow = {
  id: 3, fullname: 'Volcanoes', summary: '', image: '', progress: 50, completed: false, lastaccess: 10, url: 'https://m/local/mooblox/play.php?id=3',
  xp: 80, level: 1, gems: 2, gemstotal: 5, crystals: 1, stars: 0, trophies: [trophy], state: 'open', reason: '',
};
const row = (id: number, more: Partial<HubRow> = {}): HubRow => ({ ...base, id, fullname: `Course ${id}`, ...more });

describe('boardRows', () => {
  it("gives every course in site order the card's four values", () => {
    const rows = boardRows([row(5, { fullname: 'Volcanoes' }), row(2, { gems: 4, gemstotal: 0, trophies: [], progress: -1 }), row(9, { completed: true })], s);
    expect(rows.map((r) => [r.id, r.name, r.status, r.gems, r.trophies])).toEqual([
      [5, 'Volcanoes', '50% done', '2/5', 1],
      [2, 'Course 2', 'Explore freely', '4', 0],
      [9, 'Course 9', 'Finished!', '2/5', 1],
    ]);
    expect(rows.map((r) => r.progress)).toEqual([0.5, -1, 1]);
  });

  it("shows a locked course as locked with Path flow's reason, never as new", () => {
    const [r] = boardRows([row(4, { state: 'locked', reason: 'Finish Volcanoes first', lastaccess: 0 })], s);
    expect(r).toMatchObject({ status: 'Locked', state: 'locked', reason: 'Finish Volcanoes first', isNew: false });
    expect(boardRows([row(4, { lastaccess: 0 })], s)[0]!.isNew).toBe(true);
  });

  it('finds every word of the query, whatever the case and accents', () => {
    const courses = [row(1, { fullname: 'École des volcans' }), row(2, { fullname: 'Volcanoes 101' }), row(3, { fullname: 'Ocean friends' })];
    expect(boardRows(courses, s, 'ecole').map((r) => r.id)).toEqual([1]);
    expect(boardRows(courses, s, 'VOLC').map((r) => r.id)).toEqual([1, 2]);
    expect(boardRows(courses, s, 'volc 101').map((r) => r.id)).toEqual([2]);
    expect(boardRows(courses, s, '  ').map((r) => r.id)).toEqual([1, 2, 3]);
    expect(boardRows(courses, s, 'mars')).toEqual([]);
  });

  it('gets a search past ten courses and counts them on the title sign', () => {
    expect(SEARCH_PAST).toBe(10);
    expect(boardCount(s, 12)).toBe('12 courses');
    expect(boardCount(s, 1)).toBe('1 course');
  });
});

describe('toHubData', () => {
  const wire = { courses: [{ ...base, extra: 1 }], paths: [], badges: [{ ...trophy, courseid: 3 }], boats: [{ part: 'fox', owned: false, left: 2 }], kids: [{ part: 'cape', owned: true, left: 0 }], mark: 'c3', egg: 'ready' };

  it('keeps the rows, their state and reason, the badges and the mark', () => {
    expect(toHubData(wire)).toEqual({ courses: [base], paths: [], badges: [{ ...trophy, courseid: 3 }], boats: wire.boats, kids: wire.kids, mark: 'c3', egg: 'ready' });
  });

  it('refuses a broken payload', () => {
    expect(() => toHubData({ ...wire, courses: [{ ...base, state: 'gone' }] })).toThrow('courses[0].state');
    expect(() => toHubData({ ...wire, courses: [{ ...base, reason: 1 }] })).toThrow('courses[0].reason');
    expect(() => toHubData({ ...wire, badges: [trophy] })).toThrow('badges[0].courseid');
    expect(() => toHubData({ ...wire, mark: null })).toThrow('mark');
    expect(() => toHubData({ ...wire, egg: 'eaten' })).toThrow('egg');
    expect(() => toHubData(null)).toThrow('not an object');
  });
});
