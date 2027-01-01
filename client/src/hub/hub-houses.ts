import { Matrix4, SphereGeometry, Vector3, type BufferGeometry } from 'three';
import type { Sign } from '../world/climate';
import { BRASS, INK, LIT, nowAndThen, type Drive, type Part, type WorksSpot } from '../world/clockwork';
import { as, door, front, porthole, standing } from '../world/home-houses';
import { alternate, bakeAo, box, card, disc, facet, gore, lathe, plaque, prism, without } from '../world/landmarks/shapes';
import { block, join, limb, painted, plate, skin, tag, type Paint } from '../world/loft';
import type { LookPalette } from '../world/look';
import { PropColour } from '../world/props/prop-shapes';
import { Surface } from '../world/surfaces';
import { gustAt, WIND } from '../world/wind';
import type { UV } from './hub-island-plan';
import { HOUSES, WORKS_AT } from './hub-layout';
import type { ShopParts } from './hub-shops';

/** The three houses of the harbour town, each the thing it is for: the Story House, the Weather House and the Kettle. Front +z, ground y 0. */

type P3 = readonly [number, number, number];

const [CREAM, PAGE, PAGE_LO, RED, BLUE, BLUE_HI, BLUE_LO] = [0xf8efdc, 0xfdf6e6, 0xe9dcc0, 0xe5484d, 0x2f62b8, 0x3a70c8, 0x234a90];

/** A window in a wooden frame with a sill, its middle at (x, y), the wall's face at z. */
function windowAt(p: LookPalette, x: number, y: number, z: number, w = 0.95, h = 1.05): BufferGeometry[] {
  return [
    ...as(Surface.wood, front(w + 0.3, h + 0.3, 0.14, p.woodDark, x, y - h / 2 - 0.15, z), front(0.09, h - 0.04, 0.26, p.woodDark, x, y - h / 2 + 0.02, z), front(w, 0.09, 0.27, p.woodDark, x, y - 0.045, z), front(w + 0.5, 0.12, 0.44, p.wood, x, y - h / 2 - 0.24, z)),
    front(w, h, 0.2, LIT, x, y - h / 2, z),
  ];
}
/** A window from far: its frame and its glass. */
const pane = (p: LookPalette, x: number, y: number, z: number, w = 0.95, h = 1.05): BufferGeometry[] => [card(w + 0.3, h + 0.3, p.woodDark, x, y, z + 0.05), card(w, h, LIT, x, y, z + 0.12)];
/** A house door without what its step and its arch hide. */
const entrance = (...a: Parameters<typeof door>): BufferGeometry[] => door(...a).map((g, i) => (i === 0 || i === 2 ? without(standing(g), 0, 1, 0) : g));
/** Pieces of a front turned to another wall. */
const turned = (a: number, g: BufferGeometry[]): BufferGeometry[] => g.map((x) => x.rotateY(a));

/** Plaster walls on a stone foot, a wooden post at each corner and a beam round the top. */
function walls(p: LookPalette, w: number, d: number, h: number): BufferGeometry[] {
  const out = [...as(Surface.rock, standing(box(w + 0.4, 0.35, d + 0.4, p.stoneDark))), ...as(Surface.plaster, bakeAo(without(standing(box(w, h, d, CREAM, 0, 0.3, 0)), 0, 1, 0), 0.3, 0.9, 0.2))];
  for (const x of [-1, 1]) for (const z of [-1, 1]) out.push(...as(Surface.wood, without(standing(box(0.3, h, 0.3, p.woodDark, (x * w) / 2, 0.3, (z * d) / 2)), 0, 1, 0)));
  return [...out, ...as(Surface.wood, box(w + 0.36, 0.24, d + 0.36, p.woodDark, 0, h + 0.18, 0))];
}

/** A bent sheet along `line` (x, y), its middle at z 0, `depth` along z. */
function sheet(line: readonly (readonly [number, number])[], depth: number, t: number, paint: Paint): BufferGeometry {
  return skin(line.map(([x, y], i) => {
    const [a, b] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
    const d = (2 * Math.hypot(b[0] - a[0], b[1] - a[1])) / t;
    const [nx, ny] = [(a[1] - b[1]) / d, (b[0] - a[0]) / d];
    return [[1, -1], [1, 1], [-1, 1], [-1, -1]].map(([n, z]) => new Vector3(x + nx * n!, y + ny * n!, (z! * depth) / 2));
  }), paint);
}
/** What no surface was named for is plain colour. */
const plain = (g: BufferGeometry[]): BufferGeometry[] => g.map((x) => (x.getAttribute('surface') ? x : tag(x, Surface.metal)));

/** The open book: its spine's height, its covers' edge out and up, half its length. */
const BOOK = { ridge: 6.15, x: 4.7, eave: 3.05, half: 3.05, bend: 2.1, crown: 5.12 } as const;
const RIBBON = { y: 6.05, z: 3.2 } as const;

