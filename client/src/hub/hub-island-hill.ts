import { BufferAttribute, Color, type BufferGeometry } from 'three';
import { portPoint, type Harbour } from '../sea/ports';
import { CLIFF, cliffWall, TERRACE_CLIFF, type CliffGap } from '../world/cliff-wall';
import type { TerrainPart } from '../world/dressing';
import { box, cone, prism } from '../world/landmarks/shapes';
import { lawnColour } from '../world/lawn-colour';
import type { LookPalette } from '../world/look';
import { seededRandom } from '../world/random';
import { makeStair, stairFlight, type Stair } from '../world/stair';
import { Surface, type SurfaceId } from '../world/surfaces';
import { classTree, NEW } from './great-lighthouse-rough';
import { Mesher } from './hub-island-land';
import { INWARD, inFromCorner, LIGHTHOUSE, OUTLINE, SANDY, STAIRS, stairTop, TIERS, type UV } from './hub-island-plan';

/** A terrace's grass lip over its cliff (m), as a course's raised lawns. */
const LIP = 0.16;
/** The island cliff's top under the grass lip, and its ledges 5 mm off the beach's 1 cm grid (`dressing.ts`). */
const RIM_TOP = -0.42;
/** The terraces' walls: broader columns than a course's shelf, on a hill twice as wide. */
const HILL_CLIFF = { ...TERRACE_CLIFF, width: [2, 3.2] } as const;
const ISLAND_CLIFF = { ...CLIFF, width: [3, 4.8], level: 0.005 } as const;
/** Corners of the outline per run of the island's cliff. */
const RIM_RUN = 14;
const WATER_Y = -3;
/** The lighthouse's courses from its plinth up (m): white and red bands, the gallery, the lantern, the roof. */
const TOWER = { plinth: 1, shaft: 13, r0: 2.3, r1: 1.55, gallery: 0.25, lantern: 1.7, roof: 1.5 } as const;
/** The Mooblox colours (the wordmark's): cream shaft, teal bands, terracotta cap; the harbour lights are red and white. */
const WHITE = 0xfffbf2;
const TEAL = 0x2fa39a;
const CAP = 0xe0844f;
const LANTERN = 0xffe08a;
const BRASS = 0xd9a441;

/** What the hill adds to the hub's district: terrain (solid where walked or bumped), the lantern's glow, the flights. */
export interface Hill {
  readonly terrain: TerrainPart[];
  readonly glow: BufferGeometry[];
  readonly stairs: Stair[];
}

