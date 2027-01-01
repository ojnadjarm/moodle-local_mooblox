import { Color, Vector3 } from 'three';
import { block, limb, loft, plate, skin, tag, type Cut } from '../world/loft';
import { Surface } from '../world/surfaces';
import { BOAT, CREAM, DECK, flat, INK, LAMP, planked, Role, ROPE, sheet, WOOD, WOOD_DARK, type Add, type Frames, type P3, type Timber } from './boat-planks';
import type { BoatPlan, Mover } from './boat-types';

const GOLD = 0xf6c445;
const FLAME = 0xff9420;
/** A colour `k` times as bright. */
const shade = (hex: number, k: number): number => new Color(hex).multiplyScalar(k).getHex();

/** A square sail: its yard at `y` on the mast at `z`, down to `foot`, `half` as wide, `belly` m of wind, turned `brace` rad so that the helm sees past it. */
interface Square {
  readonly z: number;
  readonly y: number;
  readonly foot: number;
  readonly half: number;
  readonly belly: number;
  readonly brace: number;
}

function square(cloth: Add, timber: Timber, { z, y, foot, half, belly, brace }: Square, cols = 4, rows = 4): void {
  const [s, c] = [Math.sin(brace), Math.cos(brace)];
  const at = (u: number, h: number, out: number): P3 => [u * c + out * s, h, z - u * s + out * c];
  const hung: Add = (role, ...g) => {
    for (const x of g) x.userData['yard'] = y;
    cloth(role, ...g);
  };
  const grid = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: cols + 1 }, (_, k): P3 => {
    const [u, v] = [(k / cols) * 2 - 1, r / rows];
    return at(u * half * (0.9 + 0.1 * v), y - 0.05 + (foot - y) * v + 0.18 * (1 - u * u) * v, 0.16 + belly * Math.sin(Math.PI * (0.1 + v * 0.75)) * (1 - 0.5 * u * u));
  }));
  sheet(hung, grid, (r, k) => (k % 2 ? (r < rows / 2 ? Role.both : Role.stripe) : r < rows / 2 ? Role.half : Role.sail));
  timber(limb([[...at(-half * 1.05, y, 0.14), 0.05], [...at(0, y, 0.14), 0.075], [...at(half * 1.05, y, 0.14), 0.05]], WOOD_DARK, 5));
}

const TALL: Frames = [
  [-4.6, 0.95, 2.0, 0], [-3.9, 1.3, 1.82, -0.4], [-2.8, 1.55, 1.46, -0.6], [-1.4, 1.66, 1.2, -0.7], [0, 1.64, 1.12, -0.7],
  [1.4, 1.46, 1.22, -0.65], [2.5, 1.04, 1.5, -0.5], [3.1, 0.52, 1.8, -0.28], [3.5, 0.06, 2.05, 0.1],
];
/** The tall ship's deck, the deck over its cabin, and how far to the side it reaches. */
const DECKS = { main: 0.6, stern: 2.0, half: 1.22 } as const;
const MAIN: Square = { z: BOAT.mastZ, y: 5.95, foot: 3.25, half: 1.75, belly: 0.75, brace: 0.75 };
const TOPSAIL: Square = { z: BOAT.mastZ, y: 7.5, foot: 6.2, half: 1.2, belly: 0.4, brace: 0.75 };
const FORE: Square = { z: 2.45, y: 5.0, foot: 3.25, half: 1.2, belly: 0.5, brace: 0.75 };
const FORETOP: Square = { z: 2.45, y: 6.15, foot: 5.2, half: 0.85, belly: 0.3, brace: 0.75 };

/** A lit window that looks ahead (`to` 1) or astern (-1). */
function pane(add: Add, timber: Timber, x: number, y: number, z: number, to: 1 | -1): void {
  timber(block(0.42, 0.5, 0.08, WOOD_DARK, x, y, z));
  add(Role.fixed, flat([[[-0.14, -0.17], [0.14, -0.17], [0.14, 0.17], [-0.14, 0.17]].map(([u, v]): P3 => [x + u! * to, y + v!, z + 0.06 * to])], LAMP));
}

