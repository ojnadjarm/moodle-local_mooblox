import { describe, expect, it } from 'vitest';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { centrepieces } from '../../src/world/centrepieces';
import { seaWorld } from '../helpers/sea-world';
import { seededRandom } from '../../src/world/random';

/** Ids of the props standing on each raised lawn of a shape. */
function lawnTops(shape: string, courseId = 399): string[][] {
  const world = shapeWorld(courseId, parseShape(shape));
  const d = seaWorld(world).designed;
  const all = d.districts.flatMap((dd) => dd.placements);
  return d.lawns.map((l) => all.filter((p) => Math.abs(p.y - l.h) < 0.05 && Math.hypot(p.x - l.x, p.z - l.z) < l.r).map((p) => p.id));
}

describe('centrepieces', () => {
  it('lists only variants within the room, the same for the same seed', () => {
    for (const room of [0.7, 1, 1.5, 2]) {
      const a = centrepieces(seededRandom(7), room);
      expect(a.length).toBeGreaterThan(0);
      for (const r of a) expect(r.radius).toBeLessThanOrEqual(room);
      expect(centrepieces(seededRandom(7), room)).toEqual(a);
    }
  });

  it.each(['8x12', '14x6'])('%s: every raised lawn carries a centrepiece', (shape) => {
    const tops = lawnTops(shape);
    expect(tops.length).toBeGreaterThan(0);
    expect(tops.filter((t) => t.length === 0)).toEqual([]);
  }, 60_000);

  it('varies the centrepieces from course to course', () => {
    const anchors = new Set(Array.from({ length: 12 }, (_, i) => lawnTops('8x12', 400 + i).map((t) => t[0])).flat());
    expect(anchors.size).toBeGreaterThanOrEqual(4);
  }, 60_000);
});
