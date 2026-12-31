import { Group, Mesh, type BufferGeometry } from 'three';
import { shade } from '../player/character/parts';
import type { MaterialKit } from '../world/material-kit';
import { Surface } from '../world/surfaces';
import { ART } from './tiles';
import { ball, block, cloth, join, limb, loft, plate, star, tag, type P3 } from './shapes';

const [WOOD, DARK, DECK, ROPE, INK, LAMP, GOLD, CREAM] = [0xb97a4a, 0x8a5636, 0xe0b07a, 0xf4e6cc, 0x2b2f3a, 0xffd65a, 0xf6c445, 0xfff1d6];
/** [z, half beam, gunwale height, keel]. */
type Frame = readonly [number, number, number, number];
/** A rough boat: its mesh, where the kid sits and where a pet stands. */
export interface RoughBoat {
  readonly group: Group;
  readonly tris: number;
  readonly seat: P3;
  readonly pet: P3;
}
const wood = (...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, Surface.wood));

/** Lapped planks from keel to gunwale (one colour per strake), a wooden inside, deck and rail: today's hull with its own lines. */
function hull(frames: readonly Frame[], strakes: readonly number[], deck: number, rail = WOOD, xs: readonly number[] = [0]): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const full = [[0, 0.05], [0.24, 0.6], [0.5, 0.85], [0.75, 0.96], [1, 1]] as const;
  for (const x0 of xs) for (const s of [-1, 1]) {
    const rib = ([z, beam, rim, keel]: Frame, [h, b]: readonly [number, number], lap = 0): P3 => [x0 + s * (beam * b + lap), keel + (rim - keel) * h, z];
    for (let i = 0; i < 4; i++) out.push(tag(cloth([frames.map((f) => rib(f, full[i + 1]!)), frames.map((f) => rib(f, full[i]!, i ? 0.05 : 0))], strakes[i]!), Surface.wood));
    const inn = ([z, beam, rim]: Frame, y = rim + 0.08): P3 => [x0 + s * Math.max(0.01, beam - 0.14), y, z];
    out.push(...wood(cloth([frames.map((f) => inn(f)), frames.map((f) => [x0 + s * (f[1] + 0.06), f[2] + 0.08, f[0]] as const)], rail), cloth([frames.map((f) => [x0 + s * (f[1] + 0.06), f[2] + 0.08, f[0]] as const), frames.map((f) => [x0 + s * (f[1] + 0.06), f[2] - 0.07, f[0]] as const)], rail),
      cloth([frames.map((f) => inn(f)), frames.map((f) => inn(f, deck))], DARK), cloth([frames.map((f) => inn(f, Math.min(deck, f[2]))), frames.map((f) => [x0, Math.min(deck, f[2]), f[0]] as const)], DECK)));
  }
  return out;
}

const lantern = (x: number, y: number, z: number, k = 1): BufferGeometry[] => [block(0.26 * k, 0.32 * k, 0.26 * k, LAMP, x, y, z), block(0.34 * k, 0.07 * k, 0.34 * k, INK, x, y + 0.19 * k, z, 1.1), block(0.32 * k, 0.06 * k, 0.32 * k, INK, x, y - 0.18 * k, z)];

