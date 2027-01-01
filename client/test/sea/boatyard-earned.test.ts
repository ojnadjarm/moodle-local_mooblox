import { describe, expect, it } from 'vitest';
import type { EarnedPart } from '../../src/domain/rewards';
import { DEFAULT_BOAT, type BoatLook } from '../../src/sea/boat-look';
import { DEFAULT_YARD_STRINGS, yardGroups } from '../../src/sea/boatyard-tiles';

const tiles = (tab: 'boat' | 'front' | 'extras', earned: readonly EarnedPart[], look: BoatLook = DEFAULT_BOAT) =>
  yardGroups({ words: DEFAULT_YARD_STRINGS, sitters: null as never, earned, look: () => look, keep: () => undefined, draw: () => undefined })[tab].tiles.map((t) => (t.locked ? `${t.name}: ${t.locked}` : t.name));
const free = ['Sailing boat', 'Outrigger', 'Paddle boat'];

describe('the parts to earn in the boatyard', () => {
  it('stay away where nothing is earned, but never the one on the boat', () => {
    expect(tiles('boat', [])).toEqual(free);
    expect(tiles('front', [])).toEqual(['Dragon', 'Plain']);
    expect(tiles('extras', [])).toEqual(['Lanterns', 'Bunting', "Pet's bed"]);
    expect(tiles('boat', [], { ...DEFAULT_BOAT, type: 'tallship' })).toEqual([...free, 'Tall ship']);
  });

  it('say how many level-ups are left', () => {
    const earned = [{ part: 'tallship', owned: true, left: 0 }, { part: 'narwhal', owned: false, left: 1 }, { part: 'skyboat', owned: false, left: 5 }];
    expect(tiles('boat', earned)).toEqual([...free, 'Tall ship', 'Narwhal: Level up one more time', 'Sky boat: Level up 5 more times']);
  });

  it('a narwhal keeps its own face', () => {
    expect(tiles('front', [], { ...DEFAULT_BOAT, type: 'narwhal' })).toEqual(['Narwhal']);
  });
});