/** The big one: two masts of square sails, a lit cabin, and the kid at the wheel on the deck above it. */
const tallship: BoatPlan = {
  frames: TALL,
  hull(add, timber) {
    planked(add, TALL, { deck: DECKS.main, strakes: [Role.deep, Role.hull, Role.sail, Role.hull], rail: Role.trim });
    const { main, stern, half } = DECKS;
    // The stern: three windows over a heart of planks, and the cabin behind them.
    add(Role.hull, tag(plate([[-0.95, 2.0, -4.6], [0.95, 2.0, -4.6], [0.9, 1.0, -4.6], [0.55, 0.4, -4.6], [0, 0, -4.6], [-0.55, 0.4, -4.6], [-0.9, 1.0, -4.6]], 0.1, 0xffffff), Surface.wood));
    for (const x of [-0.56, 0, 0.56]) pane(add, timber, x, 1.5, -4.65, -1);
    add(Role.trim, block(1.9, 0.1, 0.14, 0xffffff, 0, 1.13, -4.66), plate([[0, 0.7, -4.62], [0, 0.7, -5.05], [0, -0.8, -5.1], [0, -0.8, -4.62]], 0.1, 0xffffff));
    timber(block(half * 2, stern - main, 1.75, 0xd9a066, 0, (stern + main) / 2, -3.68), block(half * 2 + 0.24, 0.12, 2.1, DECK, 0, stern + 0.02, -3.68));
    add(Role.trim, block(half * 2 + 0.3, 0.08, 2.16, 0xffffff, 0, stern - 0.07, -3.68));
    timber(block(0.56, 1.1, 0.1, WOOD_DARK, -0.62, main + 0.55, -2.8));
    add(Role.fixed, block(0.09, 0.09, 0.08, LAMP, -0.44, main + 0.55, -2.72));
    pane(add, timber, 0.1, 1.3, -2.8, 1);
    // The way up: a ladder from the deck.
    for (const x of [0.52, 0.98]) timber(limb([[x, main, -2.3, 0.04], [x, stern + 0.3, -2.66, 0.04]], WOOD_DARK, 4));
    for (let i = 0; i < 4; i++) timber(block(0.46, 0.06, 0.12, WOOD, 0.75, main + 0.32 + i * 0.32, -2.38 - i * 0.075));
    // A rail round the wheel's deck, open at the ladder, and the bench.
    const post = (x: number, z: number): void => timber(skin([0.08, 0.5].map((y) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => new Vector3(x + a! * 0.045, stern + y, z + b! * 0.045))), WOOD, 'none'));
    for (const s of [-1, 1]) {
      for (const z of [-4.62, -3.72, -2.76]) post(s * half, z);
      add(Role.trim, block(0.13, 0.09, 1.98, 0xffffff, s * half, stern + 0.52, -3.69));
      // Round ports along the side.
      for (const [z, x] of [[-1.9, 1.52], [-0.7, 1.56], [0.5, 1.5], [1.6, 1.28]] as const) {
        const ring = (out: number, r: number): P3[] => Array.from({ length: 6 }, (_, k) => [s * (x + out), 0.72 + Math.sin((k * Math.PI) / 3) * r, z - s * Math.cos((k * Math.PI) / 3) * r]);
        const [back, front] = [ring(-0.03, 0.2), ring(0.1, 0.2)];
        add(Role.trim, flat([front, ...front.map((p, k) => [back[k]!, back[(k + 1) % 6]!, front[(k + 1) % 6]!, p])], 0xffffff));
        add(Role.fixed, flat([ring(0.12, 0.12)], INK));
      }
      for (const [z, d, top] of [[MAIN.z, 0.62, 6.4], [FORE.z, 0.42, 5.4]] as const) {
        const x = z > 1 ? 1.12 : 1.58;
        for (const k of [-d, d]) add(Role.fixed, limb([[s * (x - (z > 1 && k > 0 ? 0.22 : 0)), z > 1 ? 1.5 : 1.2, z + k, 0.022], [s * 0.05, top, z, 0.018]], ROPE, 3));
        add(Role.fixed, limb([[s * x * 0.62, z > 1 ? 3.0 : 3.2, z - d * 0.62, 0.018], [s * x * 0.62, z > 1 ? 3.0 : 3.2, z + d * 0.62, 0.018]], ROPE, 3));
      }
    }
    post(-0.4, -4.62), post(0.4, -4.62);
    add(Role.trim, block(half * 2, 0.09, 0.13, 0xffffff, 0, stern + 0.52, -4.62));
    timber(block(1.3, 0.1, 0.46, WOOD, 0, stern + 0.45, -4.0), ...[-0.5, 0.5].map((x) => block(0.1, 0.36, 0.3, WOOD_DARK, x, stern + 0.24, -4.0)));
    timber(block(0.16, 0.62, 0.16, WOOD_DARK, 0, stern + 0.36, -2.88, 1.3));
    // Hatch, masts, and the bowsprit between a figurehead's ears.
    timber(block(0.9, 0.16, 0.8, WOOD_DARK, 0, main + 0.08, -0.8), block(0.74, 0.05, 0.64, WOOD, 0, main + 0.18, -0.8));
    timber(limb([[0, main, MAIN.z, 0.14], [0, 5.9, MAIN.z, 0.11], [0, 8.2, MAIN.z, 0.06]], WOOD, 6), limb([[0, main, FORE.z, 0.12], [0, 5, FORE.z, 0.09], [0, 6.7, FORE.z, 0.05]], WOOD, 6));
    add(Role.trim, block(0.5, 0.12, 0.5, 0xffffff, 0, 6.05, MAIN.z, 0.7), limb([[0, 6.68, FORE.z, 0.08], [0, 6.78, FORE.z, 0.11], [0, 6.92, FORE.z, 0.02]], 0xffffff, 5));
    timber(limb([[0, 1.75, 2.8, 0.1], [0, 4.15, 4.85, 0.05]], WOOD, 6));
  },
  sail(main, add, timber) {
    square(main, timber, MAIN);
    square(add, timber, TOPSAIL, 4, 2);
    square(add, timber, FORE, 4, 2);
    square(add, timber, FORETOP, 4, 2);
    const [top, tip, foot]: P3[] = [[0, 5.75, 2.6], [0, 4.0, 4.7], [0.22, 3.0, 3.4]];
    const [a, b, c] = [top!, tip!, foot!];
    const mid = (p: P3, q: P3, x: number): P3 => [(p[0] + q[0]) / 2 + x, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
    const [ab, bc, ca] = [mid(a, b, 0), mid(b, c, 0.12), mid(c, a, 0.16)];
    const both = (...t: P3[][]) => tag(flat(t.flatMap((x) => [x, [...x].reverse()]), 0xffffff), Surface.cloth);
    add(Role.stripe, both([a, ab, ca]));
    add(Role.sail, both([ab, b, bc], [ab, bc, ca], [ca, bc, c]));
    add(Role.fixed, limb([[...a, 0.018], [...b, 0.018]], ROPE, 3));
  },
  print: { dir: [Math.cos(MAIN.brace), -Math.sin(MAIN.brace)], from: -1.78, w: 3.56, top: 5.9 },
  fold: 'yards',
  movers: [{
    at: [0, DECKS.stern + 0.72, -2.78],
    build(add) {
      const r = 0.42;
      for (let i = 0; i < 4; i++) add(Role.fixed, tag(limb([[-0.56, 0, 0, 0.03], [0.56, 0, 0, 0.03]], WOOD, 4).rotateZ((i * Math.PI) / 4), Surface.wood));
      const rim = Array.from({ length: 9 }, (_, i) => [Math.cos((i * Math.PI) / 4) * r, Math.sin((i * Math.PI) / 4) * r, 0, 0.05] as const);
      add(Role.trim, limb(rim, 0xffffff, 4));
    },
    move: ({ rotation }, { turn }, _, dt) => void (rotation.z += (-turn * 1.6 - rotation.z) * Math.min(1, dt * 5)),
  }],
  seat: [0, DECKS.stern + 0.5, -4.0],
  mast: { y: 8.2, z: MAIN.z },
  front: { y: -0.35, z: 0.45, stern: false },
  puff: { at: [-0.9, 3.35, -3.2], pipe: DECKS.stern + 0.06 },
  wake: { z: 1.4, half: 1.35 },
  eye: { back: 6.2, up: 3.0 },
  fit: { size: 11.4, y: 3.9 },
  pet: [0.75, DECKS.main, -1.55],
  lanterns: [[1.22, 2.5, -4.6], [-1.22, 2.5, -4.6], [1.18, 1.52, 2.1], [-1.18, 1.52, 2.1]],
  bunting: [[[0, 7.9, MAIN.z], [0, 6.75, FORE.z]], [[0, 6.7, FORE.z], [0, 4.2, 4.8]], [[0, 7.9, MAIN.z - 0.1], [0, 2.6, -4.6]]],
};

