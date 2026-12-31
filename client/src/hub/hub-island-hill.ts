import { BufferAttribute, Color, type BufferGeometry } from 'three';
import { portPoint, type Harbour } from '../sea/ports';
import { CLIFF, cliffWall, TERRACE_CLIFF, type CliffGap } from '../world/cliff-wall';
import type { TerrainPart } from '../world/dressing';
import { lawnColour } from '../world/lawn-colour';
import type { LookPalette } from '../world/look';
import { seededRandom } from '../world/random';
import { makeStair, stairFlight, type Stair } from '../world/stair';
import { Surface, type SurfaceId } from '../world/surfaces';
import { Mesher } from './hub-island-land';
import { INWARD, inFromCorner, OUTLINE, SANDY, STAIRS, stairTop, TIERS, type UV } from './hub-island-plan';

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

function surfaced(g: BufferGeometry, id: SurfaceId): BufferGeometry {
  g.setAttribute('surface', new BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(id), 1));
  return g;
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
