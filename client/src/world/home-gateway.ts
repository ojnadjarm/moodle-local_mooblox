import type { BufferGeometry } from 'three';
import { beam, tag, type ShopParts } from '../hub/hub-shops';
import { box, cone, prism } from './landmarks/shapes';
import type { LookPalette } from './look';
import { ARCH } from './home-plan';
import { PropColour } from './props/prop-shapes';
import { Surface } from './surfaces';

const IRON = 0x4a4f5c;
const LIT = PropColour.lamp;
const RED = 0xe5484d;
const YELLOW = 0xf6c445;
const GREEN = 0x5db761;
const BLUE = 0x2f7fe0;
const PURPLE = 0x8e5ad8;
const TEAL = 0x2fa39a;
const CREAM = 0xfff4e0;
const BRASS = 0xd9a441;
const NAVY = 0x24477a;
const RAINBOW = [RED, 0xf6a833, YELLOW, GREEN, BLUE, PURPLE] as const;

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