/** A square sail on its yard, full of wind, as `cells` of colour. */
function square(z: number, y0: number, y1: number, half: number, cols: number, rows: number, paint: (r: number, c: number) => number, belly = 0.7): BufferGeometry[] {
  const grid = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: cols + 1 }, (_, c): P3 => {
    const [u, v] = [c / cols * 2 - 1, r / rows];
    return [-u * half * (0.9 + 0.1 * v), y1 + (y0 - y1) * v - 0.18 * (1 - u * u) * v * -1, z + belly * Math.sin(Math.PI * (0.12 + v * 0.8)) * (1 - 0.55 * u * u)];
  }));
  return [tag(cloth(grid, paint), Surface.plain), ...wood(limb([[-half * 1.05, y1 + 0.05, z, 0.08], [half * 1.05, y1 + 0.05, z, 0.08]], DARK, 5))];
}
const INKS: Record<string, number> = { W: 0xf8f8f8, K: 0x2b2f3a, R: 0xe23d2b, O: 0xff9a2e, Y: 0xf5cd30, G: 0x2fbf4a, B: 0x1e88e5, P: 0x8e5ad8, T: 0x5ed8d2, M: 0xff7fb6 };
const drawn = (name: string, ground: number) => (r: number, c: number): number => INKS[ART[name]![r]![c]!] ?? ground;
const mast = (z: number, y0: number, top: number, r = 0.12): BufferGeometry[] => [...wood(limb([[0, y0, z, r], [0, top, z, r * 0.6]], WOOD, 6)), ball(0, top + 0.08, z, 0.14, GOLD, 0)];
const pennant = (z: number, top: number, a: number, b: number): BufferGeometry => cloth([[[0, top, z], [0.1, top - 0.03, z - 0.6], [-0.06, top - 0.1, z - 1.2], [0.05, top - 0.16, z - 1.7]], [[0, top - 0.5, z], [0.1, top - 0.45, z - 0.6], [-0.06, top - 0.34, z - 1.2], [0.05, top - 0.2, z - 1.7]]], (_, c) => (c % 2 ? b : a));

