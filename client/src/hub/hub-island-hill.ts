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
import { Mesher } from './hub-island-land';
import { CENTRE, coastRadius, LIGHTHOUSE, STAIRS, stairTop, TIERS, tierRadius, type UV } from './hub-island-plan';

/** A terrace's grass lip over its cliff (m), as a course's raised lawns. */
const LIP = 0.16;
/** The island cliff's top under the grass lip, and its ledges 5 mm off the beach's 1 cm grid (`dressing.ts`). */
const RIM_TOP = -0.42;
const ISLAND_CLIFF = { ...CLIFF, level: 0.005 } as const;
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
  // Bearings: the port's frame (off the harbour axis) to a world angle (x = cos a, z = sin a) and back.
  const toWorld = (phi: number): number => Math.atan2(Math.cos(phi) * c - Math.sin(phi) * s, Math.cos(phi) * s + Math.sin(phi) * c);
  const toPort = (a: number): number => Math.atan2(Math.cos(a) * c - Math.sin(a) * s, Math.cos(a) * s + Math.sin(a) * c);
  const terrain: TerrainPart[] = [];
  const glow: BufferGeometry[] = [];

  // The island cliff: the course's designed wall built round a circle, bent onto the coast.
  const middle = world(CENTRE);
  const coast = cliffWall(30, WATER_Y - 0.4, RIM_TOP, WATER_Y, p, seededRandom(0x4b1d), ISLAND_CLIFF);
  terrain.push({ geometry: bend(coast.wall, 30, (a) => coastRadius(toPort(a))).translate(middle.x, 0, middle.z), solid: false, detail: false });
  for (const t of coast.toes) {
    const a = Math.atan2(t.z, t.x);
    const q = world({ u: CENTRE.u + Math.cos(toPort(a)) * coastRadius(toPort(a)), v: CENTRE.v + Math.sin(toPort(a)) * coastRadius(toPort(a)) });
    // Toe rocks stay out of the harbour (the quay, the slip, the breakwater's root).
    const local = { u: (q.x - port.x) * s + (q.z - port.z) * c, v: (q.x - port.x) * c - (q.z - port.z) * s };
    if (local.u > -4 && Math.abs(local.v) < 13) t.geometry.dispose();
    else terrain.push({ geometry: bend(t.geometry, 30, (b) => coastRadius(toPort(b))).translate(middle.x, 0, middle.z), solid: false, detail: true });
  }

  // Terraces, low to high: a solid core, a grass lip that is the walked top, the terrace cliff bent onto its edge, open at its stair.
  const stairs: Stair[] = [];
  const colours = { tread: p.trim, riser: p.cliffHigh, side: p.cliffHigh };
  TIERS.forEach((tier, k) => {
    const low = k === 0 ? 0 : TIERS[k - 1]!.y;
    const at = world(tier);
    const radius = (a: number) => tierRadius(k, toPort(a));
    const flight = STAIRS.find((st) => st.tier === k)!;
    const gap: CliffGap = { at: toWorld(flight.phi), half: (flight.width / 2 + 0.05) / tierRadius(k, flight.phi) };
    terrain.push({ geometry: starPrism(world, tier, (phi) => tierRadius(k, phi) - 0.1, low - 0.05, tier.y - LIP, p.dirt, null, p), solid: true, detail: false });
    terrain.push({ geometry: starPrism(world, tier, (phi) => tierRadius(k, phi) + 0.1, tier.y - LIP, tier.y, p.grassLight, 'lawn', p), solid: true, detail: false });
    const wall = cliffWall(tier.r, low - 0.05, tier.y - 0.1, low, p, seededRandom(0x7e44 + k), TERRACE_CLIFF, gap);
    terrain.push({ geometry: bend(wall.wall, tier.r, radius).translate(at.x, 0, at.z), solid: true, detail: false, shadeless: true });
    for (const t of wall.toes) {
      if (Math.abs(wrapAngle(Math.atan2(t.z, t.x) - gap.at)) < (flight.width / 2 + t.r + 0.4) / tier.r) t.geometry.dispose();
      else terrain.push({ geometry: bend(t.geometry, tier.r, radius).translate(at.x, 0, at.z), solid: false, detail: true });
    }
    const top = world(stairTop(flight));
    const st = makeStair(top.x, top.z, port.yaw + flight.phi, low, tier.y, flight.width);
    stairs.push(st);
    terrain.push({ geometry: stairFlight(st, colours), solid: true, detail: false });
  });

  // The great lighthouse on the top terrace, its door toward the town; a brass telescope at the terrace's sea edge.
  const base = TIERS[1]!.y;
  const parts = lighthouse(p, glow, (g) => g.rotateY(port.yaw).translate(world(LIGHTHOUSE).x, base, world(LIGHTHOUSE).z));
  for (const g of parts) terrain.push({ geometry: g, solid: true, detail: false });
  const scope = TIERS[1]!;
  const spot = world({ u: scope.u + Math.cos(0.55) * (scope.r - 1.2), v: scope.v + Math.sin(0.55) * (scope.r - 1.2) });
  for (const g of telescope()) terrain.push({ geometry: g.rotateY(port.yaw + 0.55).translate(spot.x, base, spot.z), solid: false, detail: true });
  return { terrain, glow, stairs };
}

/** `g` (local to a circle of radius `r0` round the origin) with every vertex moved out along its bearing to the edge `radius(a)` draws. */
function bend(g: BufferGeometry, r0: number, radius: (a: number) => number): BufferGeometry {
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const a = Math.atan2(z, x);
    const d = Math.hypot(x, z) + radius(a) - r0;
    pos.setXYZ(i, Math.cos(a) * d, pos.getY(i), Math.sin(a) * d);
  }
  g.computeVertexNormals();
  return g;
}

/** A flat-topped prism over the star-shaped outline round `centre` (port frame), y0 to y1: its top lawn-coloured or in `top`. */
function starPrism(world: (q: UV) => { x: number; z: number }, centre: UV, radius: (phi: number) => number, y0: number, y1: number, side: number, top: 'lawn' | null, p: LookPalette): BufferGeometry {
  const m = new Mesher(world);
  const n = 64;
  const at = (i: number): UV => {
    const phi = (i / n) * 2 * Math.PI;
    const r = radius(phi);
    return { u: centre.u + Math.cos(phi) * r, v: centre.v + Math.sin(phi) * r };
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
