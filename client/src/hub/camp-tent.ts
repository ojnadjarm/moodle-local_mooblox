import { Color, Vector3, type BufferGeometry } from 'three';
import { lathe } from '../world/landmarks/shapes';
import { block, join, limb, painted, tag, type Paint } from '../world/loft';
import { PropColour } from '../world/props/prop-shapes';
import { Surface } from '../world/surfaces';

/** Half its width and its length, and its ridge (m). */
const [WIDE, LONG, HIGH] = [1.2, 1.25, 1.85];
const PANELS = 6;
const WOOD = 0x8a5636;

/** One sheet of canvas from corner to corner, seen from both sides; `inside` paints the back. */
function sheet(a: Vector3, b: Vector3, c: Vector3, d: Vector3, colour: number, inside: number): BufferGeometry {
  const [pos, col]: [number[], number[]] = [[], []];
  for (const [tris, k] of [[[a, b, c, a, c, d], new Color(colour)], [[a, c, b, a, d, c], new Color(inside)]] as const) for (const p of tris) pos.push(p.x, p.y, p.z), col.push(k.r, k.g, k.b);
  return painted(pos, col);
}

/** The camp's tent, its mouth to +z: striped canvas that sags from the ridge, crossed poles, its flaps tied back, a bedroll and a lantern inside. */
export function campTent(): { readonly solid: BufferGeometry[]; readonly trim: BufferGeometry[] } {
  // Down a side: how far out and how high; the cloth hangs in from a straight line.
  const fall = [[0, HIGH], [WIDE * 0.42, HIGH * 0.56], [WIDE, 0.06]] as const;
  const at = (side: number, k: number, z: number): Vector3 => new Vector3(side * fall[k]![0], fall[k]![1] - (k < 2 ? 0.07 * (1 - (z / LONG) ** 2) : 0), z);
  const canvas: BufferGeometry[] = [];
  for (const side of [-1, 1]) for (let i = 0; i < PANELS; i++) for (const k of [0, 1]) {
    const [z0, z1] = [-LONG + (i / PANELS) * 2 * LONG, -LONG + ((i + 1) / PANELS) * 2 * LONG];
    const [c, dark] = i % 2 ? [0xfff1d6, 0xb9a586] : [0x1f9c94, 0x17645f];
    const [a, b, d, e] = [at(side, k, z0), at(side, k, z1), at(side, k + 1, z1), at(side, k + 1, z0)];
    canvas.push(side > 0 ? sheet(a, b, d, e, c!, dark!) : sheet(b, a, e, d, c!, dark!));
  }
  // The back closed; in front a flap each side, turned out and tied.
  for (const side of [-1, 1]) {
    const back = [at(side, 0, -LONG), at(side, 1, -LONG), at(side, 2, -LONG), new Vector3(0, 0.06, -LONG)] as const;
    canvas.push(side < 0 ? sheet(...back, 0x1f9c94, 0x17645f) : sheet(back[0], back[3], back[2], back[1], 0x1f9c94, 0x17645f));
    const [top, foot, mid] = [at(side, 0, LONG), at(side, 2, LONG), at(side, 1, LONG)];
    canvas.push(sheet(top, mid, mid.clone().add(new Vector3(side * 0.16, -0.05, 0.3)), top, 0xfff1d6, 0xe9d4ac), sheet(mid, foot, foot.clone().add(new Vector3(side * 0.22, 0, 0.26)), mid.clone().add(new Vector3(side * 0.16, -0.05, 0.3)), 0xfff1d6, 0xe9d4ac));
  }
  const pole = (...path: [number, number, number, number][]): BufferGeometry => tag(limb(path, WOOD, 5), Surface.wood);
  const poles = [-1, 1].flatMap((z) => [-1, 1].map((s) => pole([s * (WIDE + 0.06), 0, z * (LONG + 0.03), 0.045], [-s * 0.16, HIGH + 0.24, z * (LONG + 0.03 + s * 0.03), 0.035])));
  const rolled: Paint = (p, n) => (Math.abs(n.z) > 0.8 ? 0xffe0c4 : Math.abs(Math.abs(p.z) - 0.3) < 0.08 ? 0x8a3b32 : 0xe8604c);
  const rope = (x: number, z: number): BufferGeometry => limb([[x * 0.5, HIGH * 0.56, z * LONG, 0.014], [x * (WIDE + 0.75), 0.05, z * (LONG + 0.15), 0.014]], 0xe6d3a6, 3);
  return {
    solid: [tag(join(canvas), Surface.cloth)],
    trim: [join([
      ...poles, pole([0, HIGH + 0.02, -LONG - 0.18, 0.04], [0, HIGH + 0.02, LONG + 0.18, 0.04]),
      tag(block(WIDE * 1.7, 0.04, LONG * 1.9, 0xa98a62, 0, 0.03, 0), Surface.cloth),
      limb([[-0.5, 0.22, -0.72, 0.19], [-0.5, 0.22, -0.38, 0.2], [-0.5, 0.22, -0.22, 0.2], [-0.5, 0.22, 0.22, 0.2], [-0.5, 0.22, 0.38, 0.2], [-0.5, 0.22, 0.6, 0.19]], rolled, 8),
      block(0.5, 0.14, 0.34, 0xfff1d6, 0.42, 0.12, -0.72, 0.85),
      ...[-1, 1].flatMap((x) => [-1, 1].flatMap((z) => [rope(x, z), pole([x * (WIDE + 0.72), 0.14, z * (LONG + 0.15), 0.03], [x * (WIDE + 0.78), -0.08, z * (LONG + 0.15), 0.02])])),
      lathe([[0.1, 0.06], [0.12, 0.1], [0.09, 0.12]], 6, 0x3a4250, 0.42, 0, 0.35, false), lathe([[0.08, 0.12], [0.1, 0.2], [0.07, 0.3]], 6, PropColour.lamp, 0.42, 0, 0.35, false), lathe([[0.11, 0.3], [0.05, 0.37], [0, 0.39]], 6, 0x3a4250, 0.42, 0, 0.35, false),
    ])],
  };
}