/** The big one: a tall ship with a lit cabin, two masts, a fox at the bow and the child's drawing over the whole mainsail. */
function tallShip(): [BufferGeometry[], P3, P3] {
  const [h, trim] = [0x8f2740, GOLD];
  const frames: Frame[] = [[-5.0, 1.0, 2.5, -0.1], [-4.2, 1.45, 2.2, -0.5], [-3.0, 1.75, 1.75, -0.7], [-1.6, 1.9, 1.3, -0.8], [0.2, 1.95, 1.2, -0.8], [2.0, 1.8, 1.3, -0.75], [3.4, 1.4, 1.6, -0.6], [4.5, 0.75, 2.05, -0.35], [5.2, 0.08, 2.4, 0.1]];
  const g = hull(frames, [shade(h, 0.7), h, CREAM, h], 0.75, trim);
  // The transom and the cabin: warm windows all round, a roof deck with a rail and two stern lamps.
  g.push(...wood(plate([[-1, 2.5, -5], [1, 2.5, -5], [0.85, 0.4, -5], [0, -0.1, -5], [-0.85, 0.4, -5]], 0.08, h), block(2.5, 1.35, 2.0, 0xd9a066, 0, 2.05, -3.95, 1), block(2.9, 0.14, 2.4, DARK, 0, 2.8, -3.95), block(2.95, 0.08, 2.45, trim, 0, 2.9, -3.95)));
  const pane = (x: number, y: number, z: number, side: boolean): BufferGeometry[] => [side ? block(0.06, 0.52, 0.46, DARK, x, y, z) : block(0.52, 0.56, 0.06, DARK, x, y, z), side ? block(0.09, 0.38, 0.32, LAMP, x, y, z) : block(0.38, 0.42, 0.09, LAMP, x, y, z)];
  for (const s of [-1, 1]) {
    for (const z of [-4.4, -3.5]) g.push(...pane(s * 1.27, 2.25, z, true));
    for (const z of [-1.7, -0.5, 0.7, 1.9]) g.push(limb([[s * 1.86, 0.62, z, 0.2], [s * 1.98, 0.62, z, 0.2]], trim, 8), limb([[s * 1.9, 0.62, z, 0.13], [s * 2.0, 0.62, z, 0.13]], LAMP, 8));
    g.push(...lantern(s * 1.1, 3.75, -5.0, 1.25), limb([[s * 1.1, 2.9, -5.0, 0.05], [s * 1.1, 3.5, -5.0, 0.05]], INK, 4));
    for (const z of [-4.9, -4.2, -3.5, -2.8]) g.push(...wood(block(0.1, 0.55, 0.1, WOOD, s * 1.36, 3.2, z)));
    g.push(...wood(block(0.14, 0.1, 2.3, trim, s * 1.36, 3.5, -3.9)));
    for (const [z, top] of [[0.4, 7.2], [3.0, 5.6]] as const) for (const d of [-0.6, 0.6]) g.push(limb([[s * 1.75, 1.35, z + d, 0.025], [0, top, z, 0.02]], ROPE, 3));
  }
  g.push(...pane(-0.6, 2.2, -2.93, false), ...pane(0.6, 2.2, -2.93, false), ...wood(block(0.62, 1.1, 0.08, DARK, 0, 1.75, -2.93), block(1.2, 0.1, 0.45, WOOD, 0, 1.2, -2.2), block(0.12, 0.5, 0.12, DARK, 0.5, 1.0, -2.2), block(0.12, 0.5, 0.12, DARK, -0.5, 1.0, -2.2)));
  g.push(...mast(0.3, 0.7, 8.6, 0.15), ...mast(3.0, 0.7, 6.8, 0.12), pennant(0.3, 8.5, 0xe5484d, GOLD), pennant(3.0, 6.7, GOLD, 0xe5484d));
  g.push(...square(0.45, 2.6, 6.3, 2.35, 16, 12, drawn('octopus', 0xfff8ee), 0.95), ...square(0.45, 6.5, 8.0, 1.5, 4, 2, (_, c) => (c % 2 ? 0x1e88e5 : CREAM), 0.45));
  g.push(...square(3.1, 3.1, 5.0, 1.45, 4, 3, (_, c) => (c % 2 ? 0x1e88e5 : CREAM), 0.55), ...square(3.1, 5.2, 6.3, 1.0, 4, 2, (_, c) => (c % 2 ? 0x1e88e5 : CREAM), 0.3));
  // Bowsprit, its jib, and the fox.
  g.push(...wood(limb([[0, 2.2, 4.6, 0.13], [0, 3.3, 6.9, 0.06]], WOOD, 6)), cloth([[[0, 5.4, 3.2], [0, 5.4, 3.2]], [[0.25, 4.0, 4.9], [0.3, 3.2, 3.7]], [[0, 3.3, 6.7], [0, 2.7, 4.0]]], CREAM));
  const [fox, y, z] = [0xf07f2a, 2.05, 5.5];
  g.push(limb([[0, 0.8, 4.9, 0.32], [0, 1.6, 5.25, 0.3]], CREAM, 6), loft([{ z: z - 0.35, y, w: 0.42, h: 0.38 }, { z: z + 0.05, y, w: 0.46, h: 0.36 }, { z: z + 0.45, y: y - 0.1, w: 0.2, h: 0.16 }, { z: z + 0.78, y: y - 0.12, w: 0.1, h: 0.09 }], fox), block(0.13, 0.11, 0.1, INK, 0, y - 0.05, z + 0.8),
    ...[-1, 1].flatMap((s) => [plate([[s * 0.08, y + 0.3, z - 0.15], [s * 0.34, y + 0.95, z - 0.2], [s * 0.46, y + 0.22, z - 0.15]], 0.13, fox), block(0.1, 0.14, 0.05, INK, s * 0.25, y + 0.08, z + 0.24), plate([[s * 0.2, y - 0.12, z + 0.36], [s * 0.47, y + 0.02, z + 0.1], [s * 0.36, y - 0.36, z + 0.02]], 0.05, CREAM)]));
  return [g, [0, 1.25, -2.2], [0.85, 0.75, 1.4]];
}

