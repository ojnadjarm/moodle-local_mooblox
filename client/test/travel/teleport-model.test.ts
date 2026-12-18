import { describe, expect, it } from 'vitest';
import { awayHops } from '../../src/travel/away';
import { awayRows, act, hops, menuTabs, rows, type IslandEntry } from '../../src/travel/teleport-model';
import { chipLabel, DEFAULT_TELEPORT_STRINGS } from '../../src/ui/teleport-menu';

const islands: IslandEntry[] = [
  { island: 0, name: 'Home', done: 0, total: 2, locked: null },
  { island: 1, name: 'Reading', done: 5, total: 5, locked: null },
  { island: 2, name: 'Practice', done: 1, total: 4, locked: null },
  { island: 3, name: 'Red team only', done: 0, total: 0, locked: 'Not available unless: You belong to <strong>Red team</strong>' },
];
const base = { islands, here: 0, mark: null, next: 2, nextActivity: { id: 44, name: 'Volcano quiz' }, guide: null };

describe('keeper menu rows', () => {
  it('lists every island of the course, the current one as here', () => {
    const r = rows(base);
    expect(r.map((x) => [x.kind, x.island, x.here])).toEqual([
      ['island', 0, true],
      ['island', 1, false],
      ['island', 2, false],
      ['island', 3, false],
    ]);
    expect(r[1]).toMatchObject({ done: 5, total: 5 });
  });

  it('keeps a locked island, greyed with Moodle\'s reason, and refuses the hop', () => {
    const locked = rows(base).find((x) => x.island === 3)!;
    expect(locked.locked).toContain('Red team');
    expect(hops(locked)).toBe(false);
    expect(hops(rows(base).find((x) => x.island === 0)!)).toBe(false);
    expect(hops(rows(base).find((x) => x.island === 1)!)).toBe(true);
  });

  it('has no Next row without a guide', () => {
    expect(rows(base).some((x) => x.kind === 'next')).toBe(false);
  });

  it('shows Next activity with a guide: a flow or the Guide to activities setting', () => {
    for (const guide of [{ source: 'flow', next: 12 }, { source: 'sequence' }]) {
      const r = rows({ ...base, guide });
      expect(r.filter((x) => x.kind === 'next').map((x) => [x.island, x.activity?.name])).toEqual([[2, 'Volcano quiz']]);
      expect(r[0]!.kind).toBe('next');
    }
    expect(rows({ ...base, guide: { source: 'flow', next: null }, next: null, nextActivity: null }).some((x) => x.kind === 'next')).toBe(false);
  });

  it('Next on another island hops there; on this island it marks it ("show"); no guide, the keeper only teleports', () => {
    const guide = { source: 'sequence' };
    expect(act(rows({ ...base, guide })[0]!)).toBe('hop');
    expect(act(rows({ ...base, guide, here: 2 })[0]!)).toBe('show');
    expect(rows(base).map(act)).toEqual([null, 'hop', 'hop', null]);
    expect(rows(base).every((r) => r.activity === null)).toBe(true);
  });

  it('puts the mark first, only when one is set', () => {
    expect(rows({ ...base, mark: 1, guide: { source: 'sequence' } }).map((x) => x.kind)).toEqual(['mark', 'next', 'island', 'island', 'island', 'island']);
    expect(rows({ ...base, mark: 1 })[0]).toMatchObject({ kind: 'mark', island: 1, name: 'Reading' });
    expect(rows({ ...base, mark: 3 })[0]).toMatchObject({ kind: 'mark', locked: expect.stringContaining('Red team') });
  });
});

describe('awayRows', () => {
  const courses = [
    { id: 4, fullname: 'Maths', progress: 50, state: 'open' as const, reason: '' },
    { id: 7, fullname: 'Space camp', progress: -1, state: 'open' as const, reason: '' },
    { id: 9, fullname: 'Art', progress: 0, state: 'locked' as const, reason: 'After Maths is finished' },
  ];

  it('offers the hub, then every other course, from a course', () => {
    const r = awayRows(courses, 7, 'Mooblox Harbour');
    expect(r.map((x) => [x.kind, x.course])).toEqual([['hub', 0], ['course', 4], ['course', 9]]);
    expect(r[2]!.locked).toBe('After Maths is finished');
  });

  it('offers every course and no hub row in the hub', () => {
    expect(awayRows(courses, 0, 'Hub').map((x) => x.course)).toEqual([4, 7, 9]);
  });

  it('a course row hops to its central island and offers no other island (T2764)', () => {
    expect(awayRows(courses, 7, 'Hub').filter((x) => x.kind === 'course').every((x) => x.section === 0)).toBe(true);
    const hops = awayHops({ hub: async () => ({ courses }) as never, here: 7, hubName: 'Hub', loader: {} as never, travel: () => undefined });
    expect('islands' in hops).toBe(false);
  });

  it("puts the path's Next course under the hub row, grey with Path flow's reason while locked (plan LP)", () => {
    const next = [{ course: 9, name: 'Art', order: 1, state: 'waiting', reason: 'After Maths is finished', enter: false }];
    const r = awayRows(courses, 7, 'Hub', next);
    expect(r.map((x) => [x.course, !!x.next])).toEqual([[0, false], [9, true], [4, false], [9, false]]);
    expect(r[1]!.locked).toBe('After Maths is finished');
    expect(awayRows(courses, 7, 'Hub', [{ ...next[0]!, enter: true, reason: '' }])[1]!.locked).toBeNull();
  });
});

describe('keeper menu tabs (T2764)', () => {
  const away = awayRows([{ id: 4, fullname: 'Maths', progress: 50, state: 'open', reason: '' }], 7, 'Mooblox Harbour');

  it("in a course: this course's islands first, the harbour and other courses on their own tab", () => {
    expect(menuTabs(rows(base), away)).toEqual(['course', 'away']);
  });

  it('one list alone shows no tab bar: the hub (no islands of its own) or no courses beyond', () => {
    expect(menuTabs([], away)).toEqual(['away']);
    expect(menuTabs(rows(base), [])).toEqual(['course']);
  });
});

describe('keeper menu chips (T2764)', () => {
  it('islands carry no number, only the course order', () => {
    const r = rows({ ...base, mark: 1 });
    expect(r.filter((x) => x.kind === 'island').map((x) => chipLabel(x, DEFAULT_TELEPORT_STRINGS))).toEqual(['', '', '', '']);
    expect(r.filter((x) => x.kind === 'island').map((x) => x.island)).toEqual([0, 1, 2, 3]);
    expect(chipLabel(r[0]!, DEFAULT_TELEPORT_STRINGS)).toBe('Your mark');
  });
});
