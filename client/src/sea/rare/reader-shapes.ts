import { BufferGeometry, IcosahedronGeometry } from 'three';
import { paint } from '../../world/landmarks/shapes';
import { block, join, plate } from '../../world/loft';
import { star } from '../../world/props/prop-shapes';
import { seededRandom } from '../../world/random';

const STONE = [0x9a92b0, 0xa9a1bd, 0x8a82a2, 0xb5adc4] as const;
const [MOSS, LEAF, YOUNG, NIGHT, PAGE, GLOW, BLUE, GAP] = [0x6fa85c, 0x4f9a5a, 0x67b066, 0x35304f, 0xfff6e0, 0xffc65a, 0x1f62c4, 0x6f688a];

/** Where each part turns, over the water (m): hips, shoulders, neck; and the length of a leg and of half an arm. */
export const JOINT = { hip: [9.4, 37, 0], shoulder: [-15.5, 70, 0], neck: [0, 76, 3], leg: 50, arm: 24 } as const;

/** Cut stones laid in rows to a block of w x h x d round its middle, moss on top of it. */
function wall(w: number, h: number, d: number, rows: number, seed: number, moss = true): BufferGeometry[] {
  const rand = seededRandom(seed);
  const out: BufferGeometry[] = [block(w * 0.94, h * 0.97, d * 0.94, GAP, 0, 0, 0)];
  for (let r = 0; r < rows; r++) {
    const n = w < 14 ? 1 : 2 + (r % 2);
    let x = -w / 2;
    for (let i = 0; i < n; i++) {
      const s = n === 1 ? w : (w / n) * (i === n - 1 ? 1 : 0.85 + rand() * 0.3);
      const end = i === n - 1 ? w / 2 : Math.min(w / 2 - 3, x + s);
      const k = 0.97 + rand() * 0.05;
      const top = r === rows - 1 && moss;
      const c = STONE[Math.floor(rand() * 4)]!;
      out.push(block((end - x) * 0.985, (h / rows) * 0.975, d * k, (_, q) => (q.y > 0.7 && (top || rand() > 0.8) ? MOSS : c), (x + end) / 2, -h / 2 + (r + 0.5) * (h / rows), 0));
      x = end;
    }
  }
  return out;
}
const turn = (g: BufferGeometry[], x: number, y: number, z: number, rx: number, rz = 0, ry = 0): BufferGeometry[] => g.map((p) => p.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z));
const hang = (g: BufferGeometry[], h: number): BufferGeometry[] => g.map((p) => p.translate(0, -h / 2, 0));
const ball = (r: number, c: number, x: number, y: number, z: number): BufferGeometry => paint(new IcosahedronGeometry(r, 1).scale(1, 0.8, 1), c).translate(x, y, z);
const mouth = (s: number): BufferGeometry => plate([[s * 6, -7.4, 14.6], [s * 5.2, -8.8, 14.6], [0, -10.6, 14.6], [0, -8.9, 14.6]], 0.8, NIGHT);

/** The reader of the horizon (`far-shapes.ts`) on its feet, in the parts it moves, each round its own joint; it looks along +z, the sea is at y 0. */
export function readerParts(): Readonly<Record<'body' | 'head' | 'left' | 'right' | 'upper' | 'fore', BufferGeometry>> {
  const head = [
    ...wall(33, 29, 28, 3, 9, false),
    block(36, 8, 31, MOSS, 0, 17, -1.5), block(36, 19, 8, MOSS, 0, 8, -14), block(9, 7, 5, MOSS, -14, 12, 13), block(7, 5, 5, MOSS, 12, 12.5, 13),
    ...[-1, 1].flatMap((s) => [block(5.6, 8, 1.4, NIGHT, s * 7.6, 0.5, 14.3), block(2.1, 2.6, 0.5, 0xffffff, s * 7.6 + 1.2, 2.6, 15.2), mouth(s)]),
    // The tree on its head, older than the islands.
    block(2.4, 12, 2.4, 0x7a5570, -7, 26, -3), ball(9.5, LEAF, -8, 36, -3), ball(6.5, YOUNG, 0, 33, 0), ball(6, YOUNG, -15, 32, -1),
  ];
  const book = [block(5.6, 40, 30, PAGE, 0, 0, 0), ...[-1, 1].map((s) => block(1.8, 43, 33, BLUE, s * 3.7, 0, 0)), block(9.2, 43, 2, BLUE, 0, 0, -16.4), block(1, 56, 3.4, GLOW, 0, -8, 9), paint(star(8, 3.6), GLOW).rotateY(-Math.PI / 2).translate(-4.8, 3, 1)];
  const palm = [block(11, 11, 8, STONE[3], 0, 0, 0), ...[-3.9, 0, 3.9].map((x) => block(3, 7, 6, STONE[3], x, 8, 0)), block(3, 6, 5, STONE[3], -7, 2, 0)];
  return {
    body: join([
      ...turn(wall(38, 41, 22, 5, 5), 0, 56, 0, 0.05),
      // Its book, held under the other arm.
      ...turn(hang(wall(12, 24, 13, 2, 8), 24), 24.5, 73, 0, 0.5, 0.2), ...turn(hang(wall(11, 24, 12, 2, 10, false), 24), 28.5, 53, -8, -1.35, -0.12),
      ...turn(book, 17, 48, 19, 0.1, 0.12, 1.25), ...turn([block(13, 9, 12, STONE[3], 0, 0, 0)], 21, 27, 20, 0, 0.12),
    ]),
    head: join(turn(head, 0, 15, 0, 0)),
    left: join(hang(wall(15.5, JOINT.leg, 16, 4, 3), JOINT.leg)),
    right: join(hang(wall(15.5, JOINT.leg, 16, 4, 4), JOINT.leg)),
    upper: join(hang(wall(12, JOINT.arm, 13, 2, 6), JOINT.arm)),
    fore: join([...hang(wall(11, JOINT.arm, 12, 2, 7, false), JOINT.arm), ...turn(palm, 0, -JOINT.arm - 5, 0, 0, Math.PI)]),
  };
}

/** A gull gliding: two bent wings, 7 m across. */
export const gull = (): BufferGeometry => join([-1, 1].map((k) => plate([[0, 0, 0.5], [k * 2, 0.9, 0.2], [k * 4, 0.3, -0.7], [k * 2, 0.7, -0.5]], 0.12, 0xffffff)));

/** A page of its book, as tall as a child's arm is long: a little curled, lines on it and a star. */
export function pageShape(): BufferGeometry {
  const sheet = (w: number, h: number, x: number, y: number, up: number, c: number): BufferGeometry[] => [-1, 1].map((s) => plate([[x + (s * w) / 2, up + 0.1, y - h / 2], [x + (s * w) / 2, up + 0.1, y + h / 2], [x, up, y + h / 2], [x, up, y - h / 2]], 0.02, c));
  return join([
    ...sheet(0.95, 1.3, 0, 0, 0, PAGE),
    ...[0.12, 0.28, 0.44].map((y) => block(0.56, 0.02, 0.05, NIGHT, 0, 0.055, y)),
    paint(star(0.24, 0.03), GLOW).rotateX(-Math.PI / 2).translate(0, 0.06, -0.28),
  ]);
}
