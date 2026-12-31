import { describe, expect, it } from 'vitest';
import { CompletionState, CompletionTracking, type Section } from '../../src/domain/types';
import { flagsOf, flagSpots, mouthClear, MOST_FLAGS, plazaFlags, STRING } from '../../src/sea/guardians';
import { wallParts } from '../../src/sea/harbour-wall';
import { mergeParts } from '../../src/sea/creatures';

const section = (n: number, done: number, untracked = 0): Section =>
  ({
    id: 1,
    available: true,
    activities: Array.from({ length: n + untracked }, (_, i) => ({ completion: { tracking: i < n ? CompletionTracking.Automatic : CompletionTracking.None, state: i < done ? CompletionState.Complete : CompletionState.Incomplete } })),
  }) as unknown as Section;

describe('the harbour mouth', () => {
  it('hangs one flag per activity that can be finished, in colour when it is', () => {
    expect(flagsOf(section(5, 2, 3))).toEqual([true, true, false, false, false]);
    expect(flagsOf(null)).toEqual([]);
  });

  it('shows the share done of a section longer than the strings, all in colour only at the end', () => {
    expect(flagsOf(section(80, 40)).filter(Boolean)).toHaveLength(MOST_FLAGS / 2);
    expect(flagsOf(section(80, 79)).filter(Boolean)).toHaveLength(MOST_FLAGS - 1);
    expect(flagsOf(section(80, 80)).every(Boolean)).toBe(true);
  });

  it("hangs one flag per section that can be finished over a plaza's port, a closed one's plain", () => {
    const closed = { ...section(0, 0), available: false, slots: 4 };
    expect(plazaFlags([section(3, 3), section(3, 2), section(0, 0, 2), closed])).toEqual([true, false, false]);
    expect(plazaFlags(Array.from({ length: 52 }, (_, k) => section(2, k < 51 ? 2 : 0))).filter(Boolean)).toHaveLength(MOST_FLAGS - 1);
  });

  it('keeps every flag between the towers, apart from the next, over the mast of a boat', () => {
    for (let n = 1; n <= MOST_FLAGS; n++) {
      const spots = flagSpots(n);
      expect(spots).toHaveLength(n);
      for (const s of spots) expect(Math.abs(s.v) + s.w / 2).toBeLessThan(STRING.v);
      for (let i = 1; i < n; i++) if (spots[i]!.row === spots[i - 1]!.row) expect(spots[i]!.v - spots[i - 1]!.v).toBeGreaterThan(spots[i]!.w);
      expect(mouthClear(n)).toBeGreaterThan(6);
    }
  });

  it('builds the wall and towers with every beast, ready to merge', () => {
    for (const beast of ['owl', 'fox', 'bear', 'dragon', 'whale'] as const) {
      const { solid, trim } = wallParts(26, beast);
      for (const g of [mergeParts(solid), mergeParts(trim)]) {
        const p = g.getAttribute('position');
        for (const a of ['normal', 'color', 'surface']) expect(g.getAttribute(a).count).toBe(p.count);
        expect(Array.from(p.array as Float32Array).every(Number.isFinite)).toBe(true);
      }
    }
  });
});
