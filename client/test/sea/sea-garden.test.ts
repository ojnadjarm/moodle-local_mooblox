import { describe, expect, it } from 'vitest';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { growCoral, KINDS, SHAPES, type Shape } from '../../src/sea/coral';
import { CLUMP, SeaGarden } from '../../src/sea/sea-garden';
import type { SeaEnv } from '../../src/sea/sea-life';
import { MaterialKit } from '../../src/world/material-kit';

const ISLANDS = [{ index: 0, x: 0, z: 0, radius: 24 }, { index: 1, x: 70, z: 0, radius: 18 }, { index: 2, x: 0, z: 64, radius: 30 }];
const clear = (x: number, z: number): boolean => Math.abs(z) > 16 && ISLANDS.every((c) => Math.hypot(x - c.x, z - c.z) > c.radius + 4);

const reef = (course: number, tier = 'xhigh'): SeaGarden => new SeaGarden({ kit: new MaterialKit('standard'), tier, add: () => undefined } as unknown as SeaEnv, ISLANDS, clear, course);

describe('the reef', () => {
  it.each(['low', 'xhigh'] as const)('%s: no two clumps touch, none stands where it may not, and every level of every island adds some', (tier) => {
    const { spots } = reef(90, tier);
    spots.forEach((a, i) => {
      expect(clear(a.x, a.z)).toBe(true);
      for (const b of spots.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(2 * CLUMP);
    });
    for (const { index } of ISLANDS) for (const level of [1, 2, 3, 4]) expect(spots.some((s) => s.island === index && s.level === level), `${index}/${level}`).toBe(true);
  });

  it('grows the same corals at every visit, others on every island and in every course, and no two alike', () => {
    const grown = (course: number): string[] => reef(course).corals.map((c) => JSON.stringify(c.pieces));
    expect(grown(90)).toEqual(grown(90));
    expect(new Set([...grown(90), ...grown(91)]).size).toBe(grown(90).length * 2);
  });

  it('a coral never leads beside one of its own kind', () => {
    const { corals, spots } = reef(90);
    corals.forEach((c, i) => {
      const at = spots[c.spot]!;
      const gap = (d: (typeof corals)[number]): number => Math.hypot(spots[d.spot]!.x - at.x, spots[d.spot]!.z - at.z);
      const nearest = corals.slice(0, i).filter((d) => spots[d.spot]!.island === at.island).sort((a, b) => gap(a) - gap(b))[0];
      if (nearest) expect(nearest.lead).not.toBe(c.lead);
    });
  });

  it('whatever its seed, a coral stays inside its reach', () => {
    const solid = new Map(Object.entries(SHAPES).map(([k, make]) => [k as Shape, make(false).getAttribute('position')]));
    const [v, m] = [new Vector3(), new Matrix4()];
    for (let seed = 0; seed < 300; seed++) {
      let reach = 0;
      for (const p of growCoral(seed * 977, seed, KINDS[seed % KINDS.length]!)) {
        m.compose(new Vector3(p.x, p.y, p.z), new Quaternion().setFromEuler(new Euler(p.lean, p.yaw, 0, 'YXZ')), new Vector3(p.wide, p.high, p.wide));
        const pos = solid.get(p.shape)!;
        for (let i = 0; i < pos.count; i++) reach = Math.max(reach, Math.hypot(v.fromBufferAttribute(pos, i).applyMatrix4(m).x, v.z));
      }
      expect(reach * 1.4, `seed ${seed}`).toBeLessThan(CLUMP);
    }
  });
});
