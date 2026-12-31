import { BufferAttribute, BufferGeometry, Color } from 'three';
import { portPoint, type Harbour } from '../sea/ports';
import { WATER_Y } from '../world/dressing';
import type { HomeLand } from '../world/island-builder';
import { lawnColour } from '../world/lawn-colour';
import type { LookPalette } from '../world/look';
import { Surface, type SurfaceId } from '../world/surfaces';
import { APRON, BEACH, COAST_SEGMENTS, coastRadius, DOOR_HALF, DOOR_WALKS, fromPolar, PLAZA, PROMENADE, shoreDiscs, STREETS, STREET_HALF, type UV } from './hub-island-plan';

/** Harbour stone of the town's paving: cool cut stone in two shades (a course's walks are terracotta). */
export const HARBOUR_STONE = [0xd7dde1, 0xc4ccd3] as const;
/** The Mooblox teal of the compass rose's diagonals. */
const TEAL = [0x2fa39a, 0x1f7a78] as const;
/** Paving tops (m): streets, the stair apron, the promenade, then the plaza's base, trim ring, rose and centre 1 cm apart. */
const Y = { street: 0.05, apron: 0.06, promenade: 0.07, plaza: 0.1, trim: 0.11, rose: 0.12, centre: 0.13 } as const;

/** A part of the island's ground: vertex-coloured, in world space, with its atlas layer. */
export interface LandPart {
  readonly geometry: BufferGeometry;
  readonly surface: SurfaceId;
}

export type Corner = readonly [UV, number, number | Color];

/** Triangles in world space with a colour per vertex, each wound to face up (or along `out` for walls). */
export class Mesher {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];
  private readonly c = new Color();

  constructor(private readonly world: (p: UV) => { x: number; z: number }) {}

  /** A triangle of three (point, y, colour) corners facing up, or facing away from `from` (a wall). */
  tri(a: Corner, b: Corner, c: Corner, from?: UV): void {
    const [pa, pb, pc] = [a, b, c].map(([q, y]) => ({ ...this.world(q), y }));
    const nx = (pb!.y - pa!.y) * (pc!.z - pa!.z) - (pb!.z - pa!.z) * (pc!.y - pa!.y);
    const ny = (pb!.z - pa!.z) * (pc!.x - pa!.x) - (pb!.x - pa!.x) * (pc!.z - pa!.z);
    const nz = (pb!.x - pa!.x) * (pc!.y - pa!.y) - (pb!.y - pa!.y) * (pc!.x - pa!.x);
    let facing = ny;
    if (from) {
      const o = this.world(from);
      facing = nx * (pa!.x - o.x) + nz * (pa!.z - o.z);
    }
    const order = facing < 0 ? [a, c, b] : [a, b, c];
    for (const [q, y, colour] of order) {
      const w = this.world(q);
      this.pos.push(w.x, y, w.z);
      if (colour instanceof Color) this.col.push(colour.r, colour.g, colour.b);
      else {
        this.c.set(colour);
        this.col.push(this.c.r, this.c.g, this.c.b);
      }
    }
  }

  /** A quad a-b-c-d (corners in order round it), facing up or away from `from`. */
  quad(a: Corner, b: Corner, c: Corner, d: Corner, from?: UV): void {
    this.tri(a, b, c, from);
    this.tri(a, c, d, from);
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3));
    g.computeVertexNormals();
    return g;
  }
}

/** How far in from the coast the cove's sand reaches at bearing `theta` (0 outside the cove). */
export function beachDepth(theta: number): number {
  if (theta < BEACH.from || theta > BEACH.to) return 0;
  return BEACH.depth * Math.pow(Math.sin((Math.PI * (theta - BEACH.from)) / (BEACH.to - BEACH.from)), 0.6);
}

/** The hub island's land round `port`: shore discs for the water, and lawn, cove sand, lip, skirt, beach apron and paving. */
export function hubLand(port: Pick<Harbour, 'x' | 'z' | 'yaw'>): HomeLand {
  const world = (p: UV) => portPoint(port, p.u, p.v);
  return {
    shore: shoreDiscs().map((d) => ({ ...world(d), radius: d.r })),
    land: (p) => [...ground(world, p), ...paving(world, p)],
  };
}

