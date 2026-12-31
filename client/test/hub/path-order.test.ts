import { describe, expect, it } from 'vitest';
import type { HubRow } from '../../src/hub/courses';
import { boardRows } from '../../src/hub/departure-board';
import { plan } from '../../src/hub/horizon-plan';
import { DEFAULT_HUB_STRINGS as s } from '../../src/hub/hub-strings';
import { pathOrder } from '../../src/hub/path-order';

// The sandbox fixture: Voyage 1-6 (ids 452-457) on one path, the site order reversed (Voyage 6 first).
const ids = [452, 453, 454, 455, 456, 457];
const base: HubRow = {
  id: 0, fullname: '', summary: '', image: '', progress: 0, completed: false, lastaccess: 0, url: '', xp: 0, level: 0, gems: 0, gemstotal: 0,
  crystals: 0, stars: 0, trophies: [], state: 'open', reason: '',
};
const why = (k: number): string => `After “Voyage ${k}” is finished`;
const row = (id: number, more: Partial<HubRow> = {}): HubRow => ({ ...base, id, fullname: `Voyage ${id - 451}`, ...more });
type Step = { courseid: number; state: string; enter: boolean; reason: string };
const path = (steps: Step[]) => ({
  id: 95,
  name: 'Mooblox voyage (fixture)',
  steps: steps.map((st, order) => ({ ...st, name: `Voyage ${st.courseid - 451}`, order, enforced: !st.enter, progress: 0 })),
  links: steps.slice(1).map((st, i) => ({ from: steps[i]!.courseid, to: st.courseid })),
});
const mouth = { x: 0, z: 0, yaw: 0 };

/** The hub payload under a path lock, before Voyage 1 is finished (`done` courses finished). */
function hub(lock: 'open' | 'enrol' | 'hidden', done = 0) {
  const steps: Step[] = [];
  const courses: HubRow[] = [];
  ids.forEach((id, k) => {
    const state = k < done ? 'done' : k === done ? 'upnext' : 'waiting';
    const enter = k <= done || lock === 'open';
    if (!enter && lock === 'hidden') return;
    steps.push({ courseid: id, state, enter, reason: k > done ? why(k) : '' });
    courses.push(row(id, { state: k < done ? 'done' : enter ? 'open' : 'locked', completed: k < done, reason: enter ? '' : why(k) }));
  });
  return { courses: courses.reverse(), paths: [path(steps)] };
}

describe('pathOrder', () => {
  it('Not enrolled lock: 6 placeholders in path order, Voyage 1 lit and Next, 2-6 grey with Path flow reason', () => {
    const o = pathOrder(hub('enrol'));
    expect(plan(o.courses, mouth).map((p) => p.course)).toEqual(ids);
    expect(o.courses.map((c) => c.state)).toEqual(['open', 'locked', 'locked', 'locked', 'locked', 'locked']);
    expect(o.courses[1]!.reason).toBe('After “Voyage 1” is finished');
    expect(o.next).toEqual([452]);
    expect([...o.tags]).toEqual([[452, 'next']]);
    const rows = boardRows(o.courses, s, '', o.tags);
    expect(rows.map((r) => r.tag)).toEqual(['next', '', '', '', '', '']);
    expect(rows.filter((r) => r.state === 'locked').map((r) => r.reason)).toEqual([1, 2, 3, 4, 5].map(why));
  });

  it('Open lock: 6 placeholders all lit, 2-6 tagged Later', () => {
    const o = pathOrder(hub('open'));
    expect(o.courses.map((c) => c.id)).toEqual(ids);
    expect(o.courses.filter((c) => c.state === 'locked')).toEqual([]);
    expect(o.next).toEqual([452]);
    expect(boardRows(o.courses, s, '', o.tags).map((r) => r.tag)).toEqual(['next', 'later', 'later', 'later', 'later', 'later']);
  });

  it('Hidden lock: 1 placeholder from the path, 0 grey; finishing Voyage 1 adds Voyage 2 as Next', () => {
    const before = pathOrder(hub('hidden'));
    expect(before.courses.map((c) => [c.id, c.state])).toEqual([[452, 'open']]);
    expect(before.next).toEqual([452]);
    const after = pathOrder(hub('hidden', 1));
    expect(after.courses.map((c) => [c.id, c.state])).toEqual([[452, 'done'], [453, 'open']]);
    expect(after.next).toEqual([453]);
    expect([...after.tags]).toEqual([[453, 'next']]);
  });

  it('Next is the upnext course: finishing it moves Next on', () => {
    expect(pathOrder(hub('enrol', 1)).next).toEqual([453]);
    expect(pathOrder(hub('open', 3)).next).toEqual([455]);
  });

  it('keeps the courses off the path after it, in site order', () => {
    const h = hub('enrol');
    const o = pathOrder({ courses: [row(900, { fullname: 'Art' }), ...h.courses, row(800, { fullname: 'Maths' })], paths: h.paths });
    expect(o.courses.map((c) => c.id)).toEqual([...ids, 900, 800]);
  });

  it('no path: every course lit in site order, no Next, no tag', () => {
    const courses = [row(457), row(453), row(452, { state: 'done', completed: true })];
    const o = pathOrder({ courses, paths: [] });
    expect(o.courses).toEqual(courses);
    expect(o.next).toEqual([]);
    expect(o.tags.size).toBe(0);
    expect(o.courses.filter((c) => c.state === 'locked')).toEqual([]);
    expect(boardRows(o.courses, s, '', o.tags).map((r) => r.tag)).toEqual(['', '', '']);
  });

  it('two paths: Next is the one of the path the student was last on, and each path keeps its Next tag', () => {
    const step = (courseid: number, state: string): Step => ({ courseid, state, enter: true, reason: '' });
    const paths = [path([step(452, 'upnext'), step(453, 'waiting')]), path([step(454, 'done'), step(453, 'upnext')])];
    const rows = (algebra: number, volcanoes: number) => [row(452, { lastaccess: algebra }), row(453), row(454, { lastaccess: volcanoes, state: 'done' })];
    const o = pathOrder({ courses: rows(100, 200), paths });
    expect(o.next).toEqual([453, 452]);
    expect([...o.tags].sort()).toEqual([[452, 'next'], [453, 'next']]);
    expect(o.courses.map((c) => c.id)).toEqual([452, 453, 454]);
    expect(pathOrder({ courses: rows(300, 200), paths }).next).toEqual([452, 453]);
    expect(pathOrder({ courses: rows(0, 0), paths }).next).toEqual([452, 453]);
  });

  it('ignores a malformed path', () => {
    const courses = [row(452)];
    expect(pathOrder({ courses, paths: [null, { steps: 'x' }] })).toMatchObject({ courses, next: [] });
  });
});
