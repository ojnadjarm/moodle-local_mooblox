import { CylinderGeometry, IcosahedronGeometry, SphereGeometry, Vector3, type BufferGeometry } from 'three';
import { as } from '../world/home-houses';
import { alternate, bakeAo, box, cone, facet, prism, without } from '../world/landmarks/shapes';
import { block, limb, plate, skin, tag } from '../world/loft';
import { PropColour } from '../world/props/prop-shapes';
import { Surface } from '../world/surfaces';
import type { UV } from './hub-island-plan';

/** What waits to be found off the walks: the hollow stump in the wood and the sand castle on the beach. Front +z, ground y 0. */

const [BARK, BARK_LO, CORE, CORE_LO, MOSS] = [0xa8734a, 0x74492f, 0xe3b983, 0xb98455, 0x7fa652] as const;

/** The stump: how far its bark reaches, the room in it, half the way in (rad), and the peg its star stands on. */
export const STUMP_SIZE = { out: 2.3, room: 1.6, way: 0.52, peg: 0.62 } as const;
/** Where the tree it was lies, in the stump's frame: from its foot to its top. */
const LOG = { from: [2.9, 1.0], to: [7.6, 1.5], r: 0.55 } as const;

export interface FindParts {
  readonly solid: BufferGeometry[];
  readonly trim: BufferGeometry[];
  readonly far: BufferGeometry[];
  readonly glow: BufferGeometry[];
}

