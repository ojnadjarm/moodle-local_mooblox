import { BufferAttribute, BufferGeometry, Color, ShapeUtils, Vector2 } from 'three';
import { portPoint, type Harbour } from '../sea/ports';
import { WATER_Y } from '../world/dressing';
import type { HomeLand } from '../world/island-builder';
import { lawnColour } from '../world/lawn-colour';
import type { LookPalette } from '../world/look';
import { Surface, type SurfaceId } from '../world/surfaces';
import { GREAT } from './great-lighthouse';
import { NEW } from './great-lighthouse-rough';
import { APRON, BEACH, DOOR_HALF, DOOR_WALKS, fromPolar, frontRadius, HEADS, inFromCorner, lawnIn, OUTLINE, PLAZA, PROMENADE, SANDY, shoreDiscs, STREETS, STREET_HALF, WALK, WALKS, type Disc, type UV } from './hub-island-plan';

/** Harbour stone of the town's paving: cool cut stone in two shades (a course's walks are terracotta). */
export const HARBOUR_STONE = [0xd7dde1, 0xc4ccd3] as const;
/** The Mooblox teal of the compass rose's diagonals. */
const TEAL = [0x2fa39a, 0x1f7a78] as const;
/** Paving tops (m): the back walk, the walk to the light 1 cm over it, streets, the walks' heads, the stair apron, the promenade, then the plaza's base, trim ring, rose and centre 1 cm apart. */
const Y = { walk: 0.035, street: 0.05, head: 0.055, apron: 0.06, promenade: 0.09, plaza: 0.1, trim: 0.11, rose: 0.12, centre: 0.13 } as const;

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

/** The hub island's land round `port`: shore discs for the water, and lawn, beach, lip, skirt, cliff foot and paving. */
export function hubLand(port: Pick<Harbour, 'x' | 'z' | 'yaw'>): HomeLand {
  const world = (p: UV) => portPoint(port, p.u, p.v);
  return {
    shore: [...shoreDiscs(), ...(NEW ? [{ ...GREAT, r: 9.4 }] : [])].map((d) => ({ ...world(d), radius: d.r })),
    land: (p) => [...ground(world, p), ...paving(world, p)],
  };
}

/** Edge (m) of the lawn's squares, and how far from its edge they stay. */
const TILE = { size: 6, edge: 2 } as const;

/** The lawn inside `rim` as triangles: squares in the middle, for the lawn's colour to change over, and what fits between them and the rim. */
function lawnTiles(rim: readonly UV[]): UV[][] {
  const { size, edge } = TILE;
  const [us, vs] = [rim.map((q) => q.u), rim.map((q) => q.v)];
  const at = (i: number, j: number): UV => ({ u: Math.min(...us) + i * size, v: Math.min(...vs) + j * size });
  const [w, h] = [Math.ceil((Math.max(...us) - Math.min(...us)) / size), Math.ceil((Math.max(...vs) - Math.min(...vs)) / size)];
  const full = Array.from({ length: w * h }, (_, k) => [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]].every(([a, b]) => lawnIn(at((k % w) + a!, Math.floor(k / w) + b!)) > edge));
  const has = (i: number, j: number): boolean => i >= 0 && j >= 0 && i < w && j < h && full[j * w + i]!;
  // Two squares never meet at a corner alone: the edge round them would cross itself.
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (const s of [-1, 1]) if (has(i, j) && has(i + s, j + 1) && !has(i + s, j) && !has(i, j + 1)) full[j * w + i] = false;
  const out: UV[][] = [];
  const next = new Map<string, [number, number]>();
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (!has(i, j)) continue;
    const c = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] as const;
    out.push([c[0], c[1], c[2]], [c[0], c[2], c[3]]);
    for (const [open, a, b] of [[!has(i, j - 1), [i, j], [i + 1, j]], [!has(i + 1, j), [i + 1, j], [i + 1, j + 1]], [!has(i, j + 1), [i + 1, j + 1], [i, j + 1]], [!has(i - 1, j), [i, j + 1], [i, j]]] as const) if (open) next.set(a.join(), [...b]);
  }
  const holes: UV[][] = [];
  while (next.size) {
    const loop: UV[] = [];
    for (let key = next.keys().next().value!; next.has(key); ) {
      const [i, j] = next.get(key)!;
      next.delete(key);
      loop.push(at(i, j));
      key = `${i},${j}`;
    }
    holes.push(loop);
  }
  const flat = (l: readonly UV[]): Vector2[] => l.map((q) => new Vector2(q.u, q.v));
  const all = [...rim, ...holes.flat()];
  for (const t of ShapeUtils.triangulateShape(flat(rim), holes.map(flat))) out.push(t.map((k) => all[k]!));
  return out;
}

