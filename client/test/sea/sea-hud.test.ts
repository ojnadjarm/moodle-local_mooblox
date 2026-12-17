import { describe, expect, it } from 'vitest';
import { shownCounts } from '../../src/sea/sea-hud';

describe('sea HUD counters follow the course rewards (T2735)', () => {
  const none = { star: 0, gem: 0, chest: 0, fish: 0, spot: 0 };
  const some = { star: 0, gem: 0, chest: 0, fish: 2, spot: 3 };

  it('XP off: no star, gem or chest counter and no counter shows 0', () => {
    for (const values of [none, some, { ...some, star: 4, gem: 1, chest: 1 }]) {
      const shown = shownCounts(values, false);
      expect(shown.map((c) => c.id)).not.toContain('star');
      expect(shown.map((c) => c.id)).not.toContain('gem');
      expect(shown.map((c) => c.id)).not.toContain('chest');
      expect(shown.every((c) => c.n > 0)).toBe(true);
    }
  });

  it('XP off: nothing before the first find, then only the kinds found', () => {
    expect(shownCounts(none, false)).toEqual([]);
    expect(shownCounts({ ...none, spot: 1 }, false)).toEqual([{ id: 'spot', n: 1 }]);
    expect(shownCounts(some, false)).toEqual([
      { id: 'fish', n: 2 },
      { id: 'spot', n: 3 },
    ]);
  });

  it('XP on: the full row, zeros included, as before', () => {
    expect(shownCounts(none, true).map((c) => c.id)).toEqual(['star', 'gem', 'chest', 'fish', 'spot']);
    expect(shownCounts(some, true).find((c) => c.id === 'fish')).toEqual({ id: 'fish', n: 2 });
  });

  it('rewards not known yet: no counter at all', () => {
    expect(shownCounts(some, null)).toEqual([]);
  });
});
