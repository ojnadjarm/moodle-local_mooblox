import { Color, Vector3, type BufferGeometry } from 'three';
import { facet, lathe } from '../world/landmarks/shapes';
import { limb, painted, skin, tag, type Paint } from '../world/loft';
import { CAMPUS } from '../world/look';
import { seaStone } from '../world/stones';
import { Surface } from '../world/surfaces';
import { mergeParts } from './creatures';

const PINK = 0xff7a72;
const TIP = 0xffd8c2;
const PLUM = 0xb46ad6;

/** A bough of antler coral from the clump's foot: it forks once and its ends are pale, where it grows. */
function bough(a: number, out: number, up: number, colour: number): BufferGeometry[] {
  const at = (k: number, y: number, turn = 0): [number, number, number] => [Math.cos(a + turn) * out * k, y, Math.sin(a + turn) * out * k];
  const paint: Paint = (p) => (p.y > up * 0.86 ? TIP : colour);
  const fork: Paint = (p) => (p.y > up * 0.68 ? TIP : colour);
  return [
    limb([[...at(0.1, -0.25), 0.16], [...at(0.66, up * 0.3), 0.125], [...at(1.02, up * 0.72), 0.095], [...at(0.98, up), 0.05]], paint, 4),
    limb([[...at(0.68, up * 0.32), 0.09], [...at(0.92, up * 0.5, 0.62), 0.07], [...at(0.8, up * 0.8, 0.85), 0.035]], fork, 3),
  ];
}

/** A shelf coral: a frilled plate on a short foot, its rim pale. */
function shelf(r: number): BufferGeometry {
  const g = lathe([[0.25, -0.45], [0.3, -0.12], [1, 0.05], [0.7, 0.1], [0, 0.04]].map(([k, y]) => [k! * r, y!]), 12, 0xffa64d, 0, 0, 0, false);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const [x, z] = [pos.getX(i), pos.getZ(i)];
    const k = Math.max(0, Math.hypot(x, z) / r - 0.5) * Math.sin(Math.atan2(z, x) * 4);
    pos.setXYZ(i, x * (1 + k * 0.2), pos.getY(i) + k * 0.13, z * (1 + k * 0.2));
  }
  facet(g, 0xffa64d);
  const [col, rim, under] = [g.getAttribute('color'), new Color(0xffe2a8), new Color(0xd9722f)];
  for (let i = 0; i < pos.count; i += 3) {
    const out = [0, 1, 2].reduce((d, k) => d + Math.hypot(pos.getX(i + k), pos.getZ(i + k)) / 3, 0);
    const c = g.getAttribute('normal').getY(i) < 0.1 ? under : out > r * 0.78 ? rim : null;
    if (c) for (const k of [0, 1, 2]) col.setXYZ(i + k, c.r, c.g, c.b);
  }
  return tag(g, Surface.metal);
}

/** A sea sponge's tube, open at the top. */
function tube(x: number, z: number, h: number, r: number): BufferGeometry {
  const ring = (k: number, y: number): Vector3[] => Array.from({ length: 5 }, (_, i) => new Vector3(x + Math.cos(i * 1.257) * r * k + x * y * 0.16, y, z + Math.sin(i * 1.257) * r * k + z * y * 0.16));
  return skin([ring(0.8, -0.2), ring(1.1, h), ring(0.68, h + 0.03), ring(0.5, h - 0.05)], (p, n) => (n.y > 0.9 && p.y < h ? 0x54317a : n.y > 0.4 ? 0xe2b2f2 : PLUM), 'last');
}

/** A coral garden on a stone just awash: antler coral, a shelf and three sponge tubes. */
export function coralClump(): BufferGeometry {
  return mergeParts([
    seaStone(CAMPUS.palette, 0.66, 0.3, 5, { sides: 7, wet: 0.15, plain: true }).translate(-0.18, 0, 0.1),
    ...[[0.2, 0.62, 1.3, PINK], [1.5, 0.55, 1.02, PINK], [2.9, 0.6, 1.16, PINK], [4.1, 0.42, 1.48, PINK], [5.2, 0.66, 0.86, PINK]].flatMap(([a, out, up, c]) => bough(a!, out!, up!, c!).map((g) => g.translate(-0.25, 0, -0.1))),
    shelf(0.56).rotateX(0.14).translate(0.62, 0.36, 0.34),
    tube(-0.35, 0.78, 0.55, 0.14), tube(-0.06, 0.88, 0.38, 0.12), tube(-0.62, 0.68, 0.36, 0.11),
  ]);
}