/** Lawn and cove sand on top, the grass lip rolling over the rim, the dirt skirt under it and the sand apron at the water. */
function ground(world: (p: UV) => { x: number; z: number }, p: LookPalette): LandPart[] {
  const n = COAST_SEGMENTS;
  const grass = new Mesher(world);
  const sand = new Mesher(world);
  const lip = new Mesher(world);
  const lipSand = new Mesher(world);
  const skirt = new Mesher(world);
  const apron = new Mesher(world);
  const lawn = (q: UV): Color => {
    const w = world(q);
    return lawnColour(p, w.x, w.z);
  };
  const theta = (i: number) => (i / n) * 2 * Math.PI;
  const at = (i: number, d: number): UV => {
    const t = theta(i);
    return fromPolar(t, coastRadius(t) - d);
  };
  // Grass rings in from the sand's edge: 9 m in, then 62 % and 30 % of the way to the centre.
  const rings = (i: number): UV[] => {
    const t = theta(i);
    const c = coastRadius(t);
    const b = beachDepth(t);
    return [at(i, b), at(i, Math.max(b + 0.5, 9)), fromPolar(t, c * 0.62), fromPolar(t, c * 0.3)];
  };
  const centre = fromPolar(0, 0);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const a = rings(i);
    const b = rings(j);
    for (let k = 0; k + 1 < a.length; k++) grass.quad([a[k]!, 0, lawn(a[k]!)], [b[k]!, 0, lawn(b[k]!)], [b[k + 1]!, 0, lawn(b[k + 1]!)], [a[k + 1]!, 0, lawn(a[k + 1]!)]);
    grass.tri([a[3]!, 0, lawn(a[3]!)], [b[3]!, 0, lawn(b[3]!)], [centre, 0, lawn(centre)]);
    const sandy = beachDepth(theta(i)) > 0 || beachDepth(theta(j)) > 0;
    if (sandy) sand.quad([at(i, 0), 0, p.sand], [at(j, 0), 0, p.sand], [b[0]!, 0, p.sand], [a[0]!, 0, p.sand]);
    // The lip: a rounded grass edge from 35 cm in over the rim and down to the cliff top (as `island-builder.ts`).
    const profile: readonly (readonly [number, number])[] = [[0.35, 0], [0.211, -0.017], [0.085, -0.067], [-0.014, -0.144], [-0.078, -0.242], [-0.1, -0.35], [0, -0.4]];
    const edge = sandy ? lipSand : lip;
    const colour = sandy ? p.sand : p.grassLight;
    for (let k = 0; k + 1 < profile.length; k++) {
      const [d0, y0] = profile[k]!;
      const [d1, y1] = profile[k + 1]!;
      edge.quad([at(i, d0), y0, colour], [at(j, d0), y0, colour], [at(j, d1), y1, colour], [at(i, d1), y1, colour], centre);
    }
    skirt.quad([at(i, 0), -0.4, p.dirt], [at(j, 0), -0.4, p.dirt], [at(j, 0.5), WATER_Y - 0.6, p.dirtDark], [at(i, 0.5), WATER_Y - 0.6, p.dirtDark], centre);
    const top = WATER_Y + 0.27;
    apron.quad([at(i, 2), top, p.sand], [at(j, 2), top, p.sand], [at(j, -0.9), top, p.sand], [at(i, -0.9), top, p.sand]);
    apron.quad([at(i, -0.9), top, p.sand], [at(j, -0.9), top, p.sand], [at(j, -1.6), WATER_Y - 0.03, p.sand], [at(i, -1.6), WATER_Y - 0.03, p.sand], centre);
  }
  return [
    { geometry: grass.geometry(), surface: Surface.grass },
    { geometry: sand.geometry(), surface: Surface.sand },
    { geometry: lip.geometry(), surface: Surface.grass },
    { geometry: lipSand.geometry(), surface: Surface.sand },
    { geometry: skirt.geometry(), surface: Surface.cliff },
    { geometry: apron.geometry(), surface: Surface.sand },
  ];
}

/** The town's paving: the promenade along the front, the streets, the stair's apron and the compass-rose plaza. */
function paving(world: (p: UV) => { x: number; z: number }, p: LookPalette): LandPart[] {
  const stone = new Mesher(world);
  // Promenade: two bands of slabs along the coast, chequered, a kerb face on its inland edge.
  const steps = Math.round((PROMENADE.to - PROMENADE.from) / (2 * (Math.PI / 180)));
  const mid = (PROMENADE.lip + PROMENADE.depth) / 2;
  const at = (t: number, d: number): UV => fromPolar(t, coastRadius(t) - d);
  for (let i = 0; i < steps; i++) {
    const t0 = PROMENADE.from + ((PROMENADE.to - PROMENADE.from) * i) / steps;
    const t1 = PROMENADE.from + ((PROMENADE.to - PROMENADE.from) * (i + 1)) / steps;
    for (const [k, [d0, d1]] of ([[PROMENADE.lip, mid], [mid, PROMENADE.depth]] as const).entries()) {
      const c = HARBOUR_STONE[(i + k) % 2]!;
      stone.quad([at(t0, d0), Y.promenade, c], [at(t1, d0), Y.promenade, c], [at(t1, d1), Y.promenade, c], [at(t0, d1), Y.promenade, c]);
    }
    stone.quad([at(t0, PROMENADE.depth), Y.promenade, p.trimShade], [at(t1, PROMENADE.depth), Y.promenade, p.trimShade], [at(t1, PROMENADE.depth), 0, p.trimShade], [at(t0, PROMENADE.depth), 0, p.trimShade], at((t0 + t1) / 2, -20));
  }
  for (const [a, b] of STREETS) strip(stone, a, b, STREET_HALF, Y.street, HARBOUR_STONE[1]);
  for (const [a, b] of DOOR_WALKS) strip(stone, a, b, DOOR_HALF, Y.street, HARBOUR_STONE[1]);
  const apron = [{ u: APRON.u0, v: -APRON.half }, { u: APRON.u1, v: -APRON.half }, { u: APRON.u1, v: APRON.half }, { u: APRON.u0, v: APRON.half }] as const;
  stone.quad([apron[0], Y.apron, HARBOUR_STONE[0]], [apron[3], Y.apron, HARBOUR_STONE[0]], [apron[2], Y.apron, HARBOUR_STONE[0]], [apron[1], Y.apron, HARBOUR_STONE[0]]);
  plaza(stone, world, p);
  return [{ geometry: stone.geometry(), surface: Surface.paving }];
}

