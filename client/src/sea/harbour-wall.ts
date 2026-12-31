import { SphereGeometry, Vector3, type BufferGeometry } from 'three';
import { sittingBeast, type BeastKind } from '../world/beasts';
import { WATER_Y } from '../world/dressing';
import { cone, facet } from '../world/landmarks/shapes';
import { block, limb, skin, tag, type Paint } from '../world/loft';
import { PropColour } from '../world/props/prop-shapes';
import { Surface } from '../world/surfaces';
import { MOUTH, STUMP, WALL, wallLine } from './ports';

const STONE = [0xe6d3b2, 0xd9c3a0, 0xeedfc2] as const;
const CREAM = 0xf4e6cc;
const WET = 0x9d8d74;
const SLATE = 0x2f7284;
const GOLD = 0xf6c445;
const FOOT = WATER_Y - 0.7;
/** How high the sea leaves the stone dark. */
const TIDE = WATER_Y + 0.4;

const rock = (g: BufferGeometry): BufferGeometry => tag(g, Surface.rock);
const brick = (g: BufferGeometry): BufferGeometry => tag(g, Surface.brick);

/**
 * The round wall of a port on an island of `radius` (port space): coursed stone on a wet foot under a cream coping, a buttress at every
 * third joint, a stump at its right end, a round tower either side of the mouth. On the towers sit two of `beast`, a dark bowl in their
 * paws; a port without one has a stone lantern on each, its lamp in `glow`.
 */
export function wallParts(radius: number, beast?: BeastKind): { solid: BufferGeometry[]; trim: BufferGeometry[]; glow: BufferGeometry[] } {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const glow: BufferGeometry[] = [];
  for (const side of [-1, 1] as const) {
    const line = wallLine(radius, side, 1.3);
    const turns = line.map((_, k) => {
      const [a, b] = [line[Math.max(0, k - 1)]!, line[Math.min(line.length - 1, k + 1)]!];
      return Math.atan2(b.v - a.v, b.u - a.u);
    });
    /** The wall's section at joint `k`, moved `along` m: half as wide as `low` at y0, `high` at y1. */
    const section = (k: number, low: number, y0: number, high: number, y1: number, along = 0): Vector3[] => {
      const [{ u, v }, s, c] = [line[k]!, Math.sin(turns[k]!), Math.cos(turns[k]!)];
      return [[-low, y0], [low, y0], [high, y1], [-high, y1]].map(([e, y]) => new Vector3(v + c * e! + s * along, y, u - s * e! + c * along));
    };
    const cut = (low: number, y0: number, high: number, y1: number): Vector3[][] => line.flatMap((_, k) => (k % 2 && k < line.length - 1 ? [] : [section(k, low, y0, high, y1)]));
    solid.push(brick(skin(cut(WALL.half + 0.3, FOOT, WALL.half, WALL.top), STONE[0])), rock(skin(cut(WALL.half + 0.62, FOOT, WALL.half + 0.42, TIDE), WET)));
    for (let k = 0; k + 1 < line.length; k++) {
      const a = line[k]!;
      const put = (g: BufferGeometry): BufferGeometry => rock(g.rotateY(turns[k]!).translate(a.v, 0, a.u));
      const stone = [WALL.half + 0.2, WALL.top - 0.1, WALL.half + 0.13, WALL.top + 0.24] as const;
      solid.push(rock(skin([section(k, ...stone, 0.02), section(k + 1, ...stone, -0.02)], [CREAM, 0xe3d0ac, 0xf0dfc0, 0xe9d8b8][(k * 3) % 4]!)));
      if (k % 6 === 3) for (const e of [-1, 1]) trim.push(put(block(0.7, WALL.top - 0.45 - FOOT, 1.0, STONE[1], e * (WALL.half + 0.3), (WALL.top - 0.45 + FOOT) / 2, 0, 1.25)), put(block(0.85, 0.22, 1.12, CREAM, e * (WALL.half + 0.28), WALL.top - 0.36, 0)));
    }
    const at = (g: BufferGeometry): BufferGeometry => g.rotateY(-side * MOUTH.turn).translate(side * WALL.v, 0, WALL.u);
    solid.push(...tower(WALL.r, MOUTH.top).map(at));
    if (beast) trim.push(at(sittingBeast(beast).translate(0, MOUTH.top, 0)), ...bowl().map(at));
    else {
      const l = lantern();
      trim.push(...l.stone.map(at));
      glow.push(at(l.lamp));
    }
  }
  solid.push(...tower(STUMP.r, WALL.top + 0.5).map((g) => g.translate(STUMP.v, 0, STUMP.u)));
  return { solid, trim, glow };
}

