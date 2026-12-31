import { faceParts } from '../player/character/face';
import { block as slabOf, box, mirrored, shade, type BoneName, type Part, type QuadPart } from '../player/character/parts';
import { ball, beads, block, cloth, limb, lock, loft, part, plate, star, type P3 } from './shapes';

/** One kid of the rough picture: every part on the game's own rig. */
export interface Kid {
  readonly name: string;
  readonly parts: Part[];
}

const F = 0.4;
const INK = 0x2b2f3a;
const GOLD = 0xf6c445;
const CREAM = 0xf6ead3;
type S = 1 | -1;
const arm = (s: S): BoneName => (s > 0 ? 'arm-left' : 'arm-right');
const leg = (s: S): BoneName => (s > 0 ? 'leg-left' : 'leg-right');

/** Head, hands and arms in the skin tone. */
const body = (skin: number): Part[] => [slabOf('head', -0.4, 0.4, 1.9, 2.7, -0.4, 0.4, skin, 0.08), ...mirrored((s) => [slabOf(arm(s), s > 0 ? 0.4 : -0.8, s > 0 ? 0.8 : -0.4, 0.8, 1.9, -0.3, 0.1, skin, 0.06)])];
const torso = (c: number, g = 0, y0 = 1, y1 = 1.9): Part => slabOf('torso', -0.4 - g, 0.4 + g, y0, y1, -0.3 - g, 0.3 + g, c, 0.07 + g);
const sleeves = (c: number, y0: number, y1 = 1.9, g = 0.012, only: 0 | S = 0): Part[] =>
  mirrored((s) => (only && only !== s ? [] : [slabOf(arm(s), (s > 0 ? 0.4 : -0.8) - g, (s > 0 ? 0.8 : -0.4) + g, y0, y1 + g, -0.3 - g, 0.1 + g, c, 0.06 + g)]));
const legs = (c: number, y0: number, y1 = 1, g = 0, only: 0 | S = 0): Part[] =>
  mirrored((s) => (only && only !== s ? [] : [slabOf(leg(s), (s > 0 ? 0 : -0.4) - g, (s > 0 ? 0.4 : 0) + g, y0, y1, -0.2 - g, 0.2 + g, c, 0.05 + g)]));
const shoes = (c: number, sole: number, top = 0.2, only: 0 | S = 0): Part[] =>
  mirrored((s) => (only && only !== s ? [] : [
    slabOf(leg(s), (s > 0 ? 0 : -0.4) - 0.02, (s > 0 ? 0.4 : 0) + 0.02, 0, 0.06, -0.22, 0.28, sole, 0.06),
    slabOf(leg(s), (s > 0 ? 0 : -0.4) - 0.015, (s > 0 ? 0.4 : 0) + 0.015, 0.06, 0.17, -0.215, 0.27, c, 0.06),
    ...(top > 0.17 ? [slabOf(leg(s), (s > 0 ? 0 : -0.4) - 0.015, (s > 0 ? 0.4 : 0) + 0.015, 0.17, top, -0.215, 0.215, c, 0.06)] : []),
  ]));
const quad = (tile: string, x: number, y: number, w: number, h: number, colour = 0xffffff, z = F + 0.006, mirror = false, bone: BoneName = 'head'): QuadPart => ({ kind: 'quad', bone, centre: [x, y, z], width: w, height: h, tile, colour, mirror });

/** Eyes (each its own colour), brows, cheeks and mouth. */
function face(skin: number, eyes: string, iris: number, brows: string, brow: number, mouth: string, other = iris): Part[] {
  return faceParts(eyes, iris, brows, brow, mouth, skin).map((p) => (p.kind === 'quad' && p.tile === `eye-${eyes}` && p.centre[0] < 0 ? { ...p, colour: other } : p));
}

/** The hair's shell: crown, back and sides. */
function cap(c: number, o: { t?: number; low?: number; side?: number; front?: number; c2?: number } = {}): Part[] {
  const { t = 0.06, low = 2.0, side = 2.2, front = 0.1, c2 = c } = o;
  return [
    slabOf('head', -0.4 - t, 0.4 + t, 2.46, 2.7 + t, -0.4 - t, 0.4 + t, c, 0.1),
    box('head', -0.4 - t, 0.4 + t, low, 2.52, -0.4 - t, -0.39, c2),
    ...mirrored((s) => [box('head', s > 0 ? 0.39 : -0.4 - t, s > 0 ? 0.4 + t : -0.39, side, 2.5, -0.4 - t, front, c2)]),
  ];
}
/** Chunky fringe locks across the forehead: [x, tip y, width, tip x shift]. */
const fringe = (c: number, list: readonly (readonly [number, number, number, number?])[], z = 0.44): Part =>
  part('head', ...list.map(([x, tip, w, to = 0], i) => {
    const h = 2.6 - tip;
    return block(w, h, 0.09, i % 2 ? shade(c, 0.93) : c, 0, 0, 0, 0.45).rotateZ(Math.atan2(to, h)).translate(x + to / 2, tip + h / 2, z);
  }));