/** The stump of the island's oldest tree: hollow, low enough to look over, a room of year rings with a way in; mushrooms by it that shine at night, and the tree itself lying beside it. */
export function stumpParts(): FindParts {
  const { out, room, way, peg } = STUMP_SIZE;
  const tops = [1.15, 1.5, 1.3, 1.62, 1.42, 1.7, 1.38, 1.6, 1.28, 1.46, 1.1];
  // A ring of wood from one side of the way in round to the other: roots at its foot, a broken edge on top.
  const wall = (n: number, fine: boolean): BufferGeometry => skin(Array.from({ length: n + 1 }, (_, i) => {
    const a = way + ((Math.PI * 2 - way * 2) * i) / n;
    const top = tops[Math.round((i / n) * (tops.length - 1))]! + (fine && i % 2 ? 0.16 : 0);
    const root = fine ? (i % 3 === 0 ? 1.34 : 1.06) : 1.15;
    const at = (r: number, y: number): Vector3 => new Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
    return [at(out * root, -0.08), at(out * (0.94 + (root - 1.06) * 0.2), 0.5), at(out * 0.9, top), at(room * 1.12, top - 0.12), at(room, 0)];
  }), (p, n) => {
    const r = Math.hypot(p.x, p.z);
    if (n.y > 0.6) return r > out ? MOSS : CORE;
    if (n.x * p.x + n.z * p.z < 0) return p.y > 0.7 ? CORE : CORE_LO;
    return n.x < -0.3 && p.y < 0.9 ? MOSS : Math.floor(Math.atan2(p.x, p.z) * 7 + 40) % 2 ? BARK : BARK_LO;
  });
  const bark = (g: BufferGeometry): BufferGeometry => bakeAo(tag(g, Surface.bark), 0, 0.7, 0.3);
  const solid = [bark(without(wall(22, true), 0, -1, 0))];
  const trim: BufferGeometry[] = [];
  // Year rings for a floor, and the peg in the middle the star stands on.
  [[room + 0.1, CORE_LO], [1.22, CORE], [0.92, CORE_LO], [0.62, CORE]].forEach(([r, colour], k) => solid.push(...as(Surface.wood, without(prism(r!, r!, 0.05, 14, colour!, 0, 0.01 + k * 0.012), 0, -1, 0))));
  solid.push(bark(alternate(without(prism(0.24, 0.36, peg, 7, BARK, 0, 0.04), 0, -1, 0), BARK_LO, 2)));
  // Shelves of fungus up the bark by the way in.
  for (const [a, y, r] of [[0.86, 0.5, 0.42], [1.02, 0.86, 0.34], [0.84, 1.12, 0.26], [-1.2, 0.62, 0.4], [-1.36, 0.98, 0.3]] as const) {
    trim.push(facet(new CylinderGeometry(r, r * 0.55, 0.12, 9), PropColour.peach, Math.sin(a) * out * 0.98, y, Math.cos(a) * out * 0.98), facet(new CylinderGeometry(r * 0.9, r, 0.06, 9), 0xd9774f, Math.sin(a) * out * 0.98, y + 0.09, Math.cos(a) * out * 0.98));
  }
  // Mushrooms either side of the way in; their lit gills are the wood's lamps.
  const glow: BufferGeometry[] = [];
  for (const [x, z, h, r] of [[-1.75, 2.5, 0.72, 0.42], [-2.2, 2.2, 0.42, 0.27], [1.85, 2.62, 0.5, 0.32]] as const) {
    solid.push(limb([[x, 0, z, r * 0.36], [x + 0.04, h, z, r * 0.24]], PropColour.cream, 6), facet(new SphereGeometry(r, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.8, 1), PropColour.coral, x + 0.04, h, z));
    glow.push(prism(r * 0.93, r * 0.6, 0.07, 9, PropColour.lamp, x + 0.04, h - 0.06, z));
    for (let k = 0; k < 4; k++) trim.push(facet(new IcosahedronGeometry(r * 0.16, 0), PropColour.page, x + 0.04 + Math.sin(k * 1.7) * r * 0.62, h + r * 0.55, z + Math.cos(k * 1.7) * r * 0.62));
  }
  // The tree it was, its broken end to the stump, two stubs of branches and moss along its back.
  const [[x0, z0], [x1, z1]] = [LOG.from, LOG.to];
  const along = (t: number): [number, number] => [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t];
  const log = (sides: number, cuts: readonly number[]): BufferGeometry => bark(limb(cuts.map((t) => [along(t)[0], LOG.r * (1 - t * 0.35) - 0.08, along(t)[1], LOG.r * (1 - t * 0.35)] as const), (p, n) => (Math.abs(n.x) > 0.8 ? CORE : n.y > 0.55 && p.x < x0 + 3.2 ? MOSS : Math.floor(p.x * 1.9 + n.z * 4 + 20) % 2 ? BARK : BARK_LO), sides));
  solid.push(log(8, [0, 0.3, 0.62, 1]));
  for (const [t, dz] of [[0.36, -0.8], [0.7, 0.7]] as const) solid.push(bark(limb([[along(t)[0], 0.6, along(t)[1], 0.17], [along(t)[0] + 0.35, 1.05, along(t)[1] + dz, 0.1]], BARK_LO, 5)));
  return { solid, trim, far: [bark(without(wall(8, false), 0, -1, 0)), log(5, [0, 1])], glow };
}

/** Discs a walker keeps out of, in the stump's own frame. */
export function stumpDiscs(): (UV & { r: number })[] {
  const { out, room, way } = STUMP_SIZE;
  const ring = Array.from({ length: 19 }, (_, i) => way + 0.12 + ((Math.PI * 2 - way * 2 - 0.24) * i) / 18).map((a) => ({ u: Math.cos(a) * ((out + room) / 2 + 0.15), v: Math.sin(a) * ((out + room) / 2 + 0.15), r: 0.42 }));
  const log = Array.from({ length: 7 }, (_, i) => ({ u: LOG.from[1] + ((LOG.to[1] - LOG.from[1]) * i) / 6, v: LOG.from[0] + ((LOG.to[0] - LOG.from[0]) * i) / 6, r: 0.6 }));
  return [...ring, ...log, { u: 0, v: 0, r: 0.2 }, { u: 2.4, v: -1.9, r: 0.5 }, { u: 2.62, v: 1.85, r: 0.35 }];
}

