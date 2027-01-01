import { describe, expect, it } from 'vitest';
import { Trail, TRAIL } from '../../../src/sea/rare/trail';

describe('the way cut through the hung rain', () => {
  it('goes with the child, and forgets its oldest end by degrees', () => {
    const t = new Trail();
    t.start(0, 0, 0);
    for (let x = 0; x <= 100; x += 0.1) t.walk(x, 0, 0);
    expect(t.at[t.head * 4]).toBeCloseTo(100, 1);
    const old = Array.from({ length: TRAIL.fade }, (_, i) => t.at[((t.head + 1 + i) % TRAIL.slots) * 4 + 3]!);
    expect(old[0]).toBe(0);
    for (let i = 1; i < old.length; i++) expect(old[i]).toBeGreaterThan(old[i - 1]!);
    expect(t.at[((t.head + TRAIL.slots - 1) % TRAIL.slots) * 4 + 3]).toBe(1);
  });
});
