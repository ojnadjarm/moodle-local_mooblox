import { describe, expect, it } from 'vitest';
import { shownCounts } from '../../src/sea/sea-hud';

describe('sea HUD counters follow the course rewards (T2735)', () => {
  const none = { star: 0, gem: 0, chest: 0, fish: 0, spot: 0 };
  const some = { star: 0, gem: 0, chest: 0, fish: 2, spot: 3 };

  it('XP off: no counter at all, not even the finds on the Logbook button (T2764)', () => {
    for (const values of [none, some, { ...some, star: 4, gem: 1, chest: 1 }]) {
      expect(shownCounts(values, false)).toEqual([]);
    }
  });

  it('XP on: the full row, zeros included, as before', () => {
    expect(shownCounts(none, true).map((c) => c.id)).toEqual(['star', 'gem', 'chest', 'fish', 'spot']);
    expect(shownCounts(some, true).find((c) => c.id === 'fish')).toEqual({ id: 'fish', n: 2 });
  });

  it('rewards not known yet: no counter at all', () => {
    expect(shownCounts(some, null)).toEqual([]);
  });
});
