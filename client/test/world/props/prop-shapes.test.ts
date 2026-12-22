import { Box3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { globe, jigsaw, letter, star } from '../../../src/world/props/prop-shapes';

const box = (g: BufferGeometry): Box3 => {
  g.computeBoundingBox();
  return g.boundingBox!;
};

describe('prop shapes', () => {
  it('cuts jigsaw pieces whose tabs reach out where a neighbour has its hole', () => {
    const tab = box(jigsaw(1, [0, 1, 0, 0], 0.2));
    const hole = box(jigsaw(1, [0, 0, 0, -1], 0.2));
    expect(tab.max.x).toBeGreaterThan(0.6);
    expect(tab.min.x).toBeCloseTo(-0.5, 1);
    expect(hole.min.x).toBeCloseTo(-0.5, 1);
    expect(hole.max.x).toBeCloseTo(0.5, 1);
  });

  it('centres stars, letters and globes on their pivot', () => {
    for (const g of [star(1, 0.2), letter('B', 1, 0.2), globe(1, 0x0000ff, 0x00ff00)]) {
      const b = box(g);
      expect(Math.abs(b.min.x + b.max.x)).toBeLessThan(0.25);
      expect(Math.abs(b.min.z + b.max.z)).toBeLessThan(0.25);
    }
  });
});