/** The lawn, the beach from the grass down under the water, the grass lip rolling over the rim, the dirt skirt under it and the sand at the cliff's foot. */
function ground(world: (p: UV) => { x: number; z: number }, p: LookPalette): LandPart[] {
  const n = OUTLINE.length;
  const [grass, sand, lip, skirt] = [new Mesher(world), new Mesher(world), new Mesher(world), new Mesher(world)];
  const lawn = (q: UV): Color => {
    const w = world(q);
    return lawnColour(p, w.x, w.z);
  };
  for (const [a, b, c] of lawnTiles(OUTLINE.map((_, i) => inFromCorner(i, SANDY[i]! * BEACH.depth)))) grass.tri([a!, 0, lawn(a!)], [b!, 0, lawn(b!)], [c!, 0, lawn(c!)]);
  // The lip: a rounded grass edge from 35 cm in over the rim and down to the cliff top (as `island-builder.ts`).
  const profile: readonly (readonly [number, number])[] = [[0.35, 0], [0.085, -0.067], [-0.1, -0.35], [0, -0.4]];
  const band = (m: Mesher, i: number, j: number, a: readonly [number, number], b: readonly [number, number], colour: number, from?: UV): void =>
    m.quad([inFromCorner(i, a[0]), a[1], colour], [inFromCorner(j, a[0]), a[1], colour], [inFromCorner(j, b[0]), b[1], colour], [inFromCorner(i, b[0]), b[1], colour], from);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [a, b] = [SANDY[i]!, SANDY[j]!];
    if (a || b) {
      const { depth, shelf, out } = BEACH;
      // Where the beach ends it stands against the skirt, which leans in.
      const row = (d: number, y: number, lean = 0): readonly [Corner, Corner] => [[inFromCorner(i, a ? d * a : lean), y, p.sand], [inFromCorner(j, b ? d * b : lean), y, p.sand]];
      const rows = [row(depth, 0), row(shelf, 0), row((shelf - out) / 2, WATER_Y * 0.62, 0.25), row(-out, WATER_Y - 0.6, 0.5)];
      for (let k = 0; k < 3; k++) sand.quad(rows[k]![0], rows[k]![1], rows[k + 1]![1], rows[k + 1]![0], k ? inFromCorner(i, 8) : undefined);
      continue;
    }
    const inner = inFromCorner(i, 4);
    for (let k = 0; k < 3; k++) band(lip, i, j, profile[k]!, profile[k + 1]!, p.grassLight, inner);
    skirt.quad([inFromCorner(i, 0), -0.4, p.dirt], [inFromCorner(j, 0), -0.4, p.dirt], [inFromCorner(j, 0.5), WATER_Y - 0.6, p.dirtDark], [inFromCorner(i, 0.5), WATER_Y - 0.6, p.dirtDark], inner);
    band(sand, i, j, [0.5, WATER_Y + 0.27], [-0.9, WATER_Y + 0.27], p.sand);
    band(sand, i, j, [-0.9, WATER_Y + 0.27], [-1.6, WATER_Y - 0.03], p.sand, inner);
  }
  return [
    { geometry: grass.geometry(), surface: Surface.grass },
    { geometry: sand.geometry(), surface: Surface.sand },
    { geometry: lip.geometry(), surface: Surface.grass },
    { geometry: skirt.geometry(), surface: Surface.cliff },
  ];
}