/** A paved strip from a to b, `half` wide each side, its ends pushed 0.8 m on under the paving it joins. */
function strip(m: Mesher, a: UV, b: UV, half: number, y: number, colour: number): void {
  const len = Math.hypot(b.u - a.u, b.v - a.v);
  const du = (b.u - a.u) / len;
  const dv = (b.v - a.v) / len;
  const s = { u: a.u - du * 0.8, v: a.v - dv * 0.8 };
  const e = { u: b.u + du * 0.8, v: b.v + dv * 0.8 };
  const side = (q: UV, k: number): UV => ({ u: q.u - dv * half * k, v: q.v + du * half * k });
  m.quad([side(s, 1), y, colour], [side(s, -1), y, colour], [side(e, -1), y, colour], [side(e, 1), y, colour]);
}

/**
 * The plaza: wedges of harbour stone in a cream trim ring with a kerb face, a 16-point compass rose on it (north to the world's
 * north: terracotta cardinals, teal diagonals, cream between, each point lit on one half) and a dark stone disc in the middle.
 */
function plaza(m: Mesher, world: (p: UV) => { x: number; z: number }, p: LookPalette): void {
  const { u, v, r } = PLAZA;
  const at = (a: number, d: number): UV => ({ u: u + Math.cos(a) * d, v: v + Math.sin(a) * d });
  const centre: UV = { u, v };
  const n = 48;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * 2 * Math.PI;
    const a1 = ((i + 1) / n) * 2 * Math.PI;
    const c = HARBOUR_STONE[Math.floor(i / 2) % 2]!;
    m.tri([centre, Y.plaza, c], [at(a0, r - 0.55), Y.plaza, c], [at(a1, r - 0.55), Y.plaza, c]);
    m.quad([at(a0, r - 0.6), Y.trim, p.trim], [at(a0, r), Y.trim, p.trim], [at(a1, r), Y.trim, p.trim], [at(a1, r - 0.6), Y.trim, p.trim]);
    m.quad([at(a0, r), Y.trim, p.trimShade], [at(a0, r), 0, p.trimShade], [at(a1, r), 0, p.trimShade], [at(a1, r), Y.trim, p.trimShade], centre);
  }
  // The world's north (-z) as a bearing in the port's frame: the u axis runs along (s, c) in world x, z.
  const o = world(centre);
  const ua = world({ u: u + 1, v });
  const north = Math.atan2(ua.x - o.x, -(ua.z - o.z));
  for (let k = 0; k < 16; k++) {
    const a = north + (k / 16) * 2 * Math.PI;
    const cardinal = k % 4 === 0;
    const diagonal = k % 2 === 0 && !cardinal;
    const len = cardinal ? 7.2 : diagonal ? 5.1 : 3.4;
    const w = cardinal ? 0.95 : diagonal ? 0.75 : 0.5;
    const [lit, shade] = cardinal ? [p.path[0] ?? 0xe0844f, 0xb4583a] : diagonal ? TEAL : [p.trim, p.trimShade];
    const y = Y.rose + (cardinal ? 0.01 : diagonal ? 0.005 : 0);
    const tip = at(a, len);
    m.tri([centre, y, lit], [at(a - w / 1.6, 1.6), y, lit], [tip, y, lit]);
    m.tri([centre, y, shade], [tip, y, shade], [at(a + w / 1.6, 1.6), y, shade]);
  }
  for (let i = 0; i < 16; i++) {
    const a0 = (i / 16) * 2 * Math.PI;
    const a1 = ((i + 1) / 16) * 2 * Math.PI;
    m.tri([centre, Y.centre + 0.01, 0x5b6470], [at(a0, 1.9), Y.centre + 0.01, 0x5b6470], [at(a1, 1.9), Y.centre + 0.01, 0x5b6470]);
  }
}