/** The Story House: a place to learn under a great open book, its bookmark over the door; books to borrow on the lane side. */
export function storyHouse(p: LookPalette): ShopParts {
  const solid = walls(p, 5, 4.2, 2.6);
  const trim: BufferGeometry[] = [];
  // Gables up into the pages, a round window in each.
  for (const z of [-1.95, 1.95]) solid.push(...as(Surface.plaster, plate([[-2.5, 3.0, z], [2.5, 3.0, z], [2.5, 3.95, z], [1.9, 4.5, z], [0, 5.45, z], [-1.9, 4.5, z], [-2.5, 3.95, z]], 0.3, CREAM)));
  for (const a of [0, Math.PI]) trim.push(...turned(a, porthole(0.5, 0, 3.98, 2.1)));
  // Two sheaves of pages, each sheet a little shorter than the one above it.
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const [t, y, colour, depth] = [1 - k * 0.035, -0.17 - k * 0.17, k % 2 ? PAGE_LO : PAGE, 5.7 - k * 0.14];
      const line = [[0, BOOK.ridge + y], [s * BOOK.bend * t, BOOK.crown + y], [s * 4.05 * t, 3.42 + y + k * 0.08], [s * (4.05 * t + 0.24), 3.32 + y + k * 0.105]] as const;
      solid.push(sheet(line, depth, 0.17, colour));
    }
    const cover = [[0, BOOK.ridge + 0.04], [s * BOOK.bend, BOOK.crown + 0.06], [s * BOOK.x, BOOK.eave]] as const;
    solid.push(...as(Surface.cloth, sheet(cover, BOOK.half * 2, 0.22, (c) => (Math.abs(c.x) > BOOK.bend ? BLUE : BLUE_HI))));
    // Brass on the covers: corners and a star, lying on the outer slope.
    const at = (t: number, z: number, up = 0.16): P3 => [s * (BOOK.bend + (BOOK.x - BOOK.bend) * t), BOOK.crown + 0.06 + (BOOK.eave - BOOK.crown - 0.06) * t + up, z];
    for (const z of [-1, 1]) solid.push(plate([at(1.01, z * 3.08), at(1.01, z * 2.15), at(0.62, z * 3.08)], 0.14, BRASS.mid));
    const star = Array.from({ length: 10 }, (_, k) => {
      const a = (k / 10) * Math.PI * 2;
      return at(0.47 + Math.cos(a) * (k % 2 ? 0.14 : 0.34), Math.sin(a) * (k % 2 ? 0.46 : 1.12), 0.2);
    });
    solid.push(flat(star, at(0.47, 0, 0.27), BRASS.hi));
  }
  // The spine in its brass bands.
  solid.push(...as(Surface.cloth, limb([[0, BOOK.ridge, -3.12, 0.5, 0.75], [0, BOOK.ridge, 3.12, 0.5, 0.75]], BLUE_LO, 8)));
  for (const z of [-2.4, 0, 2.4]) solid.push(limb([[0, BOOK.ridge, z - 0.15, 0.57, 0.8], [0, BOOK.ridge, z + 0.15, 0.57, 0.8]], BRASS.mid, 8));
  // The door, a book for its step, windows all round.
  solid.push(...entrance(1.15, 2.05, RED, p.trim, 0, 0.3, 2.1), ...book(2.0, 0.24, 1.1, 0x2fa39a, 0, 0, 2.85));
  for (const x of [-1.65, 1.65]) trim.push(...windowAt(p, x, 1.65, 2.1, 0.85));
  trim.push(...turned(Math.PI, [...windowAt(p, -1.2, 1.65, 2.1, 1.3), ...windowAt(p, 1.2, 1.65, 2.1, 1.3)]), ...turned(-Math.PI / 2, windowAt(p, 0, 1.75, 2.5, 1.5)));
  // Two big books to stand on and look in.
  solid.push(...book(1.5, 0.3, 1.0, RED, -3.15, 0, 0.05), ...book(1.2, 0.26, 0.8, PropColour.sun, -3.05, 0.3, 0));
  // Books to borrow, on shelves against the lane side's wall.
  const shelf: BufferGeometry[] = [...as(Surface.wood, standing(front(2.7, 2.15, 0.4, p.woodDark, 0, 0.3, 2.6)))];
  const spines = [RED, PropColour.sun, BLUE_HI, 0x2fa39a, CREAM, PropColour.purple];
  for (let row = 0; row < 2; row++) {
    shelf.push(...as(Surface.wood, front(2.5, 0.09, 0.62, p.wood, 0, 0.62 + row * 0.92, 2.62)));
    let x = -1.18;
    for (let k = 0; x < 1.0; k++) {
      const w = 0.2 + ((k * 7 + row * 3) % 4) * 0.045;
      const h = 0.5 + ((k * 5 + row * 2) % 3) * 0.1;
      if ((k + row * 3) % 7 !== 5) shelf.push(front(w - 0.03, h, 0.52, spines[(k + row * 2) % 6]!, x + w / 2, 0.71 + row * 0.92, 2.6));
      x += w;
    }
  }
  shelf.push(...as(Surface.wood, front(2.95, 0.14, 0.75, p.wood, 0, 2.45, 2.65)));
  trim.push(...turned(Math.PI / 2, shelf));
  return { solid: plain(solid), trim: plain(trim) };
}

