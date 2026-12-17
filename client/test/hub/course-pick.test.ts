import { describe, expect, it } from 'vitest';
import { CoursePick, HINT_OUT, HOLD, outFrom, pickable } from '../../src/hub/course-pick';
import { plan } from '../../src/hub/horizon-plan';

const mouth = { x: 5, z: 5, yaw: 0 };
const courses = (n: number) => Array.from({ length: n }, (_, i) => ({ id: 50 + i }));
const at = (out: number) => ({ x: mouth.x, z: mouth.z + out });
const aimAt = (from: { x: number; z: number }, to: { x: number; z: number }) => Math.atan2(to.x - from.x, to.z - from.z);

/** Steps `rules` for `seconds` in 0.1 s steps; returns the first pick. */
function run(rules: CoursePick, seconds: number, boat: { x: number; z: number; yaw: number; afloat: boolean }, slots: ReturnType<typeof plan>, marked = false) {
  for (let t = 0; t < seconds; t += 0.1) {
    const p = rules.step(0.1, boat, slots, marked);
    if (p) return p;
  }
  return null;
}

describe('course-pick', () => {
  it('picks a placeholder the bow stays on for 1.5 s, up to 10 courses', () => {
    for (const n of [3, 10]) {
      const slots = plan(courses(n), mouth);
      const target = slots[n - 1]!;
      const from = at(40);
      const boat = { ...from, yaw: aimAt(from, target), afloat: true };
      expect(run(new CoursePick(mouth), HOLD - 0.3, boat, slots)).toBeNull();
      expect(run(new CoursePick(mouth), HOLD + 0.2, boat, slots)).toEqual({ course: target.course });
    }
  });

  it('never picks by heading inside the harbour, on foot, with a mark, or for a locked course', () => {
    const slots = plan(courses(3), mouth);
    const target = slots[1]!;
    const inside = at(-5);
    expect(run(new CoursePick(mouth), 3, { ...inside, yaw: aimAt(inside, target), afloat: true }, slots)).toBeNull();
    const out = at(30);
    const boat = { ...out, yaw: aimAt(out, target), afloat: true };
    expect(run(new CoursePick(mouth), 3, { ...boat, afloat: false }, slots)).toBeNull();
    expect(run(new CoursePick(mouth), 3, boat, slots, true)).toBeNull();
    expect(run(new CoursePick(mouth, (c) => c !== target.course), 3, boat, slots)).toBeNull();
  });

  it('restarts the hold when the bow swings to another placeholder', () => {
    const slots = plan(courses(3), mouth);
    const from = at(40);
    const rules = new CoursePick(mouth);
    const a = { ...from, yaw: aimAt(from, slots[0]!), afloat: true };
    const b = { ...from, yaw: aimAt(from, slots[2]!), afloat: true };
    expect(run(rules, 1, a, slots)).toBeNull();
    expect(run(rules, 1, b, slots)).toBeNull();
    expect(run(rules, 0.7, b, slots)).toEqual({ course: slots[2]!.course });
  });

  it('over 10 courses: heading picks nothing; past 100 m with no mark it asks for a pick', () => {
    const slots = plan(courses(12), mouth);
    const target = slots[5]!;
    const rules = new CoursePick(mouth);
    const near = at(HINT_OUT - 10);
    expect(run(rules, 3, { ...near, yaw: aimAt(near, target), afloat: true }, slots)).toBeNull();
    expect(rules.hint).toBe(false);
    const far = at(HINT_OUT + 10);
    expect(run(rules, 3, { ...far, yaw: aimAt(far, target), afloat: true }, slots)).toBeNull();
    expect(rules.hint).toBe(true);
    rules.step(0.1, { ...far, yaw: 0, afloat: true }, slots, true);
    expect(rules.hint).toBe(false);
  });

  it('measures out to sea from the harbour mouth', () => {
    expect(outFrom(mouth, at(25))).toBeCloseTo(25);
    expect(outFrom({ x: 0, z: 0, yaw: Math.PI / 2 }, { x: 10, z: 3 })).toBeCloseTo(10);
  });

  it('refuses a locked course', () => {
    expect(pickable('open')).toBe(true);
    expect(pickable('done')).toBe(true);
    expect(pickable('locked')).toBe(false);
  });
});