/** Rough weather is her favourite: copper braid over the shoulder, freckles, a yellow storm coat, a lantern. */
function sailor(): Kid {
  const [skin, hair, coat] = [0xffe0cc, 0xd2541f, 0xf5c228];
  const dark = shade(coat, 0.84);
  return { name: 'sailor', parts: [
    ...body(skin), ...face(skin, 'round', 0x3f9b4a, 'soft', hair, 'gap'),
    quad('freckles', 0, 2.14, 0.66, 0.2, 0xc9784e),
    ...cap(hair, { side: 2.05, low: 1.95 }),
    fringe(hair, [[0.3, 2.36, 0.26, 0.06], [0.08, 2.4, 0.26, 0.05], [-0.14, 2.34, 0.28, -0.06], [-0.35, 2.22, 0.24, -0.06]]),
    part('head', ...beads([[-0.44, 2.02, 0.1], [-0.47, 1.88, 0.24], [-0.46, 1.74, 0.36], [-0.44, 1.6, 0.42], [-0.42, 1.46, 0.44], [-0.4, 1.33, 0.44]], 0.21, hair, shade(hair, 0.82)),
      block(0.13, 0.08, 0.13, 0x2fa39a, -0.39, 1.22, 0.44), lock([-0.39, 1.2, 0.44], [-0.37, 1.02, 0.44], 0.1, hair)),
    // Storm coat: hood on the back, a flared skirt, toggles, a striped jersey at the neck.
    torso(coat, 0.05), part('torso', block(0.86, 0.34, 0.3, dark, 0, 1.86, -0.42, 0.7), block(0.3, 0.16, 0.05, CREAM, 0, 1.85, 0.345), block(0.3, 0.05, 0.06, 0x2e3f7f, 0, 1.85, 0.345), block(0.08, 0.9, 0.03, dark, 0, 1.4, 0.36),
      ...[1.68, 1.46, 1.24].map((y) => block(0.2, 0.055, 0.05, 0x8a5636, 0, y, 0.385))),
    part('root', block(1.12, 0.52, 0.94, coat, 0, 0.8, 0, 1).translate(0, 0, 0), block(1.16, 0.09, 0.98, dark, 0, 0.58, 0), block(0.08, 0.5, 0.03, dark, 0, 0.8, 0.475),
      ...[-1, 1].map((s) => block(0.28, 0.07, 0.05, dark, s * 0.32, 0.92, 0.48))),
    ...sleeves(coat, 0.98, 1.9, 0.03), ...sleeves(dark, 0.98, 1.07, 0.045),
    ...legs(0x2e3f7f, 0.2), ...shoes(0x2f7fe0, CREAM, 0.46), ...legs(CREAM, 0.42, 0.48, 0.02),
    ...lantern(-1),
  ] };
}

function lantern(s: S): Part[] {
  const [x, y, z] = [s * 0.6, 0.42, 0.06];
  return [part(arm(s), limb([[x, 0.82, z, 0.02], [x, 0.66, z, 0.02]], INK, 4), block(0.3, 0.05, 0.3, INK, x, y + 0.2, z, 1.2), block(0.22, 0.32, 0.22, 0xffd65a, x, y + 0.02, z), block(0.3, 0.06, 0.3, INK, x, y - 0.16, z),
    ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => block(0.035, 0.34, 0.035, INK, x + a! * 0.12, y + 0.02, z + b! * 0.12)))];
}

/** The night watch: a high top with gold tips, gold stars on the cheek, a cape that is the night sky. */
function stargazer(): Kid {
  const [skin, hair, night] = [0x5c3520, 0x2a2024, 0x34307a];
  const lining = 0x6f4fd0;
  const folds = (y: number, half: number, z: number): P3[] => Array.from({ length: 9 }, (_, i) => [(-1 + i / 4) * half, y + (i % 2 ? 0.03 : 0), z + (i % 2 ? 0.07 : 0) + 0.3 * Math.abs(-1 + i / 4) ** 2] as const);
  return { name: 'stargazer', parts: [
    ...body(skin), ...face(skin, 'wide', 0xe8a83a, 'bold', 0x1c1214, 'smirk'),
    quad('paint-star', 0.29, 2.09, 0.17, 0.17, GOLD, F + 0.008), quad('paint-star', 0.13, 2.02, 0, 0, GOLD),
    ...cap(shade(hair, 1.5), { t: 0.025, low: 2.1, side: 2.22, front: 0.14 }),
    part('head', block(0.92, 0.42, 0.88, hair, 0, 2.82, 0, 0.92), ...Array.from({ length: 16 }, (_, i) => {
      const [x, z, up] = [-0.36 + (i % 4) * 0.24, -0.34 + Math.floor(i / 4) * 0.225, [0.1, 0.22, 0.15, 0.27, 0.2, 0.12][(i * 7) % 6]!];
      return [block(0.21, 0.2 + up, 0.2, hair, x * 1.06, 3.02 + up / 2, z * 1.06), block(0.22, 0.13, 0.21, i % 3 ? GOLD : shade(GOLD, 0.86), x * 1.08, 3.15 + up, z * 1.08, 1.05)];
    }).flat()),
    torso(0x1f7a78), part('torso', block(0.82, 0.13, 0.62, GOLD, 0, 1.16, 0), block(0.2, 0.17, 0.05, CREAM, 0, 1.16, 0.33)),
    part('root', block(0.86, 0.3, 0.7, 0x1f7a78, 0, 0.88, 0, 1.08)),
    ...sleeves(0x1f7a78, 1.0), ...sleeves(GOLD, 1.0, 1.08, 0.03),
    // The cape: a mantle over the shoulders with its gold rim, then folds down to the calves, stars all over.
    part('torso', block(1.78, 0.2, 0.62, night, 0, 1.83, -0.08, 1.05), block(1.86, 0.05, 0.7, GOLD, 0, 1.72, -0.08), block(0.9, 0.22, 0.24, lining, 0, 1.98, -0.34, 1.0),
      star([0, 1.72, 0.36], 0.15, GOLD), star([0.6, 1.83, 0.26], 0.07, CREAM), star([-0.42, 1.86, 0.26], 0.05, CREAM), star([-0.72, 1.8, 0.26], 0.06, GOLD),
      cloth([folds(1.8, 0.86, -0.42), folds(1.1, 1.04, -0.5), folds(0.34, 1.26, -0.62)], (_, i) => (i % 2 ? shade(night, 0.86) : night), lining),
      cloth([folds(0.42, 1.25, -0.6), folds(0.3, 1.27, -0.62)], GOLD),
      ...([[-0.7, 0.8, 0.13], [-0.2, 1.3, 0.1], [0.35, 0.75, 0.15], [0.75, 1.25, 0.09], [0.1, 0.55, 0.08]] as const).map(([x, y, r]) => star([x, y, -0.72], r, GOLD))),
    ...legs(INK, 0.17), ...shoes(0x8a5636, GOLD, 0.5),
  ] };
}

