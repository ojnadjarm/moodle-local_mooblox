import type { Mesh } from 'three';
import { block, limb, loft, plate, tag } from '../world/loft';
import { Surface } from '../world/surfaces';
import type { BoatType } from './boat-look';
import type { BoatState } from './boat-motion';
import { bench, BOAT, CREAM, INK, LAMP, planked, Role, ROPE, sheet, WOOD, WOOD_DARK, type Add, type Frames, type P3, type Timber } from './boat-planks';
import { SHOWPIECES } from './boat-showpieces';

/** Where a picture lies on a mainsail, the mast at x and z 0: along `dir` (x, z) from `from` over `w` metres, down from `top` over three quarters of that. */
export interface Print {
  readonly dir: readonly [number, number];
  readonly from: number;
  readonly w: number;
  readonly top: number;
}

/** The top of a flag's pole, off the middle by `x`. */
export interface Masthead {
  readonly x?: number;
  readonly y: number;
  readonly z: number;
}

/** Something on a boat that moves by itself, in its own space at `at`. */
export interface Mover {
  readonly at: P3;
  build(add: Add): void;
  /** One frame of it at time `t`. */
  move(mesh: Mesh, state: Readonly<BoatState>, t: number, dt: number): void;
}

/**
 * A type of boat. All share the ends of the hull, the seat and the mast (`BOAT`) unless they say otherwise, so fronts, the kid, berths and gulls fit every one:
 * a type is a look, never a faster boat.
 */
export interface BoatPlan {
  readonly frames: Frames;
  /** The hull with what is fixed to it, without its front. */
  hull(add: Add, timber: Timber, glow: Add): void;
  /** The sails: the mainsail's cloth goes to `main`, spars and other cloth to `add`. */
  sail(main: Add, add: Add, timber: Timber): void;
  readonly print: Print;
  /** Folded, the sail lies against the mast, up under its yard, or every one up under its own (`hung`); a balloon never folds. */
  readonly fold: 'mast' | 'yard' | 'yards' | 'none';
  readonly movers?: readonly Mover[];
  /** Where the kid sits. */
  readonly seat?: P3;
  /** The top of the pole the flag flies from. */
  readonly mast?: Masthead;
  /** How far its front sits from the usual place, with a tail at the stern or not; null: it has a face of its own, topped at `crown`. */
  readonly front?: { readonly y: number; readonly z: number; readonly stern: boolean } | null;
  readonly crown?: { readonly z: number; readonly y: number };
  /** Where puffs come out, and the foot of the little chimney they need there. */
  readonly puff: { readonly at: P3; readonly pipe?: number };
  /** Where its trail starts under the hull, and half its width there. */
  readonly wake?: { readonly z: number; readonly half: number };
  /** Where the camera looks from: metres behind the middle and above the water. */
  readonly eye?: { readonly back: number; readonly up: number };
  /** How much of a picture the whole boat needs (m), and its middle's height. */
  readonly fit?: { readonly size: number; readonly y: number };
  /** Where a pet rides. */
  readonly pet: P3;
  /** Feet of the lantern posts. */
  readonly lanterns: readonly P3[];
  /** Lines of bunting from the mast, besides the one to the bow a boat with the usual mast has: [from, to]. */
  readonly bunting: readonly (readonly [P3, P3])[];
}

/** The square sail's yard and foot (m), half its width, and how far the wind fills it. */
const SQUARE = { top: 4.7, foot: 2.9, half: 1.2, belly: 0.5 } as const;
const SLIM: Frames = [
  [-3.0, 0.06, 1.12, 0.1], [-2.6, 0.27, 0.93, -0.15], [-2.0, 0.46, 0.78, -0.35], [-1.2, 0.6, 0.69, -0.45], [-0.2, 0.64, 0.66, -0.48],
  [0.8, 0.6, 0.68, -0.46], [1.6, 0.48, 0.77, -0.38], [2.3, 0.3, 0.95, -0.25], [2.8, 0.13, 1.16, -0.06], [3.05, 0.05, 1.32, 0.1],
];
/** How far to the right of the slim hull its float lies: the side away from the pier. */
const FLOAT_X = 1.75;

