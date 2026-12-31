import { BufferAttribute, Color, type BufferGeometry } from 'three';
import { portPoint, type Harbour } from '../sea/ports';
import { cliffWall, TERRACE_CLIFF, type CliffGap } from '../world/cliff-wall';
import type { TerrainPart } from '../world/dressing';
import { box, prism } from '../world/landmarks/shapes';
import { lawnColour } from '../world/lawn-colour';
import type { LookPalette } from '../world/look';
import { seededRandom } from '../world/random';
import { makeStair, stairFlight, type Stair } from '../world/stair';
import { Surface, type SurfaceId } from '../world/surfaces';
import { Mesher } from './hub-island-land';
import { STAIRS, stairTop, TIERS, tierRadius, type UV } from './hub-island-plan';

/** A terrace's grass lip over its cliff (m), as a course's raised lawns. */
const LIP = 0.16;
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
    terrain.push({ geometry: bend(wall.wall, tier.r, radius).translate(at.x, 0, at.z), solid: true, detail: false });
    for (const t of wall.toes) {
      if (Math.abs(wrapAngle(Math.atan2(t.z, t.x) - gap.at)) < (flight.width / 2 + t.r + 0.4) / tier.r) t.geometry.dispose();
      else terrain.push({ geometry: bend(t.geometry, tier.r, radius).translate(at.x, 0, at.z), solid: false, detail: true });
    }
    const top = world(stairTop(flight));
    const st = makeStair(top.x, top.z, port.yaw + flight.phi, low, tier.y, flight.width);
    stairs.push(st);
    terrain.push({ geometry: stairFlight(st, colours), solid: true, detail: false });
  });

  // A brass telescope at the top terrace's sea edge; the lighthouse is `hub-rough-town.ts`.
  const base = TIERS[1]!.y;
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