/** The Story House from far. */
export function storyFar(p: LookPalette): BufferGeometry[] {
  const out = walls(p, 5, 4.2, 2.6);
  for (const z of [-1.95, 1.95]) out.push(...as(Surface.plaster, plate([[-2.5, 3.0, z], [2.5, 3.0, z], [2.5, 3.95, z], [0, 5.45, z], [-2.5, 3.95, z]], 0.3, CREAM)));
  for (const s of [-1, 1]) {
    out.push(sheet([[0, BOOK.ridge - 0.5], [s * BOOK.bend, BOOK.crown - 0.5], [s * 3.95, 3.1]], 5.5, 0.8, (_, n) => (Math.abs(n.z) > 0.9 ? PAGE_LO : PAGE)));
    out.push(...as(Surface.cloth, sheet([[0, BOOK.ridge + 0.04], [s * BOOK.bend, BOOK.crown + 0.06], [s * BOOK.x, BOOK.eave]], BOOK.half * 2, 0.22, (c) => (Math.abs(c.x) > BOOK.bend ? BLUE : BLUE_HI))));
    const [x, y, slope] = [s * (BOOK.bend + (BOOK.x - BOOK.bend) * 0.47), BOOK.crown + (BOOK.eave - BOOK.crown) * 0.47 + 0.3, (BOOK.eave - BOOK.crown) / (BOOK.x - BOOK.bend)];
    const star = Array.from({ length: 10 }, (_, k): P3 => {
      const [a, r] = [(k / 10) * Math.PI * 2, k % 2 ? 0.42 : 1];
      return [x + Math.cos(a) * r * 0.86, y + s * Math.cos(a) * r * 0.86 * slope, Math.sin(a) * r * 1.12];
    });
    out.push(flat(star, [x, y, 0], BRASS.hi));
  }
  out.push(...as(Surface.cloth, limb([[0, BOOK.ridge, -3.12, 0.5, 0.75], [0, BOOK.ridge, 3.12, 0.5, 0.75]], BLUE_LO, 6)));
  out.push(card(1.5, 2.3, p.trim, 0, 1.45, 2.16), card(1.1, 2.0, RED, 0, 1.3, 2.22), ...pane(p, -1.65, 1.65, 2.1, 0.85), ...pane(p, 1.65, 1.65, 2.1, 0.85));
  out.push(...turned(Math.PI, [...pane(p, -1.2, 1.65, 2.1, 1.3), ...pane(p, 1.2, 1.65, 2.1, 1.3)]), ...turned(-Math.PI / 2, pane(p, 0, 1.75, 2.5, 1.5)));
  // The shelves on the lane side: a board, two rows of books in three colours.
  const shelf = as(Surface.wood, standing(front(2.7, 2.15, 0.7, p.woodDark, 0, 0.3, 2.6)));
  for (const row of [0, 1]) [RED, PropColour.sun, BLUE_HI].forEach((colour, k) => shelf.push(card(0.74, 0.56, colour, (k - 1) * (row ? -0.78 : 0.78), 1.0 + row * 0.92, 2.97)));
  return plain([...out, ...turned(Math.PI / 2, shelf)]);
}

/** A closed book lying flat: two covers, the pages between them, the spine at the back. */
function book(w: number, h: number, d: number, colour: number, x: number, y: number, z: number): BufferGeometry[] {
  const c = 0.06;
  return [...as(Surface.cloth, box(w, c, d, colour, x, y, z), box(w, c, d, colour, x, y + h - c, z), box(w, h - c * 2, 0.08, colour, x, y + c, z - d / 2 + 0.04)), without(without(box(w - 0.14, h - c * 2, d - 0.16, PAGE, x, y + c, z), 0, 1, 0), 0, -1, 0)];
}

/** A fan from `mid` over `rim`, seen from above. */
function flat(rim: readonly P3[], mid: P3, colour: number): BufferGeometry {
  const pos: number[] = [];
  rim.forEach((a, k) => {
    const b = rim[(k + 1) % rim.length]!;
    const up = new Vector3(...a).sub(new Vector3(...mid)).cross(new Vector3(...b).sub(new Vector3(...mid))).y > 0;
    pos.push(...mid, ...(up ? a : b), ...(up ? b : a));
  });
  const g = painted(pos, pos.map(() => 1));
  return facet(g, colour);
}

/** The sky wheel's middle and radius, and what is on it, a slice each, in the order they come up as it turns. */
const WHEEL = { y: 5.6, z: 3.0, r: 2.3 } as const;
export const SIGNS: readonly Sign[] = ['fair', 'clouds', 'wind', 'rain', 'snow', 'night'];
/** What the camera and a jump meet in place of the wheel. */
export const WHEEL_GUARD = { size: [4.8, 4.8, 0.9], at: [0, WHEEL.y, WHEEL.z] } as const;
const VANE = { y: 11.05 } as const;

