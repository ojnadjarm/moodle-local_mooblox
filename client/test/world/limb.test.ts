import { Vector3, type BufferGeometry } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { hairParts, HAIRSTYLES } from '../../src/player/character/hair';
import { limb } from '../../src/world/loft';

type Path = Parameters<typeof limb>[0];
const drawn = vi.hoisted(() => [] as { path: Path; sides: number; g: BufferGeometry }[]);
vi.mock('../../src/world/loft', async (original) => {
  const loft = await original<typeof import('../../src/world/loft')>();
  return { ...loft, limb: (path: Path, paint: number, sides = 6) => {
    const g = loft.limb(path, paint, sides);
    drawn.push({ path, sides, g });
    return g;
  } };
});

/** The thinnest place halfway between two rings, as a share of the radius there: near 0 where the skin crosses itself. */
function waist({ path, sides, g }: (typeof drawn)[number]): number {
  const at = g.getAttribute('position');
  let least = Infinity;
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i]!, path[i + 1]!];
    const mid = new Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    const r = ((a[3] + b[3]) / 2) * Math.min(a[4] ?? 1, b[4] ?? 1);
    for (let t = i * sides * 6; t < (i + 1) * sides * 6; t++) {
      const [p, q] = [t, t % 3 === 2 ? t - 2 : t + 1].map((k) => new Vector3().fromBufferAttribute(at, k));
      least = Math.min(least, p!.add(q!).divideScalar(2).distanceTo(mid) / r);
    }
  }
  return least;
}

describe('limb', () => {
  it('keeps its thickness where the path leans over the vertical', () => {
    limb([[0, 0, 0, 1], [0, 2, 0.3, 1], [0, 4, 0, 1]], 0);
    expect(waist(drawn.pop()!)).toBeGreaterThan(0.6);
  });

  it.each(Object.keys(HAIRSTYLES))('draws no pinched lock in the hairstyle %s', (id) => {
    drawn.length = 0;
    hairParts(id, 0xffffff, 0, 'none', false);
    hairParts(id, 0xffffff, 0, 'none', true);
    expect(drawn.map((d) => waist(d)).filter((w) => w < 0.35)).toEqual([]);
  });
});
