import { painted } from '../../world/loft';
import { CLOTH } from './catalog';
import { sleeveOf } from './outfit';
import { accent, mirrored, mix, type Part, type QuadPart } from './parts';
import { bands, dots, mesh, tinted, type P3 } from './shapes';
import { TOPS } from './tops';

/** How far a print stands off its cloth (m): enough not to flicker. */
const LIFT = 0.006;
/** The most a print stands off a sleeve (m): sleeves are thinner than what is on the body. */
const SLEEVE = 0.056;
const RAINBOW = ['purple', 'blue', 'green', 'yellow', 'orange', 'red'].map((id) => CLOTH[id]!);

/** How far a top stands off the body, front and back (m). */
export const thickOf = (top: string): number => TOPS[top]?.thick ?? 0.012;

/** Where a picture sits on the chest: its height (m), and the largest it can be. */
const CHEST: Readonly<Record<string, readonly [number, number]>> = { hoodie: [1.55, 0.31], tank: [1.42, 0.45], tunic: [1.36, 0.45] };

/** The print of a top in `second` on `cloth`: a pattern all round, or a picture on the chest and, unless something hangs there (`covered`), on the back. */
export function printParts(print: string, top: string, cloth: number, second: number, covered: boolean): Part[] {
  if (print === 'none') return [];
  const vest = top === 'vest';
  if (print in PATTERNS) return PATTERNS[print]!(vest ? second : cloth, vest ? accent(second) : second, (vest ? 0 : thickOf(top)) + LIFT, top === 'layered' ? 1.44 : sleeveOf(top));
  const z = 0.3 + thickOf(top) + LIFT;
  const ratio = print === 'drawing' ? 4 / 3 : 7 / 9;
  const colour = print === 'drawing' ? 0xffffff : second;
  const quad = (x: number, y: number, height: number, behind: boolean): QuadPart => ({ kind: 'quad', bone: 'torso', centre: [x, y, behind ? -z : z], width: height * ratio, height, tile: print, colour, behind });
  const [y, height] = CHEST[top] ?? [1.46, 0.47];
  return [TOPS[top]?.opens ? quad(0.25, 1.6, 0.2, false) : quad(0, y, height, false), ...(covered ? [] : [quad(0, top === 'hoodie' ? 1.36 : 1.44, 0.47, true)])];
}

type Pattern = (cloth: number, second: number, lift: number, sleeve: number) => Part[];

/** The torso, or a sleeve, grown by `g`. */
const round = (g: number): [number, number, number, number] => [-0.4 - g, 0.4 + g, -0.3 - g, 0.3 + g];
const roundArm = (s: 1 | -1, g: number): [number, number, number, number] => [(s > 0 ? 0.4 : -0.8) - g, (s > 0 ? 0.8 : -0.4) + g, -0.3 - g, 0.1 + g];
const arm = (s: 1 | -1) => (s > 0 ? 'arm-left' : 'arm-right');