/** The slim one: a float on two bowed arms, a net between them, a crab claw of a sail. */
const outrigger: BoatPlan = {
  frames: SLIM,
  hull(add, timber) {
    planked(add, SLIM);
    bench(timber, 1.2, 0.36);
    timber(block(1.12, 0.07, 0.3, WOOD, 0, 0.62, 0.55));
    // The float: a closed pod under a narrow deck of its own.
    add(Role.hull, tag(loft([[-2.35, 0.42, 0.05, 0.05], [-1.6, 0.2, 0.2, 0.22], [0, 0.12, 0.26, 0.27], [1.6, 0.2, 0.2, 0.22], [2.45, 0.5, 0.04, 0.05]].map(([z, y, w, h]) => ({ x: FLOAT_X, z: z!, y: y!, w: w!, h: h! })), 0xffffff), Surface.wood));
    add(Role.trim, tag(limb([[FLOAT_X, 0.55, -2.5, 0.04, 0.6], [FLOAT_X, 0.43, -1.5, 0.15, 0.4], [FLOAT_X, 0.39, 0, 0.19, 0.4], [FLOAT_X, 0.43, 1.5, 0.15, 0.4], [FLOAT_X, 0.62, 2.6, 0.03, 0.6]], 0xffffff, 6), Surface.wood));
    for (const z of [-2.05, 1.45]) {
      timber(limb([[-0.62, 0.84, z, 0.07], [0, 0.95, z, 0.08], [0.95, 1.0, z, 0.08], [1.5, 0.78, z, 0.07], [FLOAT_X, 0.4, z, 0.07]], WOOD, 5));
      for (const x of [-0.44, 0.44]) add(Role.fixed, block(0.12, 0.2, 0.2, ROPE, x, 0.92, z));
    }
    // The net, slung from arm to arm.
    for (let i = 0; i < 5; i++) add(Role.fixed, limb([[0.66 + i * 0.2, 0.92, -2.05, 0.018], [0.66 + i * 0.2, 0.8, -0.3, 0.018], [0.66 + i * 0.2, 0.92, 1.45, 0.018]], ROPE, 3));
    for (let i = 1; i < 9; i++) {
      const y = 0.82 + 0.1 * (i / 4.5 - 1) ** 2;
      add(Role.fixed, limb([[0.62, y, -2.05 + i * 0.39, 0.018], [1.5, y, -2.05 + i * 0.39, 0.018]], ROPE, 3));
    }
    timber(limb([[-0.5, 1.12, -1.95, 0.045], [-0.78, 0.1, -2.35, 0.055]], WOOD_DARK, 5), limb([[-0.5, 1.08, -1.95, 0.04], [-0.3, 0.98, -1.75, 0.045]], WOOD_DARK, 5));
    add(Role.trim, plate([[-0.76, 0.32, -2.12], [-0.73, 0.32, -2.48], [-0.93, -0.6, -2.78], [-0.95, -0.65, -2.2]], 0.07, 0xffffff));
    timber(limb([[0, BOAT.deck, BOAT.mastZ, 0.085], [0, BOAT.mast, BOAT.mastZ, 0.055]], WOOD, 6));
  },
  sail(main, _add, timber) {
    // Two spars from one foot at the bow, cloth in bands between them.
    const up = (t: number): P3 => [-0.06 - 0.12 * t, 1.05 + 3.7 * t ** 0.85, 1.75 - 1.55 * t - 0.85 * t * t];
    const low = (t: number): P3 => [-0.06 - 2.1 * t, 1.05 + 0.35 * t + 1.75 * t * t, 1.75 - 3.75 * t];
    const n = 6;
    const rows = Array.from({ length: n + 1 }, (_, i): P3[] => {
      const [a, b] = [up(i / n), low(i / n)];
      return [0, 1, 2, 3].map((k): P3 => {
        const [u, full] = [k / 3, Math.sin((k / 3) * Math.PI)];
        const hollow = i === n ? 0.45 * full : 0;
        const wind = (0.42 * full * i) / n;
        return [a[0] + (b[0] - a[0]) * u + wind * 0.5 + hollow * 0.35, a[1] + (b[1] - a[1]) * u - hollow * 0.5, a[2] + (b[2] - a[2]) * u + wind * 0.5 + hollow * 0.6];
      });
    });
    sheet(main, rows, (r) => [Role.both, Role.sail, Role.stripe, Role.sail, Role.both, Role.half][r]!);
    for (const spar of [up, low]) timber(limb([0, 0.25, 0.5, 0.75, 1.04].map((t) => [...spar(t), 0.06 - 0.02 * t] as const), WOOD_DARK, 5));
  },
  print: { dir: [-0.489, -0.872], from: -0.35, w: 2.2, top: 4.1 },
  fold: 'mast',
  puff: { at: [0, 1.5, -2.2], pipe: BOAT.deck },
  pet: [1.08, 0.84, -0.3],
  lanterns: [[0.36, 0.86, 1.95], [-0.4, 0.8, -2.2], [FLOAT_X, 0.44, 1.95], [FLOAT_X, 0.44, -2.05]],
  bunting: [[[0.05, 4.75, 0.55], [FLOAT_X, 0.5, 1.6]]],
};