/** Two halves of everything: split bob, an eye of each colour, odd shoes; the drawing on the shirt is the child's own. */
function artist(): Kid {
  const [skin, a, b] = [0xe0a77a, 0xff5fa8, 0x2b2430];
  const side = (s: S, c: number): Part[] => [
    slabOf('head', s > 0 ? 0 : -0.48, s > 0 ? 0.48 : 0, 2.46, 2.78, -0.48, 0.47, c, 0.1),
    part('head', block(0.14, 0.72, 0.62, c, s * 0.45, 2.2, -0.15, 1), block(0.5, 0.72, 0.12, c, s * 0.25, 2.2, -0.44), block(0.18, 0.16, 0.2, c, s * 0.42, 1.9, 0.02, 0.7),
      block(0.43, 0.2, 0.07, c, s * 0.22, 2.45, 0.46)),
  ];
  const lime = 0x9be22d;
  return { name: 'artist', parts: [
    ...body(skin), ...face(skin, 'sparkle', 0x3b82d6, 'arched', b, 'tongue', 0x3fb950),
    ...side(1, a), ...side(-1, b),
    // Headphones.
    part('head', limb([[-0.56, 2.3, 0, 0.06], [-0.54, 2.72, 0, 0.06], [-0.3, 2.92, 0, 0.06], [0, 2.96, 0, 0.06], [0.3, 2.92, 0, 0.06], [0.54, 2.72, 0, 0.06], [0.56, 2.3, 0, 0.06]], INK, 4),
      ...[-1, 1].flatMap((s) => [limb([[s * 0.5, 2.24, 0.02, 0.2], [s * 0.64, 2.24, 0.02, 0.2]], lime, 8), limb([[s * 0.62, 2.24, 0.02, 0.11], [s * 0.67, 2.24, 0.02, 0.11]], INK, 6)])),
    // A big white tee over a striped one, the drawing across the chest.
    torso(0xfdf8ee, 0.05, 0.94), quad('art-cat', 0, 1.42, 0.74, 0.6, 0xffffff, 0.358, false, 'torso'), box('torso', -0.17, 0.17, 1.84, 1.91, 0.34, 0.37, lime),
    ...sleeves(0xfdf8ee, 1.42, 1.9, 0.05), ...[0, 1, 2, 3].flatMap((i) => sleeves(i % 2 ? CREAM : INK, 0.98 + i * 0.11, 1.09 + i * 0.11)),
    ...legs(0x3d56a8, 0.52), ...legs(0x5570c8, 0.5, 0.58, 0.02), part('leg-left', block(0.2, 0.2, 0.03, 0xff9a3c, 0.2, 0.75, 0.21)),
    ...legs(skin, 0.4, 0.5), ...[0, 1].flatMap((i) => legs(i % 2 ? a : 0xfdf8ee, 0.24 + i * 0.09, 0.33 + i * 0.09, 0.008)),
    ...shoes(a, 0xfdf8ee, 0.26, 1), ...shoes(lime, 0xfdf8ee, 0.26, -1),
  ] };
}