/** The cockpit on the narwhal's back: its rim, for the water never to show in it. */
const COCKPIT: Frames = [[-2.35, 0.78, 1.62, 0.7], [-1.2, 0.92, 1.6, 0.8], [0.15, 0.88, 1.6, 0.9]];
const BACK: readonly Cut[] = [
  { z: -3.3, y: 0.72, w: 0.32, h: 0.32 }, { z: -2.6, y: 0.5, w: 0.76, h: 0.58 }, { z: -1.6, y: 0.32, w: 1.14, h: 0.78, c: 0.36 }, { z: -0.2, y: 0.25, w: 1.4, h: 0.88, c: 0.36 },
  { z: 1.0, y: 0.34, w: 1.46, h: 1.08, c: 0.42 }, { z: 1.95, y: 0.46, w: 1.36, h: 1.24, c: 0.48 }, { z: 2.65, y: 0.5, w: 1.12, h: 1.12, c: 0.54 }, { z: 3.2, y: 0.44, w: 0.76, h: 0.8, c: 0.56 }, { z: 3.5, y: 0.36, w: 0.4, h: 0.44, c: 0.56 },
];
const TWISTS = 8;
const NARWHAL_SAIL: Square = { z: BOAT.mastZ - 0.35, y: 4.7, foot: 2.95, half: 1.15, belly: 0.45, brace: 0.35 };

