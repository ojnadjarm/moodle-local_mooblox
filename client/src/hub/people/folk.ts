import { IcosahedronGeometry, OctahedronGeometry, Vector3, type BufferGeometry } from 'three';
import { LIT } from '../../world/clockwork';
import { facet, lathe, plaque, prism } from '../../world/landmarks/shapes';
import { join, plate, skin, tag } from '../../world/loft';
import { Surface } from '../../world/surfaces';
import { as, BRASS, limb } from '../../world/trades/bits';
import { cloth, CREAM, INK, mark, PURPLE, RED, slab, STEEL, YELLOW } from '../../world/trades/people';
import { figure, type Folk } from './figure';

/** The five who work in the Lobby. Like the shop masters each wears the trade on the head: a candle, a saucepan, a flowerpot, wind cups, a fishing float. */

const [WOOD, WOOD_LO, COPPER, COPPER_LO, TEAL, WATER, LEAF] = [0xb07f52, 0x7a4f35, 0xe08a55, 0xb9603a, 0x2fa39a, 0xc4ecfa, 0x4f9d57];
/** The top of the head. */
const CROWN = 0.72;
const flame = (k: number, x: number, y: number, z: number): BufferGeometry => facet(new OctahedronGeometry(k).scale(0.72, 1.5, 0.72), LIT, x, y, z);
const stick = (from: number, to: number, r: number, colour = WOOD, sides = 5): BufferGeometry => tag(limb([[0, from, 0, r], [0, to, 0, r]], colour, sides), Surface.wood);

/** What each tool is, in the order of the figure's `tools`. */
export const LAMPLIGHTER = { match: 0, fire: 1, rag: 2 } as const;
export const COOK = { ladle: 0, basket: 1, carrot: 2 } as const;
export const GARDENER = { can: 0, spray: 1, broom: 2, book: 3, bowl: 4, spoon: 5, leaves: 6 } as const;
export const KEEPER = { cups: 0, book: 1, pencil: 2, umbrella: 3, glass: 4, spyglass: 5 } as const;
export const FISHER = { needle: 0, net: 1, rod: 2, line: 3, float: 4 } as const;
/** From the grip to the match's head, the rod's tip and the broom's foot; where the can's rose is (y, z). */
export const REACHES = { match: 1.1, rod: 2.7, broom: -1.05, rose: [-0.02, 0.66] } as const;

/** Tall and thin in a long blue coat, a candle for a hat, and a match as long as a spear. */
function lamplighter(): Folk {
  const navy = 0x2c3f78;
  const f = figure({ skin: 0x8f5d3f, hair: 0x4a4f63, top: (p, n) => (n.z > 0.6 && Math.abs(p.x) < 0.07 && p.y > 0.3 ? CREAM : navy), sleeve: navy, trousers: 0x3d4158, boots: INK, chest: 0.33, belly: 0.33, tail: 0.5 });
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) f.torso.push(plaque(0.045, 0.05, 6, BRASS, s * 0.15, 0.1 + k * 0.24, 0.25));
  f.torso.push(cloth(slab(0.56, 0.13, 0.46, RED, 0, 0.82, 0)), cloth(slab(0.15, 0.42, 0.06, RED, 0.17, 0.44, 0.27)));
  f.head.push(lathe([[0.3, 0], [0.54, 0.05], [0.6, 0.17], [0.54, 0.15], [0.26, 0.1]], 10, BRASS, 0, CROWN - 0.02, 0, false));
  f.head.push(lathe([[0.25, 0.08], [0.24, 0.46], [0.2, 0.52], [0, 0.48]], 8, CREAM, 0, CROWN, 0, false), limb([[0.07, 1.18, 0.22, 0.05], [0.07, 0.92, 0.25, 0.065]], 0xffffff, 5), limb([[-0.2, 1.19, 0.08, 0.05], [-0.22, 1.02, 0.09, 0.06]], 0xffffff, 5));
  f.head.push(limb([[0, 1.18, 0, 0.025], [0, 1.3, 0, 0.02]], INK, 4), flame(0.13, 0, 1.43, 0));
  return { ...f, size: 1.02, tools: [[stick(-1.05, 1, 0.045, 0xe6c08f), facet(new IcosahedronGeometry(0.1, 1).scale(1, 1.3, 1), RED, 0, REACHES.match, 0)], [flame(0.15, 0, REACHES.match + 0.17, 0)], [cloth(slab(0.26, 0.2, 0.08, 0xf3e3a8, 0, -0.06, 0.08))]] };
}