/** Always packed: a mop of curls, a bandana, a trek pack with a bedroll and the child's own flag flying from it. */
function explorer(): Kid {
  const [skin, hair, vest, pack] = [0xb07447, 0x3a2418, 0x6d8f3c, 0xf0803a];
  const curls: ReturnType<typeof ball>[] = [];
  for (const [x, y, z, r] of [[-0.36, 2.72, 0.28, 0.2], [-0.1, 2.8, 0.34, 0.22], [0.2, 2.78, 0.33, 0.21], [0.42, 2.66, 0.24, 0.18], [-0.48, 2.62, 0, 0.2], [0.5, 2.6, -0.04, 0.2], [-0.25, 2.92, 0, 0.24], [0.15, 2.95, -0.02, 0.26], [0.36, 2.84, -0.14, 0.2], [-0.46, 2.4, -0.2, 0.18], [0.48, 2.38, -0.22, 0.18], [0, 2.8, -0.34, 0.26], [-0.3, 2.4, -0.4, 0.22], [0.3, 2.4, -0.4, 0.22], [0, 2.2, -0.42, 0.22]] as const) curls.push(ball(x, y, z, r, curls.length % 3 ? hair : shade(hair, 1.25)));
  return { name: 'explorer', parts: [
    ...body(skin), ...face(skin, 'round', 0x6b3e1e, 'bold', hair, 'grin'),
    ...cap(hair, { t: 0.03, low: 2.1, side: 2.3, front: 0 }), part('head', ...curls),
    slabOf('head', -0.45, 0.45, 2.44, 2.56, -0.45, 0.45, 0xe5484d, 0.09), part('head', lock([0.45, 2.5, 0.1], [0.72, 2.28, 0.04], 0.09, 0xe5484d), lock([0.45, 2.5, 0.08], [0.66, 2.1, 0], 0.08, shade(0xe5484d, 0.85))),
    torso(CREAM), part('torso',
      // Vest, pockets, straps.
      block(0.3, 0.88, 0.68, vest, 0.29, 1.45, 0, 1), block(0.3, 0.88, 0.68, vest, -0.29, 1.45, 0, 1), block(0.86, 0.88, 0.05, vest, 0, 1.45, -0.33),
      ...[-1, 1].flatMap((s) => [block(0.22, 0.2, 0.06, shade(vest, 0.85), s * 0.28, 1.18, 0.35), block(0.24, 0.05, 0.08, shade(vest, 1.2), s * 0.28, 1.28, 0.35), block(0.1, 0.92, 0.06, shade(pack, 0.8), s * 0.33, 1.5, 0.37)]),
      // A compass on a cord.
      limb([[0, 1.36, 0.32, 0.15], [0, 1.36, 0.39, 0.15]], GOLD, 8), limb([[0, 1.36, 0.38, 0.105], [0, 1.36, 0.4, 0.105]], CREAM, 8), plate([[-0.03, 1.36, 0.41], [0.03, 1.36, 0.41], [0.04, 1.45, 0.41]], 0.01, 0xe5484d), ...[-1, 1].map((s) => limb([[s * 0.03, 1.5, 0.35, 0.018], [s * 0.13, 1.9, 0.31, 0.018]], INK, 3)),
      // The pack rises over the shoulders: body, lid, bedroll, side pot, flag.
      block(0.96, 1.02, 0.46, pack, 0, 1.5, -0.58, 0.92), block(1.0, 0.2, 0.5, shade(pack, 0.82), 0, 2.02, -0.58, 1), block(0.5, 0.4, 0.1, shade(pack, 0.9), 0, 1.35, -0.84),
      limb([[-0.72, 2.24, -0.58, 0.19], [0.72, 2.24, -0.58, 0.19]], 0x2fa39a, 8), ...[-0.35, 0.35].map((x) => limb([[x - 0.04, 2.24, -0.58, 0.205], [x + 0.04, 2.24, -0.58, 0.205]], CREAM, 8)),
      limb([[0.6, 1.4, -0.6, 0.17], [0.6, 1.62, -0.6, 0.17]], 0x8e86a3, 7), limb([[0.5, 1.2, -0.62, 0.03], [0.54, 3.9, -0.66, 0.03]], 0x8a5636, 5), ball(0.54, 3.92, -0.66, 0.06, GOLD, 0),
      cloth([0, 1, 2].map((r) => [0, 1, 2, 3].map((c): P3 => [0.56 + c * 0.3, 3.82 - r * 0.32 + (c % 2 ? 0.04 : 0), -0.66 + (c % 2 ? 0.06 : -0.03)])), (r, c) => (r === 0 ? 0x5ed8d2 : c === 1 ? GOLD : 0x1e88e5)),
      star([1.0, 3.52, -0.56], 0.19, GOLD)),
    ...sleeves(CREAM, 1.38), ...sleeves(shade(CREAM, 0.85), 1.38, 1.46, 0.03),
    part('arm-left', ...beads([[0.6, 1.02, 0.12]], 0.09, GOLD, GOLD), block(0.44, 0.07, 0.44, 0x2fa39a, 0.6, 1.02, -0.1)),
    ...legs(0xb08a5a, 0.55), ...legs(shade(0xb08a5a, 0.82), 0.55, 0.62, 0.02), part('leg-right', block(0.06, 0.24, 0.3, shade(0xb08a5a, 0.82), -0.42, 0.78, 0)),
    ...legs(skin, 0.4, 0.55), ...legs(0xe5484d, 0.34, 0.44, 0.015), ...shoes(0x8a5636, INK, 0.36),
  ] };
}

