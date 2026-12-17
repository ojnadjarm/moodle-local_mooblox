import { describe, expect, it } from 'vitest';
import { Hop, HOP } from '../../src/travel/hop';

const run = (h: Hop, seconds: number, built: boolean, x = 0, z = 0): string[] => {
  const out: string[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    const e = h.step(1 / 60, built, x, z);
    if (e) out.push(e);
  }
  return out;
};

describe('keeper hop', () => {
  it('twirls at least the cast time even when the island is built', () => {
    const h = new Hop(3, { x: 0, z: 0 });
    run(h, HOP.cast - 0.1, true);
    expect(h.phase).toBe('cast');
    expect(h.white).toBe(0);
    run(h, 0.15, true);
    expect(h.phase).toBe('white');
  });

  it('keeps twirling until the island is built, pinning its build', () => {
    const h = new Hop(3, { x: 0, z: 0 });
    run(h, 5, false);
    expect(h.phase).toBe('cast');
    expect(h.pinning).toBe(true);
    run(h, 0.05, true);
    expect(h.phase).toBe('white');
    expect(h.pinning).toBe(true);
  });

  it('lands once at full white, then clears', () => {
    const h = new Hop(3, { x: 0, z: 0 });
    const events = run(h, HOP.cast + HOP.whiteIn + HOP.whiteOut + 0.2, true);
    expect(events).toEqual(['land']);
    expect(h.phase).toBe('done');
    expect(h.over).toBe(true);
    expect(h.white).toBe(0);
  });

  it('is cancelled by walking away during the cast', () => {
    const h = new Hop(3, { x: 0, z: 0 });
    run(h, 0.5, false, 1, 0);
    expect(h.phase).toBe('cast');
    expect(run(h, 0.1, true, HOP.walkAway + 0.1, 0)).toEqual([]);
    expect(h.phase).toBe('cancelled');
    expect(h.pinning).toBe(false);
  });

  it('cancel stops a cast but not a hop already whiting out', () => {
    const a = new Hop(1, { x: 0, z: 0 });
    a.cancel();
    expect(a.over).toBe(true);
    const b = new Hop(1, { x: 0, z: 0 });
    run(b, HOP.cast + 0.1, true);
    b.cancel();
    expect(b.phase).toBe('white');
  });
});
