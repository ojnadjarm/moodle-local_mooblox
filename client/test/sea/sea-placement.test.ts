import { describe, expect, it } from 'vitest';
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3, type Mesh } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import fixture from '../fixtures/get_world_demo.json';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { toWorld } from '../../src/domain/mapper';
import { designWorld, WATER_Y, type Dressing } from '../../src/world/dressing';
import { IslandBuilder } from '../../src/world/island-builder';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { MaterialKit } from '../../src/world/material-kit';
import { BUOY_Y, buoyParts } from '../../src/sea/harbour-life';
import { portArt } from '../../src/sea/port-art';
import { harbours, portSites } from '../../src/sea/ports';
import { seaDressing } from '../../src/sea/sea-dressing';
import { SeaLayout } from '../../src/sea/sea-layout';

function sea(shape: string): { d: Dressing; bvh: MeshBVH } {
  const world = shape === 'demo' ? toWorld(fixture) : shapeWorld(399, parseShape(shape));
  const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
  const sites = portSites(layout);
  const ports = harbours(layout, sites);
  const designed = designWorld(layout, world.courseId, CAMPUS.palette, undefined, sites);
  const d = seaDressing(designed, ports.map((h) => portArt(h, CAMPUS.palette)), [...layout.hubs, ...layout.zones], ports);
  const group = new IslandBuilder(new MaterialKit('standard'), CAMPUS).build(world, layout);
  group.updateMatrixWorld(true);
  const parts: BufferGeometry[] = [];
  group.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || o.name === 'water' || o.name === 'clouds' || (o.parent === group && (o.name === 'land' || o.name === 'tops'))) return;
    parts.push(m.geometry.clone().applyMatrix4(m.matrixWorld));
  });
  for (const dd of d.districts) for (const t of dd.terrain) parts.push(t.geometry);
  const pos: number[] = [];
  for (const g of parts) pos.push(...((g.index ? g.toNonIndexed() : g).getAttribute('position').array as Float32Array));
  const gb = new BufferGeometry();
  gb.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  return { d, bvh: new MeshBVH(gb) };
}

/** Shore kit laid in the shallows on purpose (toe rocks, reeds, lilies) and the sea islets, which are their own land. */
const SHORE = /^nature\/(rock|grass|lily)|^pirate\/(rocks-|grass-plant)/;
const FLOATS = /lily/;

/** Trees and props without dry land under their foot, and shore kit out over open water (no shelf under it). */
function wet(shape: string): string[] {
  const { d, bvh } = sea(shape);
  const bad: string[] = [];
  for (const dd of d.districts) {
    for (const p of dd.placements) {
      const hit = bvh.raycastFirst(new Ray(new Vector3(p.x, p.y + 0.3, p.z), new Vector3(0, -1, 0)), DoubleSide);
      const islet = /^pirate\/(rocks-|grass-plant)/.test(p.id);
      if (SHORE.test(p.id) ? !hit && !islet && !FLOATS.test(p.id) : !hit || hit.point.y < WATER_Y + 0.05) bad.push(`${p.id} @${p.x.toFixed(1)},${p.z.toFixed(1)} ground ${hit ? hit.point.y.toFixed(2) : 'none'}`);
    }
  }
  return bad;
}

/** A buoy part's radius at height y (bounds of its ring there), 0 when it does not reach y. */
function radiusAt(g: BufferGeometry, y: number): number {
  g.computeBoundingBox();
  const b = g.boundingBox!;
  return y >= b.min.y && y <= b.max.y ? b.max.x : 0;
}

describe('sea placement (FLAWS4 #9)', () => {
  it.each(['demo', '3,0,5', '8x12'])('%s: no tree or prop stands in the water, every island and the home plaza', (shape) => {
    expect(wet(shape)).toEqual([]);
  }, 120_000);

  it.each(['red', 'green'] as const)('the %s channel buoy shows its white band above the water, standing proud of the float and body', (kind) => {
    const parts = buoyParts(kind);
    const band = parts.find((p) => p.role === 'band')!.geometry;
    band.computeBoundingBox();
    const mid = (band.boundingBox!.min.y + band.boundingBox!.max.y) / 2;
    expect(BUOY_Y - 0.1 + band.boundingBox!.min.y).toBeGreaterThan(WATER_Y);
    for (const p of parts.filter((q) => q.role !== 'band')) expect(radiusAt(p.geometry, mid)).toBeLessThan(band.boundingBox!.max.x);
    const pole = parts.find((p) => p.role === 'pole')!.geometry;
    pole.computeBoundingBox();
    expect(pole.boundingBox!.max.x).toBeLessThan(0.1);
  });
});