/** A headscarf with a gold hem, round glasses, a long tunic with a wave border, a satchel full of books. */
function reader(): Kid {
  const [skin, scarf, tunic] = [0xc98b5e, 0x18958c, 0xf0705a];
  const deep = shade(scarf, 0.8);
  return { name: 'reader', parts: [
    ...body(skin), ...face(skin, 'lash', 0x6b3e1e, 'soft', 0x35292a, 'smile'),
    { kind: 'quad', bone: 'head', centre: [0, 2.24, F + 0.035], width: 0.86, height: 0.32, tile: 'glasses-round', colour: GOLD },
    // The scarf: crown, sides and back in one shell round the face, a hem of gold, the end thrown over a shoulder.
    slabOf('head', -0.48, 0.48, 2.45, 2.82, -0.52, 0.48, scarf, 0.14),
    part('head', block(0.94, 0.95, 0.4, scarf, 0, 2.1, -0.32, 1.0), ...[-1, 1].map((s) => block(0.13, 0.84, 0.72, scarf, s * 0.43, 2.12, 0.1, 1)), block(0.8, 0.5, 0.26, deep, 0, 2.42, -0.6, 0.8),
      block(0.74, 0.06, 0.05, GOLD, 0, 2.47, 0.48), ...[-1, 1].map((s) => block(0.05, 0.56, 0.05, GOLD, s * 0.375, 2.2, 0.455))),
    part('torso', loft([{ z: -0.4, y: 1.86, w: 0.5, h: 0.14 }, { z: 0.1, y: 1.86, w: 0.53, h: 0.17 }, { z: 0.44, y: 1.83, w: 0.42, h: 0.13 }], scarf),
      cloth([[[-0.42, 1.94, 0.4], [-0.24, 1.94, 0.52], [-0.06, 1.92, 0.44]], [[-0.44, 1.5, 0.4], [-0.27, 1.5, 0.5], [-0.1, 1.5, 0.42]], [[-0.45, 1.16, 0.4], [-0.29, 1.12, 0.48], [-0.13, 1.16, 0.4]]], (_, c) => (c ? deep : scarf)),
      cloth([[[-0.45, 1.24, 0.41], [-0.29, 1.2, 0.495], [-0.13, 1.24, 0.41]], [[-0.45, 1.15, 0.41], [-0.29, 1.11, 0.49], [-0.13, 1.15, 0.41]]], GOLD)),
    torso(tunic, 0.02), part('root', block(1.0, 0.62, 0.8, tunic, 0, 0.76, 0, 1.0), block(1.03, 0.14, 0.83, CREAM, 0, 0.54, 0),
      ...[-0.36, -0.12, 0.12, 0.36].map((x) => plate([[x - 0.11, 0.49, 0.425], [x + 0.11, 0.49, 0.425], [x, 0.6, 0.425]], 0.01, scarf))),
    ...sleeves(tunic, 0.98, 1.9, 0.02), ...sleeves(CREAM, 0.98, 1.1, 0.035), ...sleeves(scarf, 1.02, 1.06, 0.042),
    // Satchel on a long strap, two books looking out.
    part('torso', limb([[-0.42, 1.92, 0.2, 0.05, 0.6], [0.1, 1.5, 0.36, 0.05, 0.6], [0.5, 1.06, 0.3, 0.05, 0.6]], 0x8a5636, 4)),
    part('root', block(0.24, 0.4, 0.56, 0xb97a4a, 0.62, 0.86, 0.12, 0.95), block(0.28, 0.2, 0.58, 0x8a5636, 0.62, 0.98, 0.12), block(0.06, 0.08, 0.1, GOLD, 0.77, 0.86, 0.12), block(0.06, 0.3, 0.36, 0x2f7fe0, 0.57, 1.14, 0.1), block(0.06, 0.24, 0.32, 0xe5484d, 0.66, 1.12, 0.14)),
    ...legs(0x2e3f7f, 0.17), ...shoes(GOLD, CREAM),
  ] };
}