/** The quick one: a slim hull, a float on two bowed arms, a net between them and a claw of a sail. */
function outrigger(): [BufferGeometry[], P3, P3] {
  const [h, trim] = [0xff8a2b, 0x18a89d];
  const slim: Frame[] = [[-4.0, 0.06, 1.5, 0.5], [-3.2, 0.3, 0.98, 0], [-2.0, 0.52, 0.7, -0.3], [0, 0.62, 0.62, -0.4], [2.0, 0.52, 0.72, -0.3], [3.3, 0.28, 1.05, 0], [4.1, 0.05, 1.7, 0.6]];
  const g = hull(slim, [shade(h, 0.75), h, h, trim], 0.3, CREAM, [0.9]);
  const float = slim.map(([z, b, r, k]): Frame => [z * 0.72, b * 0.62, r * 0.55, k * 0.8 - 0.05]);
  g.push(...hull(float, [shade(trim, 0.75), trim, trim, CREAM], 0.2, CREAM, [-2.1]));
  for (const z of [-1.5, 1.4]) g.push(...wood(limb([[1.35, 0.78, z, 0.09], [0, 1.12, z, 0.09], [-1.3, 0.98, z, 0.085], [-2.1, 0.45, z, 0.08]], WOOD, 5)));
  for (let i = 0; i < 6; i++) g.push(limb([[0.3, 0.98, -1.4 + i * 0.55, 0.025], [-1.7, 0.8, -1.4 + i * 0.55, 0.025]], ROPE, 3));
  for (let i = 0; i < 5; i++) g.push(limb([[0.2 - i * 0.42, 1.0 - i * 0.04, -1.5, 0.025], [0.2 - i * 0.42, 1.0 - i * 0.04, 1.4, 0.025]], ROPE, 3));
  g.push(...wood(block(1.0, 0.1, 0.5, WOOD, 0.9, 0.62, -2.0), block(1.15, 0.08, 0.3, WOOD, 0.9, 0.7, 2.0)), ...wood(limb([[0.9, 0.3, 0.8, 0.09], [0.75, 4.4, 0.55, 0.07]], WOOD, 6)));
  // The claw: two bowed spars from one foot at the bow, cloth in bands between them.
  const foot: P3 = [0.9, 0.95, 2.6];
  const spar = (t: number, up: boolean): P3 => up ? [0.75 - 0.5 * t, 0.95 + 6.0 * t ** 0.85, 2.6 - 1.9 * t - 1.0 * t * t] : [0.4 - 2.3 * t, 0.95 + 2.9 * t * t + 0.5 * t, 2.6 - 4.1 * t];
  const n = 7;
  const rows = Array.from({ length: n + 1 }, (_, i): P3[] => {
    const t = i / n;
    const [a, b] = [spar(t, true), spar(t, false)];
    return [0, 1, 2, 3, 4].map((k): P3 => { const u = k / 4; const sag = (i === n ? 0.75 : 0.2 * t) * Math.sin(Math.PI * u); return [a[0] + (b[0] - a[0]) * u + 0.4 * t * Math.sin(Math.PI * u), a[1] + (b[1] - a[1]) * u - sag * 0.7, a[2] + (b[2] - a[2]) * u + sag * 0.5]; });
  });
  rows[0] = [foot, foot, foot, foot, foot];
  g.push(tag(cloth(rows, (r) => [trim, CREAM, h, CREAM, 0xffc93c, h, trim][r]!), Surface.cloth));
  for (const up of [true, false]) g.push(...wood(limb(Array.from({ length: 6 }, (_, i) => [...spar(i / 5 * 1.04, up), 0.075] as const), DARK, 5)));
  g.push(star([0.32, 3.5, 0.9], 0.5, 0xffffff, [0.45, 0, -0.89], [0, 1, 0]), limb([[0.9, 1.6, 3.95, 0.1], [0.9, 2.0, 4.15, 0.08], [0.9, 2.2, 3.95, 0.05]], trim, 5), limb([[0.9, 1.4, -3.9, 0.1], [0.9, 2.0, -4.2, 0.07], [0.9, 2.35, -4.0, 0.04]], trim, 5));
  return [g, [0.9, 0.67, -2.0], [-0.7, 1.05, 0]];
}