/** A walk of slabs in two shades with a cream trim that falls to the lawn. */
function walk(m: Mesher, line: readonly UV[], y: number, p: LookPalette): void {
  const side = line.map((q, i) => {
    const [a, b] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
    const d = Math.hypot(b.u - a.u, b.v - a.v);
    return (k: number): UV => ({ u: q.u - ((b.v - a.v) / d) * k, v: q.v + ((b.u - a.u) / d) * k });
  });
  const { half, trim } = WALK;
  for (let i = 0; i + 1 < side.length; i++) {
    const [a, b] = [side[i]!, side[i + 1]!];
    const c = HARBOUR_STONE[i % 2]!;
    m.quad([a(half), y, c], [a(-half), y, c], [b(-half), y, c], [b(half), y, c]);
    for (const k of [-1, 1]) m.quad([a(k * half), y, p.trim], [a(k * (half + trim)), 0, p.trim], [b(k * (half + trim)), 0, p.trim], [b(k * half), y, p.trim]);
  }
}

/** A round paved head of a walk, wedges in two shades in a cream trim. */
function head(m: Mesher, d: Disc, p: LookPalette): void {
  const n = 20;
  const at = (i: number, r: number): UV => ({ u: d.u + Math.cos((i / n) * 2 * Math.PI) * r, v: d.v + Math.sin((i / n) * 2 * Math.PI) * r });
  for (let i = 0; i < n; i++) {
    const c = HARBOUR_STONE[Math.floor(i / 2) % 2]!;
    m.tri([d, Y.head, c], [at(i, d.r - WALK.trim), Y.head, c], [at(i + 1, d.r - WALK.trim), Y.head, c]);
    m.quad([at(i, d.r - WALK.trim), Y.head, p.trim], [at(i, d.r), 0, p.trim], [at(i + 1, d.r), 0, p.trim], [at(i + 1, d.r - WALK.trim), Y.head, p.trim]);
  }
}

/** The town's paving: the promenade along the front, the streets, the stair's apron and the compass-rose plaza. */
function paving(world: (p: UV) => { x: number; z: number }, p: LookPalette): LandPart[] {
  const stone = new Mesher(world);
  // Promenade: two bands of slabs along the coast, chequered, a kerb face on its inland edge.
  const steps = Math.round((PROMENADE.to - PROMENADE.from) / (2 * (Math.PI / 180)));
  const mid = (PROMENADE.lip + PROMENADE.depth) / 2;
  const at = (t: number, d: number): UV => fromPolar(t, frontRadius(t) - d);
  for (let i = 0; i < steps; i++) {
    const t0 = PROMENADE.from + ((PROMENADE.to - PROMENADE.from) * i) / steps;
    const t1 = PROMENADE.from + ((PROMENADE.to - PROMENADE.from) * (i + 1)) / steps;
    for (const [k, [d0, d1]] of ([[PROMENADE.lip, mid], [mid, PROMENADE.depth]] as const).entries()) {
      const c = HARBOUR_STONE[(i + k) % 2]!;
      stone.quad([at(t0, d0), Y.promenade, c], [at(t1, d0), Y.promenade, c], [at(t1, d1), Y.promenade, c], [at(t0, d1), Y.promenade, c]);
    }
    stone.quad([at(t0, PROMENADE.depth), Y.promenade, p.trimShade], [at(t1, PROMENADE.depth), Y.promenade, p.trimShade], [at(t1, PROMENADE.depth), 0, p.trimShade], [at(t0, PROMENADE.depth), 0, p.trimShade], at((t0 + t1) / 2, -20));
  }
  WALKS.forEach((line, k) => walk(stone, line, Y.walk + 0.01 * (WALKS.length - 1 - k), p));
  for (const d of HEADS) head(stone, d, p);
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
