import { CircleGeometry, PlaneGeometry, SphereGeometry, Vector3, type BufferGeometry } from 'three';
import { WATER_Y } from '../world/dressing';
import { INK, LIT } from '../world/clockwork';
import { as, standing } from '../world/home-houses';
import { alternate, box, facet, lathe, prism, without } from '../world/landmarks/shapes';
import { block, limb, painted, plate, skin, tag } from '../world/loft';
import type { LookPalette } from '../world/look';
import { PropColour } from '../world/props/prop-shapes';
import { Surface } from '../world/surfaces';
import type { ShopParts } from './hub-shops';
import { swing } from './hub-wharf';
import { Color } from 'three';

/** The sea theatre: a round stage at the lagoon's edge under a great scallop, a pearl for its lamp, three rows of stone seats. Front +z (to the seats), ground y 0. */

/** The stage's radius and height; the seats' rows: the middle of the first, how far apart, how deep, the first's height and each one's step; half the aisle and the bearing they end at. */
export const THEATRE = { r: 4.4, y: 0.6, rows: 3, first: 7.2, pitch: 1.2, low: 0.52, rise: 0.42, aisle: 1.15, end: 0.86 } as const;
export const rowR = (k: number): number => THEATRE.first + k * THEATRE.pitch;
/** The shell's hinge behind the stage's middle, and its size. */
const SHELL = { z: -1.5, r: 4.55 } as const;

const [CORAL, CREAM, TEAL] = [0xf07a5f, 0xfff1e6, 0x2fa39a];

export function theatreParts(p: LookPalette): ShopParts & { readonly banners: BufferGeometry[]; readonly shell: BufferGeometry; readonly lining: BufferGeometry } {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const { r, y } = THEATRE;
  // The drum stands in the water; a coping, and the boards.
  const course = (y0: number, y1: number, r0: number, r1: number, a: number, b: number): BufferGeometry => alternate(prism(r1, r0, y1 - y0, 20, a, 0, y0, 0, true), b, 2);
  solid.push(...as(Surface.rock, course(WATER_Y - 0.9, -2.55, r + 0.34, r + 0.27, 0xa9a88a, 0x9b9c80), course(-2.55, -1.2, r + 0.27, r + 0.18, p.trimShade, 0xc7b08c), course(-1.2, 0.18, r + 0.18, r + 0.1, p.trim, 0xe9d8b8), lathe([[r + 0.1, 0.18], [r + 0.3, 0.2], [r + 0.3, y - 0.1], [r - 0.05, y - 0.08]], 20, p.trim, 0, 0, 0, false)));
  solid.push(...as(Surface.wood, prism(r, r, 0.12, 20, p.wood, 0, y - 0.12)));
  // Two steps up from the seats.
  for (const [w, h, z] of [[2.6, 0.4, r + 0.5], [3.4, 0.2, r + 0.95]] as const) solid.push(...as(Surface.rock, standing(box(w, h, 0.9, h > 0.3 ? p.trim : p.trimShade, 0, 0, z))));
  // The seats: a riser and a slab to each row, each stone its own shade.
  for (let k = 0; k < THEATRE.rows; k++) for (const s of [-1, 1]) {
    const [mid, high] = [rowR(k), THEATRE.low + k * THEATRE.rise];
    const a0 = Math.asin(THEATRE.aisle / (mid - 0.6));
    const n = 4 + k;
    const arc = (r0: number, r1: number, y0: number, y1: number, tones: readonly number[], from = a0, to: number = THEATRE.end): BufferGeometry =>
      skin(Array.from({ length: n + 1 }, (_, i) => {
        const a = s * (from + ((to - from) * i) / n);
        return [[r0, y0], [r1, y0], [r1, y1], [r0, y1]].map(([q, h]) => new Vector3(Math.sin(a) * q!, h!, Math.cos(a) * q!));
      }), (c) => tones[Math.floor(((Math.abs(Math.atan2(c.x, c.z)) - from) / (to - from)) * n + 20) % tones.length]!);
    solid.push(tag(arc(mid - 0.52, mid + 0.6, -0.3, high - 0.13, [p.trimShade, 0xc7b08c]), Surface.rock), tag(arc(mid - 0.62, mid + 0.6 + (k === 2 ? 0.08 : 0), high - 0.13, high, [p.trim, 0xe9d8b8], a0 - 0.015, THEATRE.end + 0.012), Surface.rock));
    // A cushion where there is a good seat.
    for (const [i, t] of [0.22, 0.6, 0.86].entries()) if ((i + k + (s > 0 ? 1 : 0)) % 2) {
      const a = s * (a0 + (THEATRE.end - a0) * t);
      trim.push(tag(block(0.8, 0.13, 0.62, [CORAL, TEAL, PropColour.sun][(i + k * 2 + (s > 0 ? 1 : 0)) % 3]!, 0, high + 0.065, mid - 0.12).rotateY(a), Surface.cloth));
    }
  }
  // Flagstones up the aisle from the walk.
  for (let k = 0; k < 5; k++) trim.push(tag(without(block(1.55 - (k % 2) * 0.18, 0.08, 0.86, k % 2 ? p.trimShade : p.trim, (k % 2) * 0.06, 0.01, 6.5 + k * 1.0), 0, -1, 0), Surface.rock));
  const shell = scallop();
  solid.push(...shell.ears);
  // The pearl in its hinge lights the stage and the lagoon behind; three shells along the front light who plays.
  solid.push(facet(new SphereGeometry(0.72, 10, 8), LIT, 0, y + 0.74, SHELL.z - 0.35), prism(0.62, 0.8, 0.2, 10, CORAL, 0, y, SHELL.z - 0.35));
  for (const a of [-0.95, -0.55, 0.55, 0.95]) {
    const rib = [-0.3, -0.12, 0.12, 0.3].map((x, k) => [x, k % 3 ? 0.4 : 0.24] as const);
    const fan = rib.slice(1).map(([x, h], k) => plate([[-0.06 + k * 0.04, 0, 0.02], [rib[k]![0], rib[k]![1], 0.16], [x, h, 0.16], [-0.02 + k * 0.04, 0, 0.02]], 0.07, k % 2 ? CREAM : CORAL).translate(0, 0, (k % 2) * 0.03));
    trim.push(...[...fan, facet(new SphereGeometry(0.12, 5, 4), LIT, 0, 0.13, -0.08)].map((g) => g.translate(0, y, r - 0.4).rotateY(a)));
  }
  // A pair of banners where the aisle begins.
  const banners: BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    const [x, z] = [s * 1.55, rowR(2) + 0.95];
    solid.push(...as(Surface.wood, limb([[x, 0, z, 0.12], [x, 4.3, z, 0.08]], p.woodDark, 6)), limb([[x, 4.3, z, 0.17], [x, 4.42, z, 0.17], [x, 4.7, z, 0.03]], PropColour.sun, 6), limb([[x, 3.95, z, 0.05], [x + s * 1.05, 3.95, z, 0.05]], INK, 4));
    const cut = (h: number, w: number): Vector3[] => [[0.12, 0.03], [w, 0.03], [w, -0.03], [0.12, -0.03]].map(([q, d]) => new Vector3(x + s * q!, h, z + d!));
    banners.push(swing(tag(skin([cut(3.92, 0.98), cut(3.2, 0.98), cut(2.5, 0.98), cut(1.95, 0.5)], (c) => (c.y < 3.2 && c.y > 2.6 ? CREAM : s > 0 ? CORAL : TEAL)), Surface.cloth), 3.92, 1.1));
  }
  return { solid: plain(solid), trim: plain(trim), banners, shell: shell.faces, lining: shell.lining };
}

