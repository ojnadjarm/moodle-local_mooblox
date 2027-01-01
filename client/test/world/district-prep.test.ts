import { expect, it } from 'vitest';
import { BoxGeometry } from 'three';
import { CHUNK_VERTICES, prepDistrict, runPrep, type ModelSource } from '../../src/world/district-prep';
import type { TerrainPart } from '../../src/world/dressing';
import { grove } from '../../src/world/tree';

const NO_MODELS: ModelSource = { get: () => { throw new Error('no models'); } };
const prep = (terrain: readonly TerrainPart[], more: object = {}) => runPrep(prepDistrict({ terrain, placements: [], blockers: [], minor: true, rich: false, apart: true, ...more }, NO_MODELS));
const tris = (m: { index: Uint16Array } | null | undefined): number => (m?.index.length ?? 0) / 3;

it('cuts an island by place, so that each piece lies on one side of it, and loses no triangle', () => {
  const boxes = Array.from({ length: 400 }, (_, i): TerrainPart => ({ geometry: new BoxGeometry(2, 2, 2).translate(i % 2 ? 30 : -30, 1, (i % 20) - 10), solid: false, detail: false }));
  const { meshes, spheres } = prep(boxes);
  expect(tris(meshes[0])).toBe(400 * 12);
  expect(spheres[0]!.length / 4).toBe(Math.ceil((400 * 36) / CHUNK_VERTICES));
  const wide = Array.from({ length: spheres[0]!.length / 4 }, (_, c) => spheres[0]![c * 4 + 3]!).filter((r) => r > 20);
  expect(wide.length).toBeLessThanOrEqual(1);
});

it('a tree is drawn in full and throws the shadow of its plain twin, where small parts throw none', () => {
  const tree = (): TerrainPart[] => {
    const g = grove('dragontree', 7);
    return [{ geometry: g.solid, solid: false, detail: false, lod: 'near' }, { geometry: g.far!, solid: false, detail: false, lod: 'far' }];
  };
  const [full, plain] = tree().map((t) => t.geometry.getAttribute('position').count / 3) as [number, number];
  expect(plain).toBeLessThan(full / 2);
  const on = (more: object): number[] => [0, 3, 6].map((k) => tris(prep(tree(), more).meshes[k]));
  expect(on({})).toEqual([0, full, plain]);
  expect(on({ apart: false })).toEqual([full, 0, 0]);
  expect(on({ minor: false })).toEqual([full, 0, 0]);
});