/** As round as the kettle, a saucepan on the head, its handle out behind. */
function cook(): Folk {
  const f = figure({ skin: 0xf0c39a, hair: 0x7a3f2a, top: (p, n) => (n.z > 0.3 && Math.abs(p.x) < 0.34 && p.y < 0.62 ? CREAM : TEAL), sleeve: TEAL, trousers: 0x34506b, boots: 0x8a5636, chest: 0.42, belly: 0.5, tail: 0.3 });
  f.torso.push(cloth(slab(0.62, 0.14, 0.5, RED, 0, 0.8, 0)), cloth(plate([[-0.2, 0.84, 0.28], [0.2, 0.84, 0.28], [0, 0.55, 0.36]], 0.05, RED)), cloth(slab(0.36, 0.2, 0.06, 0xe9d8b8, 0, 0.06, 0.42)));
  for (const s of [-1, 1]) f.head.push(plaque(0.085, 0.015, 7, 0xe58f7a, s * 0.28, 0.24, 0.355));
  f.head.push(lathe([[0.47, 0], [0.49, 0.05], [0.44, 0.06], [0.42, 0.42], [0.36, 0.46], [0, 0.46]], 12, COPPER, 0, CROWN - 0.14, 0, false), prism(0.435, 0.445, 0.06, 12, COPPER_LO, 0, CROWN + 0.12, 0, true));
  f.head.push(limb([[0.2, CROWN + 0.14, -0.38, 0.06], [0.42, CROWN + 0.24, -0.98, 0.05]], INK, 5), plaque(0.07, 0.06, 7, COPPER_LO, 0, CROWN + 0.12, 0.43));
  const ladle = [stick(-0.5, 0.42, 0.035, STEEL, 4), lathe([[0.02, -0.2], [0.13, -0.15], [0.17, -0.02], [0.14, -0.02], [0.02, -0.14]], 8, STEEL, 0, -0.5, 0.1, false)];
  const carrot = (x: number, y: number, z: number): BufferGeometry[] => [limb([[x, y, z, 0.02], [x, y + 0.24, z, 0.075]], 0xf08a35, 5), limb([[x, y + 0.24, z, 0.03], [x + 0.05, y + 0.42, z, 0.06], [x + 0.03, y + 0.5, z, 0.01]], LEAF, 4)];
  const basket = [...as(Surface.wood, lathe([[0.2, 0], [0.31, 0.26], [0.27, 0.26], [0.22, 0.14], [0, 0.14]], 9, 0xd9a25f, 0, -0.5, 0, false)), ...as(Surface.wood, limb([[-0.28, -0.26, 0, 0.03], [-0.2, -0.04, 0, 0.03], [0, 0.03, 0, 0.03], [0.2, -0.04, 0, 0.03], [0.28, -0.26, 0, 0.03]], WOOD_LO, 4)), ...carrot(-0.1, -0.44, 0.04), ...carrot(0.06, -0.42, -0.07), ...carrot(0.1, -0.46, 0.1)];
  return { ...f, size: 0.96, tools: [ladle, basket, carrot(0, -0.3, 0)] };
}

