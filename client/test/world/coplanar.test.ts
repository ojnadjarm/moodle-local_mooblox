import { describe, expect, it } from 'vitest';
import { BufferAttribute, BufferGeometry, DoubleSide, Ray, Vector3, type Mesh } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import fixture from '../fixtures/get_world_demo.json';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { toWorld } from '../../src/domain/mapper';
import type { WorldData } from '../../src/domain/types';
import type { HomeIsland } from '../../src/boot/sea-rig';
import { hubIsland } from '../../src/hub/hub-island';
import { HUB_WORLD } from '../../src/hub/hub-layout';
import { portArt } from '../../src/sea/port-art';
import { harbours, landingOf, PORT, portSites } from '../../src/sea/ports';
import { pierParts } from '../../src/sea/quay-art';
import { rainbowLanding } from '../../src/sea/rainbow-landing';
import { seaDressing } from '../../src/sea/sea-dressing';
import { SeaLayout } from '../../src/sea/sea-layout';
import { designWorld, type Dressing } from '../../src/world/dressing';
import { IslandBuilder, type HomeLand } from '../../src/world/island-builder';
import { IslandLayout } from '../../src/world/island-layout';
import { seaWorld } from '../helpers/sea-world';
import type { WorldLayout } from '../../src/world/layout';
import { CAMPUS } from '../../src/world/look';
import { MaterialKit } from '../../src/world/material-kit';
import { sealedModel } from '../../src/world/model-seal';
import { dragonTower, hallStones } from '../../src/hub/dragon-tower';
import { castleParts, stumpParts } from '../../src/hub/hub-finds';
import { kettle, storyHouse, weatherHouse } from '../../src/hub/hub-houses';
import { mazeParts } from '../../src/hub/hub-maze';
import { ringTower } from '../../src/hub/ring-light';
import { theatreParts } from '../../src/hub/hub-theatre';
import { anglerHut, wharfParts } from '../../src/hub/hub-wharf';
import type { ShopParts } from '../../src/hub/hub-shops';
import { sewingMachine } from '../../src/world/trades/sewing-machine';
import { shipYard } from '../../src/world/trades/ship-yard';
import { archParts } from '../../src/world/home-gateway';
import { boatHut } from '../../src/world/trades/boat-hut';
import { spoolShop } from '../../src/world/trades/spool-shop';
import { grove, SPECIES } from '../../src/world/tree';
import { bakeKit } from '../../tools/kit-bake';

/** Same-facing faces closer than this (m) along their normal z-fight from mid range (24-bit depth, near 0.1 m). */
const GAP = 0.004;

interface Flat {
  readonly y: number;
  readonly pts: readonly (readonly [number, number])[];
  readonly part: number;
}

/** A world-space triangle of a terrain part: unit normal, plane offset, vertices, xz bounds. */
interface Face {
  readonly n: Vector3;
  readonly d: number;
  readonly v: readonly Vector3[];
  readonly part: number;
  readonly paint: string;
}

/** Sea level: faces wholly under it are hidden by the water. */
const WATER = -3;

/** Every non-degenerate triangle of a geometry a viewer can see (world space), tagged with `part`: none under water, no underside at or under the lawn (the island is opaque below it). */
function faces(g: BufferGeometry, part: number, out: Face[]): void {
  const pos = g.getAttribute('position');
  const idx = g.index;
  const paint = (i: number): string => (g.hasAttribute('color') ? `${[0, 1, 2].map((k) => g.getAttribute('color').getComponent(i, k).toFixed(3))}|${g.getAttribute('surface')?.getX(i)}` : `part ${part}`);
  const n = idx ? idx.count : pos.count;
  for (let t = 0; t + 2 < n; t += 3) {
    const v = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(pos, idx ? idx.getX(t + k) : t + k));
    const nn = new Vector3().subVectors(v[1]!, v[0]!).cross(new Vector3().subVectors(v[2]!, v[0]!));
    const top = Math.max(v[0]!.y, v[1]!.y, v[2]!.y);
    if (nn.length() < 2e-6 || top < WATER + 1e-3) continue;
    nn.normalize();
    if (nn.y < -0.5 && top <= 0.02) continue;
    out.push({ n: nn, d: nn.dot(v[0]!), v, part, paint: paint(idx ? idx.getX(t) : t) });
  }
}