/** The Weather House: a tall clockwork house, its sky wheel behind a cloud over the door, a vane on its hat, and what a weather keeper measures with. */
export function weatherHouse(p: LookPalette): ShopParts {
  const solid = walls(p, 3.9, 3.7, 5.2);
  const trim: BufferGeometry[] = [];
  solid.push(...as(Surface.wood, box(4.2, 0.22, 4.0, p.woodDark, 0, 2.95, 0)));
  solid.push(...as(Surface.roof, alternate(lathe([[3.1, 0], [2.4, 0.8], [1.5, 2.6], [0.7, 4.5], [0.06, 5.7]], 8, 0xf6b73c, 0, 5.35, 0, false, Math.PI / 8), 0xe79a2c, gore(5))), prism(3.1, 2.5, 0.12, 8, p.woodDark, 0, 5.24, 0).rotateY(Math.PI / 8));
  solid.push(...entrance(1.05, 2.0, 0x2f7fe0, p.trim, 0, 0.3, 1.85), ...as(Surface.rock, standing(box(1.9, 0.18, 0.9, p.trim, 0, 0, 2.5))));
  for (const x of [-1.32, 1.32]) trim.push(...windowAt(p, x, 1.65, 1.85, 0.6, 0.95));
  for (const a of [-1, 1]) trim.push(...turned((a * Math.PI) / 2, [...windowAt(p, 0, 1.65, 1.95, 1.2), ...windowAt(p, 0, 4.2, 1.95, 0.9)]));
  trim.push(...turned(Math.PI, [...windowAt(p, 0.6, 1.65, 1.85, 1.2), ...porthole(0.5, 0, 4.2, 1.85)]));
  // The wheel's axle, and the pointer over it: the sign under it is what comes next.
  solid.push(...as(Surface.wood, box(0.7, 0.7, 1.05, p.woodDark, 0, WHEEL.y - 0.35, 2.35)));
  solid.push(limb([[0, 8.6, 1.1, 0.09], [0, 8.65, 3.15, 0.09]], BRASS.mid, 5), plate([[-0.34, 8.75, 3.2], [0.34, 8.75, 3.2], [0, 7.87, 3.2]], 0.16, RED));
  // The cloud it turns behind.
  for (const [x, y, k] of [[-2.3, 4.0, 0.74], [-1.2, 4.1, 1.02], [0.1, 3.95, 1.15], [1.35, 4.15, 0.98], [2.4, 3.95, 0.7]] as const) solid.push(facet(new SphereGeometry(k, 9, 7).scale(1, 0.85, 0.5), 0xffffff, x, y, 3.5));
  // Rain off the hat runs down a pipe into a barrel with a tap.
  const pipe = 0x7f93a8;
  trim.push(prism(0.09, 0.09, 3.9, 6, pipe, -1.6, 1.4, -2.02, true), limb([[-1.6, 1.52, -1.98, 0.1], [-1.66, 1.15, -2.5, 0.1]], pipe, 6));
  solid.push(...as(Surface.wood, standing(alternate(lathe([[0.42, 0], [0.52, 0.5], [0.42, 1.0], [0.36, 1.0], [0.36, 0.86]], 10, p.wood, -1.7, 0, -2.6, false), p.woodDark, gore(5)))));
  trim.push(prism(0.36, 0.36, 0.02, 10, 0x4f9fd8, -1.7, 0.86, -2.6), prism(0.515, 0.515, 0.07, 10, pipe, -1.7, 0.28, -2.6, true), prism(0.515, 0.515, 0.07, 10, pipe, -1.7, 0.66, -2.6, true), limb([[-1.7, 0.3, -3.05, 0.05], [-1.7, 0.3, -3.28, 0.05]], BRASS.hi, 5));
  // The white louvred box a thermometer hangs in.
  const hut: BufferGeometry[] = [];
  for (const x of [-0.42, 0.42]) for (const z of [-0.32, 0.32]) hut.push(...as(Surface.wood, box(0.1, 1.0, 0.1, 0xf4f1ea, x, 0, z)));
  hut.push(box(0.9, 0.75, 0.7, 0xb9c3cf, 0, 1.0, 0), box(1.16, 0.1, 0.96, 0xfffdf5, 0, 0.95, 0), block(1.24, 0.14, 1.04, 0xfffdf5, 0, 1.86, 0, 0.92));
  for (let k = 0; k < 4; k++) hut.push(box(1.04, 0.09, 0.84, 0xfffdf5, 0, 1.12 + k * 0.17, 0));
  hut.push(front(0.24, 0.6, 0.94, 0xfffdf5, 0, 1.12, 0), front(0.07, 0.42, 0.98, RED, 0, 1.2, 0), plaque(0.08, 0.98, 6, RED, 0, 1.22, 0));
  solid.push(...hut.map((g) => g.rotateY(0.35).translate(2.9, 0, -1.7)));
  return { solid: plain(solid), trim: plain(trim) };
}

/** The Weather House from far. */
export function weatherFar(p: LookPalette): BufferGeometry[] {
  const out = [...walls(p, 3.9, 3.7, 5.2), ...as(Surface.wood, box(4.2, 0.22, 4.0, p.woodDark, 0, 2.95, 0))];
  out.push(...as(Surface.roof, alternate(lathe([[3.1, 0], [1.5, 2.6], [0.06, 5.7]], 8, 0xf6b73c, 0, 5.35, 0, false, Math.PI / 8), 0xe79a2c, gore(3))), prism(3.1, 2.5, 0.12, 8, p.woodDark, 0, 5.24, 0).rotateY(Math.PI / 8));
  out.push(card(1.4, 2.2, p.trim, 0, 1.4, 1.91), card(1.0, 1.95, 0x2f7fe0, 0, 1.27, 1.97), ...pane(p, -1.32, 1.65, 1.85, 0.6, 0.95), ...pane(p, 1.32, 1.65, 1.85, 0.6, 0.95));
  for (const a of [-1, 1]) out.push(...turned((a * Math.PI) / 2, [...pane(p, 0, 1.65, 1.95, 1.2), ...pane(p, 0, 4.2, 1.95, 0.9)]));
  out.push(...turned(Math.PI, [...pane(p, 0.6, 1.65, 1.85, 1.2), ...pane(p, 0, 4.2, 1.85, 0.8, 0.8)]));
  for (const [x, y, k] of [[-2.3, 4.0, 0.74], [-1.2, 4.1, 1.02], [0.1, 3.95, 1.15], [1.35, 4.15, 0.98], [2.4, 3.95, 0.7]] as const) out.push(facet(new SphereGeometry(k, 6, 4).scale(1, 0.85, 0.5), 0xffffff, x, y, 3.5));
  out.push(...as(Surface.wood, standing(prism(0.42, 0.46, 1.0, 6, p.wood, -1.7, 0, -2.6))), standing(box(1.05, 0.95, 0.85, 0xfffdf5, 0, 1.0, 0)).rotateY(0.35).translate(2.9, 0, -1.7), standing(box(0.7, 1.0, 0.5, 0xb9c3cf)).rotateY(0.35).translate(2.9, 0, -1.7));
  return plain(out);
}

