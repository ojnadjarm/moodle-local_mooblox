import { describe, expect, it } from 'vitest';
import { plan as horizon } from '../../src/hub/horizon-plan';
import { hitAt } from '../../src/sea/chart-plan';
import { bearingFrom, named, NAMED_MAX, plan, readPaths, search } from '../../src/sea/world-chart-plan';

const mouth = { x: 12, z: -40, yaw: 0.7 };
const home = { x: 0, z: -90, radius: 40 };
const row = (id: number, state: 'open' | 'locked' | 'done' = 'open', reason = '') => ({ id, fullname: `Course ${id}`, state, reason });
const step = (courseid: number, order: number) => ({ courseid, name: '', order, state: 'open', reason: '', enforced: false, enter: true, progress: 0 });

describe('world chart plan (L7)', () => {
  it('puts every course on its horizon slot, chart bearing = sea bearing', () => {
    for (const n of [1, 3, 10, 12, 40, 100]) {
      const courses = Array.from({ length: n }, (_, i) => row(100 + i));
      const slots = horizon(courses, mouth);
      const w = plan({ courses, paths: [] }, slots, home, mouth);
      expect(w.stops).toHaveLength(n);
      w.stops.forEach((s, i) => {
        expect([s.x, s.z]).toEqual([slots[i]!.x, slots[i]!.z]);
        expect(Math.abs(s.bearing - slots[i]!.bearing)).toBeLessThan(1e-9);
        expect(Math.abs(bearingFrom(mouth, slots[i]!) - slots[i]!.bearing)).toBeLessThan(1e-9);
      });
    }
  });

  it('keeps a locked course grey with its reason and leaves out a course with no slot (hidden by its path)', () => {
    const courses = [row(1, 'done'), row(2, 'locked', 'After “1” is finished'), row(3)];
    const slots = horizon(courses.filter((c) => c.id !== 3), mouth);
    const w = plan({ courses, paths: [] }, slots, home, mouth);
    expect(w.stops.map((s) => [s.course, s.state, s.reason])).toEqual([
      [1, 'done', ''],
      [2, 'locked', 'After “1” is finished'],
    ]);
  });

  it('draws a path from the harbour mouth along its links, skipping hidden steps; no path, no route', () => {
    const courses = [row(1), row(2), row(3), row(4)];
    const slots = horizon(courses.slice(0, 3), mouth);
    const paths = [{ id: 1, name: 'P', steps: [step(2, 1), step(1, 0), step(3, 2), step(4, 3)], links: [{ from: 1, to: 2 }, { from: 2, to: 3 }, { from: 3, to: 4 }] }];
    const w = plan({ courses, paths }, slots, home, mouth);
    expect(w.routes).toHaveLength(3);
    expect(w.routes[0]).toEqual([{ x: mouth.x, z: mouth.z }, { x: slots[0]!.x, z: slots[0]!.z }]);
    expect(w.routes[2]).toEqual([{ x: slots[1]!.x, z: slots[1]!.z }, { x: slots[2]!.x, z: slots[2]!.z }]);
    const noLinks = plan({ courses, paths: [{ ...paths[0], links: [] }] }, slots, home, mouth);
    expect(noLinks.routes).toHaveLength(3);
    expect(plan({ courses, paths: [] }, slots, home, mouth).routes).toEqual([]);
  });

  it('reads malformed paths without throwing', () => {
    expect(readPaths([null, 3, { name: 'x', steps: [{ courseid: 'a' }], links: [{}] }])).toEqual([{ name: 'x', steps: [], links: [] }]);
  });

  it('finds courses by name, any case, accents ignored', () => {
    const courses = [row(1), { ...row(2), fullname: 'Ciencias Naturales' }, { ...row(3), fullname: 'Música' }];
    const w = plan({ courses, paths: [] }, horizon(courses, mouth), home, mouth);
    expect(search(w.stops, 'musica').map((s) => s.course)).toEqual([3]);
    expect(search(w.stops, ' NAT').map((s) => s.course)).toEqual([2]);
    expect(search(w.stops, '')).toHaveLength(3);
  });
});

describe('world chart names and taps (L7)', () => {
  const courses = Array.from({ length: 40 }, (_, i) => row(100 + i));
  const w = plan({ courses, paths: [] }, horizon(courses, mouth), home, mouth);

  it('names the found courses (at most 12), the marked one and the one the student is in', () => {
    expect([...named(w.stops, '', null, null)]).toEqual([]);
    expect([...named(w.stops, '', 105, 120)].sort()).toEqual([105, 120]);
    expect(named(w.stops, 'Course 1', null, null).size).toBe(NAMED_MAX);
    expect([...named(w.stops, 'Course 139', 999, null)]).toEqual([139]);
  });

  it('a tap lands on the nearest glyph within its reach, else nothing', () => {
    const hits = [{ x: 0, y: 0, r: 10, id: 'a' }, { x: 12, y: 0, r: 10, id: 'b' }];
    expect(hitAt(hits, 7, 0)?.id).toBe('b');
    expect(hitAt(hits, 2, 3)?.id).toBe('a');
    expect(hitAt(hits, 40, 0)).toBeNull();
  });
});