/** Fast: long braids tied high with beads, team paint, a running blade, a bright hearing aid, number 7. */
function runner(): Kid {
  const [skin, hair, red, sky] = [0x76462a, 0x2a1d1c, 0xe5383b, 0x35b6ff];
  const ropes: ReturnType<typeof limb>[] = [];
  const bead = [0xf6c445, sky, 0xffffff, red];
  [[0.18, 0.5, 1.5, 0.12], [0.3, 0.68, 1.62, 0.2], [0.42, 0.84, 1.8, 0.05], [0.24, 0.6, 1.42, -0.1], [0.4, 0.8, 1.66, -0.2], [0.5, 0.94, 2.0, -0.08]].forEach(([x0, x1, y, z], i) => {
    ropes.push(limb([[0.12, 2.96, -0.1, 0.075], [x0!, 3.06 - i * 0.02, z! - 0.05, 0.075], [x1!, 2.72 - (5 - i) * 0.01, z!, 0.07], [x1! + 0.03, (2.6 + y!) / 2, z! + 0.03, 0.065], [x1! - 0.02, y!, z! + 0.04, 0.05]], i % 2 ? hair : shade(hair, 1.5), 5));
    ropes.push(block(0.15, 0.1, 0.15, bead[i % 4]!, x1! - 0.02, y! + 0.02, z! + 0.04), block(0.13, 0.07, 0.13, bead[(i + 1) % 4]!, x1! - 0.01, y! + 0.15, z! + 0.04));
  });
  const blade = limb([[-0.2, 0.62, -0.02, 0.1, 0.5], [-0.2, 0.42, -0.12, 0.1, 0.4], [-0.2, 0.2, -0.16, 0.1, 0.35], [-0.2, 0.05, 0.02, 0.11, 0.35], [-0.2, 0.035, 0.26, 0.1, 0.3]], INK, 4);
  return { name: 'runner', parts: [
    ...body(skin), ...face(skin, 'tall', 0x9a7b3a, 'straight', hair, 'warm'),
    quad('paint-bars', -0.27, 2.11, 0.17, 0.15, 0xffffff, F + 0.008), quad('paint-bars', 0.27, 2.11, 0.17, 0.15, 0xffffff, F + 0.008),
    ...cap(hair, { t: 0.03, low: 2.05, side: 2.25, front: 0.14 }), part('head', ...[-0.28, -0.14, 0, 0.14, 0.28].map((x) => block(0.025, 0.03, 0.78, shade(skin, 1.1), x, 2.735, 0)), block(0.4, 0.11, 0.4, red, 0.1, 2.79, -0.1, 0.8), ball(0.12, 2.93, -0.1, 0.19, hair, 1), ...ropes),
    slabOf('head', -0.44, 0.44, 2.44, 2.55, -0.44, 0.44, 0xffffff, 0.09), slabOf('head', -0.446, 0.446, 2.475, 2.515, -0.446, 0.446, red, 0.09),
    part('head', limb([[-0.43, 2.36, 0.02, 0.035], [-0.47, 2.34, -0.1, 0.05], [-0.45, 2.16, -0.1, 0.045]], sky, 5), block(0.05, 0.1, 0.1, sky, -0.43, 2.2, 0.04)),
    torso(red, 0.03, 0.94), quad('number-7', 0, 1.42, 0.36, 0.46, 0xffffff, 0.336, false, 'torso'), part('torso', ...[-1, 1].map((s) => block(0.09, 0.96, 0.68, 0xffffff, s * 0.41, 1.42, 0)), block(0.34, 0.06, 0.04, 0xffffff, 0, 1.87, 0.33)),
    ...sleeves(red, 1.5, 1.9, 0.03), ...sleeves(0xffffff, 1.5, 1.57, 0.045), part('arm-right', block(0.44, 0.14, 0.44, 0xffffff, -0.6, 1.0, -0.1)),
    ...legs(0xffffff, 0.62, 1, 0.03), ...legs(red, 0.62, 0.69, 0.045), part('leg-left', block(0.03, 0.36, 0.2, red, 0.435, 0.82, 0)),
    ...legs(skin, 0.4, 0.62, 0, 1), ...legs(red, 0.2, 0.42, 0.012, 1), ...legs(0xffffff, 0.34, 0.38, 0.02, 1), ...shoes(sky, 0xffffff, 0.2, 1),
    ...legs(sky, 0.5, 0.64, -0.03, -1), part('leg-right', blade, block(0.22, 0.05, 0.34, sky, -0.2, 0.012, 0.12)),
  ] };
}

/** Half dragon: the hood is awake, with horns, teeth and a tail that has its own plates. */
function dragon(): Kid {
  const [skin, green, belly] = [0xf2bf94, 0x43b649, 0xf7e7a6];
  const dark = shade(green, 0.74);
  const horn = 0xfff3d6;
  return { name: 'dragon', parts: [
    ...body(skin), ...face(skin, 'cat', 0x9bcb4e, 'arched', 0xc79a3a, 'open'),
    quad('freckles', 0, 2.13, 0.6, 0.17, 0xc98a55),
    fringe(0xf2cc5c, [[-0.24, 2.4, 0.24, 0.06], [0, 2.36, 0.24, 0.08], [0.24, 2.42, 0.24, 0.04]], 0.43),
    // The hood: a dragon's head with the face looking out under its jaw.
    slabOf('head', -0.52, 0.52, 2.56, 3.0, -0.54, 0.44, green, 0.14),
    part('head', block(1.02, 1.0, 0.44, green, 0, 2.14, -0.34, 0.96), ...[-1, 1].map((s) => block(0.13, 0.86, 0.72, green, s * 0.455, 2.16, 0.06)),
      loft([{ z: 0.3, y: 2.78, w: 0.42, h: 0.18 }, { z: 0.6, y: 2.72, w: 0.31, h: 0.14 }, { z: 0.84, y: 2.72, w: 0.26, h: 0.13 }, { z: 0.92, y: 2.72, w: 0.2, h: 0.08 }], green),
      plate([[0, 2.8, 0.88], [0, 3.02, 0.74], [0, 2.84, 0.62]], 0.09, 0xf0803a),
      ...[-1, 1].flatMap((s) => [block(0.09, 0.08, 0.08, dark, s * 0.13, 2.81, 0.87), block(0.3, 0.3, 0.26, green, s * 0.33, 3.08, 0.36, 1.1), plate([[s * 0.2, 2.98, 0.51], [s * 0.46, 2.98, 0.51], [s * 0.47, 3.24, 0.5], [s * 0.2, 3.12, 0.5]], 0.05, 0xffe14d), block(0.06, 0.2, 0.04, INK, s * 0.32, 3.09, 0.53),
        limb([[s * 0.14, 3.13, 0.48, 0.06], [s * 0.52, 3.3, 0.42, 0.06]], dark, 4),
        limb([[s * 0.3, 2.94, -0.1, 0.16], [s * 0.56, 3.26, -0.26, 0.13], [s * 0.66, 3.6, -0.22, 0.08], [s * 0.58, 3.86, -0.1, 0.015]], horn, 5), plate([[s * 0.52, 2.7, -0.2], [s * 0.86, 2.92, -0.36], [s * 0.8, 2.62, -0.36], [s * 0.52, 2.46, -0.26]], 0.05, belly)]),
      ...[-0.24, -0.12, 0.12, 0.24].map((x) => block(0.08, 0.13, 0.07, 0xffffff, x, 2.56, 0.82 - Math.abs(x) * 0.5, 0.2)),
      ...[[3.04, 0.06], [2.98, -0.28], [2.7, -0.56], [2.36, -0.6]].map(([y, z]) => plate([[0, y! - 0.08, z! + 0.14], [0, y! + 0.24, z! - 0.1], [0, y! - 0.08, z! - 0.16]], 0.09, 0xf0803a))),
    torso(green, 0.05), part('torso', ...[1.72, 1.52, 1.32, 1.12].map((y, i) => block(0.5 - (i % 2) * 0.04, 0.17, 0.06, i % 2 ? shade(belly, 0.93) : belly, 0, y, 0.36, 0.92))),
    ...sleeves(green, 0.94, 1.9, 0.04), ...sleeves(dark, 0.94, 1.02, 0.05), part('arm-left', ...[0.48, 0.6, 0.72].map((x) => block(0.07, 0.12, 0.1, horn, x, 0.88, 0.13, 0.4))), part('arm-right', ...[0.48, 0.6, 0.72].map((x) => block(0.07, 0.12, 0.1, horn, -x, 0.88, 0.13, 0.4))),
    part('root', block(0.94, 0.28, 0.72, green, 0, 0.92, 0, 0.96),
      limb([[0, 0.95, -0.3, 0.28], [0.12, 0.62, -0.72, 0.24], [0.5, 0.36, -0.92, 0.19], [0.95, 0.34, -0.7, 0.14], [1.2, 0.56, -0.4, 0.09], [1.28, 0.8, -0.28, 0.03]], green, 6),
      ...([[0.16, 0.86, -0.8], [0.52, 0.58, -0.96], [0.94, 0.5, -0.72]] as const).map(([x, y, z]) => plate([[x - 0.12, y - 0.06, z], [x + 0.02, y + 0.2, z - 0.05], [x + 0.13, y - 0.08, z + 0.04]], 0.07, 0xf0803a)),
      star([1.3, 0.92, -0.26], 0.2, 0xf0803a, [1, 0, 0], [0, 1, 0], 4, 0.5)),
    ...legs(green, 0.14, 1, 0.02), ...shoes(green, dark, 0.2), ...mirrored((s) => [part(leg(s), ...[0.08, 0.2, 0.32].map((x) => block(0.08, 0.1, 0.12, horn, s * x, 0.07, 0.31, 0.6)))]),
  ] };
}