/** A breath out of the blowhole every few seconds: up it goes, and falls back. */
const spout: Mover = {
  at: [0, 1.6, 1.75],
  build(add) {
    for (let i = 0; i < 5; i++) {
      const [s, c, r] = [Math.sin((i * Math.PI * 2) / 5), Math.cos((i * Math.PI * 2) / 5), 0.52];
      add(Role.fixed, limb([[0, 0, 0, 0.08], [s * r * 0.35, 0.75, c * r * 0.35, 0.07], [s * r * 0.85, 0.95, c * r * 0.85, 0.055], [s * r * 1.15, 0.66, c * r * 1.15, 0.02]], 0xbdf1ff, 4));
      add(Role.fixed, limb([[s * r * 1.25, 0.6, c * r * 1.25, 0.03], [s * r * 1.25, 0.48, c * r * 1.25, 0.085], [s * r * 1.25, 0.38, c * r * 1.25, 0.03]], 0xe6fbff, 4));
    }
  },
  move(mesh, _, t) {
    const u = (t % 6) / 1.5;
    const up = u < 1 ? Math.sin(u * Math.PI) ** 0.6 : 0;
    mesh.visible = up > 0.05;
    mesh.scale.set(0.5 + up * 0.5, Math.max(0.05, up), 0.5 + up * 0.5);
  },
};