/** The tubby one: paddle wheels, a round wheelhouse, bunting and a striped funnel that puffs hearts and stars. */
function paddler(): [BufferGeometry[], P3, P3] {
  const [h, red] = [0x35c9a0, 0xe5484d];
  const frames: Frame[] = [[-3.0, 0.9, 1.15, 0], [-2.5, 1.3, 1.0, -0.4], [-1.2, 1.5, 0.9, -0.6], [0.4, 1.52, 0.9, -0.6], [1.8, 1.3, 1.05, -0.5], [2.8, 0.85, 1.3, -0.3], [3.4, 0.12, 1.6, 0]];
  const g = hull(frames, [red, CREAM, h, h], 0.45, red);
  g.push(...wood(plate([[-0.9, 1.15, -3], [0.9, 1.15, -3], [0.8, 0.2, -3], [-0.8, 0.2, -3]], 0.08, h)));
  for (const s of [-1, 1]) {
    // A wheel in its half-round housing.
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; g.push(block(0.55, 0.08, 0.38, red, 0, 0, 0).translate(0, 0, 1.0).rotateX(a).translate(s * 1.92, 0.72, -0.1), block(0.05, 0.05, 1.0, CREAM, 0, 0, 0.5).rotateX(a).translate(s * 2.2, 0.72, -0.1)); }
    const arc = (r: number, x: number): P3[] => Array.from({ length: 9 }, (_, i) => { const a = (-0.05 + i / 8 * 1.1) * Math.PI; return [x, 0.72 + Math.sin(a) * r, -0.1 + Math.cos(a) * r] as const; });
    g.push(cloth([arc(1.28, s * 1.5), arc(1.28, s * 2.3)], (_, c) => (c % 2 ? h : CREAM)), cloth([arc(1.28, s * 2.3), arc(1.02, s * 2.3)], red), ball(s * 2.26, 0.72, -0.1, 0.2, GOLD, 0));
  }
  const drum = (r: number, y0: number, y1: number, c: number, z: number, n = 8, r2 = r): BufferGeometry => limb([[0, y0, z, r], [0, y1, z, r2]], c, n);
  g.push(drum(0.95, 0.45, 2.1, CREAM, 0.9), drum(1.02, 0.95, 1.05, red, 0.9), drum(1.2, 2.1, 2.22, red, 0.9), drum(1.15, 2.22, 2.75, h, 0.9, 8, 0.2), ball(0, 2.85, 0.9, 0.16, GOLD, 0));
  for (const a of [0, 0.79, 1.57, -0.79, -1.57]) { const at = (r: number): readonly [number, number, number, number] => [Math.sin(a) * r, 1.58, 0.9 + Math.cos(a) * r, 0.24]; g.push(limb([at(0.86), at(0.95)], DARK, 8), limb([[at(0.9)[0], 1.58, at(0.9)[2], 0.17], [at(0.99)[0], 1.58, at(0.99)[2], 0.17]], LAMP, 8)); }
  const f = -0.75;
  g.push(...[0, 1, 2, 3].map((i) => drum(0.38, 0.45 + i * 0.75, 1.2 + i * 0.75, i % 2 ? CREAM : red, f)), drum(0.5, 3.4, 3.62, INK, f), ...lantern(0, 1.75, 3.1), limb([[0, 1.3, 3.1, 0.05], [0, 1.6, 3.1, 0.05]], INK, 4));
  // Puffs: a heart, a star, a cloud.
  const heart = (x: number, y: number, z: number, r: number, c: number): BufferGeometry[] => [plate([[x, y - r, z], [x + r, y + r * 0.15, z], [x + r * 0.55, y + r * 0.7, z], [x, y + r * 0.35, z], [x - r * 0.55, y + r * 0.7, z], [x - r, y + r * 0.15, z]], 0.32, c)];
  const turned = (gs: BufferGeometry[], z: number): BufferGeometry[] => gs.map((x) => x.rotateY(-0.9).translate(0, 0, z));
  const puffs = [...turned(heart(0, 4.35, 0, 0.5, 0xff8fb8), f - 0.5), ...turned([star([0, 5.1, 0.1], 0.66, 0xffe08a), star([0, 5.1, -0.1], 0.66, 0xffd25e)], f - 1.7), ...turned(heart(0, 5.95, 0, 0.8, 0xffffff), f - 3.2)];
  g.push(...puffs);
  g.push(...wood(block(1.7, 0.1, 0.5, WOOD, 0, 0.88, -2.0), block(0.12, 0.4, 0.4, DARK, 0.6, 0.65, -2.0), block(0.12, 0.4, 0.4, DARK, -0.6, 0.65, -2.0)));
  // Bunting from the funnel to the bow and the stern.
  const line = (a: P3, b: P3, n: number): void => {
    const at = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 0.45 * Math.sin(Math.PI * t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < n; i++) { const [p, q] = [at(i / n), at((i + 1) / n)]; g.push(limb([[...p, 0.02], [...q, 0.02]], ROPE, 3), cloth([[p, q], [[(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.36, (p[2] + q[2]) / 2], [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.36, (p[2] + q[2]) / 2]]], [red, GOLD, 0x2f7fe0, 0xffffff][i % 4]!)); }
  };
  g.push(...wood(limb([[0, 1.5, 3.2, 0.05], [0, 3.2, 3.3, 0.04]], WOOD, 5), limb([[0, 1.1, -2.9, 0.05], [0, 2.7, -3.0, 0.04]], WOOD, 5)));
  line([0, 3.5, f], [0, 3.15, 3.3], 9), line([0, 3.5, f], [0, 2.65, -3.0], 6);
  return [g, [0, 0.93, -2.0], [0.75, 0.45, 2.3]];
}

