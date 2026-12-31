import type { BufferGeometry } from 'three';
import { WATER_Y } from '../world/dressing';
import { block, limb, tag } from '../world/loft';
import { Surface } from '../world/surfaces';
import { STUMP, WALL, wallLine } from './ports';

const STONE = [0xe6d3b2, 0xd9c3a0, 0xeedfc2] as const;
const CREAM = 0xf4e6cc;
const FOOT = WATER_Y - 0.7;

/** The round wall of a port on an island of `radius`: big blocks under a cream coping, a stump at its right end, a round tower either side of the mouth (port space). */
export function wallParts(radius: number): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const high = WALL.top - FOOT;
  for (const side of [-1, 1] as const) {
    const line = wallLine(radius, side, 2.6);
    for (let k = 0; k + 1 < line.length; k++) {
      const [a, b] = [line[k]!, line[k + 1]!];
      const [du, dv] = [b.u - a.u, b.v - a.v];
      const long = Math.hypot(du, dv) + 0.25;
      const turn = Math.atan2(dv, du);
      const put = (g: BufferGeometry): BufferGeometry => tag(g.rotateY(turn).translate((a.v + b.v) / 2, 0, (a.u + b.u) / 2), Surface.rock);
      out.push(put(block(WALL.half * 2, high, long, STONE[(k * 5) % 3]!, 0, FOOT + high / 2, 0, 1.25)), put(block(WALL.half * 2 + 0.25, 0.3, long - 0.12, CREAM, 0, WALL.top + 0.1, 0)));
    }
    out.push(...drum(WALL.u, side * WALL.v, WALL.r, 10));
  }
  out.push(...drum(STUMP.u, STUMP.v, STUMP.r, 9));
  return out;
}

/** A round stone foot with a cream rim, just over the wall's top. */
function drum(u: number, v: number, r: number, sides: number): BufferGeometry[] {
  const y = WALL.top + 0.4;
  return [limb([[v, WATER_Y - 0.8, u, r], [v, y, u, r * 0.82]], STONE[1], sides), limb([[v, y - 0.1, u, r * 0.92], [v, y + 0.25, u, r * 0.92]], CREAM, sides)].map((g) => tag(g, Surface.rock));
}