/** The castle kids are building on the beach: bucket towers round a keep, a moat, shells for windows, a flag of driftwood; the bucket and the spade are still there. */
export function castleParts(): Omit<FindParts, 'far' | 'glow'> {
  const [DRY, SIDE, WET] = [0xf3dca2, 0xe3c384, 0xc39f66];
  const sand = (...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, Surface.sand));
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  solid.push(...sand(without(prism(1.62, 1.86, 0.1, 14, WET, 0, 0), 0, -1, 0), without(prism(1.2, 1.36, 0.3, 10, SIDE, 0, 0.02), 0, -1, 0)));
  // A tower as it comes out of the bucket: wider at its foot, a rim, four teeth.
  const tower = (x: number, z: number, y: number, r: number, h: number): void => {
    solid.push(...sand(alternate(without(prism(r * 0.82, r, h, 8, DRY, x, y, z), 0, -1, 0), SIDE, 2), prism(r * 0.98, r * 0.9, 0.1, 8, DRY, x, y + h, z)));
    for (let k = 0; k < 4; k++) solid.push(...sand(without(box(r * 0.42, 0.13, r * 0.42, DRY, x + Math.cos(k * 1.571 + 0.785) * r * 0.68, y + h + 0.1, z + Math.sin(k * 1.571 + 0.785) * r * 0.68), 0, -1, 0)));
  };
  tower(0, -0.1, 0.32, 0.5, 0.98);
  for (const [x, z] of [[-0.86, 0.72], [0.86, 0.72], [-0.86, -0.8], [0.86, -0.8]] as const) tower(x, z, 0.3, 0.32, 0.56);
  for (const [x, z, w, d] of [[-0.86, 0, 0.2, 1.0], [0.86, 0, 0.2, 1.0], [0, -0.86, 1.2, 0.2], [-0.47, 0.76, 0.34, 0.2], [0.47, 0.76, 0.34, 0.2]] as const) solid.push(...sand(without(block(w, 0.36, d, SIDE, x, 0.48, z), 0, -1, 0)));
  // The gate, a plank over the moat, shells for windows.
  trim.push(box(0.36, 0.42, 0.06, 0x8a6a42, 0, 0.32, 0.36), ...as(Surface.wood, block(0.5, 0.06, 0.95, 0x9a6a4e, 0, 0.3, 1.42).rotateX(0.16)));
  for (const [x, y, z, colour] of [[-0.18, 0.98, 0.33, PropColour.coral], [0.18, 0.98, 0.33, PropColour.page], [-0.86, 0.66, 1.0, PropColour.peach], [0.86, 0.66, 1.0, PropColour.coral]] as const) trim.push(plate([[x - 0.02, y - 0.09, z], [x + 0.1, y + 0.03, z], [x + 0.05, y + 0.1, z], [x - 0.05, y + 0.1, z], [x - 0.1, y + 0.03, z]], 0.06, colour));
  solid.push(...as(Surface.wood, limb([[0, 1.3, -0.1, 0.035], [0.05, 2.35, -0.12, 0.025]], 0x9a6a4e, 4)), plate([[0.05, 2.3, -0.12], [0.05, 1.92, -0.12], [0.68, 2.08, -0.12]], 0.03, PropColour.coral));
  // The bucket upside down over the next tower, the spade stuck in the sand.
  const [bx, bz] = [2.15, 0.7];
  solid.push(prism(0.24, 0.33, 0.5, 9, PropColour.teal, bx, 0.02, bz), prism(0.36, 0.36, 0.07, 9, PropColour.tealShade, bx, 0.02, bz), limb([[-1.95, 0.05, 1.0, 0.035], [-2.1, 0.85, 1.08, 0.035]], 0x9a6a4e, 5), plate([[-2.27, 0.92, 1.09], [-1.95, 0.8, 1.07], [-1.96, 0.86, 1.07], [-2.27, 0.98, 1.09]], 0.07, PropColour.sun), plate([[-2.12, 0.34, 0.98], [-1.84, 0.28, 0.96], [-1.88, -0.02, 0.94], [-2.02, -0.02, 0.95]], 0.04, PropColour.sun), ...sand(cone(0.42, 0.26, 7, DRY, -1.55, -0.02, 1.5)));
  return { solid, trim };
}