/** The wheel: six slices of sky in a brass rim, each with the sign of what the weather can do. */
function skyWheel(): BufferGeometry[] {
  const { r } = WHEEL;
  const sky = [0x5bb8ee, 0xa9bccf, 0x7fd0c4, 0x55688f, 0xbfd9f2, 0x22306e];
  const n = sky.length;
  const out: BufferGeometry[] = [plaque(r + 0.2, 0.22, 24, BRASS.mid, 0, 0, -0.08)];
  const rim = (i: number): P3 => [Math.sin(((0.5 - i / 4) / n) * Math.PI * 2) * r, Math.cos(((0.5 - i / 4) / n) * Math.PI * 2) * r, 0.05];
  sky.forEach((colour, q) => {
    const pos = Array.from({ length: 4 }, (_, k) => [0, 0, 0.05, ...rim(q * 4 + k), ...rim(q * 4 + k + 1)]).flat();
    out.push(facet(painted(pos, pos), colour));
  });
  const sign = (q: number, parts: BufferGeometry[]): void => void out.push(...parts.map((g) => g.translate(0, r * 0.64, 0.05).rotateZ((q / n) * Math.PI * 2)));
  const cloud = (colour: number, y = 0): BufferGeometry[] => [plaque(0.32, 0.2, 6, colour, -0.42, y, 0), plaque(0.45, 0.28, 8, colour, 0.02, y + 0.14, 0), plaque(0.3, 0.2, 6, colour, 0.46, y, 0)];
  const spike = (a: P3, b: P3, c: P3, colour: number): BufferGeometry => without(without(plate([a, b, c], 0.14, colour), 0, 0, -1), 0, -1, 0);
  const flake = (x: number, y: number): BufferGeometry[] => [0, 1, 2].map((k) => card(0.36, 0.085, 0xffffff, 0, 0, 0.13 + k * 0.004).rotateZ((k * Math.PI) / 3).translate(x, y, 0));
  sign(0, [plaque(0.44, 0.2, 10, 0xffd23c), ...Array.from({ length: 8 }, (_, k) => spike([-0.14, 0.53, 0], [0.14, 0.53, 0], [0, 0.84, 0], 0xf6c445).rotateZ((k / 8) * Math.PI * 2))]);
  sign(1, [...cloud(0xffffff, 0.1), ...cloud(0xdfe7ef, -0.3).slice(1).map((g) => g.scale(0.8, 0.8, 1.1).translate(0.16, 0, 0))]);
  // Gusts that curl at their end, and a leaf they carry.
  sign(2, [...([[1.4, 0.2, -0.1, 0.19], [1.1, -0.26, 0, 0.17]] as const).flatMap(([w, y, x, c]) => [front(w, 0.11, 0.2, 0xffffff, x, y, 0), plaque(c, 0.2, 7, 0xffffff, x + w / 2, y + c - 0.01, 0), plaque(c - 0.09, 0.23, 5, 0x7fd0c4, x + w / 2, y + c - 0.01, 0)]), plate([[-0.34, 0.52, 0.1], [-0.02, 0.44, 0.1], [0.2, 0.62, 0.1], [-0.12, 0.72, 0.1]], 0.12, 0xf07a2e)]);
  sign(3, [...cloud(0xc3cfdd, 0.22), ...[[-0.42, -0.42], [0.04, -0.6], [0.46, -0.4]].flatMap(([x, y]) => [plaque(0.11, 0.2, 5, 0x63b4ff, x, y, 0), spike([x! - 0.1, y! + 0.05, 0], [x! + 0.1, y! + 0.05, 0], [x!, y! + 0.34, 0], 0x63b4ff)])]);
  sign(4, [...cloud(0x8fa9c6, 0.26), ...flake(-0.44, -0.28), ...flake(0.04, -0.5), ...flake(0.46, -0.24)]);
  // A crescent: the slice's own blue lies over the full moon; two stars by it.
  sign(5, [plaque(0.52, 0.16, 11, 0xfff0c0, -0.06, 0.02, 0), plaque(0.44, 0.2, 8, 0x22306e, 0.17, 0.14, 0), ...[[0.5, 0.42], [0.42, -0.34]].map(([x, y]) => card(0.17, 0.17, 0xfff0c0, 0, 0, 0.12).rotateZ(Math.PI / 4).translate(x!, y!, 0))]);
  return out;
}

