import type { BufferGeometry } from 'three';
import { beam, boards, bunting, mannequin, ring, roof, tag, tri, type NameBoard, type ShopParts } from '../hub/hub-shops';
import { box, cone, disc, gable, prism } from './landmarks/shapes';
import type { LookPalette } from './look';
import { ARCH } from './home-plan';
import { PropColour } from './props/prop-shapes';
import { grainTops, Surface } from './surfaces';

/**
 * The course main island's built pieces, each in its own frame (front +z, ground y 0): the boat-repair hut and the tailor's
 * kiosk, small-business cousins of the hub's boatyard and tailor's shop (same teal and purple, same trades, a fraction of the
 * size), and the name gateway over the walk.
 */

const IRON = 0x4a4f5c;
const ROPE = 0xf4e6cc;
const LIT = PropColour.lamp;
const RED = 0xe5484d;
const YELLOW = 0xf6c445;
const GREEN = 0x5db761;
const BLUE = 0x2f7fe0;
const PURPLE = 0x8e5ad8;
const TEAL = 0x2fa39a;
const TEAL_DARK = 0x1f7a78;
const CREAM = 0xfff4e0;
const BRASS = 0xd9a441;
const NAVY = 0x24477a;
const RAINBOW = [RED, 0xf6a833, YELLOW, GREEN, BLUE, PURPLE] as const;

/** The hut's name card: on its front gable. */
export const HUT_NAME: NameBoard = { y: 2.88, z: 0.78, w: 1.5, h: 0.66 };
/** The kiosk's name card: on the header over its counter. */
export const KIOSK_NAME: NameBoard = { y: 2.95, z: 0.92, w: 2.2, h: 0.6 };

/** The hut: walls (x ±1.8, z -1.8..0.6), wall top and ridge. */
const HUT = { half: 1.8, back: -1.8, front: 0.6, wall: 2.4, ridge: 3.9 } as const;

/**
 * The boat-repair hut: an open-fronted weatherboard workshop under a teal gable (the boatyard's colours), a workbench with a vice
 * and tools along its back wall under a lantern; out front a rowboat upside down on two trestles, half repainted, a paint pot and
 * brush; oars leant on its side, a life ring on its post, an anchor and a coil of rope; bunting under the gable.
 */