/** The friendly one: a narwhal that carries you, a golden horn for a bowsprit and its tail for a sternpost. */
function narwhal(): [BufferGeometry[], P3, P3] {
  const [skinc, belly] = [0x8b74e8, CREAM];
  const dark = shade(skinc, 0.78);
  const paint = (p: { y: number }, n: { y: number }): number => (p.y < 0.02 && n.y < 0.2 ? belly : p.y > 1.25 ? shade(skinc, 1.1) : skinc);
  const g: BufferGeometry[] = [
    loft([{ z: -3.4, y: 0.75, w: 0.3, h: 0.3 }, { z: -2.7, y: 0.45, w: 0.75, h: 0.6 }, { z: -1.6, y: 0.25, w: 1.2, h: 0.8, c: 0.35 }, { z: -0.2, y: 0.2, w: 1.5, h: 0.85, c: 0.35 }], paint),
    loft([{ z: -0.2, y: 0.2, w: 1.5, h: 0.85, c: 0.35 }, { z: 1.0, y: 0.3, w: 1.58, h: 1.05, c: 0.4 }, { z: 2.0, y: 0.45, w: 1.5, h: 1.25, c: 0.45 }, { z: 2.9, y: 0.5, w: 1.18, h: 1.05, c: 0.5 }, { z: 3.45, y: 0.45, w: 0.66, h: 0.62, c: 0.5 }], paint),
    // The tail lifts out of the water, flukes spread.
    limb([[0, 0.7, -3.1, 0.42], [0, 1.15, -3.85, 0.32], [0, 1.9, -4.3, 0.24], [0, 2.5, -4.35, 0.2]], skinc, 6),
    ...[-1, 1].flatMap((s) => [plate([[0, 2.35, -4.35], [s * 0.6, 2.95, -4.45], [s * 1.35, 3.25, -4.35], [s * 1.2, 2.7, -4.3], [s * 0.45, 2.3, -4.3]], 0.16, dark), plate([[s * 1.35, 0.35, 1.3], [s * 2.35, -0.1, 0.5], [s * 2.2, -0.2, -0.1], [s * 1.4, 0.05, 0.4]], 0.14, dark),
      block(0.12, 0.36, 0.34, 0xffffff, s * 1.4, 0.72, 2.35).rotateY(0), block(0.1, 0.28, 0.22, INK, s * 1.46, 0.7, 2.4), block(0.06, 0.1, 0.1, 0xffffff, s * 1.5, 0.79, 2.46), block(0.08, 0.14, 0.34, 0xff9fc4, s * 1.45, 0.36, 2.35)]),
    ...[-0.32, 0, 0.32].map((x) => block(0.1, 0.1, 0.12, INK, x, 0.12, 3.52 - Math.abs(x) * 0.3)).slice(0, 0),
    cloth([[[-0.5, 0.42, 3.42], [-0.25, 0.27, 3.53], [0.25, 0.27, 3.53], [0.5, 0.42, 3.42]], [[-0.5, 0.36, 3.42], [-0.25, 0.2, 3.52], [0.25, 0.2, 3.52], [0.5, 0.36, 3.42]]], INK),
  ];
  // The horn, twisted.
  const base: P3 = [0, 1.25, 3.15];
  for (let i = 0; i < 9; i++) { const t = i / 9; const r = 0.24 * (1 - t) + 0.02; const p = (u: number): readonly [number, number, number, number] => [0, base[1] + 1.35 * u, base[2] + 2.5 * u, 0]; const [a, b] = [p(t), p((i + 1) / 9)]; g.push(limb([[a[0], a[1], a[2], r], [b[0], b[1], b[2], r * 0.86]], i % 2 ? shade(GOLD, 0.82) : GOLD, 6)); }
  // A wooden cockpit on its back, bench, mast, its own small sail, a spout.
  g.push(...wood(block(1.9, 0.16, 2.6, WOOD, 0, 1.1, -0.95, 1), block(1.6, 0.1, 2.3, DECK, 0, 1.16, -0.95), ...[-1, 1].map((s) => block(0.14, 0.45, 2.6, DARK, s * 0.93, 1.34, -0.95)), block(1.9, 0.45, 0.14, DARK, 0, 1.34, -2.2), block(1.6, 0.1, 0.5, WOOD, 0, 1.55, -1.7)), ...mast(0.1, 1.1, 5.4, 0.1));
  g.push(...square(0.15, 2.7, 5.0, 1.35, 6, 4, (r, c) => ((r + c) % 2 ? 0xff9fc4 : CREAM), 0.5), pennant(0.1, 5.4, 0xff7fb6, CREAM));
  for (const [x, z, d] of [[0, 1.9, 0], [0.5, 1.7, 1], [-0.5, 1.7, 1], [0.2, 2.35, 1], [-0.25, 1.4, 1]] as const) g.push(limb([[0, 1.6, 1.9, 0.09], [x * 0.5, 2.5 - d * 0.1, (z + 1.9) / 2, 0.08], [x * 1.1, 2.75 - d * 0.35, z, 0.05]], 0xbdf1ff, 4), ball(x * 1.25, 2.72 - d * 0.5, z, 0.12, 0xe6fbff, 0));
  return [g, [0, 1.6, -1.7], [-0.5, 1.21, -0.7]];
}