/** The friendly one: a narwhal that carries you, with its horn before it and a tail that swims. */
const narwhal: BoatPlan = {
  frames: COCKPIT,
  hull(add, timber) {
    add(Role.hull, loft(BACK, 0xffffff));
    // Its pale throat, up to the smile.
    add(Role.fixed, loft([{ z: 0.6, y: -0.55, w: 0.9, h: 0.3 }, { z: 1.7, y: -0.36, w: 1.3, h: 0.5, c: 0.5 }, { z: 2.6, y: 0.0, w: 1.17, h: 0.5, c: 0.5 }, { z: 3.2, y: 0.08, w: 0.83, h: 0.36, c: 0.5 }, { z: 3.55, y: 0.12, w: 0.44, h: 0.22, c: 0.5 }], CREAM));
    for (const s of [-1, 1]) {
      add(Role.deep, plate([[s * 1.2, 0.3, 1.35], [s * 2.0, -0.08, 0.55], [s * 1.95, -0.2, -0.1], [s * 1.2, 0, 0.45]], 0.14, 0xffffff));
      // An eye on each side of the face, wide awake, a pink cheek, and the smile along its throat.
      const at = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, role: number = Role.fixed) => add(role, block(w, h, d, c, 0, 0, 0).rotateY(s * -0.34).translate(s * x, y, z));
      at(1.2, 0.86, 2.36, 0.12, 0.46, 0.34, INK), at(1.25, 0.98, 2.43, 0.08, 0.16, 0.14, 0xffffff), at(1.24, 0.72, 2.3, 0.06, 0.08, 0.08, 0xffffff), at(1.2, 1.15, 2.34, 0.16, 0.08, 0.46, 0xffffff, Role.deep);
      at(1.14, 0.56, 2.56, 0.08, 0.14, 0.32, 0xff9fc4);
      add(Role.fixed, limb([[0, 0.3, 3.62, 0.035], [s * 0.42, 0.32, 3.52, 0.035], [s * 0.82, 0.42, 3.16, 0.035], [s * 1.06, 0.58, 2.84, 0.03]], INK, 4));
    }
    // The horn, twisted: two shades of one colour, turn by turn.
    const horn = (u: number): P3 => [0, 1.3 + 1.75 * u, 2.95 + 1.95 * u];
    for (let i = 0; i < TWISTS; i++) {
      const r = 0.25 * (1 - i / TWISTS) + 0.03;
      add(i % 2 ? Role.sail : Role.trim, limb([[...horn(i / TWISTS), r], [...horn((i + 1) / TWISTS), r * 0.84]], 0xffffff, 6));
    }
    // The cockpit, strapped on by two girths.
    for (const z of [-1.95, -0.3]) {
      const [w, y] = z < -1 ? [1.01, 0.38] : [1.39, 0.27];
      add(Role.trim, loft([{ z: z - 0.12, y, w: w * 1.02, h: w < 1.2 ? 0.75 : 0.9, c: 0.36 }, { z: z + 0.12, y, w: w * 1.04, h: w < 1.2 ? 0.77 : 0.91, c: 0.36 }], 0xffffff));
    }
    timber(block(1.7, 0.14, 2.5, DECK, 0, 1.13, -1.1));
    for (const s of [-1, 1]) {
      timber(plate([[s * 0.74, 1.0, -2.35], [s * 0.8, 1.6, -2.35], [s * 0.9, 1.6, 0.15], [s * 0.82, 1.0, 0.15]], 0.1, WOOD_DARK));
      add(Role.trim, limb([[s * 0.78, 1.62, -2.42, 0.075], [s * 0.93, 1.6, -1.1, 0.075], [s * 0.88, 1.62, 0.22, 0.075]], 0xffffff, 4));
    }
    timber(block(1.56, 0.55, 0.1, WOOD_DARK, 0, 1.32, -2.35), block(1.66, 0.5, 0.1, WOOD_DARK, 0, 1.3, 0.17));
    add(Role.trim, limb([[-0.78, 1.62, -2.38, 0.075], [0.78, 1.62, -2.38, 0.075]], 0xffffff, 4), limb([[-0.88, 1.6, 0.18, 0.075], [0.88, 1.6, 0.18, 0.075]], 0xffffff, 4));
    timber(block(1.5, 0.1, 0.48, WOOD, 0, 1.55, -1.55), ...[-0.55, 0.55].map((x) => block(0.1, 0.32, 0.3, WOOD_DARK, x, 1.35, -1.55)));
    timber(limb([[0, 1.15, NARWHAL_SAIL.z, 0.1], [0, BOAT.mast, NARWHAL_SAIL.z, 0.06]], WOOD, 6));
    add(Role.deep, limb([[0, 1.55, 1.75, 0.2], [0, 1.66, 1.75, 0.13]], 0xffffff, 6));
  },
  sail: (main, _add, timber) => square(main, timber, NARWHAL_SAIL),
  print: { dir: [Math.cos(NARWHAL_SAIL.brace), -Math.sin(NARWHAL_SAIL.brace)], from: -1.17, w: 2.34, top: 4.65 },
  fold: 'yards',
  movers: [
    {
      at: [0, 0.72, -3.0],
      build(add) {
        add(Role.hull, limb([[0, 0, 0.1, 0.36], [0, 0.18, -0.55, 0.3], [0, 0.75, -1.05, 0.22], [0, 1.35, -1.2, 0.17]], 0xffffff, 6));
        for (const s of [-1, 1]) add(Role.deep, plate([[0, 1.2, -1.2], [s * 0.5, 1.72, -1.34], [s * 1.25, 2.0, -1.3], [s * 1.1, 1.5, -1.16], [s * 0.4, 1.14, -1.08]], 0.15, 0xffffff));
      },
      move: ({ rotation }, { speed }, t) => void (rotation.x = Math.sin(t * 3.2) * (0.05 + Math.min(1, Math.abs(speed) / 10) * 0.16)),
    },
    spout,
  ],
  seat: [0, 1.6, -1.55],
  mast: { y: BOAT.mast, z: NARWHAL_SAIL.z },
  front: null,
  crown: { z: 2.3, y: 1.65 },
  puff: { at: [0, 1.9, 1.75] },
  wake: { z: 1.6, half: 1.2 },
  eye: { back: 4.4, up: 2.4 },
  fit: { size: 9.4, y: 2.8 },
  pet: [0.45, 1.2, -0.55],
  lanterns: [[0.92, 1.72, 0.1], [-0.92, 1.72, 0.1], [0.8, 1.72, -2.3], [-0.8, 1.72, -2.3]],
  bunting: [[[0, 5.5, NARWHAL_SAIL.z + 0.1], [0, 3.05, 4.86]], [[0.05, 4.8, NARWHAL_SAIL.z], [0.82, 1.65, -2.25]], [[-0.05, 4.8, NARWHAL_SAIL.z], [-0.82, 1.65, -2.25]]],
};