/** Wings of wood and sailcloth, as on the boat and in its colours; goggles, a fur collar, silver hair with the sea in its tips. */
function flyer(sail = 0xfff8ee, stripe = 0x1e88e5): Kid {
  const [skin, hair, tip, jacket] = [0xf9d0b0, 0xe9e4f2, 0x4f8dff, 0x8a4f2e];
  const long = (x: number, z: number, y: number, r: number): ReturnType<typeof limb>[] => [
    limb([[x, 2.5, z, r], [x * 1.1, 2.1, z + 0.02, r * 1.05], [x * 1.14, 1.82, z + 0.05, r]], hair, 4), limb([[x * 1.14, 1.82, z + 0.05, r], [x * 1.12, (1.82 + y) / 2, z + 0.07, r * 0.8], [x * 1.05, y, z + 0.06, 0.02]], tip, 4),
  ];
  const wing = (s: S): ReturnType<typeof limb>[] => {
    const root: P3 = [s * 0.2, 1.72, -0.42];
    const wrist: P3 = [s * 0.86, 3.1, -0.6];
    const tips: P3[] = [[s * 1.2, 4.35, -0.66], [s * 1.98, 3.85, -0.72], [s * 2.1, 3.0, -0.72], [s * 1.55, 2.0, -0.62], [s * 0.3, 1.3, -0.44]];
    const mix = (a: P3, b: P3, t: number, z = 0): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + z];
    const out: ReturnType<typeof limb>[] = [];
    for (let k = 0; k + 1 < tips.length; k++) {
      const [a, b] = [tips[k]!, tips[k + 1]!];
      const edge = mix(mix(a, b, 0.5), wrist, 0.2);
      const from = k === 3 ? root : wrist;
      const c = k % 2 ? stripe : sail;
      const m1 = mix(wrist, a, 0.55), m2 = mix(wrist, b, 0.55), mid = mix(m1, m2, 0.5, -0.08);
      out.push(cloth([[wrist, wrist, from], [m1, mid, m2], [a, edge, b]], c, shade(c, 0.9)));
      out.push(limb([[...wrist, 0.045], [...a, 0.025]], 0xb97a4a, 4));
      if (k < 3) out.push(ball(...a, 0.06, GOLD, 0));
    }
    out.push(limb([[...root, 0.07], [s * 0.62, 2.3, -0.52, 0.065], [...wrist, 0.075]], 0x8a5636, 5), ball(...wrist, 0.11, GOLD, 0));
    return out;
  };
  return { name: 'flyer', parts: [
    ...body(skin), ...face(skin, 'sleepy', 0x3b82d6, 'soft', 0xb9b2cc, 'smile'),
    ...cap(hair, { side: 2.0, low: 1.9, front: 0.14 }), fringe(hair, [[-0.3, 2.38, 0.24, -0.04], [-0.1, 2.42, 0.22, -0.04], [0.12, 2.34, 0.26, 0.06], [0.33, 2.14, 0.24, 0.1]]),
    part('head', ...long(0.42, 0.18, 1.36, 0.12), ...long(-0.42, 0.18, 1.3, 0.12), ...long(0.44, -0.12, 1.3, 0.14), ...long(-0.44, -0.12, 1.34, 0.14), block(0.7, 0.7, 0.14, hair, 0, 1.76, -0.48, 0.9), block(0.62, 0.24, 0.13, tip, 0, 1.3, -0.48, 0.5),
      // Goggles pushed up on the hair.
      block(0.98, 0.1, 0.98, 0x5d3a24, 0, 2.62, 0), ...[-1, 1].flatMap((s) => [limb([[s * 0.2, 2.63, 0.44, 0.17], [s * 0.2, 2.63, 0.57, 0.17]], GOLD, 8), limb([[s * 0.2, 2.63, 0.56, 0.12], [s * 0.2, 2.63, 0.585, 0.12]], 0x7fe3ff, 8)])),
    torso(jacket, 0.03), part('torso', block(0.3, 0.8, 0.03, CREAM, 0, 1.42, 0.34), block(0.05, 0.9, 0.04, GOLD, 0, 1.42, 0.355), block(0.92, 0.2, 0.76, CREAM, 0, 1.86, 0, 0.9), block(0.88, 0.1, 0.68, shade(jacket, 0.7), 0, 1.06, 0),
      ...[-1, 1].flatMap((s) => [limb([[s * 0.36, 1.86, 0.36, 0.05, 0.6], [s * 0.12, 1.36, 0.38, 0.05, 0.6]], INK, 4), block(0.16, 0.14, 0.05, shade(jacket, 0.8), s * 0.27, 1.22, 0.35)]), block(0.2, 0.2, 0.06, GOLD, 0, 1.36, 0.38), ...wing(1), ...wing(-1)),
    ...sleeves(jacket, 0.98, 1.9, 0.03), ...sleeves(CREAM, 0.94, 1.07, 0.05), part('arm-left', star([0.6, 1.66, 0.14], 0.12, GOLD)),
    ...legs(0x3d4a6b, 0.17), ...shoes(0x5d3a24, INK, 0.52), ...legs(CREAM, 0.46, 0.55, 0.035),
  ] };
}