/** A flower grows on the gardener's head, pot and all; a pair of green dungarees. */
function gardener(): Folk {
  const green = 0x5b9b4e;
  const f = figure({ skin: 0xf3cba6, hair: 0xd9a63f, top: (p, n) => ((n.z > 0.3 && Math.abs(p.x) < 0.25 && p.y < 0.66) || p.y < 0.28 ? green : 0xf2f0e6), seams: [0.28, 0.66], sleeve: 0xf2f0e6, trousers: green, boots: YELLOW, chest: 0.34, belly: 0.33 });
  for (const s of [-1, 1]) f.torso.push(cloth(slab(0.1, 0.24, 0.54, green, s * 0.19, 0.64, 0)), plaque(0.05, 0.04, 6, BRASS, s * 0.18, 0.6, 0.27));
  const pot = 0xd9744a;
  // Two plaits.
  for (const s of [-1, 1]) for (const [k, y] of [0.3, 0.14, 0].entries()) f.head.push(facet(new IcosahedronGeometry(0.11 - k * 0.012, 0), k % 2 ? 0xc8922f : 0xd9a63f, s * (0.45 + k * 0.02), y, 0.02));
  f.head.push(lathe([[0.3, 0], [0.38, 0.32], [0.46, 0.32], [0.46, 0.46], [0.38, 0.46], [0.36, 0.4], [0, 0.4]], 10, pot, 0, CROWN - 0.04, 0, false), prism(0.37, 0.37, 0.02, 9, 0x6b4630, 0, CROWN + 0.355, 0));
  const y = CROWN + 0.95;
  f.head.push(limb([[0, CROWN + 0.3, 0, 0.045], [0.05, CROWN + 0.6, 0, 0.04], [0, y, 0.03, 0.035]], LEAF, 5));
  for (const s of [-1, 1]) f.head.push(plate([[0.03, CROWN + 0.48, 0], [s * 0.2, CROWN + 0.66, 0.06], [s * 0.4, CROWN + 0.6, 0.02], [s * 0.2, CROWN + 0.5, -0.05]], 0.04, LEAF));
  for (let k = 0; k < 8; k++) f.head.push(plate([[-0.07, 0.12, 0.05], [-0.085, 0.3, 0.07], [0, 0.37, 0.07], [0.085, 0.3, 0.07], [0.07, 0.12, 0.05]], 0.04, k % 2 ? YELLOW : 0xffd968).rotateZ((k * Math.PI) / 4).translate(0, y, 0));
  f.head.push(plaque(0.16, 0.1, 9, WOOD_LO, 0, y, 0.07));
  const can = [lathe([[0.2, -0.46], [0.23, -0.42], [0.21, -0.12], [0.18, -0.1], [0, -0.13]], 9, 0x3f9fc4, 0, 0, 0.1, false), prism(0.235, 0.235, 0.05, 9, 0x2c7fa3, 0, -0.3, 0.1, true), limb([[0, -0.11, 0.24, 0.03], [0, 0.0, 0.1, 0.035], [0, -0.01, -0.08, 0.035], [0, -0.3, -0.13, 0.03]], 0x2c7fa3, 4), limb([[0, -0.36, 0.26, 0.055], [0, -0.1, 0.58, 0.04]], 0x3f9fc4, 5), limb([[0, -0.1, 0.57, 0.05], [0, REACHES.rose[0], REACHES.rose[1], 0.12]], BRASS, 7)];
  const spray = [-0.16, -0.05, 0.07, 0.17].flatMap((x, k) => [limb([[x * 0.4, 0, 0, 0.014], [x, -0.36 - (k % 2) * 0.06, 0.16, 0.022]], WATER, 3), limb([[x * 1.15, -0.5 + (k % 2) * 0.05, 0.19, 0.02], [x * 1.3, -0.78, 0.23, 0.028]], WATER, 3)]);
  const broom = [stick(-0.78, 0.8, 0.038), cloth(limb([[0, -0.72, 0, 0.07], [0, -0.8, 0, 0.1]], RED, 6)), skin([[0.1, 0.07, -0.78], [0.26, 0.1, -0.94], [0.3, 0.13, -1.05]].map(([w, d, h]) => [[w!, d!], [-w!, d!], [-w!, -d!], [w!, -d!]].map(([a, b]) => new Vector3(a, h, b))), (_, n) => (Math.abs(n.x) > 0.6 ? 0xc99a3f : 0xe3b652))];
  const book = [-1, 1].flatMap((s) => [cloth(plate([[0, -0.16, 0], [s * 0.3, -0.16, -0.07], [s * 0.3, 0.26, -0.07], [0, 0.26, 0]], 0.03, RED)), plate([[s * 0.012, -0.13, -0.045], [s * 0.27, -0.13, -0.11], [s * 0.27, 0.23, -0.11], [s * 0.012, 0.23, -0.045]], 0.04, 0xfdf6e6)]);
  const bowl = [lathe([[0.1, -0.08], [0.22, 0.1], [0.19, 0.1], [0, 0.06]], 9, 0x2f7fe0, 0, 0.06, 0.06, false), prism(0.18, 0.18, 0.02, 9, 0xf07a5f, 0, 0.13, 0.06)];
  const spoon = [stick(-0.05, 0.22, 0.02, STEEL, 4), facet(new IcosahedronGeometry(0.055, 0).scale(1, 1.3, 0.5), STEEL, 0, 0.26, 0)];
  const leaves = Array.from({ length: 11 }, (_, k) => plate([[-0.13, 0, 0], [0, 0.03, 0.08], [0.14, 0.02, 0], [0, 0, -0.08]], 0.02, [0xd9472b, 0xf2a33a, 0xb9552b][k % 3]!).rotateX((k % 4) * 0.25).rotateY(k * 1.9).translate(Math.sin(k * 2.4) * 0.1 * Math.sqrt(k) * 1.1, 0.02 + (k < 4 ? 0.07 : 0), Math.cos(k * 2.4) * 0.1 * Math.sqrt(k)));
  return { ...f, size: 0.93, tools: [can, spray, broom, book, bowl, spoon, leaves] };
}