/** The prize: a gondola under a great striped balloon, a burner, sandbags and a stern propeller. */
function cloudBoat(): [BufferGeometry[], P3, P3] {
  const [coral, trim] = [0xff6f61, 0x7a3fb0];
  const frames: Frame[] = [[-2.6, 0.5, 1.3, 0.2], [-2.0, 0.95, 1.05, -0.25], [-0.8, 1.15, 0.9, -0.45], [0.6, 1.12, 0.9, -0.45], [1.7, 0.85, 1.08, -0.3], [2.6, 0.06, 1.6, 0.2]];
  const g = hull(frames, [shade(trim, 0.75), trim, trim, GOLD], 0.4, GOLD);
  const [cy, rx, ry, rz, n, m] = [6.1, 2.35, 2.0, 3.3, 12, 8];
  const rows = Array.from({ length: m + 1 }, (_, i): P3[] => { const a = (i / m) * Math.PI; return Array.from({ length: n + 1 }, (_, k): P3 => { const b = (k / n) * Math.PI * 2; const lobe = 1; return [-Math.sin(a) * Math.cos(b) * rx * lobe, cy + Math.sin(a) * Math.sin(b) * ry * lobe, Math.cos(a) * rz * 1]; }); });
  g.push(cloth(rows, (r, c) => (r === 0 || r === m - 1 ? GOLD : Math.floor(c / 1) % 2 ? CREAM : r % 7 === 3 ? coral : coral)));
  for (const s of [-1, 1]) {
    for (const z of [-1.8, -0.6, 0.6, 1.8]) g.push(limb([[s * 0.98, 1.05, z * 0.85, 0.035], [s * 1.55, cy - 1.35, z * 1.15, 0.03]], ROPE, 3));
    for (const z of [-1.1, 0.1, 1.1]) g.push(limb([[s * 1.2, 0.98, z, 0.02], [s * 1.28, 0.72, z, 0.02]], INK, 3), ball(s * 1.3, 0.56, z, 0.19, 0xe0b07a, 0));
    // Fins at the balloon's tail.
    g.push(plate([[s * 1.0, cy, -2.7], [s * 2.3, cy + 0.15, -3.9], [s * 2.1, cy, -3.2], [s * 1.6, cy, -2.3]], 0.12, trim));
  }
  g.push(plate([[0, cy + 0.9, -2.7], [0, cy + 2.2, -3.9], [0, cy + 2.1, -3.2], [0, cy + 1.5, -2.2]], 0.12, trim), star([1.75, cy + 0.45, 1.4], 0.6, GOLD, [0.35, 0, -0.93], [-0.35, 0.93, -0.1]), star([-1.75, cy + 0.45, 1.4], 0.6, GOLD, [-0.35, 0, -0.93], [0.35, 0.93, -0.1]));
  g.push(limb([[0, 2.6, 0.2, 0.26], [0, 3.0, 0.2, 0.32]], INK, 8), limb([[0, 3.0, 0.2, 0.22], [0, 3.45, 0.2, 0.17], [0, 3.95, 0.2, 0.02]], 0xffa726, 6), limb([[0, 3.0, 0.2, 0.12], [0, 3.6, 0.2, 0.01]], 0xfff2a8, 6), ...[-1, 1].map((s) => limb([[s * 1.0, 1.0, 0.2, 0.05], [s * 0.7, 2.3, 0.2, 0.05], [0, 2.65, 0.2, 0.05]], DARK, 4)));
  g.push(...wood(block(1.7, 0.1, 0.5, WOOD, 0, 0.86, -1.1)), limb([[0, 1.1, -2.6, 0.12], [0, 1.1, -3.0, 0.12]], INK, 6), ...[0, 1, 2].map((i) => plate([[-0.12, 0.1, 0], [0.16, 0.85, 0.12], [-0.12, 0.95, -0.05]], 0.06, GOLD).rotateZ((i * Math.PI * 2) / 3).translate(0, 1.1, -2.98)), ...lantern(0, 1.95, 2.55, 0.9));
  return [g, [0, 0.91, -1.1], [0.35, 0.4, 0.9]];
}