export function hutParts(p: LookPalette): ShopParts {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const { half, back, front, wall, ridge } = HUT;
  const deep = front - back;
  const mz = (front + back) / 2;
  const plank = 0xc58a58;
  solid.push(grainTops(tag(box(half * 2 + 0.3, 0.08, deep + 0.3, p.wood, 0, 0, mz), Surface.wood), 'x'));
  // Back and side walls in two-tone boards, corner posts, the open front's header.
  for (const g of boards(half * 2, wall, 0.14, p.wood, plank, 0.42)) solid.push(g.translate(0, 0.08, back));
  for (const s of [-1, 1]) for (const g of boards(deep, wall, 0.14, p.wood, plank, 0.42)) solid.push(g.rotateY(Math.PI / 2).translate(s * half, 0.08, mz));
  for (const x of [-half, half]) for (const z of [back, front]) solid.push(tag(box(0.24, wall + 0.1, 0.24, p.woodDark, x, 0, z), Surface.wood));
  solid.push(tag(box(half * 2 + 0.2, 0.3, 0.2, p.woodDark, 0, wall - 0.2, front), Surface.wood));
  // Gables, the roof, the name board on the front gable.
  for (const z of [back, front]) solid.push(tag(gable(0.14, half * 2, ridge - wall - 0.12, p.woodDark).rotateY(Math.PI / 2).translate(0, wall, z), Surface.wood));
  const k = (ridge - wall) / half;
  const over = half + 0.35;
  solid.push(...roof(over, ridge - k * over, ridge + 0.06, back - 0.3, front + 0.45, TEAL, p.woodDark));
  solid.push(tag(box(HUT_NAME.w + 0.12, HUT_NAME.h + 0.12, 0.08, p.trim, 0, HUT_NAME.y - HUT_NAME.h / 2 - 0.06, HUT_NAME.z - 0.08), Surface.wood));
  // Workbench along the back wall: top, legs, a vice; a saw and a mallet hung over it; a lantern from the ridge.
  solid.push(tag(box(2.4, 0.1, 0.6, p.wood, 0, 0.9, back + 0.42), Surface.wood));
  for (const x of [-1.1, 1.1]) solid.push(tag(box(0.1, 0.9, 0.5, p.woodDark, x, 0.08, back + 0.42), Surface.wood));
  solid.push(tag(box(0.28, 0.24, 0.22, IRON, 0.8, 1.0, back + 0.5), Surface.metal));
  trim.push(tag(box(0.7, 0.26, 0.03, 0xc9ced8, -0.6, 1.55, back + 0.1), Surface.metal), tag(box(0.2, 0.1, 0.04, p.woodDark, -1.0, 1.6, back + 0.1), Surface.wood));
  trim.push(tag(box(0.08, 0.42, 0.06, p.woodDark, 0.2, 1.45, back + 0.1), Surface.wood), tag(box(0.26, 0.14, 0.12, p.woodDark, 0.2, 1.84, back + 0.12), Surface.wood));
  trim.push(beam([0, ridge - 0.1, mz], [0, 2.2, mz], 0.03, IRON), tag(box(0.22, 0.28, 0.22, LIT, 0, 1.92, mz), Surface.metal), tag(cone(0.18, 0.14, 4, IRON, 0, 2.2, mz, Math.PI / 4), Surface.metal));
  // The rowboat upside down on two trestles out front: hull half red, half bare, a cream sheer strake; paint pot and brush.
  const bz = 1.75;
  for (const x of [-0.75, 0.75]) {
    for (const s of [-1, 1]) solid.push(tag(beam([x, 0.04, bz + s * 0.4], [x, 0.66, bz], 0.07, p.wood), Surface.wood));
    solid.push(tag(box(0.12, 0.08, 1.0, p.woodDark, x, 0.62, bz), Surface.wood));
  }
  for (const [x0, x1, colour] of [[-1.25, 0, RED], [0, 1.15, 0xd39a6e]] as const) {
    solid.push(tag(box(x1 - x0, 0.36, 0.92, colour, (x0 + x1) / 2, 0.7, bz), colour === RED ? Surface.metal : Surface.wood));
    solid.push(tag(box(x1 - x0, 0.14, 0.6, colour, (x0 + x1) / 2, 1.06, bz), colour === RED ? Surface.metal : Surface.wood));
  }
  solid.push(tag(box(2.42, 0.07, 0.96, CREAM, -0.05, 0.71, bz), Surface.metal));
  solid.push(tag(cone(0.5, 0.55, 4, 0xd39a6e, 0, 0, 0, Math.PI / 4).rotateZ(-Math.PI / 2).scale(1, 0.7, 1.3).translate(1.15, 0.95, bz), Surface.wood));
  trim.push(tag(prism(0.15, 0.13, 0.28, 8, 0xc9ced8, -1.55, 0.02, bz + 0.55), Surface.metal), tag(prism(0.14, 0.14, 0.03, 8, RED, -1.55, 0.3, bz + 0.55), Surface.metal));
  trim.push(tag(beam([-1.45, 0.34, bz + 0.6], [-1.2, 0.72, bz + 0.78], 0.05, p.woodDark), Surface.wood));
  // Oars leant on the left wall, a life ring on the right front post, an anchor and a coil of rope at the right corner.
  for (const dz of [-0.7, -0.2]) {
    solid.push(tag(beam([-half - 0.45, 0.05, dz], [-half - 0.12, 2.1, dz + 0.15], 0.07, p.woodDark), Surface.wood));
    trim.push(tag(box(0.05, 0.5, 0.2, BLUE, -half - 0.42, 0.25, dz + 0.02), Surface.metal));
  }
  solid.push(tag(ring(0.3, 0.08, RED, 0, 0, 0, true).translate(half, 1.5, front + 0.16), Surface.metal));
  for (let q = 0; q < 4; q++) {
    const a = (q + 0.5) * (Math.PI / 2);
    trim.push(tag(box(0.08, 0.17, 0.06, CREAM, 0, 0, 0).rotateZ(a).translate(half + Math.cos(a) * 0.3, 1.5 + Math.sin(a) * 0.3, front + 0.2), Surface.metal));
  }
  const ax = half + 0.35;
  const az = front + 0.7;
  solid.push(tag(beam([ax, 0.05, az], [ax, 1.25, az - 0.1], 0.11, IRON), Surface.metal), tag(ring(0.13, 0.04, IRON, 0, 0, 0, true).translate(ax, 1.36, az - 0.1), Surface.metal));
  for (const s of [-1, 1]) solid.push(tag(beam([ax, 0.12, az], [ax + s * 0.34, 0.42, az + 0.18], 0.08, IRON), Surface.metal));
  solid.push(tag(beam([ax - 0.26, 0.95, az - 0.1], [ax + 0.26, 0.95, az - 0.1], 0.07, IRON), Surface.metal));
  for (let k2 = 0; k2 < 3; k2++) trim.push(ring(0.3 - k2 * 0.07, 0.06, ROPE, ax - 0.1, 0.08 + k2 * 0.09, az + 0.55));
  for (const s of [-1, 1]) trim.push(...bunting([0, ridge - 0.25, front + 0.42], [s * (half + 0.05), wall + 0.05, front + 0.2], 0.12, 3));
  return { solid, trim };
}