const GONDOLA: Frames = [
  [-3.0, 0.42, 1.18, 0.1], [-2.5, 0.78, 1.0, -0.2], [-1.6, 1.0, 0.86, -0.42], [-0.4, 1.06, 0.8, -0.5], [0.8, 1.0, 0.82, -0.48],
  [1.8, 0.78, 0.92, -0.4], [2.5, 0.44, 1.08, -0.25], [2.85, 0.2, 1.22, -0.06], [3.05, 0.06, 1.34, 0.1],
];
/** The balloon: its middle's height, half its width, height and length, and its facets round and along. */
const BALLOON = { y: 7.05, w: 1.85, h: 1.75, l: 2.95, round: 12, along: 8 } as const;

/** The top of the flag's pole at the stern, clear of the way ahead. */
const SKY_MAST = { x: 0.95, y: 4.0, z: -2.7 } as const;

/** Burner and propeller, sandbags and four ropes: a gondola under a balloon that wears the sail's colours. */
const skyboat: BoatPlan = {
  frames: GONDOLA,
  hull(add, timber, glow) {
    planked(add, GONDOLA);
    add(Role.hull, tag(plate([[-0.42, 1.2, -3], [0.42, 1.2, -3], [0.4, 0.65, -3], [0, 0.1, -3], [-0.4, 0.65, -3]], 0.1, 0xffffff), Surface.wood));
    timber(block(1.8, 0.09, 0.5, WOOD, 0, BOAT.bench - 0.045, BOAT.benchZ), ...[-0.55, 0.55].map((x) => block(0.1, 0.34, 0.12, WOOD_DARK, x, 0.35, BOAT.benchZ)));
    const { y, w, h, l } = BALLOON;
    for (const s of [-1, 1]) {
      // Ropes from the gunwale to the balloon's girdle, and ballast on its hooks.
      for (const z of [-2.2, -0.75, 0.75, 2.0]) add(Role.fixed, limb([[s * (z < -2 ? 0.9 : z > 1.5 ? 0.76 : 1.06), 0.95, z, 0.03], [s * w * Math.sqrt(1 - (z / l) ** 2) * 0.84, y - h * 0.5, z, 0.025]], ROPE, 3));
      for (const z of [-0.95, 0.35]) {
        add(Role.fixed, limb([[s * 1.12, 0.86, z, 0.02], [s * 1.2, 0.66, z, 0.02]], INK, 3), limb([[s * 1.2, 0.7, z, 0.06], [s * 1.22, 0.56, z, 0.16], [s * 1.22, 0.34, z, 0.17], [s * 1.22, 0.24, z, 0.1]], DECK, 6));
      }
      // The burner's frame.
      timber(limb([[s * 0.98, 0.86, 0.55, 0.05], [s * 0.62, 2.95, 0.55, 0.045], [0, 3.25, 0.55, 0.045]], WOOD_DARK, 4));
      add(Role.deep, plate([[s * w * 0.62, y, -l * 0.72], [s * w * 1.18, y + 0.1, -l * 1.22], [s * w * 1.05, y - 0.02, -l * 0.98], [s * w * 0.88, y - 0.04, -l * 0.52]], 0.12, 0xffffff));
    }
    add(Role.deep, plate([[0, y + h * 0.6, -l * 0.72], [0, y + h * 1.25, -l * 1.22], [0, y + h * 1.18, -l * 0.98], [0, y + h * 0.92, -l * 0.42]], 0.12, 0xffffff));
    add(Role.trim, limb([[0, 3.2, 0.55, 0.2], [0, 3.55, 0.55, 0.3]], 0xffffff, 8));
    glow(Role.fixed, limb([[0, 3.5, 0.55, 0.23], [0, 3.72, 0.55, 0.22], [0, 3.95, 0.55, 0.05]], LAMP, 5));
    add(Role.fixed, limb([[0, 3.7, 0.55, 0.19], [0, 3.95, 0.55, 0.16], [0, 4.5, 0.55, 0.02]], FLAME, 5));
    // The girdle the ropes hang from, and the skirt over the flame.
    add(Role.trim, limb([[0, y - h - 0.32, 0.55, 0.42], [0, y - h + 0.12, 0.55, 0.66]], 0xffffff, 8));
    // The propeller's shaft, and the flag's pole beside it.
    add(Role.fixed, limb([[0, 0.95, -2.95, 0.11], [0, 0.95, -3.3, 0.09]], INK, 6));
    timber(limb([[0.62, 0.9, -2.6, 0.05], [SKY_MAST.x, SKY_MAST.y, SKY_MAST.z, 0.035]], WOOD, 5));
  },
  sail(main, add) {
    const { y, w, h, l, round, along } = BALLOON;
    const at = (i: number, k: number): P3 => {
      const [a, b] = [(i / along) * Math.PI, (k / round) * Math.PI * 2];
      return [Math.sin(a) * Math.cos(b) * w, y + Math.sin(a) * Math.sin(b) * h, -Math.cos(a) * l];
    };
    for (let i = 0; i < along; i++) {
      for (let k = 0; k < round; k++) {
        const cell = tag(flat([[at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)].filter((p, n, all) => n === 0 || p.some((v, d) => Math.abs(v - all[n - 1]![d]!) > 1e-6)).reverse()], 0xffffff), Surface.cloth);
        if (i === 0 || i === along - 1) add(Role.trim, cell);
        else main(k % 2 ? (k < round / 2 ? Role.both : Role.stripe) : k < round / 2 ? Role.half : Role.sail, cell);
      }
    }
  },
  print: { dir: [0, -1], from: -1.65, w: 4.4, top: BALLOON.y + 1.65 },
  fold: 'none',
  movers: [{
    at: [0, 0.95, -3.34],
    build(add) {
      for (let i = 0; i < 3; i++) add(Role.trim, plate([[-0.06, 0.05, 0.04], [0.2, 0.42, 0.08], [0.14, 0.8, 0.03], [-0.14, 0.78, -0.05], [-0.18, 0.36, -0.06]], 0.06, 0xffffff).rotateZ((i * Math.PI * 2) / 3));
      add(Role.fixed, limb([[0, 0, 0.06, 0.13], [0, 0, -0.16, 0.04]], GOLD, 6));
    },
    move: ({ rotation }, { speed }, _, dt) => void (rotation.z = (rotation.z + speed * 1.3 * dt) % (Math.PI * 2)),
  }],
  mast: SKY_MAST,
  front: { y: 0, z: 0, stern: false },
  puff: { at: [-0.72, 2.35, -2.1], pipe: BOAT.deck },
  eye: { back: 4.6, up: 1.6 },
  fit: { size: 12, y: 4.2 },
  pet: [0.42, BOAT.deck, 1.35],
  lanterns: [[0.9, 1.02, 1.45], [-0.9, 1.02, 1.45], [0.72, 1.14, -2.5], [-0.72, 1.14, -2.5]],
  bunting: [[[0.98, 3.0, -2.2], [0.98, 3.0, 2.0]], [[-0.98, 3.0, -2.2], [-0.98, 3.0, 2.0]]],
};