/** Warm and loud: two big puffs of hair, a padded jacket, a star skirt over striped leggings, cat whiskers painted on. */
function dancer(): Kid {
  const [skin, hair, mint, lilac] = [0x4a2a1b, 0x33262d, 0x4fe0b5, 0xb98cff];
  return { name: 'dancer', parts: [
    ...body(skin), ...face(skin, 'sparkle', 0xc07a2a, 'arched', 0x1a0f0c, 'warm'),
    quad('whiskers', -0.27, 2.1, 0.22, 0.14, lilac, F + 0.008, true), quad('whiskers', 0.27, 2.1, 0.22, 0.14, lilac, F + 0.008),
    ...cap(hair, { t: 0.025, low: 2.05, side: 2.2, front: 0.14 }),
    part('head', ...[-1, 1].flatMap((s) => [ball(s * 0.55, 2.94, -0.08, 0.4, hair, 1), limb([[s * 0.34, 2.66, -0.06, 0.2], [s * 0.42, 2.76, -0.07, 0.2]], 0xff6fae, 7), star([s * 0.36, 2.66, 0.34], 0.13, 0xff6fae)])),
    ...[0, 1, 2, 3].flatMap((i): Part[] => [slabOf('torso', -0.5, 0.5, 1.0 + i * 0.225, 1.205 + i * 0.225, -0.4, 0.4, i % 2 ? shade(mint, 0.93) : mint, 0.13), torso(shade(mint, 0.7), 0.03, 1.19 + i * 0.225 - (i === 3 ? 0.02 : 0), 1.23 + i * 0.225 - (i === 3 ? 0.02 : 0))]),
    part('torso', block(0.06, 0.88, 0.04, 0xffffff, 0, 1.44, 0.41), block(0.9, 0.2, 0.74, 0xff6fae, 0, 1.9, 0, 0.95), block(0.24, 0.62, 0.1, 0xff6fae, 0.22, 1.6, 0.45, 0.9), block(0.24, 0.1, 0.11, 0xffffff, 0.22, 1.4, 0.452), star([-0.26, 1.6, 0.415], 0.12, GOLD)),
    ...[0, 1, 2, 3].flatMap((i) => sleeves(i % 2 ? shade(mint, 0.93) : mint, 1.0 + i * 0.23, 1.2 + i * 0.23, 0.05)), ...sleeves(shade(mint, 0.7), 1.0, 1.9, 0.02),
    part('root', block(1.1, 0.34, 0.96, lilac, 0, 0.85, 0, 1.28), block(1.42, 0.05, 1.24, 0xffffff, 0, 0.68, 0), ...[-0.42, 0, 0.42].map((x) => star([x, 0.85, 0.575], 0.09, GOLD, [1, 0, 0], [0, 0.95, -0.32]))),
    ...[0, 1, 2, 3, 4, 5].flatMap((i) => legs(i % 2 ? 0xffffff : 0xff6fae, 0.17 + i * 0.14, 0.31 + i * 0.14)), ...shoes(INK, lilac, 0.24),
  ] };
}

export const KIDS: Readonly<Record<string, () => Kid>> = { sailor, stargazer, artist, explorer, reader, runner, dragon, flyer: () => flyer(), dancer };