const TUBBY: Frames = [
  [-3.0, 0.78, 0.98, 0.05], [-2.5, 1.02, 0.86, -0.3], [-1.6, 1.12, 0.76, -0.5], [-0.4, 1.1, 0.72, -0.55], [0.8, 1.06, 0.74, -0.54],
  [1.8, 0.9, 0.84, -0.46], [2.5, 0.58, 1.02, -0.3], [2.85, 0.26, 1.18, -0.08], [3.05, 0.06, 1.32, 0.1],
];
/** The paddle wheels' axle, their radius, and from the hull out to their face. */
const WHEEL = { y: 0.55, z: 0.4, r: 0.86, x0: 1.16, x1: 1.6 } as const;

/** The tubby one: a paddle wheel on each side, a round wheelhouse, a funnel and a square sail. */
const paddle: BoatPlan = {
  frames: TUBBY,
  hull(add, timber) {
    planked(add, TUBBY);
    bench(timber, 1.95, 0.6);
    add(Role.hull, tag(plate([[-0.8, 1.02, -3], [0.8, 1.02, -3], [0.74, 0.5, -3], [0.12, 0.05, -3], [-0.12, 0.05, -3], [-0.74, 0.5, -3]], 0.1, 0xffffff), Surface.wood));
    timber(block(1.76, 0.09, 0.24, WOOD, 0, 1.06, -3));
    add(Role.trim, plate([[0, 0.5, -3.02], [0, 0.5, -3.5], [0, -0.6, -3.55], [0, -0.6, -3.02]], 0.08, 0xffffff));
    const drum = (r: number, y0: number, y1: number, z: number, colour: number, r1 = r) => limb([[0, y0, z, r], [0, y1, z, r1]], colour, 8);
    const z = BOAT.mastZ;
    add(Role.fixed, drum(0.68, BOAT.deck, 1.86, z, CREAM));
    add(Role.trim, drum(0.72, 0.84, 0.94, z, 0xffffff), drum(0.88, 1.86, 1.96, z, 0xffffff));
    add(Role.hull, tag(drum(0.84, 1.96, 2.46, z, 0xffffff, 0.14), Surface.wood));
    for (const a of [-Math.PI / 2, -Math.PI / 4, Math.PI / 4, Math.PI / 2]) {
      const ring = (r: number): [number, number, number] => [Math.sin(a) * r, 1.42, z + Math.cos(a) * r];
      timber(limb([[...ring(0.58), 0.21], [...ring(0.68), 0.21]], WOOD_DARK, 6));
      add(Role.fixed, limb([[...ring(0.62), 0.14], [...ring(0.71), 0.14]], LAMP, 6));
    }
    timber(block(0.46, 1.2, 0.08, WOOD_DARK, 0, BOAT.deck + 0.6, z - 0.64));
    add(Role.fixed, block(0.24, 0.24, 0.05, LAMP, 0, 1.08, z - 0.69));
    // The funnel before the wheelhouse, banded.
    for (let i = 0; i < 4; i++) add(i % 2 ? Role.fixed : Role.trim, drum(0.28, BOAT.deck + i * 0.6, BOAT.deck + (i + 1) * 0.6, 1.72, i % 2 ? CREAM : 0xffffff));
    add(Role.fixed, drum(0.36, 2.58, 2.74, 1.72, INK));
    // A striped box over the top of each wheel.
    const arc = (r: number, x: number): P3[] => Array.from({ length: 9 }, (_, i): P3 => {
      const a = (-0.06 + (i / 8) * 1.12) * Math.PI;
      return [x, WHEEL.y + Math.sin(a) * r, WHEEL.z + Math.cos(a) * r];
    });
    for (const s of [-1, 1]) {
      sheet(add, [arc(1.02, s * WHEEL.x0 * 0.92), arc(1.02, s * WHEEL.x1)], (_, c) => (c % 2 ? Role.sail : Role.hull), Surface.wood);
      sheet(add, [arc(1.05, s * (WHEEL.x1 + 0.02)), arc(0.86, s * (WHEEL.x1 + 0.02))], () => Role.trim, Surface.metal);
    }
    timber(limb([[0, 2.3, z, 0.1], [0, BOAT.mast, z, 0.065]], WOOD, 6), limb([[-SQUARE.half * 1.08, SQUARE.top + 0.05, z + 0.14, 0.055], [SQUARE.half * 1.08, SQUARE.top + 0.05, z + 0.14, 0.055]], WOOD_DARK, 5));
  },
  sail(main) {
    const { top, foot, half, belly } = SQUARE;
    const n = 4;
    const rows = Array.from({ length: n + 1 }, (_, r) => Array.from({ length: n + 1 }, (_, c): P3 => {
      const [u, v] = [(c / n) * 2 - 1, r / n];
      return [u * half * (0.92 + 0.08 * v), top + (foot - top) * v + 0.16 * (1 - u * u) * v, BOAT.mastZ + 0.16 + belly * Math.sin(Math.PI * (0.1 + v * 0.75)) * (1 - 0.5 * u * u)];
    }));
    sheet(main, rows, (r, c) => (c % 2 ? (r < 2 ? Role.both : Role.stripe) : r < 2 ? Role.half : Role.sail));
  },
  print: { dir: [1, 0], from: -SQUARE.half, w: SQUARE.half * 2, top: SQUARE.top },
  fold: 'yard',
  movers: [{
    at: [0, WHEEL.y, WHEEL.z],
    build(add) {
      const [x, w] = [(WHEEL.x0 + WHEEL.x1) / 2 + 0.02, WHEEL.x1 - WHEEL.x0 - 0.08];
      for (const s of [-1, 1]) {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          add(Role.trim, block(w, 0.07, 0.3, 0xffffff, 0, 0, WHEEL.r - 0.17).rotateX(a).translate(s * x, 0, 0));
          add(Role.fixed, limb([[0, 0, 0.1, 0.03], [0, 0, WHEEL.r - 0.05, 0.03]], CREAM, 3).rotateX(a).translate(s * (WHEEL.x1 - 0.05), 0, 0));
        }
        add(Role.fixed, limb([[s * WHEEL.x0 * 0.9, 0, 0, 0.09], [s * (WHEEL.x1 + 0.02), 0, 0, 0.13]], LAMP, 6));
      }
    },
    move: ({ rotation }, { speed }, _, dt) => void (rotation.x = (rotation.x + (speed / WHEEL.r) * dt) % (Math.PI * 2)),
  }],
  puff: { at: [0, 2.8, 1.72] },
  pet: [0.48, BOAT.deck, -2.32],
  lanterns: [[0.86, 0.92, 1.85], [-0.86, 0.92, 1.85], [0.8, 1.02, -2.85], [-0.8, 1.02, -2.85]],
  bunting: [[[0.05, 4.75, 0.5], [1.08, 0.82, -0.62]], [[-0.05, 4.75, 0.5], [-1.08, 0.82, -0.62]]],
};

export const OTHER_PLANS: Readonly<Record<Exclude<BoatType, 'sailboat'>, BoatPlan>> = { outrigger, paddle, ...SHOWPIECES };