/** Area and centroid of the overlap of two triangles (Sutherland-Hodgman clip of a by b). */
function overlap(a: Flat, b: Flat): { area: number; x: number; z: number } {
  let poly = [...a.pts];
  const c = b.pts;
  const s = Math.sign((c[1]![0] - c[0]![0]) * (c[2]![1] - c[0]![1]) - (c[2]![0] - c[0]![0]) * (c[1]![1] - c[0]![1]));
  for (let e = 0; e < 3 && poly.length; e++) {
    const [ax, az] = c[e]!;
    const [bx, bz] = c[(e + 1) % 3]!;
    const side = (p: readonly [number, number]) => s * ((bx - ax) * (p[1] - az) - (bz - az) * (p[0] - ax));
    const next: (readonly [number, number])[] = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i]!;
      const q = poly[(i + 1) % poly.length]!;
      const sp = side(p);
      const sq = side(q);
      if (sp >= 0) next.push(p);
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq);
        next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      }
    }
    poly = next;
  }
  let area = 0;
  let x = 0;
  let z = 0;
  for (const p of poly) {
    x += p[0] / poly.length;
    z += p[1] / poly.length;
  }
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!;
    const q = poly[(i + 1) % poly.length]!;
    area += p[0] * q[1] - q[0] * p[1];
  }
  return { area: Math.abs(area) / 2, x, z };
}

/** In-plane axes of a unit normal. */
function basis(n: Vector3): [Vector3, Vector3] {
  const u = new Vector3(Math.abs(n.x) > 0.9 ? 0 : 1, Math.abs(n.x) > 0.9 ? 1 : 0, 0).cross(n).normalize();
  return [u, new Vector3().crossVectors(n, u)];
}

/** Whether 2D point (x, z) lies inside triangle f (either winding). */
function inside(f: Flat, x: number, z: number): boolean {
  const [a, b, c] = f.pts as [readonly [number, number], readonly [number, number], readonly [number, number]];
  const d = (p: readonly [number, number], q: readonly [number, number]) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]);
  const s1 = d(a, b);
  const s2 = d(b, c);
  const s3 = d(c, a);
  return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
}

interface Fight {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly dy: number;
  readonly area: number;
  readonly parts: readonly [number, number];
  /** Two floors in different paint: the same paint draws the same either way. */
  readonly floors: boolean;
}

/**
 * Pairs of same-facing faces from different parts, any orientation, that overlap (> 1 cm²) within GAP of each other's plane and
 * are seen from open air: not covered by a third same-facing face up to 5 cm in front of both, nor inside a solid.
 */
