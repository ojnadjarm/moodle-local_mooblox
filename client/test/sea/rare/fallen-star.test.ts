import { describe, expect, it } from 'vitest';
import { FallenStar, inSight, type StarWorld } from '../../../src/sea/rare/fallen-star';
import { Climate } from '../../../src/world/climate';
import { GROUND_UNIFORMS } from '../../../src/world/climate-look';

function winter() {
  const climate = new Climate();
  Object.assign(climate.now, { season: 3, sky: 'fair', dark: 0.5, lying: 0.8, cloud: 0, snow: 0 });
  const seen = { taken: 0, wonder: null as unknown };
  const world = { climate, camera: { sight: null, up: 0, untouched: 9 }, low: true, still: false, kid: () => ({ x: 0, y: 0, z: 0 }), lawn: () => ({ x: 10, y: 0, z: 0 }), px: () => 500, splash: () => undefined, play: () => undefined, wonder: (at: unknown) => void (seen.wonder = at), taken: () => void seen.taken++ } as unknown as StarWorld;
  const star = new FallenStar(world);
  const run = (s: number, leave = false): boolean => {
    let on = true;
    for (let t = 0; t < s && on; t += 1 / 30) on = star.step(1 / 30, leave);
    return on;
  };
  return { star, climate, seen, run };
}
const bare = (): number => GROUND_UNIFORMS.uDry.value.z;

describe('a star comes down', () => {
  it('needs a clear winter dusk over lying snow', () => {
    const { star, climate } = winter();
    expect(star.cause()).toBe(true);
    for (const no of [{ season: 1 }, { dark: 0.1 }, { lying: 0 }, { snow: 0.5 }, { cloud: 0.9 }]) {
      const was = { ...climate.now };
      Object.assign(climate.now, no);
      expect(star.cause()).toBe(false);
      Object.assign(climate.now, was);
    }
  });

  it('melts the snow, is taken, and the snow closes again', () => {
    const { star, climate, seen, run } = winter();
    star.begin();
    run(14);
    expect([star.met, climate.dwell]).toEqual([true, true]);
    expect(seen.wonder).not.toBeNull();
    expect(bare()).toBeGreaterThan(2);
    star.take();
    star.take();
    expect(seen.taken).toBe(1);
    expect(run(20)).toBe(false);
    expect([bare(), climate.dwell, seen.wonder, star.lamp.light]).toEqual([0, false, null, [0, 0, 0]]);
  });

  it('goes by itself when left alone, and softly within seconds when the child leaves in any part of it', () => {
    const a = winter();
    a.star.begin();
    expect(a.run(90)).toBe(true);
    expect(a.run(30)).toBe(false);
    for (const at of [1, 5, 9, 20]) {
      const b = winter();
      b.star.begin();
      b.run(at);
      const was = bare();
      b.star.step(1 / 30, true);
      expect(Math.abs(bare() - was)).toBeLessThan(0.2);
      expect(b.run(7, true)).toBe(false);
      expect(bare()).toBe(0);
    }
  });

  it('lies where the child sees it: no tree and no wall between', () => {
    const [kid, at] = [{ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }];
    const open = { resolve: () => null as never, cast: () => null };
    const tree = (x: number, z: number, pine = false) => [{ x, z, pine }];
    expect(inSight(kid, at, [], open)).toBe(true);
    expect(inSight(kid, at, tree(5, 0.3), open)).toBe(false);
    expect(inSight(kid, at, tree(5, 1.5), open)).toBe(true);
    expect(inSight(kid, at, tree(5, 1.5, true), open)).toBe(false);
    expect(inSight(kid, at, tree(-3, 0), open)).toBe(false);
    expect(inSight(kid, at, tree(14, 0), open)).toBe(true);
    expect(inSight(kid, at, [], { ...open, cast: () => ({ distance: 4, up: 0 }) as never })).toBe(false);
  });
});
