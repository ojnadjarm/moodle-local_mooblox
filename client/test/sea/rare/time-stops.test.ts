import { describe, expect, it } from 'vitest';
import { TimeStops, type StoppedWorld } from '../../../src/sea/rare/time-stops';
import { Climate } from '../../../src/world/climate';
import { HomeWorks } from '../../../src/world/clockwork';

function rain(at = { x: 0, y: 0, z: 12 }) {
  const climate = new Climate();
  Object.assign(climate.now, { sky: 'rain', rain: 0.9, dark: 0 });
  const works = new HomeWorks();
  const world = { climate, works, camera: { sight: null }, low: true, still: false, kid: () => at, clock: () => ({ kind: 'timekeeper', x: 0, y: 0, z: 0, yaw: 0 }), ground: () => 0, px: () => 500, splash: () => undefined, play: () => undefined } as unknown as StoppedWorld;
  const time = new TimeStops(world);
  const run = (s: number, leave = false): boolean => {
    let on = true;
    for (let t = 0; t < s && on; t += 1 / 30) on = time.step(1 / 30, leave);
    return on;
  };
  return { time, climate, works, run };
}

describe('time stops', () => {
  it('comes in real rain by day only', () => {
    const { time, climate } = rain();
    expect(time.cause()).toBe(true);
    Object.assign(climate.now, { rain: 0.2 });
    expect(time.cause()).toBe(false);
  });

  it('stands still until the wheel is pushed, then the rain falls again', () => {
    const { time, climate, works, run } = rain();
    time.begin();
    run(5);
    expect([time.pace, time.met, climate.seen.rain]).toEqual([0, true, 0]);
    expect(time.wheel).not.toBeNull();
    time.push();
    expect(run(6)).toBe(false);
    expect([time.pace, climate.seen.rain, works.jam.k, time.wheel]).toEqual([1, 0.9, 0, null]);
    expect(works.jam.turned).toBeCloseTo(1.3);
  });

  it('goes on by itself when nobody pushes, and softly when the child leaves', () => {
    const a = rain();
    a.time.begin();
    expect(a.run(70)).toBe(true);
    expect(a.run(15)).toBe(false);
    const b = rain();
    b.time.begin();
    b.run(5);
    b.time.step(1 / 30, true);
    expect(b.time.pace).toBeGreaterThan(0);
    expect(b.time.pace).toBeLessThan(0.1);
    expect(b.run(3, true)).toBe(false);
  });
});