/** The kiosk: walls (x ±1.4, z -1.4..0.8), plinth, counter top, the name header's foot, wall top and ridge. */
const KIOSK = { half: 1.4, back: -1.4, front: 0.8, plinth: 0.22, counter: 1.05, header: 2.6, wall: 3.3, ridge: 4.25 } as const;

/**
 * The tailor's kiosk: a little booth on a stone plinth, cream plaster under a purple gable whose front is a giant button (the
 * tailor's sign), a teal counter front with brass-capped posts and a lit serving hatch, fabric bolts and a spool on the counter,
 * a striped purple awning over it; a mannequin in an outfit at one corner, a crate of rolled cloth at the other.
 */
export function kioskParts(p: LookPalette): ShopParts {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const { half, back, front, plinth, counter, header, wall, ridge } = KIOSK;
  const deep = front - back;
  const mz = (front + back) / 2;
  solid.push(tag(box(half * 2 + 0.24, plinth, deep + 0.24, p.stoneDark, 0, 0, mz), Surface.rock));
  solid.push(tag(box(half * 2, wall - plinth, 0.22, p.wall, 0, plinth, back + 0.11), Surface.plaster));
  for (const s of [-1, 1]) solid.push(tag(box(0.22, wall - plinth, deep, p.wall, s * (half - 0.11), plinth, mz), Surface.plaster));
  // Counter front, its top and the hatch: a warm-lit back wall seen through it, teal posts with brass caps, the header.
  solid.push(tag(box(half * 2, counter - plinth, 0.22, TEAL, 0, plinth, front - 0.11), Surface.metal));
  solid.push(tag(box(half * 2 + 0.12, 0.08, 0.5, p.wood, 0, counter, front - 0.12), Surface.wood));
  solid.push(tag(box(half * 2 - 0.5, 1.2, 0.04, LIT, 0, counter + 0.2, back + 0.24), Surface.plaster));
  for (const x of [-half + 0.11, half - 0.11]) solid.push(tag(box(0.26, wall - plinth, 0.3, TEAL_DARK, x, plinth, front - 0.06), Surface.metal), tag(box(0.34, 0.1, 0.34, BRASS, x, header - 0.02, front - 0.06), Surface.metal));
  solid.push(tag(box(half * 2 + 0.06, wall - header, 0.26, TEAL, 0, header, front - 0.06), Surface.metal));
  solid.push(tag(box(KIOSK_NAME.w + 0.12, KIOSK_NAME.h + 0.12, 0.05, p.woodDark, 0, KIOSK_NAME.y - KIOSK_NAME.h / 2 - 0.06, KIOSK_NAME.z - 0.05), Surface.wood));
  // Goods on the counter: three fabric bolts, a spool of red thread; a tape measure hung on the hatch.
  [YELLOW, GREEN, BLUE].forEach((c, i) => trim.push(tag(prism(0.11, 0.11, 0.5, 8, c, 0, 0, 0).rotateZ(Math.PI / 2).translate(-0.6 + i * 0.26, counter + 0.19, front - 0.16 - (i % 2) * 0.08), Surface.cloth)));
  trim.push(tag(prism(0.13, 0.13, 0.05, 10, p.wood, 0.7, counter + 0.08, front - 0.14), Surface.wood), tag(prism(0.1, 0.1, 0.14, 10, RED, 0.7, counter + 0.13, front - 0.14), Surface.cloth), tag(prism(0.13, 0.13, 0.05, 10, p.wood, 0.7, counter + 0.27, front - 0.14), Surface.wood));
  trim.push(tag(beam([half - 0.35, 2.2, front + 0.02], [half - 0.45, 1.3, front + 0.04], 0.04, YELLOW), Surface.cloth));
  // The gable roof in purple, the button on its front gable, a little chimney pipe.
  for (const z of [back + 0.1, front - 0.1]) solid.push(tag(gable(0.16, half * 2, ridge - wall - 0.12, p.wall).rotateY(Math.PI / 2).translate(0, wall, z), Surface.plaster));
  const k = (ridge - wall) / half;
  const over = half + 0.3;
  solid.push(...roof(over, ridge - k * over, ridge + 0.05, back - 0.3, front + 0.3, PURPLE, p.woodDark));
  const by = wall + 0.4;
  solid.push(tag(disc(0.34, 0.1, 14, BRASS, 0, by, front - 0.04), Surface.metal), tag(disc(0.29, 0.14, 14, YELLOW, 0, by, front - 0.02), Surface.metal));
  for (const [dx, dy] of [[-0.09, -0.09], [0.09, -0.09], [-0.09, 0.09], [0.09, 0.09]] as const) solid.push(tag(disc(0.045, 0.16, 6, 0x6b4a1a, dx, by + dy, front - 0.01), Surface.metal));
  solid.push(tag(prism(0.1, 0.1, 0.9, 8, IRON, 0.8, ridge - 0.5, back + 0.5), Surface.metal), tag(cone(0.18, 0.16, 8, IRON, 0.8, ridge + 0.4, back + 0.5), Surface.metal));
  // Striped awning over the counter under the name header (cloth: nothing bumps into it), its scalloped edge.
  const aw = { y0: header, y1: header - 0.28, out: 0.85, n: 6 } as const;
  const slope = Math.atan2(aw.y0 - aw.y1, aw.out);
  const sw = (half * 2 + 0.2) / aw.n;
  for (let i = 0; i < aw.n; i++) {
    const x = -half - 0.1 + sw * (i + 0.5);
    const c = i % 2 ? CREAM : PURPLE;
    trim.push(tag(box(sw, 0.06, Math.hypot(aw.out, aw.y0 - aw.y1) + 0.04, c, 0, 0, 0).translate(0, -0.03, 0).rotateX(slope).translate(x, (aw.y0 + aw.y1) / 2, front + 0.08 + aw.out / 2), Surface.cloth));
    const fz = front + 0.1 + aw.out;
    trim.push(tag(tri([x - sw / 2, aw.y1, fz], [x + sw / 2, aw.y1, fz], [x, aw.y1 - 0.18, fz], c), Surface.cloth));
  }
  // A mannequin in a look at the right corner, a crate of rolled cloth at the left.
  solid.push(...mannequin(BLUE, NAVY, 'cap', half + 0.55, 0, front + 0.25, 0.68));
  const cr = { x: -half - 0.5, z: front + 0.3 };
  solid.push(tag(box(0.7, 0.45, 0.6, p.wood, cr.x, 0, cr.z), Surface.wood));
  RAINBOW.slice(0, 4).forEach((c, i) => solid.push(tag(prism(0.1, 0.1, 0.95, 8, c, 0, 0, 0).rotateX((i % 2 ? 1 : -1) * 0.1).translate(cr.x - 0.15 + (i % 2) * 0.3, 0.1, cr.z - 0.13 + Math.floor(i / 2) * 0.26), Surface.cloth)));
  return { solid, trim };
}