export const SHOWPIECES = { tallship, narwhal, skyboat } as const;

/** The fox: a pointed face under tall ears at the bow, a cream bib, a collar in the trim colour; at the stern its brush. */
export function fox(add: Add, stern: Add): void {
  const [coat, z, y] = [0xf07f2a, 3.42, 2.2];
  const dark = shade(coat, 0.72);
  add(Role.fixed,
    tag(limb([[0, -0.15, 2.72, 0.2], [0, 0.55, 3.0, 0.29], [0, 1.2, 3.2, 0.29], [0, 1.75, 3.28, 0.25], [0, 2.1, 3.3, 0.24]], coat, 6), Surface.metal),
    plate([[0, 1.72, 3.6], [0.24, 1.3, 3.5], [0.12, 0.6, 3.3], [0, 0.35, 3.24], [-0.12, 0.6, 3.3], [-0.24, 1.3, 3.5]], 0.1, CREAM),
    loft([{ z: z - 0.42, y, w: 0.38, h: 0.32 }, { z: z - 0.08, y: y + 0.03, w: 0.5, h: 0.38 }, { z: z + 0.28, y: y - 0.05, w: 0.36, h: 0.27 }, { z: z + 0.7, y: y - 0.15, w: 0.17, h: 0.14 }, { z: z + 0.86, y: y - 0.15, w: 0.1, h: 0.09 }], (p, n) => (p.y < y - 0.12 && n.y < 0.3 ? CREAM : coat)),
    block(0.17, 0.14, 0.14, INK, 0, y - 0.1, z + 0.88));
  for (const s of [-1, 1]) {
    add(Role.fixed,
      limb([[s * 0.32, y + 0.26, z - 0.18, 0.2, 0.5], [s * 0.38, y + 0.62, z - 0.22, 0.13, 0.5], [s * 0.4, y + 0.92, z - 0.24, 0.015, 0.5]], coat, 5),
      plate([[s * 0.25, y + 0.34, z - 0.06], [s * 0.44, y + 0.34, z - 0.06], [s * 0.4, y + 0.72, z - 0.13]], 0.04, dark),
      // Cheeks swept back, eyes half closed: it has a plan.
      plate([[s * 0.4, y + 0.12, z - 0.02], [s * 0.78, y - 0.02, z - 0.34], [s * 0.62, y - 0.18, z - 0.24], [s * 0.66, y - 0.34, z - 0.2], [s * 0.34, y - 0.26, z + 0.1]], 0.1, CREAM),
      block(0.1, 0.2, 0.2, 0xffffff, s * 0.43, y + 0.14, z + 0.14), block(0.07, 0.17, 0.12, INK, s * 0.47, y + 0.12, z + 0.18), block(0.12, 0.06, 0.26, dark, s * 0.44, y + 0.26, z + 0.13));
  }
  add(Role.trim, limb([[0, 1.72, 3.27, 0.34], [0, 1.86, 3.29, 0.34]], 0xffffff, 6));
  stern(Role.fixed,
    limb([[0, -0.1, -2.72, 0.14], [0, 0.6, -3.02, 0.2], [0, 1.1, -3.3, 0.3], [0, 1.65, -3.52, 0.36], [0, 2.1, -3.5, 0.3]], coat, 6),
    limb([[0, 2.08, -3.5, 0.3], [0, 2.4, -3.38, 0.2], [0, 2.7, -3.16, 0.02]], CREAM, 6));
}