/** A lily's leaf: notched, folded along its veins, its edge turned up. */
function pad(x: number, z: number, r: number, turn: number, y = 0.05): BufferGeometry {
  const [pos, col]: [number[], number[]] = [[], []];
  const rim = (i: number, k: number, h: number): number[] => [x + Math.cos(turn + 0.22 + i * 0.731) * r * k, y + h + (i % 2) * 0.025, z + Math.sin(turn + 0.22 + i * 0.731) * r * k];
  const tri = (colour: number, ...p: number[][]): void => {
    pos.push(...p.flat());
    for (let i = 0; i < 3; i++) col.push(...new Color(colour).toArray());
  };
  for (let i = 0; i < 8; i++) {
    tri(i % 2 ? 0x2f8a3c : 0x3f9c42, [x, y - 0.01, z], rim(i + 1, 0.93, 0), rim(i, 0.93, 0));
    tri(0x8fca58, rim(i, 0.93, 0), rim(i + 1, 0.93, 0), rim(i + 1, 1.03, 0.07)), tri(0x8fca58, rim(i, 0.93, 0), rim(i + 1, 1.03, 0.07), rim(i, 1.03, 0.07));
  }
  return painted(pos, col);
}

/** A water lily in flower: two rows of cupped petals round a golden heart. */
function lily(x: number, z: number, r: number): BufferGeometry[] {
  const petals = (n: number, out: number, up: number, turn: number, light: number, dark: number): BufferGeometry[] => Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2;
    const p = (k: number, h: number, side = 0): Vector3 => new Vector3(x + Math.cos(a + side) * r * k, 0.1 + r * h, z + Math.sin(a + side) * r * k);
    const w = Math.PI / n;
    return skin([[p(0.12, 0), p(out * 0.62, up * 0.42, w), p(out, up), p(out * 0.62, up * 0.42, -w)], [p(0.06, 0.1), p(out * 0.56, up * 0.5, w * 0.8), p(out, up), p(out * 0.56, up * 0.5, -w * 0.8)]], (q) => (Math.hypot(q.x - x, q.z - z) > r * out * 0.55 ? light : dark));
  });
  const heart = Array.from({ length: 6 }, (_, i) => [Math.cos(i * 1.047), Math.sin(i * 1.047)] as const);
  return [
    ...petals(7, 1, 0.42, 0, 0xffe3ee, 0xff9ecb),
    ...petals(5, 0.62, 0.78, 0.4, 0xfff6fa, 0xffb6d8),
    skin([heart.map(([c, s]) => new Vector3(x + c * r * 0.2, 0.1 + r * 0.1, z + s * r * 0.2)), heart.map(([c, s]) => new Vector3(x + c * r * 0.24, 0.1 + r * 0.46, z + s * r * 0.24))], (_, n) => (n.y > 0.5 ? 0xffe27a : 0xf0a832), 'last'),
  ];
}

/** Lily leaves on the swell, one in flower and one in bud. */
export function lilyClump(): BufferGeometry {
  const bud = (k: number, y: number): Vector3[] => Array.from({ length: 5 }, (_, i) => new Vector3(0.72 + Math.cos(i * 1.257) * k, y, 0.62 + Math.sin(i * 1.257) * k));
  return mergeParts([
    pad(-0.35, -0.2, 0.82, 0.5), pad(0.86, -0.34, 0.5, 2.6), pad(0.36, 0.86, 0.58, 4.4), pad(-0.95, 0.85, 0.36, 1.4),
    ...lily(-0.3, -0.16, 0.56),
    skin([bud(0.03, 0), bud(0.04, 0.24), bud(0.13, 0.36), bud(0.09, 0.52), bud(0.01, 0.62)], (p) => (p.y < 0.34 ? 0x4f9a48 : p.y < 0.46 ? 0xff9ecb : 0xffe3ee), 'last'),
  ]);
}

/** The two clumps in few triangles, for far off. */
export const coralFar = (): BufferGeometry => mergeParts([
  ...[[0.2, 0.62, 1.3], [1.5, 0.55, 1.02], [2.9, 0.6, 1.16], [4.1, 0.42, 1.48], [5.2, 0.66, 0.86]].map(([a, out, up]) => limb([[-0.25, -0.2, -0.1, 0.15], [-0.25 + Math.cos(a!) * out! * 0.8, up! * 0.8, -0.1 + Math.sin(a!) * out! * 0.8, 0.12], [-0.25 + Math.cos(a!) * out!, up!, -0.1 + Math.sin(a!) * out!, 0.05]], (p) => (p.y > up! * 0.84 ? TIP : PINK), 3)),
  limb([[0.72, -0.1, 0.42, 0.2], [0.72, 0.38, 0.42, 0.52]], (_, n) => (n.y > 0.5 ? 0xffb964 : 0xe07a34), 6),
  limb([[-0.34, -0.2, 0.78, 0.2], [-0.36, 0.48, 0.86, 0.24]], PLUM, 4),
]);
export const lilyFar = (): BufferGeometry => mergeParts([
  ...[[-0.35, -0.2, 0.82], [0.86, -0.34, 0.5], [0.36, 0.86, 0.58], [-0.95, 0.85, 0.36]].map(([x, z, r]) => skin([Array.from({ length: 6 }, (_, i) => new Vector3(x! + Math.cos(i * 1.047) * r!, 0.07, z! - Math.sin(i * 1.047) * r!))], 0x3f9c42, 'last')),
  limb([[-0.3, 0.08, -0.16, 0.14], [-0.3, 0.42, -0.16, 0.46]], (_, n) => (n.y > 0.5 ? 0xffd3e6 : 0xff9ecb), 5),
]);
