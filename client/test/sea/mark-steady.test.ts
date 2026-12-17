import { describe, expect, it } from 'vitest';
import { MarkSteady, type SteadyMark } from '../../src/sea/mark-steady';

const HALF = Math.PI / 2;
const DT = 1 / 60;
/** The bar at 1366: 440 px for HALF either side of the bow. */
const PX = 220 / HALF;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** Runs frames of a kid at `at(t)` (x, z) heading `heading(t)` toward an activity at the origin; returns every frame's mark. */
function play(seconds: number, at: (t: number) => { x: number; z: number }, heading: (t: number) => number, near?: number, s = new MarkSteady()): SteadyMark[] {
  const out: SteadyMark[] = [];
  for (let t = 0; t < seconds; t += DT) {
    const k = at(t);
    out.push(s.step(DT, { bearing: Math.atan2(-k.x, -k.z), name: 'Rock book', metres: Math.hypot(k.x, k.z), ...(near === undefined ? {} : { near }) }, heading(t), HALF));
  }
  return out;
}

/** Biggest frame-to-frame move of the pill on the bar (px; a pinned end counts as the bar's end). */
const worstStep = (marks: readonly SteadyMark[]): number => {
  const x = (m: SteadyMark): number => (m.edge !== 0 ? -m.edge * HALF : Math.max(-HALF, Math.min(HALF, m.off))) * PX;
  let worst = 0;
  for (let i = 1; i < marks.length; i++) worst = Math.max(worst, Math.abs(x(marks[i]!) - x(marks[i - 1]!)));
  return worst;
};
const flips = <T>(marks: readonly SteadyMark[], f: (m: SteadyMark) => T): number => marks.filter((m, i) => i > 0 && f(m) !== f(marks[i - 1]!)).length;

describe('the Next mark stays calm up to the activity (T2736)', () => {
  it('walking straight over the activity the pill glides, never whips round the bar', () => {
    // From 20 m in front (z+) at 4.5 m/s through the spot and 12 m past it, heading at it (yaw π: toward -z).
    const marks = play(7, (t) => ({ x: 0.3, z: 20 - 4.5 * t }), () => Math.PI);
    expect(worstStep(marks)).toBeLessThan(12);
    expect(flips(marks, (m) => m.edge)).toBeLessThanOrEqual(1);
  });

  it('with the activity astern a little sway never flips the pill end to end', () => {
    const marks = play(4, (t) => ({ x: Math.sin(t * 9) * 1.5, z: -8 }), () => Math.PI);
    expect(flips(marks, (m) => m.edge)).toBe(0);
    expect(worstStep(marks)).toBeLessThan(12);
  });

  it('dead ahead the green does not flicker on a swaying walk', () => {
    const marks = play(4, (t) => ({ x: Math.sin(t * 7) * 3, z: 25 }), () => Math.PI);
    expect(flips(marks, (m) => m.ahead)).toBeLessThanOrEqual(1);
  });

  it('the metres shown do not flicker on a boundary', () => {
    const marks = play(4, (t) => ({ x: 0, z: 25 + Math.sin(t * 8) * 0.8 }), () => Math.PI);
    expect(flips(marks, (m) => m.metres)).toBeLessThanOrEqual(1);
  });

  it('at the activity the mark says here and holds, and lets go only a step further out', () => {
    const marks = play(6, (t) => ({ x: 2.5 * Math.sin(t * 3), z: 2.5 * Math.cos(t * 3) }), () => Math.PI);
    expect(marks.slice(1).every((m) => m.here && m.ahead)).toBe(true);
    expect(worstStep(marks.slice(1))).toBeLessThan(12);
    const s = new MarkSteady();
    play(1, () => ({ x: 0, z: 3 }), () => Math.PI, undefined, s);
    expect(play(0.1, () => ({ x: 0, z: 5 }), () => Math.PI, undefined, s).at(-1)!.here).toBe(true);
    expect(play(0.1, () => ({ x: 0, z: 9 }), () => Math.PI, undefined, s).at(-1)!.here).toBe(false);
  });

  it('afloat the port mark holds here from the mouth to the berth', () => {
    const marks = play(3, (t) => ({ x: 0, z: 8 - 6 * t }), () => Math.PI, 12);
    expect(marks.every((m) => m.here)).toBe(true);
  });

  it('a camera turn moves the pill at once, and a new target snaps to its own bearing', () => {
    const s = new MarkSteady();
    const a = s.step(DT, { bearing: 0, name: 'A', metres: 40 }, 0, HALF);
    const b = s.step(DT, { bearing: 0, name: 'A', metres: 40 }, 0.8, HALF);
    expect(wrap(b.off - a.off)).toBeCloseTo(-0.8, 5);
    const c = s.step(DT, { bearing: 1.2, name: 'B', metres: 40 }, 0.8, HALF);
    expect(c.off).toBeCloseTo(0.4, 5);
  });
});