const COPPER = { hi: 0xe08a55, lo: 0xb9603a, green: 0x3fae9c } as const;
const LID = 4.62;
/** Where the steam leaves the spout. */
export const SPOUT = { x: 5.05, y: 5.4 } as const;

/** The Kettle: the harbour's kitchen in a great copper kettle over its fire; soup over the counter, steam from the spout, the cook's door behind. */
export function kettle(p: LookPalette): ShopParts & { readonly glow: BufferGeometry[] } {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const glow: BufferGeometry[] = [];
  // The hearth: a ring of cut stones, fire behind its arches.
  solid.push(...as(Surface.rock, standing(alternate(prism(3.2, 3.42, 0.8, 16, p.trimShade), p.stoneDark, 2))), prism(2.95, 2.95, 0.16, 14, INK, 0, 0.8, 0, true));
  for (const a of [-2.2, -1.35, 1.35, 2.2]) {
    const set = (g: BufferGeometry): BufferGeometry => g.translate(0, 0, 3.26).rotateY(a);
    trim.push(...as(Surface.rock, set(front(0.86, 0.34, 0.2, p.trim, 0, 0.1, 0)), set(plaque(0.43, 0.2, 10, p.trim, 0, 0.36, 0))), set(front(0.6, 0.28, 0.26, INK, 0, 0.12, 0)), set(plaque(0.3, 0.26, 8, INK, 0, 0.36, 0)));
    for (const [x, h] of [[-0.14, 0.34], [0.04, 0.46], [0.19, 0.3]] as const) glow.push(set(plate([[x - 0.11, 0.13, 0.16], [x + 0.11, 0.13, 0.16], [x, 0.13 + h, 0.16]], 0.05, x > 0.1 || x < -0.1 ? 0xff8a3a : LIT)));
    for (const g of glow) g.deleteAttribute('surface');
  }
  // The belly, its band gone green, rivets along it.
  solid.push(bakeAo(lathe([[2.85, 0.96], [3.2, 1.5], [3.28, 2.4], [2.95, 3.45], [2.2, 4.2], [1.5, 4.55]], 14, COPPER.hi, 0, 0, 0, false), 0.9, 1.6, 0.25), prism(3.36, 3.36, 0.26, 14, COPPER.green, 0, 2.62, 0), prism(1.55, 1.75, 0.2, 14, COPPER.lo, 0, 4.46));
  // Spout and handle.
  solid.push(limb([[2.5, 2.1, 0, 0.92], [3.85, 3.1, 0, 0.6], [4.35, 4.4, 0, 0.44], [4.9, 5.15, 0, 0.4]], (_, n) => (n.y < -0.2 ? COPPER.lo : COPPER.hi), 8), limb([[4.82, 5.02, 0, 0.52], [5.02, 5.32, 0, 0.52]], COPPER.green, 8));
  const arc = Array.from({ length: 9 }, (_, k) => [Math.cos((Math.PI * k) / 8) * 2.45, 3.75 + Math.sin((Math.PI * k) / 8) * 3.3, 0, k > 2 && k < 6 ? 0.28 : 0.17] as const);
  solid.push(limb(arc.slice(0, 4), COPPER.lo, 6), ...as(Surface.wood, limb(arc.slice(3, 6), p.woodDark, 7)), limb(arc.slice(5), COPPER.lo, 6));
  // The hatch under its awning, the counter with today's bowls.
  solid.push(...as(Surface.wood, box(2.9, 1.7, 1.1, p.woodDark, 0, 1.2, 2.85)), front(2.35, 1.2, 1.18, LIT, 0, 1.48, 2.85), ...as(Surface.wood, box(3.2, 0.14, 0.95, p.wood, 0, 1.24, 3.72)));
  for (const x of [-1.4, 1.4]) solid.push(...as(Surface.wood, standing(box(0.15, 1.24, 0.15, p.woodDark, x, 0, 4.05))));
  for (let k = 0; k < 6; k++) {
    const [x0, x1, colour] = [-1.74 + k * 0.58, -1.16 + k * 0.58, k % 2 ? PAGE : RED];
    solid.push(...as(Surface.cloth, plate([[x0, 3.45, 3.1], [x1, 3.45, 3.1], [x1, 2.9, 4.5], [x0, 2.9, 4.5]], 0.09, colour)));
    trim.push(...as(Surface.cloth, plate([[x0, 2.92, 4.49], [x1, 2.92, 4.49], [(x0 + x1) / 2, 2.5, 4.5]], 0.07, colour)));
  }
  for (const [x, colour] of [[-1.05, 0x2f7fe0], [-0.45, PropColour.sun], [0.3, COPPER.green]] as const) trim.push(prism(0.22, 0.13, 0.2, 8, colour, x, 1.38, 3.85), prism(0.18, 0.18, 0.02, 8, 0xf07a5f, x, 1.57, 3.85));
  // The soup pot at the counter's end, where the cook stirs (`people/rounds.ts`).
  solid.push(lathe([[0.3, 0], [0.37, 0.08], [0.36, 0.36], [0.41, 0.42], [0.35, 0.42], [0.33, 0.33], [0, 0.33]], 10, 0x3d4a5c, 1.22, 1.38, 3.75, false));
  trim.push(prism(0.33, 0.33, 0.02, 9, 0xf07a5f, 1.22, 1.74, 3.75), ...[-1, 1].map((k) => box(0.14, 0.07, 0.17, INK).rotateX(-k * 0.2).rotateY(0.1).translate(1.22, 1.64, 3.75 + k * 0.43)));
  // Ladles on their rail inside, and what there is today on a board: soup, and it is hot.
  for (const x of [-0.98, -0.68, 0.92]) trim.push(front(0.06, 0.5, 1.24, INK, x, 2.12, 2.85), plaque(0.12, 1.24, 7, INK, x, 2.1, 2.85));
  const board = [...as(Surface.wood, box(1.0, 1.25, 0.1, p.woodDark, 0, 0.35, 0), ...[-0.36, 0.36].map((x) => box(0.1, 1.5, 0.1, p.wood, x, 0, -0.09)))];
  board.push(front(0.82, 1.05, 0.06, 0x2f4858, 0, 0.45, 0.05), front(0.5, 0.1, 0.05, CREAM, 0, 0.84, 0.08), without(plate([[-0.25, 0.84, 0.1], [0.25, 0.84, 0.1], [0.13, 0.6, 0.1], [-0.13, 0.6, 0.1]], 0.02, CREAM), 0, 0, -1));
  for (const x of [-0.13, 0, 0.13]) board.push(front(0.05, 0.22, 0.05, CREAM, x, 1.02 + (x ? 0 : 0.08), 0.08));
  solid.push(...board.map((g) => g.rotateX(-0.1).rotateY(0.25).translate(-2.3, 0, 3.75)));
  // Behind: the cook's round door over two steps, firewood under a lit porthole.
  const back: BufferGeometry[] = [...as(Surface.wood, box(1.7, 2.35, 0.8, p.woodDark, 0, 0.75, 2.7)), ...entrance(1.0, 1.85, COPPER.green, p.trim, 0, 0.85, 3.1), ...as(Surface.rock, standing(box(1.8, 0.85, 0.7, p.trim, 0, 0, 3.3)), standing(box(1.84, 0.55, 0.45, p.trimShade, 0, 0, 3.85)), standing(box(1.88, 0.27, 0.45, p.trim, 0, 0, 4.28)))];
  solid.push(...turned(Math.PI, back));
  const logs = [[-0.42, 0.2], [0, 0.2], [0.42, 0.2], [-0.21, 0.56], [0.21, 0.56], [0, 0.92]] as const;
  solid.push(...turned(-2.35, logs.map(([x, y]) => alternate(disc(0.2, 1.1, 7, 0x8a5f42, x, y, 3.45), 0xe6c08f, 14))));
  trim.push(...turned(-Math.PI / 2, porthole(0.5, 0, 1.75, 3.24)));
  return { solid: plain(solid), trim: plain(trim), glow };
}

