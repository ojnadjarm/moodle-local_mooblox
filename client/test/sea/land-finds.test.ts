import { Group, MeshBasicMaterial, type Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { LandFinds } from '../../src/sea/land-finds';
import type { SeaContext, SeaEnv } from '../../src/sea/sea-life';
import type { LandFind } from '../../src/world/dressing';

const finds: readonly LandFind[] = [
  { id: -1, what: 'chest', x: 0, y: 0, z: 0, yaw: 0 },
  { id: -2, what: 'star', x: 10, y: 0.6, z: 0, yaw: 0 },
];

describe('the finds on foot', () => {
  it('gives each once to a kid who walks up to it, keeps the chest standing and what an earlier visit took away', () => {
    const scene = new Group();
    const got: number[] = [];
    const mat = new MeshBasicMaterial();
    const env = { kit: { glow: mat, scenery: mat }, add: (m: Mesh) => scene.add(m), sparkle: () => undefined, play: () => undefined, events: { emit: (e: { find: number }) => got.push(e.find) } } as unknown as SeaEnv;
    const kid = { x: 5, y: 0, z: 0 };
    const at = (x: number, afloat = false): void => {
      kid.x = x;
      for (let i = 0; i < 3; i++) life.update({ time: i, afloat } as SeaContext);
    };
    let life = new LandFinds(env, finds, kid, () => false);
    at(5), at(1.2, true);
    expect(got).toEqual([]);
    at(1.2), at(10), at(1.2), at(10);
    expect(got).toEqual([-1, -2]);
    expect(scene.children.map((m) => m.visible)).toEqual([true, false]);
    scene.clear();
    life = new LandFinds(env, finds, kid, (id) => id === -2);
    at(10);
    expect(got).toEqual([-1, -2]);
    expect(scene.children.map((m) => m.visible)).toEqual([true, false]);
  });
});