export const BOATS = { tallShip, outrigger, paddler, narwhal, cloudBoat } as const;
export type BoatKind = keyof typeof BOATS;

export function roughBoat(kind: BoatKind, kit: MaterialKit): RoughBoat {
  const [g, seat, pet] = BOATS[kind]();
  const geometry = join(g);
  const mesh = new Mesh(geometry, kit.plastic);
  mesh.castShadow = mesh.receiveShadow = true;
  const group = new Group();
  group.add(mesh);
  return { group, tris: geometry.getAttribute('position').count / 3, seat, pet };
}

/** A wake of the child's own: ribbons of colour on the water behind a boat. */
export function wake(colours: readonly number[], length: number, wide: number, kit: MaterialKit): Mesh {
  const n = 12;
  const g = colours.map((c, i) => cloth(Array.from({ length: n + 1 }, (_, k): P3[] => {
    const t = k / n;
    const w = wide * (0.55 + 0.45 * t) * (1 - t ** 4);
    const mid = Math.sin(t * 7) * 0.5 * t;
    return [0, 1].map((e): P3 => [mid + (-0.5 + (i + e) / colours.length) * w, 0.06, -t * length]);
  }), c));
  return new Mesh(join(g), kit.plastic);
}

/** The line of foam round a hull, wavy at its outer edge. */
export function foam(long: number, half: number, x0: number, kit: MaterialKit): Mesh {
  const n = 28;
  const ring = (k: number, wave: number): P3[] => Array.from({ length: n + 1 }, (_, i): P3 => {
    const a = (i / n) * Math.PI * 2;
    const r = k + (i % 2 ? wave : 0);
    return [x0 + Math.sin(a) * (half + r), 0.045, Math.cos(a) * (long + r)];
  });
  return new Mesh(join([cloth([ring(-0.35, 0), ring(0.12, 0.16)], 0xe6fbff)]), kit.plastic);
}