function fights(all: readonly Face[]): Fight[] {
  const bvh = solids(all);
  const cell = 2;
  const grid = new Map<string, number[]>();
  all.forEach((f, i) => {
    const xs = f.v.map((p) => p.x);
    const zs = f.v.map((p) => p.z);
    for (let gx = Math.floor(Math.min(...xs) / cell); gx <= Math.floor(Math.max(...xs) / cell); gx++) {
      for (let gz = Math.floor(Math.min(...zs) / cell); gz <= Math.floor(Math.max(...zs) / cell); gz++) {
        const k = `${gx},${gz}`;
        const list = grid.get(k);
        if (list) list.push(i);
        else grid.set(k, [i]);
      }
    }
  });
  const seen = new Set<string>();
  const out: Fight[] = [];
  for (const list of grid.values()) {
    for (let a = 0; a < list.length; a++) {
      const fa = all[list[a]!]!;
      for (let b = a + 1; b < list.length; b++) {
        const fb = all[list[b]!]!;
        if (fa.part === fb.part || fa.n.dot(fb.n) < 0.999) continue;
        if (fb.v.some((p) => Math.abs(fa.n.dot(p) - fa.d) >= GAP)) continue;
        const key = `${list[a]},${list[b]}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const [u, w] = basis(fa.n);
        const flat = (f: Face): Flat => ({ y: 0, part: f.part, pts: f.v.map((p) => [p.dot(u), p.dot(w)] as const) });
        const { area, x, z } = overlap(flat(fa), flat(fb));
        if (area <= 1e-4) continue;
        const front = Math.max(fa.d, fb.d);
        const hidden = list.some((k) => {
          const f = all[k]!;
          if (f.part === fa.part || f.part === fb.part || f.n.dot(fa.n) < 0.999) return false;
          const ahead = f.d - front;
          return ahead >= GAP * 0.9 && ahead <= 0.05 && inside(flat(f), x, z);
        });
        const c = u.clone().multiplyScalar(x).addScaledVector(w, z).addScaledVector(fa.n, fa.d);
        if (hidden || inSolid(bvh, c, fa.n)) continue;
        out.push({ x: +c.x.toFixed(1), y: +c.y.toFixed(3), z: +c.z.toFixed(1), dy: +Math.abs(fb.d - fa.d).toFixed(4), area: +area.toFixed(4), parts: [fa.part, fb.part], floors: fa.n.y > 0.9 && c.y < 3 && fa.paint !== fb.paint });
      }
    }
  }
  return out;
}

/** One BVH over every face, to tell open air from the inside of a solid. */
function solids(all: readonly Face[]): MeshBVH {
  const pos = new Float32Array(all.length * 9);
  all.forEach((f, i) => f.v.forEach((p, k) => pos.set([p.x, p.y, p.z], i * 9 + k * 3)));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  return new MeshBVH(g);
}

/** Whether a point 1 cm in front of a face at `c` (normal `n`) lies inside a solid: the first face a ray along `n` meets shows its back. */
function inSolid(bvh: MeshBVH, c: Vector3, n: Vector3): boolean {
  const ray = new Ray(c.clone().addScaledVector(n, 0.01), n);
  const hit = bvh.raycastFirst(ray, DoubleSide);
  return hit !== null && hit.face!.normal.dot(n) > 0;
}

/** Every terrain surface of a course: island land, rims, beaches, decals, pads, plaza; district terrain. */
function audit(world: WorldData): Fight[] {
  const { layout, designed } = seaWorld(world);
  // The main island's hand-laid fixtures have their own checks below.
  const home = layout.hubs[0]!;
  return auditOf(world, layout, designed).filter((f) => Math.hypot(f.x - home.x, f.z - home.z) > home.radius);
}

/** The same at sea, each island with its port; `home` swaps the main island for the Lobby's. */
function seaAudit(world: WorldData, home?: HomeIsland): Fight[] {
  const layout = new SeaLayout(new IslandLayout(home ? { ...CAMPUS.size, hubRadius: home.radius } : CAMPUS.size)).layout(world);
  const sites = portSites(layout);
  const ports = harbours(layout, sites);
  const designed = home ? home.design(layout, ports[0]!, CAMPUS.palette) : designWorld(layout, world.courseId, CAMPUS.palette, undefined, sites);
  return auditOf(world, layout, seaDressing(designed, ports.map((h) => portArt(h, CAMPUS.palette)), [...layout.hubs, ...layout.zones], ports), home?.land(ports[0]!));
}

/** A piece's near and far versions are never drawn together: each is audited with everything else that is. */
function auditOf(world: WorldData, layout: WorldLayout, dressing: Dressing, land?: HomeLand): Fight[] {
  return (['far', 'near'] as const).flatMap((away) => auditDrawn(world, layout, dressing, away, land));
}

function auditDrawn(world: WorldData, layout: WorldLayout, dressing: Dressing, away: 'near' | 'far', land?: HomeLand): Fight[] {
  const all: Face[] = [];
  let part = 0;
  // Island builder meshes are merged from many parts; each triangle is its own part (pieces of one surface never overlap).
  const group = new IslandBuilder(new MaterialKit('standard'), CAMPUS).build(world, layout, land);
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    const m = o as Mesh;
    // The merged land and tops draw only in the overview, instead of the per-island parts: audit the parts.
    if (!m.isMesh || o.name === 'water' || o.name === 'clouds' || (o.parent === group && (o.name === 'land' || o.name === 'tops'))) return;
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    const before = all.length;
    faces(g, 0, all);
    for (let i = before; i < all.length; i++) (all[i] as { part: number }).part = part++;
  });
  for (const d of dressing.districts) {
    // Trees have their own check, as models do.
    for (const t of d.terrain) if (t.lod !== away && !t.geometry.getAttribute('sway')) faces(t.geometry, part++, all);
  }
  return fights(all);
}

describe('coplanar surfaces', () => {
  // Every terrain surface the camera sees: lawn, decals, paving, walks, kerbs, terraces, stairs and landings, cliffs, beaches.
  it.each(['demo', '3,0,5', '8x12'])('%s: no two same-facing terrain faces overlap within 4 mm of one plane', (shape) => {
    const world = shape === 'demo' ? toWorld(fixture) : shapeWorld(300, parseShape(shape));
    const all = audit(world);
    expect(all.slice(0, 5)).toEqual([]);
  }, 120_000);

  it.each(['demo', '1,3,8,14', '8x12'])('%s at sea: no two floors of an island and its port share a plane (T2897)', (shape) => {
    expect(seaAudit(shape === 'demo' ? toWorld(fixture) : shapeWorld(300, parseShape(shape))).filter((f) => f.floors).slice(0, 5)).toEqual([]);
  }, 120_000);

  it('the Lobby: no two floors of the town and its port share a plane (T2897)', () => {
    expect(seaAudit(HUB_WORLD, hubIsland()).filter((f) => f.floors).slice(0, 5)).toEqual([]);
  }, 120_000);
});

/** Same-facing triangle pairs of a model placed at `scale` that overlap (> 1 cm² and 1 % of the smaller) within GAP of one plane. */
function propFights(g: BufferGeometry, scale: number): number {
  const gap = GAP / scale;
  const pos = g.getAttribute('position');
  const tris = [];
  for (let t = 0; t < pos.count / 3; t++) {
    const v = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(pos, t * 3 + k));
    const n = new Vector3().subVectors(v[1]!, v[0]!).cross(new Vector3().subVectors(v[2]!, v[0]!));
    const area = n.length() / 2;
    if (area > 1e-12) tris.push({ v, n: n.normalize(), d: n.dot(v[0]!), area });
  }
  let count = 0;
  for (let a = 0; a < tris.length; a++) {
    for (let b = a + 1; b < tris.length; b++) {
      // Height of the smaller face's centre over the larger one's plane: where the two overlap.
      const [ta, tb] = tris[a]!.area >= tris[b]!.area ? [tris[a]!, tris[b]!] : [tris[b]!, tris[a]!];
      const cb = tb.v[0]!.clone().add(tb.v[1]!).add(tb.v[2]!).divideScalar(3);
      if (ta.n.dot(tb.n) < 0.999 || Math.abs(ta.n.dot(cb) - ta.d) >= gap) continue;
      const u = new Vector3(Math.abs(ta.n.x) > 0.9 ? 0 : 1, Math.abs(ta.n.x) > 0.9 ? 1 : 0, 0).cross(ta.n).normalize();
      const w = new Vector3().crossVectors(ta.n, u);
      const flat = (t: typeof ta): Flat => ({ y: 0, part: 0, pts: t.v.map((p) => [p.dot(u), p.dot(w)] as const) });
      const area = overlap(flat(ta), flat(tb)).area;
      if (area > 0.01 * Math.min(ta.area, tb.area) && area * scale * scale > 1e-4) count++;
    }
  }
  return count;
}

describe('coplanar dock', () => {
  it.each(['walled', 'lobby'] as const)('%s: the planks of the arm share no plane with the stage or the stone of the landing', (kind) => {
    const all: Face[] = [];
    const landing = rainbowLanding(landingOf({ kind }), CAMPUS.palette, 0);
    [...pierParts(CAMPUS.palette, () => 0.9).solid, ...landing.solid, ...landing.trim].forEach((g, part) => faces(g, part, all));
    expect(fights(all).filter((f) => f.floors && f.y < PORT.stageY + 0.1)).toEqual([]);
  });

  it.each(['walled', 'lobby'] as const)('%s: the stones beside the foot of the bow share no side', (kind) => {
    const all: Face[] = [];
    rainbowLanding(landingOf({ kind }), CAMPUS.palette, 0).solid.forEach((g, part) => faces(g, part, all));
    expect(fights(all).filter((f) => f.y > PORT.stageY + 0.1 && f.y < PORT.stageY + 0.6)).toEqual([]);
  });
});

describe('coplanar props', () => {
  it('no two same-facing faces of a placed kit model share a plane (4 mm at the model\'s placed size)', async () => {
    const kit = await bakeKit(new URL('../../public/assets/kit.glb', import.meta.url).pathname);
    const used = new Map<string, { scale: number; backs: boolean }>();
    for (const world of [toWorld(fixture), shapeWorld(399, parseShape('8x12'))]) {
      for (const d of seaWorld(world).dressing.districts) {
        for (const p of d.placements) {
          const m = kit.get(p.id)!.model;
          used.set(p.id, { scale: Math.max(used.get(p.id)?.scale ?? 0, p.width ? p.width / m.width : p.height / m.height), backs: p.sway !== true && !/building/.test(p.id) });
        }
      }
    }
    const bad: string[] = [];
    for (const [id, { scale, backs }] of used) {
      const n = propFights(sealedModel(kit.get(id)!.model, backs, scale), scale);
      if (n) bad.push(`${id} ${n}`);
    }
    expect(bad).toEqual([]);
  }, 120_000);
});

describe('coplanar groves', () => {
  it.each(Object.values(SPECIES))('%s: no two same-facing faces share a plane', (species) => {
    const bad = [1, 2, 3, 4].flatMap((seed) => {
      const { solid, loose } = grove(species, seed);
      return [propFights(solid, 1), propFights(loose, 1)];
    });
    expect(bad).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });
});

describe('coplanar dragon (T3334)', () => {
  it('tower: no two same-facing faces share a plane', () => expect(propFights(dragonTower(), 1)).toBe(0));
});

describe('coplanar shops (T2812)', () => {
  // Two pieces in one plane only show a fight where they differ in colour or surface (same paint draws the same either way).
  const look = (g: BufferGeometry): string => `${Array.from(g.getAttribute('color').array.slice(0, 3), (c) => c.toFixed(3))}|${g.getAttribute('surface')?.getX(0) ?? -1}`;
  /** A top under a roof or header (1.5 m), or a foot resting on another piece's top, is never in view. */
  const covered = (bvh: MeshBVH, f: Fight, all: readonly Face[]): boolean => {
    const flat = all.find((a) => a.part === f.parts[0] && Math.abs(a.n.y) > 0.9 && Math.abs(a.d - Math.sign(a.n.y) * f.y) < 2e-3);
    if (!flat) return false;
    if (flat.n.y < 0) return all.some((a) => !f.parts.includes(a.part) && a.n.y > 0.9 && Math.abs(a.d - f.y) < 2e-3 && inside({ y: 0, part: a.part, pts: a.v.map((p) => [p.x, p.z] as const) }, f.x, f.z));
    const hit = bvh.raycastFirst(new Ray(new Vector3(f.x, f.y + 0.005, f.z), new Vector3(0, 1, 0)), DoubleSide);
    return hit !== null && hit.distance < 1.5;
  };
  const maze = mazeParts(CAMPUS.palette);
  it.each<[string, ShopParts]>([
    ['hub boatyard', shipYard(CAMPUS.palette)],
    ['hub tailor', sewingMachine(CAMPUS.palette)],
    ['hub Story House', storyHouse(CAMPUS.palette)],
    ['hub Weather House', weatherHouse(CAMPUS.palette)],
    ['hub Kettle', kettle(CAMPUS.palette)],
    ['hub wharf', wharfParts(CAMPUS.palette)],
    ['hub angler hut', anglerHut(CAMPUS.palette)],
    ['hub theatre', theatreParts(CAMPUS.palette)],
    ["hub dragon's hall", { solid: hallStones(), trim: [] }],
    ['hub lighthouse', { solid: [ringTower().solid], trim: [ringTower().trim] }],
    ['hub stump', stumpParts()],
    ['hub sand castle', castleParts()],
    ['hub maze', { solid: maze.near, trim: [...maze.loose, ...maze.floor] }],
    ['course boatyard', boatHut(CAMPUS.palette)],
    ['course tailor', spoolShop(CAMPUS.palette)],
    ['course gateway', archParts(CAMPUS.palette)],
  ])('%s: no two differently painted pieces share a plane where they overlap in view', (_, parts) => {
    const all: Face[] = [];
    const geos = [...parts.solid, ...parts.trim];
    geos.forEach((g, part) => faces(g, part, all));
    const bvh = solids(all);
    const bad = fights(all).filter((f) => look(geos[f.parts[0]]!) !== look(geos[f.parts[1]]!) && !covered(bvh, f, all));
    expect(bad).toEqual([]);
  });
});
