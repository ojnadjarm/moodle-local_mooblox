import { describe, expect, it } from 'vitest';
import { nextCourses, pathDone } from '../../src/travel/path-voyage';

// The sandbox fixture: Voyage 1-6 (ids 452-457) on one path.
const ids = [452, 453, 454, 455, 456, 457];
const why = (k: number): string => `After “Voyage ${k}” is finished`;
const step = (id: number, order: number, more: Record<string, unknown> = {}) => ({ courseid: id, name: `Voyage ${id - 451}`, order, state: 'waiting', reason: '', enforced: false, enter: true, progress: 0, ...more });
const chain = (steps: ReturnType<typeof step>[]) => ({ id: 95, name: 'Mooblox voyage (fixture)', steps, links: steps.slice(1).map((s, i) => ({ from: steps[i]!.courseid, to: s.courseid })) });

/** The path as `get_hub` sends it under a lock, before Voyage 1 is finished (`done` courses finished). */
function paths(lock: 'open' | 'enrol' | 'hidden', done = 0) {
  const steps = ids.flatMap((id, k) => {
    const state = k < done ? 'done' : k === done ? 'upnext' : 'waiting';
    const open = k <= done || lock === 'open';
    if (!open && lock === 'hidden') return [];
    return [step(id, k, { state, enter: open, enforced: !open, reason: open ? '' : why(k) })];
  });
  return [chain(steps)];
}

describe('nextCourses', () => {
  it("gives the path's link target from the course the student is in", () => {
    const next = nextCourses(paths('open'), 452);
    expect(next.map((s) => s.course)).toEqual([453]);
    expect(next[0]).toMatchObject({ name: 'Voyage 2', enter: true, reason: '' });
  });

  it('follows the links in path order, not the order the steps come in', () => {
    const p = paths('open')[0]!;
    const shuffled = [{ ...p, steps: [...p.steps].reverse() }];
    expect(nextCourses(shuffled, 454).map((s) => s.course)).toEqual([455]);
  });

  it('gives each branch of a fork, in path order, at most 3', () => {
    const steps = ids.map((id, k) => step(id, k));
    const fork = { id: 1, name: 'Fork', steps, links: [457, 454, 456, 455, 453].map((to) => ({ from: 452, to })) };
    expect(nextCourses([fork], 452).map((s) => s.course)).toEqual([453, 454, 455]);
  });

  it('gives none on the last course of a path', () => {
    expect(nextCourses(paths('open'), 457)).toEqual([]);
  });

  it('gives none in a course off the path, without a path, or on a malformed payload', () => {
    expect(nextCourses(paths('open'), 90)).toEqual([]);
    expect(nextCourses([], 452)).toEqual([]);
    expect(nextCourses([null, { steps: 'x' }, 7], 452)).toEqual([]);
  });

  it("is grey with Path flow's reason when Moodle does not let the student in (Not enrolled)", () => {
    const next = nextCourses(paths('enrol'), 452);
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ course: 453, enter: false, reason: why(1) });
  });

  it('gives none for a step the server left out (Hidden lock), and the next once it opens', () => {
    expect(nextCourses(paths('hidden'), 452)).toEqual([]);
    expect(nextCourses(paths('hidden', 1), 452)).toMatchObject([{ course: 453, enter: true, state: 'upnext' }]);
  });

  it('walks the path order when the path has no links', () => {
    const p = { ...paths('open')[0]!, links: [] };
    expect(nextCourses([p], 453).map((s) => s.course)).toEqual([454]);
    expect(nextCourses([p], 457)).toEqual([]);
  });

  it('passes over a course done before, and offers what is open first', () => {
    const a = chain([step(452, 0, { state: 'done' }), step(453, 1, { state: 'done' }), step(454, 2, { state: 'waiting', enter: false })]);
    const b = chain([step(452, 0, { state: 'done' }), step(455, 1, { state: 'upnext' })]);
    expect(nextCourses([a, b], 452).map((s) => [s.course, s.enter])).toEqual([[455, true], [454, false]]);
    expect(nextCourses([chain([step(452, 0, { state: 'done' }), step(453, 1, { state: 'done' })])], 452)).toEqual([]);
  });

  it('a fork of one path never crowds out the next course of another', () => {
    const fork = { steps: [452, 453, 454, 456].map((c, i) => step(c, i)), links: [453, 454, 456].map((to) => ({ from: 452, to })) };
    expect(nextCourses([fork, chain([step(452, 0), step(455, 1)])], 452).map((s) => s.course)).toEqual([453, 455, 454]);
  });

  it('gives each course once over two paths', () => {
    const a = chain([step(452, 0), step(453, 1)]);
    const b = chain([step(452, 0), step(453, 1), step(454, 2)]);
    expect(nextCourses([a, b], 452).map((s) => s.course)).toEqual([453]);
  });
});

describe('pathDone', () => {
  it('is true once the path counts the course done, false before and off a path', () => {
    expect(pathDone(paths('enrol'), 452)).toBe(false);
    expect(pathDone(paths('enrol', 1), 452)).toBe(true);
    expect(pathDone(paths('enrol', 1), 90)).toBe(false);
    expect(pathDone([], 452)).toBe(false);
  });
});