/** The island's designed cliff round its coast, the terraced hill, its stairs and the great lighthouse, in world space. */
export function buildHill(port: Pick<Harbour, 'x' | 'z' | 'yaw'>, p: LookPalette): Hill {
  const world = (q: UV) => portPoint(port, q.u, q.v);
  const s = Math.sin(port.yaw);
  const c = Math.cos(port.yaw);
  // A bearing in the port's frame (off the harbour axis) as a world angle (x = cos a, z = sin a).
  const toWorld = (phi: number): number => Math.atan2(Math.cos(phi) * c - Math.sin(phi) * s, Math.cos(phi) * s + Math.sin(phi) * c);
  const terrain: TerrainPart[] = [];
  const glow: BufferGeometry[] = [];

  // The island cliff: the course's designed wall built round a circle as long as the coast, laid along it; none behind the quay and on the beach.
  const n = OUTLINE.length;
  const r0 = OUTLINE.reduce((d, q, i) => d + Math.hypot(OUTLINE[(i + 1) % n]!.u - q.u, OUTLINE[(i + 1) % n]!.v - q.v), 0) / (2 * Math.PI);
  const corner = (a: number): number => ((((-a / (2 * Math.PI)) % 1) + 1) % 1) * n;
  const bare = (a: number): boolean => {
    const i = Math.floor(corner(a)) % n;
    return Math.min(SANDY[i]!, SANDY[(i + 1) % n]!) > 0.4 || (OUTLINE[i]!.u > -4 && Math.abs(OUTLINE[i]!.v) < 8);
  };
  const cuts = Array.from({ length: n }, (_, i) => -((i + 0.5) / n) * 2 * Math.PI).filter(bare).map((at) => ({ at, half: Math.PI / n }));
  const laid = (g: BufferGeometry): BufferGeometry => {
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const [x, z] = [pos.getX(i), pos.getZ(i)];
      const [k, d] = [corner(Math.atan2(z, x)), r0 - Math.hypot(x, z)];
      const [p0, p1, f] = [inFromCorner(Math.floor(k) % n, d), inFromCorner(Math.ceil(k) % n, d), k % 1];
      const q = world({ u: p0.u + (p1.u - p0.u) * f, v: p0.v + (p1.v - p0.v) * f });
      pos.setXYZ(i, q.x, pos.getY(i), q.z);
    }
    g.computeVertexNormals();
    return g;
  };
  const coast = cliffWall(r0, WATER_Y - 0.4, RIM_TOP, WATER_Y, p, seededRandom(0x4b1d), ISLAND_CLIFF, null, cuts);
  for (const [run, geometry] of runs(coast.wall, (x, z) => Math.floor(corner(Math.atan2(z, x)) / RIM_RUN))) {
    const out = INWARD.slice(run * RIM_RUN, (run + 1) * RIM_RUN).map((q) => ({ x: -s * q.u - c * q.v, z: s * q.v - c * q.u }));
    const [x, z] = [out.reduce((a, q) => a + q.x, 0), out.reduce((a, q) => a + q.z, 0)];
    const d = Math.hypot(x, z);
    const turn = Math.max(...out.map((q) => Math.acos(Math.min(1, (q.x * x + q.z * z) / d)))) + 0.3;
    terrain.push({ geometry: laid(geometry), solid: false, detail: false, rim: { x: x / d, z: z / d, turn } });
  }
  for (const t of coast.toes) {
    const q = OUTLINE[Math.floor(corner(Math.atan2(t.z, t.x))) % n]!;
    // Toe rocks stay out of the harbour (the quay, the slip).
    if (q.u > -4 && Math.abs(q.v) < 13) t.geometry.dispose();
    else terrain.push({ geometry: laid(t.geometry), solid: false, detail: true });
  }

  // Terraces, low to high: a solid core, a grass lip that is the walked top, the terrace cliff round it, open at its stair.
  const stairs: Stair[] = [];
  const colours = { tread: p.trim, riser: p.cliffHigh, side: p.cliffHigh };
  TIERS.forEach((tier, k) => {
    const low = k === 0 ? 0 : TIERS[k - 1]!.y;
    const at = world(tier);
    const flight = STAIRS.find((st) => st.tier === k)!;
    const gap: CliffGap = { at: toWorld(flight.phi), half: (flight.width / 2 + 0.05) / tier.r };
    terrain.push({ geometry: disc(world, tier, tier.r - 0.1, low - 0.05, tier.y - LIP, p.dirt, null, p), solid: true, detail: false });
    terrain.push({ geometry: disc(world, tier, tier.r + 0.1, tier.y - LIP, tier.y, p.grassLight, 'lawn', p), solid: true, detail: false });
    const wall = cliffWall(tier.r, low - 0.05, tier.y - 0.1, low, p, seededRandom(0x7e44 + k), HILL_CLIFF, gap);
    terrain.push({ geometry: wall.wall.translate(at.x, 0, at.z), solid: true, detail: false, shadeless: true });
    for (const t of wall.toes) {
      if (Math.abs(wrapAngle(Math.atan2(t.z, t.x) - gap.at)) < (flight.width / 2 + t.r + 0.4) / tier.r) t.geometry.dispose();
      else terrain.push({ geometry: t.geometry.translate(at.x, 0, at.z), solid: false, detail: true });
    }
    const top = world(stairTop(flight));
    const st = makeStair(top.x, top.z, port.yaw + flight.phi, low, tier.y, flight.width);
    stairs.push(st);
    terrain.push({ geometry: stairFlight(st, colours), solid: true, detail: false });
  });

  // The great lighthouse on the top terrace, its door toward the town; a brass telescope at the terrace's sea edge.
  const base = TIERS[1]!.y;
  if (NEW) terrain.push(...classTree(port as Harbour, p));
  const parts = NEW ? [] : lighthouse(p, glow, (g) => g.rotateY(port.yaw).translate(world(LIGHTHOUSE).x, base, world(LIGHTHOUSE).z));
  for (const g of parts) terrain.push({ geometry: g, solid: true, detail: false });
  const scope = TIERS[1]!;
  const spot = world({ u: scope.u + Math.cos(0.55) * (scope.r - 1.2), v: scope.v + Math.sin(0.55) * (scope.r - 1.2) });
  for (const g of telescope()) terrain.push({ geometry: g.rotateY(port.yaw + 0.55).translate(spot.x, base, spot.z), solid: false, detail: true });
  return { terrain, glow, stairs };
}

/** The triangles of `g` parted by `of` their middle. */
function runs(g: BufferGeometry, of: (x: number, z: number) => number): Map<number, BufferGeometry> {
  const pos = g.getAttribute('position');
  const tris = new Map<number, number[]>();
  for (let i = 0; i < pos.count; i += 3) {
    const k = of(pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2), pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2));
    if (!tris.has(k)) tris.set(k, []);
    tris.get(k)!.push(i, i + 1, i + 2);
  }
  return new Map([...tris].map(([k, at]) => [k, g.clone().setIndex(at).toNonIndexed()]));
}