/**
 * The name gateway over the walk: two stone posts on plinths with banded shafts, capped and crowned with a finial, a beam
 * between them carrying the name board (its two faces the course name, `home-sign.ts`) and a rainbow on clouds over its middle;
 * a lantern under each post's inner bracket, flower boxes at the posts' feet. Front +z faces the port.
 */
export function archParts(p: LookPalette): ShopParts {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const { half, post, top, board } = ARCH;
  for (const s of [-1, 1]) {
    const x = s * half;
    solid.push(tag(box(post + 0.34, 0.5, post + 0.34, p.stoneDark, x, 0, 0), Surface.rock));
    solid.push(tag(box(post, top - 0.9, post, p.stone, x, 0.5, 0), Surface.rock));
    for (const y of [1.6, 3.0]) solid.push(tag(box(post + 0.08, 0.16, post + 0.08, TEAL, x, y, 0), Surface.metal));
    solid.push(tag(box(post + 0.24, 0.3, post + 0.24, p.trimShade, x, top - 0.4, 0), Surface.rock));
    solid.push(tag(cone(0.36, 0.6, 4, TEAL, x, top - 0.1, 0, Math.PI / 4), Surface.roof), tag(prism(0.12, 0.12, 0.12, 8, BRASS, x, top + 0.5, 0), Surface.metal));
    // Lantern on an iron bracket off the post's inner face, flower boxes front and back at its foot (`ARCH_BOXES`).
    const lx = x - s * (post / 2 + 0.45);
    trim.push(tag(beam([x - s * post * 0.5, 3.75, 0], [lx, 3.75, 0], 0.07, IRON), Surface.metal), tag(box(0.26, 0.34, 0.26, LIT, lx, 3.25, 0), Surface.metal), tag(cone(0.22, 0.18, 4, IRON, lx, 3.59, 0, Math.PI / 4), Surface.metal));
  }
  for (const [x, z] of ARCH_BOXES) solid.push(tag(box(post + 0.1, 0.5, 0.5, p.wood, x, 0, z), Surface.wood), tag(box(post - 0.06, 0.02, 0.34, p.dirtDark, x, 0.5, z), Surface.ground));
  // The beam between the posts under their caps and the board's frame hung from it (the name quads sit on the board's two faces).
  const inner = half * 2 - post;
  const beamY = top - 0.4 - 0.36;
  solid.push(tag(box(inner, 0.36, 0.52, p.woodDark, 0, beamY, 0), Surface.wood));
  solid.push(tag(box(board.w + 0.3, board.h + 0.3, 0.26, p.trim, 0, board.y - board.h / 2 - 0.15, 0), Surface.rock));
  solid.push(tag(box(board.w, board.h, 0.3, NAVY, 0, board.y - board.h / 2, 0), Surface.metal));
  // A rainbow of six bands on the beam's middle, a cloud puff at each foot.
  const base = beamY + 0.36;
  RAINBOW.forEach((c, k) => {
    const r = 1.35 - k * 0.15;
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI;
      const a1 = ((i + 1) / n) * Math.PI;
      solid.push(tag(beam([Math.cos(a0) * r, base + Math.sin(a0) * r, 0], [Math.cos(a1) * r, base + Math.sin(a1) * r, 0], 0.16, c).scale(1, 1, 1 + (k % 2) * 0.15), Surface.metal));
    }
  });
  for (const s of [-1, 1]) for (const [dx, dy, r] of [[0, 0, 0.36], [s * 0.34, -0.04, 0.28], [-s * 0.3, 0.02, 0.26]] as const) solid.push(tag(prism(r, r * 0.9, r * 1.1, 7, CREAM, s * 1.12 + dx, base - 0.2 + dy, 0), Surface.plaster));
  return { solid, trim };
}

/** The gateway's flower boxes (its own frame: [x, z]); their soil lies as high as the plaza planters'. */
export const ARCH_BOXES: readonly (readonly [number, number])[] = [-1, 1].flatMap((s) => [-1, 1].map((z) => [s * ARCH.half, z * (ARCH.post / 2 + 0.42)] as const));

/** Footprint discs of the gateway's posts and flower boxes (its own frame: [x, z, r]). */
export const ARCH_DISCS: readonly (readonly [number, number, number])[] = [
  [-ARCH.half, 0, 1.2],
  [ARCH.half, 0, 1.2],
];