const PATTERNS: Readonly<Record<string, Pattern>> = {
  checks: (cloth, second, lift, sleeve) => {
    const half = mix(cloth, second, 0.55);
    const strip = (x: number, y0: number, y1: number, w: number, colour: number, up: number, bone: QuadPart['bone'], front: number, back: number): Part[] =>
      [false, true].map((behind) => ({ kind: 'quad', bone, centre: [x, (y0 + y1) / 2, behind ? back - up : front + up], width: w, height: y1 - y0, tile: 'solid', colour, behind }));
    const rows = [1.18, 1.44, 1.7];
    const [front, back] = [0.3 + lift, -0.3 - lift];
    return [
      ...rows.map((y) => bands('torso', round(lift), 0.07 + lift, [y, y + 0.1], [half], true)),
      ...[-0.22, 0, 0.22].flatMap((x) => [...strip(x, 1.06, 1.88, 0.1, half, 0.003, 'torso', front, back), ...rows.flatMap((y) => strip(x, y, y + 0.1, 0.1, second, 0.006, 'torso', front, back))]),
      ...mirrored((s) => {
        const [, , z0, z1] = roundArm(s, Math.min(lift, SLEEVE) + 0.002);
        const on = rows.filter((y) => y > sleeve + 0.05);
        return sleeve > 1.8 ? [] : [...on.map((y) => bands(arm(s), roundArm(s, Math.min(lift, SLEEVE) + 0.002), 0.06 + Math.min(lift, SLEEVE), [y, y + 0.1], [half], true)), ...strip(s * 0.6, sleeve + 0.1, 1.88, 0.1, half, 0.003, arm(s), z1, z0), ...on.flatMap((y) => strip(s * 0.6, y, y + 0.1, 0.1, second, 0.006, arm(s), z1, z0))];
      }),
    ];
  },
  zigzag: (_, second, lift) => {
    const [x, z, k] = [0.4 + lift, 0.3 + lift, 0.07 + lift];
    const path: [number, number][] = [];
    const run = (a: [number, number], b: [number, number], n: number): void => {
      for (let i = 0; i < n; i++) path.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
    };
    run([k - x, z], [x - k, z], 7);
    run([x - k, z], [x, z - k], 1);
    run([x, z - k], [x, k - z], 3);
    run([x, k - z], [x - k, -z], 1);
    run([x - k, -z], [k - x, -z], 7);
    run([k - x, -z], [-x, k - z], 1);
    run([-x, k - z], [-x, z - k], 3);
    run([-x, z - k], [k - x, z], 1);
    const at = (i: number, y: number): P3 => [path[i % path.length]![0], y + (i % 2 ? 0.13 : 0), path[i % path.length]![1]];
    const pos = path.flatMap((_p, i) => {
      const [a, b, c, d] = [at(i, 1.32), at(i + 1, 1.32), at(i + 1, 1.45), at(i, 1.45)];
      return [a, b, c, a, c, d].flat();
    });
    return [mesh(painted(pos, tinted(pos.length / 3, second)), undefined, 'torso')];
  },
  dots: (_, second, lift, sleeve) => {
    const z = 0.3 + lift;
    const spots = [1.16, 1.36, 1.56, 1.76].flatMap((y, i) => (i % 2 ? [-0.13, 0.13] : [-0.26, 0, 0.26]).map((x) => [x, y] as const));
    const on = [1.08, 1.3, 1.52, 1.74].filter((y) => y > sleeve + 0.08);
    return [
      dots('torso', spots.flatMap(([x, y]) => [{ p: [x, y, z], out: 'front' as const }, { p: [x, y, -z], out: 'back' as const }]), 0.055, second),
      ...(on.length && sleeve < 1.8 ? mirrored((s) => {
        const [x0, x1, z0, z1] = roundArm(s, Math.min(lift, SLEEVE) + 0.002);
        const at = on.flatMap((y, i) => {
          const x = s * (i % 2 ? 0.52 : 0.68);
          const side: P3 = [s > 0 ? x1 : x0, y, i % 2 ? 0 : -0.2];
          return [{ p: [x, y, z1] as P3, out: 'front' as const }, { p: [x, y, z0] as P3, out: 'back' as const }, { p: side, out: s > 0 ? ('right' as const) : ('left' as const) }];
        });
        return [dots(arm(s), at, 0.05, second)];
      }) : []),
    ];
  },
  rainbow: (_, _second, lift, sleeve) => {
    const edges = Array.from({ length: 7 }, (_, i) => 1.2 + i * 0.085);
    const from = edges.findIndex((y) => y > sleeve + 0.05);
    return [
      bands('torso', round(lift), 0.07 + lift, edges, RAINBOW, true),
      ...(from >= 0 && from < 6 ? mirrored((s) => [bands(arm(s), roundArm(s, Math.min(lift, SLEEVE) + 0.002), 0.06 + Math.min(lift, SLEEVE), edges.slice(from), RAINBOW.slice(from), true)]) : []),
    ];
  },
};