/** A flat-topped round of `radius` about `centre` (port frame), y0 to y1: its top lawn-coloured or left out. */
function disc(world: (q: UV) => { x: number; z: number }, centre: UV, radius: number, y0: number, y1: number, side: number, top: 'lawn' | null, p: LookPalette): BufferGeometry {
  const m = new Mesher(world);
  const n = 64;
  const at = (i: number): UV => {
    const phi = (i / n) * 2 * Math.PI;
    return { u: centre.u + Math.cos(phi) * radius, v: centre.v + Math.sin(phi) * radius };
  };
  const lawn = (q: UV): Color => {
    const w = world(q);
    return lawnColour(p, w.x, w.z);
  };
  for (let i = 0; i < n; i++) {
    const a = at(i);
    const b = at((i + 1) % n);
    m.quad([a, y1, side], [b, y1, side], [b, y0, side], [a, y0, side], centre);
    if (top) m.tri([centre, y1, lawn(centre)], [a, y1, lawn(a)], [b, y1, lawn(b)]);
  }
  return surfaced(m.geometry(), top ? Surface.grass : Surface.cliff);
}

/**
 * The lighthouse in its own frame (door to +z): an octagonal stone plinth, a tapering white shaft in three red bands, windows up
 * one side, the gallery with its rail, a glowing lantern (into `glow`) under a red cap with a gold ball; `place` moves each part.
 */
function lighthouse(p: LookPalette, glow: BufferGeometry[], place: (g: BufferGeometry) => BufferGeometry): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const t = TOWER;
  out.push(surfaced(prism(t.r0 + 0.7, t.r0 + 0.9, t.plinth, 8, p.stone), Surface.rock), surfaced(prism(t.r0 + 0.8, t.r0 + 0.8, 0.12, 8, p.trimShade, 0, t.plinth), Surface.rock));
  const bands = [[0, 2.6, WHITE], [2.6, 4.4, TEAL], [4.4, 7, WHITE], [7, 8.8, TEAL], [8.8, 11.2, WHITE], [11.2, 13, TEAL]] as const;
  const radiusAt = (h: number) => t.r0 + ((t.r1 - t.r0) * h) / t.shaft;
  for (const [h0, h1, colour] of bands) out.push(surfaced(prism(radiusAt(h1), radiusAt(h0), h1 - h0, 8, colour, 0, t.plinth + h0), Surface.plaster));
  // Door and its stone frame toward the town, and three windows climbing the shaft.
  out.push(box(1.3, 2.3, 0.3, p.trim, 0, t.plinth, t.r0 - 0.05), box(0.95, 1.95, 0.32, 0x6b4a3a, 0, t.plinth, t.r0));
  for (const [h, turn] of [[3.6, 0.9], [6.2, -0.7], [9.6, 2.4]] as const) {
    const r = radiusAt(h) - 0.02;
    out.push(box(0.5, 0.75, 0.2, 0x3a4a63, 0, t.plinth + h, r).rotateY(turn));
  }
  const g0 = t.plinth + t.shaft;
  out.push(prism(t.r1 + 0.85, t.r1 + 0.6, t.gallery, 8, p.trimShade, 0, g0));
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * 2 * Math.PI;
    out.push(box(0.08, 0.8, 0.08, 0x2f3440, Math.cos(a) * (t.r1 + 0.75), g0 + t.gallery, Math.sin(a) * (t.r1 + 0.75)));
  }
  out.push(prism(t.r1 + 0.8, t.r1 + 0.8, 0.08, 16, 0x2f3440, 0, g0 + t.gallery + 0.8, 0, true));
  const l0 = g0 + t.gallery;
  out.push(prism(t.r1 - 0.25, t.r1 - 0.25, 0.25, 8, 0x2f3440, 0, l0), prism(t.r1 - 0.2, t.r1 - 0.2, 0.2, 8, 0x2f3440, 0, l0 + t.lantern - 0.2));
  glow.push(place(prism(t.r1 - 0.3, t.r1 - 0.3, t.lantern - 0.4, 8, LANTERN, 0, l0 + 0.25)));
  out.push(surfaced(cone(t.r1 + 0.15, t.roof, 8, CAP, 0, l0 + t.lantern), Surface.roof));
  out.push(prism(0.28, 0.28, 0.5, 8, BRASS, 0, l0 + t.lantern + t.roof - 0.1), prism(0.04, 0.06, 1.1, 4, 0x2f3440, 0, l0 + t.lantern + t.roof + 0.35));
  return out.map(place);
}

/** A brass telescope on a wooden tripod, looking out along +z. */
function telescope(): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * 2 * Math.PI;
    out.push(box(0.07, 1.25, 0.07, 0x8a5636, 0, 0, 0).rotateZ(0.22).rotateY(a).translate(Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14));
  }
  out.push(prism(0.1, 0.14, 1.3, 8, BRASS, 0, 0, 0).rotateX(Math.PI / 2 - 0.25).translate(0, 1.3, 0.1));
  return out;
}

function surfaced(g: BufferGeometry, id: SurfaceId): BufferGeometry {
  g.setAttribute('surface', new BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(id), 1));
  return g;
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
