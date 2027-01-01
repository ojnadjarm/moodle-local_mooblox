import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { isleShape, treesOf, type IsleShape } from '../../src/sea/isle-shapes';
import { WALL } from '../../src/sea/ports';
import { THEMES, type ThemeId } from '../../src/world/landmarks/themes';

const TREES = Array.from({ length: 9 }, (_, i) => ({ x: Math.cos(i) * 15, z: Math.sin(i) * 15, h: 5.5, pine: i % 2 === 0 }));
const SECTIONS: IsleShape[] = (Object.keys(THEMES) as ThemeId[]).map((theme) => ({ radius: 19.5, count: 5, theme, main: false, guard: 'fox', trees: TREES }));
const MAIN: IsleShape = { radius: 26, count: null, theme: null, main: true, guard: 'bear', trees: TREES };

describe('an island as it stands on the horizon', () => {
  it('costs under 900 triangles, none of them facing down', () => {
    for (const shape of [...SECTIONS, MAIN]) {
      const p = isleShape(shape).getAttribute('position');
      expect(p.count / 3).toBeLessThan(900);
      for (let i = 0; i < p.count; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(p, i + k)) as [Vector3, Vector3, Vector3];
        expect(b.sub(a).cross(c.sub(a)).normalize().y).toBeGreaterThan(-0.61);
      }
    }
  });

  it('stands on the water, high over it, its harbour out to sea', () => {
    for (const shape of [...SECTIONS, MAIN]) {
      const g = isleShape(shape);
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      expect(min.y).toBeLessThan(0.1);
      expect(max.y).toBeGreaterThan(12);
      expect(max.z).toBeGreaterThan(shape.radius + WALL.u);
      expect(-min.z).toBeGreaterThan(shape.radius - 1);
    }
  });

  it('differs from theme to theme', () => {
    expect(new Set(SECTIONS.map((s) => { const g = isleShape(s); g.computeBoundingBox(); return g.boundingBox!.max.y.toFixed(3); })).size).toBe(SECTIONS.length);
  });

  it('has the trees of its own island, turned to its port', () => {
    const yaw = Math.PI / 2;
    const [only, ...more] = treesOf({ x: 100, z: 50, radius: 20 }, { yaw }, [{ x: 110, z: 50, pine: true }, { x: 200, z: 50, pine: true }]);
    expect(more).toEqual([]);
    expect([only!.x, only!.z].map(Math.round).map(Math.abs)).toEqual([0, 10]);
    expect(only!.z).toBeGreaterThan(0);
  });
});