/** In a yellow raincoat, three wind cups turning on the cap. */
function weatherKeeper(): Folk {
  const coat = 0xf2b632;
  const f = figure({ skin: 0xc07f55, hair: 0xe9e4da, top: (p, n) => (n.z > 0.6 && Math.abs(p.x) < 0.04 ? 0xb9801f : coat), sleeve: coat, trousers: 0x3a70c8, boots: 0x2f5aa4, chest: 0.37, belly: 0.37, tail: 0.38 });
  for (let k = 0; k < 3; k++) f.torso.push(slab(0.16, 0.05, 0.05, INK, 0, 0.1 + k * 0.24, 0.27));
  // Round glasses, a white beard, a blue cap with a stub of a mast.
  for (const s of [-1, 1]) f.head.push(plaque(0.15, 0.012, 10, INK, s * 0.17, 0.37, 0.362), plaque(0.118, 0.012, 10, 0xdcecf2, s * 0.17, 0.37, 0.367), slab(0.02, 0.04, 0.3, INK, s * 0.39, 0.37, 0.2));
  f.head.push(mark(0.08, 0.03, INK, 0, 0.39, 0.37));
  f.head.push(skin([[0.36, 0.17, 0.2], [0.34, 0, 0.24], [0.16, -0.14, 0.22]].map(([w, h, z]) => [[w!, 0.38], [-w!, 0.38], [-w!, z! - 0.1], [w!, z! - 0.1]].map(([a, b]) => new Vector3(a, h, b))), 0xe9e4da), mark(0.17, 0.045, 0x7a2f2f, 0, 0.11, 0.395));
  f.head.push(cloth(lathe([[0.45, 0], [0.47, 0.16], [0.38, 0.3], [0.1, 0.38], [0, 0.38]], 10, 0x2f62b8, 0, CROWN - 0.1, 0, false)), cloth(slab(0.62, 0.06, 0.34, 0x234a90, 0, CROWN - 0.1, 0.5)), limb([[0, CROWN + 0.25, 0, 0.05], [0, CROWN + 0.58, 0, 0.035]], STEEL, 5));
  const cups = [0, 1, 2].flatMap((k) => [limb([[0, 0, 0, 0.028], [0.4, 0, 0, 0.028]], INK, 4), prism(0.03, 0.14, 0.17, 7, k ? CREAM : RED).rotateX(Math.PI / 2).translate(0.44, 0, 0)].map((g) => g.rotateY((k * Math.PI * 2) / 3)));
  cups.push(facet(new IcosahedronGeometry(0.06, 0), BRASS, 0, 0.03, 0));
  const pad = [cloth(slab(0.36, 0.5, 0.05, PURPLE, 0, -0.1, 0.03)), slab(0.31, 0.44, 0.04, 0xfdf6e6, 0, -0.07, -0.005), ...[0, 1, 2].map((k) => slab(0.2, 0.025, 0.02, 0x8fa6c8, 0, 0.05 + k * 0.09, -0.02))];
  const pencil = [limb([[0, -0.14, 0, 0.008], [0, -0.07, 0, 0.03], [0, 0.17, 0, 0.03]], (p) => (p.y < -0.06 ? INK : RED), 5)];
  const rib = Array.from({ length: 9 }, (_, k) => (k * Math.PI) / 4);
  const cover = rib.slice(1).map((b, k) => plate([[0, 2.12, 0], [Math.sin(rib[k]!) * 0.78, 1.94, Math.cos(rib[k]!) * 0.78], [Math.sin(rib[k]!) * 1.15, 1.62, Math.cos(rib[k]!) * 1.15], [Math.sin(b) * 1.15, 1.62, Math.cos(b) * 1.15], [Math.sin(b) * 0.78, 1.94, Math.cos(b) * 0.78]], 0.03, k % 2 ? CREAM : RED));
  const umbrella = [stick(-0.22, 2.18, 0.03, WOOD_LO), ...as(Surface.wood, limb([[0, -0.2, 0, 0.032], [0, -0.3, 0.05, 0.032], [0, -0.24, 0.13, 0.032]], WOOD_LO, 4)), ...cover.map(cloth), facet(new OctahedronGeometry(0.06), BRASS, 0, 2.22, 0)];
  const glass = [prism(0.09, 0.08, 0.42, 7, 0xd8eef8, 0, -0.08, 0), prism(0.094, 0.088, 0.17, 7, 0x3f8fd8, 0, -0.07, 0, true), prism(0.11, 0.11, 0.04, 7, BRASS, 0, 0.32, 0), ...[0, 1, 2].map((k) => slab(0.06, 0.018, 0.02, INK, 0, 0.12 + k * 0.07, 0.09))];
  const spyglass = [limb([[0, -0.3, 0, 0.07], [0, 0, 0, 0.08]], INK, 7), limb([[0, 0, 0, 0.095], [0, 0.35, 0, 0.105]], BRASS, 7), limb([[0, 0.35, 0, 0.125], [0, 0.72, 0, 0.14]], 0x2f62b8, 7), limb([[0, 0.7, 0, 0.155], [0, 0.78, 0, 0.155]], BRASS, 7)];
  return { ...f, size: 0.97, tools: [cups, pad, pencil, umbrella, glass, spyglass] };
}