/** A round tower of radius `r` at the water, its floor at `top` on a ring of corbels where it is tall enough for them. */
function tower(r: number, top: number): BufferGeometry[] {
  const ring = (r0: number, y0: number, r1: number, y1: number, paint: Paint): BufferGeometry => limb([[0, y0, 0, r0], [0, y1, 0, r1]], paint, 12);
  const out = [rock(ring(r, FOOT, r - 0.12, TIDE, WET)), brick(ring(r - 0.25, FOOT, r * 0.78, top - 0.4, STONE[0])), rock(ring(r * 0.93, top - 0.42, r * 0.93, top, CREAM))];
  if (top < WALL.top + 1) return out;
  out.push(rock(ring(r * 0.92, WALL.top - 0.09, r * 0.9, WALL.top + 0.25, CREAM)));
  for (let k = 0; k < 12; k++) out.push(rock(block(0.72, 0.62, 0.55, STONE[1], 0, top - 0.72, r * 0.8 + 0.12, 0.7).rotateY((k / 12) * Math.PI * 2)));
  return out;
}

/** The bowl in a guardian's paws: a turned stone foot, a cream lip, a bed of dark coals. */
function bowl(): BufferGeometry[] {
  const { z, y } = MOUTH.bowl;
  const foot = y - MOUTH.top;
  return [
    rock(limb([[0, MOUTH.top - 0.05, z, 0.62], [0, MOUTH.top + 0.16, z, 0.5], [0, y - foot * 0.55, z, 0.4], [0, y - 0.12, z, 1.02]], STONE[1], 10)),
    rock(limb([[0, y - 0.14, z, 1.12], [0, y + 0.08, z, 1.16]], CREAM, 10)),
    tag(facet(new SphereGeometry(0.98, 8, 2, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.28, 1), 0x4a4258, 0, y + 0.06, z), Surface.rock),
  ];
}

/** The main island's light: a lamp under a slate roof on four stone posts, on a step. */
function lantern(): { stone: BufferGeometry[]; lamp: BufferGeometry } {
  const y = MOUTH.top;
  const posts = [0, 1, 2, 3].map((k) => rock(block(0.46, 2.1, 0.46, STONE[0], 1.12, y + 1.75, 1.12, 1.12).rotateY((k * Math.PI) / 2)));
  return {
    stone: [
      rock(limb([[0, y - 0.02, 0, 2.6], [0, y + 0.34, 0, 2.5]], STONE[1], 8)),
      rock(limb([[0, y + 0.34, 0, 2.1], [0, y + 0.7, 0, 2.0]], CREAM, 8)),
      ...posts,
      rock(limb([[0, y + 0.7, 0, 0.62], [0, y + 1.0, 0, 0.42], [0, y + 1.25, 0, 0.75]], STONE[1], 8)),
      rock(block(3.3, 0.3, 3.3, CREAM, 0, y + 2.92, 0, 0.92)),
      tag(limb([[0, y + 3.05, 0, 2.5], [0, y + 3.75, 0, 1.45], [0, y + 4.9, 0, 0.14]], SLATE, 4), Surface.roof),
      tag(cone(0.2, 0.7, 6, GOLD, 0, y + 4.8, 0), Surface.plain),
    ],
    lamp: facet(new SphereGeometry(0.72, 8, 6), PropColour.lamp, 0, y + 1.9, 0),
  };
}