/** The Kettle from far. */
export function kettleFar(p: LookPalette): BufferGeometry[] {
  const out = as(Surface.rock, standing(alternate(prism(3.2, 3.42, 0.8, 16, p.trimShade), p.stoneDark, 2)));
  for (const a of [-2.2, -1.35, 1.35, 2.2]) out.push(card(0.62, 0.55, INK, 0, 0.38, 3.42).rotateY(a));
  out.push(lathe([[2.85, 0.8], [3.28, 2.4], [2.95, 3.45], [1.5, 4.55]], 14, COPPER.hi, 0, 0, 0, false), prism(3.36, 3.36, 0.26, 14, COPPER.green, 0, 2.62, 0, true), prism(1.55, 1.75, 0.2, 14, COPPER.lo, 0, 4.46, 0, true));
  out.push(limb([[2.5, 2.1, 0, 0.92], [3.85, 3.1, 0, 0.6], [4.35, 4.4, 0, 0.44], [4.9, 5.15, 0, 0.4]], (_, n) => (n.y < -0.2 ? COPPER.lo : COPPER.hi), 6), limb([[4.82, 5.02, 0, 0.5], [5.02, 5.32, 0, 0.5]], COPPER.green, 6));
  out.push(limb(Array.from({ length: 7 }, (_, k) => [Math.cos((Math.PI * k) / 6) * 2.45, 3.75 + Math.sin((Math.PI * k) / 6) * 3.3, 0, k > 1 && k < 5 ? 0.26 : 0.17] as const), (c) => (c.y > 6.2 ? p.woodDark : COPPER.lo), 4));
  out.push(...as(Surface.wood, box(2.9, 1.7, 1.1, p.woodDark, 0, 1.2, 2.85), box(3.2, 0.14, 0.95, p.wood, 0, 1.24, 3.72)), card(2.35, 1.2, LIT, 0, 2.08, 3.45));
  for (let k = 0; k < 6; k++) out.push(...as(Surface.cloth, plate([[-1.74 + k * 0.58, 3.45, 3.1], [-1.16 + k * 0.58, 3.45, 3.1], [-1.16 + k * 0.58, 2.9, 4.5], [-1.74 + k * 0.58, 2.9, 4.5]], 0.09, k % 2 ? PAGE : RED)));
  out.push(...turned(Math.PI, [...as(Surface.wood, box(1.7, 2.35, 0.8, p.woodDark, 0, 0.75, 2.7)), card(1.3, 2.0, p.trim, 0, 1.85, 3.16), card(0.95, 1.8, COPPER.green, 0, 1.75, 3.22), ...as(Surface.rock, standing(box(1.8, 0.85, 0.7, p.trim, 0, 0, 3.3)), standing(box(1.86, 0.4, 0.9, p.trimShade, 0, 0, 4.05)))]));
  out.push(...turned(-2.35, [standing(plate([[-0.62, 0, 3.45], [0.62, 0, 3.45], [0.2, 1.12, 3.45], [-0.2, 1.12, 3.45]], 1.1, 0xb07f52))]), ...turned(-Math.PI / 2, pane(p, 0, 1.75, 3.24, 0.8, 0.8)));
  return plain(out);
}