/** Short and broad in a striped jersey, half a red float for a hat. */
function fisher(): Folk {
  const f = figure({ skin: 0x6f4630, hair: 0x241c22, seams: [0.1, 0.24, 0.38, 0.52, 0.66], top: (p) => (p.y < 0.1 ? 0x3d5078 : Math.floor((p.y - 0.1) / 0.14) % 2 ? CREAM : 0x2f6fb0), sleeve: 0x2f6fb0, trousers: 0x3d5078, boots: 0x35a06a, chest: 0.4, belly: 0.4 });
  f.torso.push(cloth(slab(0.5, 0.16, 0.44, 0x35a06a, 0, 0.8, 0)));
  f.head.push(lathe([[0.5, 0], [0.51, 0.08], [0.48, 0.1]], 12, INK, 0, CROWN - 0.12, 0, false), lathe([[0.48, 0.09], [0.46, 0.22]], 12, CREAM, 0, CROWN - 0.12, 0, false), lathe([[0.46, 0.22], [0.36, 0.38], [0.16, 0.48], [0, 0.49]], 12, RED, 0, CROWN - 0.12, 0, false), limb([[0, CROWN + 0.35, 0, 0.06], [0, CROWN + 0.5, 0, 0.045]], YELLOW, 6));
  const needle = [limb([[0, -0.12, 0, 0.035], [0, 0.1, 0, 0.03], [0, 0.2, 0, 0.006]], 0xe6c08f, 4)];
  const rope = 0xe3cf9a;
  const knee = (x: number, z: number): readonly [number, number, number] => [x, z > 0.34 ? -0.05 - (z - 0.34) * 1.5 : 0.02 + Math.abs(x) * 0.1, Math.min(z, 0.34 + (z - 0.34) * 0.3)];
  const net = Array.from({ length: 9 }, (_, k) => -0.56 + k * 0.14).flatMap((x) => [-1, 1].map((s) => limb([0, 0.28, 0.56, 0.84].map((z) => [...knee(x + s * (((z * 0.5 + 0.35) % 0.28) - 0.14), z), 0.016] as const), rope, 3)));
  net.push(...[-0.4, 0, 0.4].map((x) => facet(new IcosahedronGeometry(0.07, 0), x ? RED : CREAM, ...knee(x, 0.84))));
  const rod = [limb([[0, -0.45, 0, 0.055], [0, 0.15, 0, 0.05]], INK, 5), limb([[0, 0.15, 0, 0.042], [0, 1.4, 0, 0.03], [0, REACHES.rod, 0, 0.014]], 0xd9744a, 5), prism(0.1, 0.1, 0.08, 8, BRASS).rotateZ(Math.PI / 2).translate(0.04, 0.22, 0.08)];
  const float = [facet(new IcosahedronGeometry(0.15, 1), LIT), prism(0.155, 0.155, 0.05, 9, RED, 0, -0.03, 0), limb([[0, 0.12, 0, 0.03], [0, 0.3, 0, 0.02]], RED, 4)];
  return { ...f, size: 0.88, tools: [needle, net, rod, [limb([[0, 0, 0, 0.012], [0, 1, 0, 0.012]], CREAM, 3)], float] };
}

export const FOLK = { lamplighter, cook, gardener, keeper: weatherKeeper, fisher } as const satisfies Record<string, () => Folk>;
export type Trade = keyof typeof FOLK;
export const TRADES = Object.keys(FOLK) as Trade[];

/** Triangles of one figure. */
export const folkTriangles = (f: Folk): number => {
  const n = (g: BufferGeometry): number => join([g]).getAttribute('position').count / 3;
  return [...f.torso, ...f.head, ...f.tools.flat()].reduce((s, g) => s + n(g), 0) + 2 * f.limbs.reduce((s, g) => s + n(g), 0);
};