/** The theatre from far, all but its shell: the drum, a step to each row of seats, the pearl, the banners' poles. */
export function theatreFar(p: LookPalette): BufferGeometry[] {
  const { r, y } = THEATRE;
  const out = as(Surface.rock, prism(r + 0.1, r + 0.34, y - 0.5 - WATER_Y + 0.9, 20, p.trimShade, 0, WATER_Y - 0.9, 0, true), prism(r + 0.3, r + 0.3, 0.42, 20, p.trim, 0, 0.12, 0, true));
  out.push(...as(Surface.wood, facet(new CircleGeometry(r + 0.3, 20).rotateX(-Math.PI / 2), p.wood, 0, y, 0)), ...as(Surface.rock, standing(box(2.6, 0.4, 0.9, p.trim, 0, 0, r + 0.5)), standing(box(3.4, 0.2, 0.9, p.trimShade, 0, 0, r + 0.95)), facet(new PlaneGeometry(1.5, 5.4).rotateX(-Math.PI / 2), p.trimShade, 0, 0.05, 8.6)));
  for (let k = 0; k < THEATRE.rows; k++) for (const s of [-1, 1]) {
    const [mid, high] = [rowR(k), THEATRE.low + k * THEATRE.rise];
    const a0 = Math.asin(THEATRE.aisle / (mid - 0.6));
    out.push(...as(Surface.rock, skin(Array.from({ length: 5 + k }, (_, i) => {
      const a = s * (a0 + ((THEATRE.end - a0) * i) / (4 + k));
      return [[mid - 0.57, -0.3], [mid - 0.6, high], [mid + 0.62, high], [mid + 0.6, -0.3]].map(([q, h]) => new Vector3(Math.sin(a) * q!, h!, Math.cos(a) * q!));
    }), (_, n) => (n.y > 0.5 ? p.trim : 0xc7b08c))));
  }
  out.push(...scallop().ears, facet(new SphereGeometry(0.72, 7, 5), LIT, 0, y + 0.74, SHELL.z - 0.35));
  for (const s of [-1, 1]) out.push(...as(Surface.wood, limb([[s * 1.55, 0, rowR(2) + 0.95, 0.12], [s * 1.55, 4.5, rowR(2) + 0.95, 0.07]], p.woodDark, 4)));
  return plain(out);
}

