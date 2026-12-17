import { describe, expect, it } from 'vitest';
import { SPY_CONE, spyAim } from '../../src/ui/spyglass-aim';

const eye = { x: 0, z: 0 };
const north = { x: 0, z: 1 };

describe('spyglass aim', () => {
  it('names the island in the lens, none behind, past range or outside the cone', () => {
    const at = (deg: number, d: number, r = 0) => ({ x: Math.sin((deg * Math.PI) / 180) * d, z: Math.cos((deg * Math.PI) / 180) * d, r });
    expect(spyAim(eye, north, [at(3, 200)])).toBe(0);
    expect(spyAim(eye, north, [at(180, 200)])).toBeNull();
    expect(spyAim(eye, north, [at(0, 700)])).toBeNull();
    expect(spyAim(eye, north, [at((SPY_CONE * 180) / Math.PI + 2, 200)])).toBeNull();
    // A wide island counts from its edge: 20° off centre but 80 m across at 200 m.
    expect(spyAim(eye, north, [at(20, 200, 80)])).toBe(0);
  });

  it('picks the closest to the line of sight, the nearer on a tie, never the island underfoot', () => {
    const t = [{ x: 10, z: 200 }, { x: 2, z: 300 }, { x: 0, z: 100 }, { x: 0, z: 5, r: 40 }];
    expect(spyAim(eye, north, t)).toBe(2);
    expect(spyAim(eye, north, [{ x: 0, z: 300 }, { x: 0, z: 150 }])).toBe(1);
    expect(spyAim(eye, north, [{ x: 0, z: 5, r: 40 }])).toBeNull();
  });

  it('keeps the island it named until it is two cones off', () => {
    const at = (deg: number, d: number) => ({ x: Math.sin((deg * Math.PI) / 180) * d, z: Math.cos((deg * Math.PI) / 180) * d });
    const cone = (SPY_CONE * 180) / Math.PI;
    const t = [at(cone * 1.5, 200), at(cone * 0.5, 300)];
    expect(spyAim(eye, north, t)).toBe(1);
    expect(spyAim(eye, north, t, undefined, undefined, 0)).toBe(0);
    expect(spyAim(eye, north, [at(cone * 2.5, 200), at(cone * 0.5, 300)], undefined, undefined, 0)).toBe(1);
    expect(spyAim(eye, north, [at(cone * 1.5, 200)], undefined, undefined, 0)).toBe(0);
    expect(spyAim(eye, north, [at(cone * 1.5, 200)])).toBeNull();
  });
});
