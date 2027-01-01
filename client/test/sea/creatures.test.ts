import { describe, expect, it } from 'vitest';
import { bottleGeometry, chestGeometry, flyingFishGeometry, dolphinGeometry, FISH, fishGeometry, gullBody, gullWing, mergeParts, sandbarParts, turtleGeometry, whaleGeometry } from '../../src/sea/creatures';
import { DEFAULT_BOAT } from '../../src/sea/boat-look';
import { CAMPUS } from '../../src/world/look';
import { rockArch } from '../../src/world/stones';
import { boatGeometry, flagGeometry } from '../../src/sea/boat-model';

describe('sea art', () => {
  it('builds every creature, find and sight as one merged mesh with the scenery attributes', () => {
    const all = [
      ...FISH.map(fishGeometry),
      dolphinGeometry(),
      whaleGeometry(),
      turtleGeometry(),
      gullBody(),
      gullWing(1),
      chestGeometry(),
      bottleGeometry(),
      flyingFishGeometry(),
      mergeParts(sandbarParts()),
      mergeParts([rockArch(CAMPUS.palette)]),
    ];
    for (const g of all) {
      expect(g.getAttribute('position').count).toBeGreaterThan(0);
      for (const a of ['normal', 'color', 'sway', 'surface']) expect(g.getAttribute(a)).toBeTruthy();
    }
  });

  it('keeps the boat under 3k triangles with a role per vertex', () => {
    const { geometry, roles } = boatGeometry(DEFAULT_BOAT);
    const n = geometry.getAttribute('position').count;
    expect(roles.length).toBe(n);
    expect(n / 3).toBeLessThan(3000);
    expect(flagGeometry().getAttribute('uv').count).toBe(45);
  });
});