const plain = (g: BufferGeometry[]): BufferGeometry[] => g.map((x) => (x.getAttribute('surface') ? x : tag(x, Surface.metal)));

/** The scallop behind the stage, and the sheet in its thickness that throws its shadow (its own faces, so thin, would streak each other): nine ribs fanning up from the hinge, coral to cream inside, striped outside, an ear at each side of the hinge. */
function scallop(): { ears: BufferGeometry[]; faces: BufferGeometry; lining: BufferGeometry } {
  const [ribs, per, rows, thick] = [9, 3, 4, 0.24];
  const n = ribs * per;
  const at = (i: number, j: number, back: number): number[] => {
    const a = Math.PI * (0.006 + 0.988 * (i / n));
    const puff = i % per ? 1 : 0;
    const t = j / rows;
    const r = 0.95 + t * (SHELL.r - 0.95 + puff * 0.42);
    return [-Math.cos(a) * r * 1.06, THEATRE.y + 0.02 + Math.sin(a) * r * 1.12, SHELL.z - 1.5 * Math.cos(t * 1.45) - puff * 0.34 * (0.25 + 0.75 * t) - back + 1.5 * t * t];
  };
  const pos: number[] = [];
  const col: number[] = [];
  const core: number[] = [];
  const c = new Color();
  const quad = (q: readonly number[][], hex: number): void => {
    pos.push(...q[0]!, ...q[2]!, ...q[1]!, ...q[0]!, ...q[3]!, ...q[2]!);
    c.set(hex);
    for (let k = 0; k < 6; k++) col.push(c.r, c.g, c.b);
  };
  const inside = [[0xff8a66, 0xffa585, 0xffbd9f, 0xffdcc6], [0xff9d7c, 0xffb698, 0xffd2ba, 0xfff0e4]];
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
    const q = (back: number): number[][] => [at(i, j, back), at(i + 1, j, back), at(i + 1, j + 1, back), at(i, j + 1, back)];
    const [f, b] = [q(0), q(thick)];
    const outer = i % per === 1 ? [0xf07a5f, 0xf28a70, 0xf6a08a, 0xfbc7b4][j]! : [0xd9614a, 0xe06c54, 0xe88468, 0xf0a48c][j]!;
    quad([f[0]!, f[3]!, f[2]!, f[1]!], inside[i % per === 1 ? 1 : 0]![j]!), quad(b, outer);
    const l = q(thick / 2);
    core.push(...l[0]!, ...l[1]!, ...l[2]!, ...l[0]!, ...l[2]!, ...l[3]!);
    if (j === rows - 1) quad([f[3]!, b[3]!, b[2]!, f[2]!], CREAM);
    if (j === 0) quad([f[0]!, f[1]!, b[1]!, b[0]!], 0xd9614a);
  }
  for (const i of [0, n]) for (let j = 0; j < rows; j++) {
    const q = [at(i, j, 0), at(i, j + 1, 0), at(i, j + 1, thick), at(i, j, thick)];
    quad(i ? q.reverse() : q, CREAM);
  }
  // An ear either side of the hinge, three ribs each.
  const ears = [-1, 1].flatMap((s) => [0, 1, 2].map((k) => plate([[s * 0.8, 0, 0], [s * (1.0 + k * 0.52), 0.95 - k * 0.2, -0.08], [s * (1.52 + k * 0.52), 0.75 - k * 0.2, -0.08], [s * 2.5, 0, 0]].map(([x, y, z]) => [x!, THEATRE.y + y!, SHELL.z - 1.82 + z! - k * 0.03] as const), 0.22, [0xf6a08a, 0xf28a70, 0xf07a5f][k]!)));
  const faces = painted(pos, col);
  // The inside has its back to the sun all day: a paint brighter than white keeps it coral and pearl in its own shade.
  const [normal, colour] = [faces.getAttribute('normal'), faces.getAttribute('color')];
  for (let i = 0; i < normal.count; i++) if (normal.getZ(i) > 0.05) colour.setXYZ(i, colour.getX(i) * 1.6, colour.getY(i) * 1.5, colour.getZ(i) * 1.45);
  return { ears, faces, lining: painted(core, core.map(() => 1)) };
}