/** The way a house's own frame stands in the port's: x is `v`, z is `u`. */
const stands = (h: UV & { readonly turn: number }): Matrix4 => new Matrix4().makeTranslation(h.v - WORKS_AT.v, 0, h.u - WORKS_AT.u).multiply(new Matrix4().makeRotationY(h.turn));
const on = (h: UV & { readonly turn: number }, x: number, y: number, z: number): Matrix4 => stands(h).multiply(new Matrix4().makeTranslation(x, y, z));

/** What moves on the three: the bookmark, the sky wheel, the vane and its cups, the kettle's lid. One draw, in the port's frame round `WORKS_AT`. */
export function harbourParts(): Part[] {
  const ribbon = plate([[-0.32, 0, 0], [0.32, 0, 0], [0.32, -1.5, 0], [0, -1.22, 0], [-0.32, -1.5, 0]], 0.07, RED);
  const arrow = [block(2.0, 0.11, 0.11, BRASS.mid, 0, 0, 0), plate([[0.95, -0.34, 0], [1.68, 0, 0], [0.95, 0.34, 0]], 0.11, BRASS.hi), plate([[-1.25, -0.4, 0], [-0.7, 0, 0], [-1.25, 0.4, 0]], 0.11, RED)];
  const cups = [0, 1, 2].flatMap((k) => [limb([[0, 0, 0, 0.045], [0.75, 0, 0, 0.045]], INK, 4), prism(0.05, 0.22, 0.26, 7, PAGE).rotateX(Math.PI / 2).translate(0.8, 0, 0)].map((g) => g.rotateY((k * Math.PI * 2) / 3)));
  const lid = [prism(1.45, 1.52, 0.12, 12, COPPER.lo), lathe([[1.42, 0.1], [1.05, 0.46], [0.05, 0.66]], 12, COPPER.hi, 0, 0, 0, false), prism(0.13, 0.13, 0.24, 6, COPPER.lo, 0, 0.6), facet(new SphereGeometry(0.3, 7, 5), COPPER.green, 0, 0.98, 0)];
  const up = on(HOUSES.weather, 0, VANE.y, 0);
  // The vane keeps to the compass, not to its house.
  const north = new Matrix4().setPosition(new Vector3().setFromMatrixPosition(up));
  return [
    { geometry: join([tag(ribbon, Surface.cloth)]), rest: on(HOUSES.story, 0, RIBBON.y, RIBBON.z) },
    { geometry: join(skyWheel()), rest: on(HOUSES.weather, 0, WHEEL.y, WHEEL.z) },
    { geometry: join([prism(0.05, 0.08, 1.75, 5, INK, 0, -1.15, 0), ...arrow]), rest: north },
    { geometry: join(cups), rest: north.clone().multiply(new Matrix4().makeTranslation(0, 0.56, 0)) },
    { geometry: join(lid), rest: on(HOUSES.kettle, 0, LID, 0) },
  ];
}

/** The angle nearest `from` that brings slice `k` of the wheel up. */
export function sliceUp(k: number, from: number): number {
  const at = (-k * 2 * Math.PI) / SIGNS.length;
  return at + Math.round((from - at) / (2 * Math.PI)) * 2 * Math.PI;
}

/** The wind moves the bookmark, vane and cups; the wheel turns to the weather that comes next; now and then the lid rattles. */
export function harbourDrive(at: WorksSpot): Drive {
  let wheel: number | null = null;
  let spin = 0;
  const { x: wx, y: wz } = WIND.value;
  // The arrow (+x) points to where the wind comes from.
  const upwind = Math.atan2(wz, -wx) - at.yaw;
  return (rig, t, dt, works) => {
    const gust = gustAt(at.x, at.z, t);
    rig.turn(0, 'X', -0.03 - gust * 0.22 - Math.sin(t * 1.3) * 0.02);
    const k = SIGNS.indexOf(works.forecast());
    wheel ??= sliceUp(k, 0);
    wheel += (sliceUp(k, wheel) - wheel) * Math.min(1, dt * 0.9);
    rig.turn(1, 'Z', wheel + Math.sin(t * 0.6) * 0.015);
    rig.turn(2, 'Y', upwind + Math.sin(t * 0.7) * 0.1 + gust * 0.25);
    spin = (spin + dt * (0.7 + gust * 5)) % (2 * Math.PI);
    rig.turn(3, 'Y', spin);
    const boil = nowAndThen(t, 16, 2.4) % 1;
    rig.slide(4, Math.sin(boil * Math.PI) * 0.09 * Math.abs(Math.sin(t * 9)));
  };
}
