import { describe, expect, it } from 'vitest';
import { CLUMP, SeaGarden } from '../../src/sea/sea-garden';
import type { SeaEnv } from '../../src/sea/sea-life';
import { MaterialKit } from '../../src/world/material-kit';

const ISLANDS = [{ index: 0, x: 0, z: 0, radius: 24 }, { index: 1, x: 70, z: 0, radius: 18 }, { index: 2, x: 0, z: 64, radius: 30 }];
const clear = (x: number, z: number): boolean => Math.abs(z) > 16 && ISLANDS.every((c) => Math.hypot(x - c.x, z - c.z) > c.radius + 4);

describe('the reef', () => {
  it.each(['low', 'xhigh'] as const)('%s: no two clumps touch, none stands where it may not, and every level of every island adds some', (tier) => {
    const { spots } = new SeaGarden({ kit: new MaterialKit('standard'), tier, add: () => undefined } as unknown as SeaEnv, ISLANDS, clear);
    spots.forEach((a, i) => {
      expect(clear(a.x, a.z)).toBe(true);
      for (const b of spots.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2 * CLUMP);
    });
    for (const { index } of ISLANDS) for (const level of [1, 2, 3, 4]) expect(spots.some((s) => s.island === index && s.level === level), `${index}/${level}`).toBe(true);
  });
});
