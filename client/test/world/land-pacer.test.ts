import { describe, expect, it } from 'vitest';
import { LAND_PACE, LandPacer } from '../../src/world/land-pacer';

/** Seconds on foot until something may happen; Infinity when nothing does for an hour. */
function wait(p: LandPacer, busy = false, port = false, calm = false): number {
  for (let t = 0; t < 3600; t++) {
    if (p.may) return t;
    p.step(1, true, busy, port, calm);
  }
  return Infinity;
}

describe("the land's pacer", () => {
  it('waits a minute or two after a landing, then three to five minutes between two moments', () => {
    for (const k of [0, 1]) {
      const p = new LandPacer(() => k);
      expect(wait(p)).toBeCloseTo(LAND_PACE.first[k]!, -1);
      p.begin('a');
      expect(wait(p)).toBe(Infinity);
      p.end('a');
      expect(wait(p)).toBe(LAND_PACE.gap[k]);
    }
  });

  it('leaves far more time in between for a child who asked for calm', () => {
    const p = new LandPacer(() => 0);
    p.begin('a');
    p.step(1, true, false, false, true);
    p.end('a');
    expect(wait(p, false, false, true)).toBe(LAND_PACE.gap[0] * LAND_PACE.calm);
  });

  it('holds while a menu or an activity is open, by the port and at sea', () => {
    expect(wait(new LandPacer(), true)).toBe(Infinity);
    expect(wait(new LandPacer(), false, true)).toBe(Infinity);
    const p = new LandPacer(() => 0);
    wait(p);
    p.step(1, true, true, false, false);
    expect(p.may).toBe(false);
    p.step(1, true, false, false, false);
    expect(p.may).toBe(true);
    p.step(1, false, false, false, false);
    expect(p.may).toBe(false);
  });

  it('lets one with its own reason begin unasked and holds back the rest; only what runs can end', () => {
    const p = new LandPacer(() => 0);
    p.step(1, true, false, false, false);
    p.begin('finish');
    p.end('animals');
    expect(p.running).toBe('finish');
    expect(wait(p)).toBe(Infinity);
    p.end('finish');
    expect(wait(p)).toBe(LAND_PACE.gap[0]);
  });
});
