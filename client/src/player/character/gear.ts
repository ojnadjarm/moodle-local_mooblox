import { Vector3 } from 'three';
import { limb, skin } from '../../world/loft';
import { CLOTH } from './catalog';
import { hairParts } from './hair';
import { accent, block, box, mirrored, shade, type MeshPart, type Part, type QuadPart } from './parts';
import { grandBack, straps } from './on-the-back';
import { ball, chunk, lock, mesh, onBone, strand } from './shapes';

const GOLD = 0xf6c445;
const INK = 0x2b2f3a;

/** The space a hairstyle takes where head gear goes (m): at the brow its sides, front and back, its sides at the ears, and its top. */
interface Room {
  readonly side: number;
  readonly front: number;
  readonly back: number;
  readonly ears: number;
  readonly top: number;
}
const rooms = new Map<string, Room>();

/** Measures hairstyle `id` once. Single locks that fly out are not followed: they fall over the gear. */
function roomOf(id: string): Room {
  let room = rooms.get(id);
  if (room) return room;
  let [side, front, back, ears, top] = [0.4, 0.4, 0.4, 0.4, 2.7];
  const add = (x: number, y: number, z: number): void => {
    const out = Math.abs(x);
    if (y > 2.45 && y < 2.58) {
      if (Math.abs(z) < 0.3 && out <= 0.6) side = Math.max(side, out);
      if (out < 0.35 && z <= 0.6) front = Math.max(front, z);
      if (out < 0.35 && z >= -0.62) back = Math.max(back, -z);
    }
    if (y > 2.1 && y < 2.4 && z > -0.2 && z < 0.24 && out <= 0.62) ears = Math.max(ears, out);
    if (out < 0.2 && Math.abs(z) < 0.12) top = Math.max(top, Math.min(y, 3.12));
  };
  for (const p of hairParts(id, 0, 0, 'none', false)) {
    if (p.kind === 'quad' || p.bone !== 'head') continue;
    if (p.kind === 'mesh') {
      const v = p.positions;
      for (let t = 0; t < v.length; t += 9) {
        for (let i = 0; i <= 4; i++) for (let j = 0; i + j <= 4; j++) add(...([0, 1, 2].map((k) => (v[t + k]! * i + v[t + 3 + k]! * j + v[t + 6 + k]! * (4 - i - j)) / 4) as [number, number, number]));
      }
      continue;
    }
    const steps = (a: number, b: number): number[] => Array.from({ length: 9 }, (_, i) => a + ((b - a) * i) / 8);
    for (const x of steps(p.min[0], p.max[0])) for (const y of steps(p.min[1], p.max[1])) for (const z of steps(p.min[2], p.max[2])) add(x, y, z);
  }
  room = { side, front, back, ears, top };
  rooms.set(id, room);
  return room;
}

/** A flat band over the head through `path` ([x, y]). */
function arch(path: readonly (readonly [number, number])[], colour: number): MeshPart {
  const rings = path.map(([x, y], i) => {
    const [a, b] = [path[Math.max(0, i - 1)]!, path[Math.min(path.length - 1, i + 1)]!];
    const n = new Vector3(a[1] - b[1], b[0] - a[0], 0).setLength(0.03);
    return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([up, side]) => new Vector3(x + n.x * up!, y + n.y * up!, side! * 0.05));
  });
  return mesh(skin(rings, colour));
}

/** A bandana, goggles or headphones over hairstyle `hair`. */
export function headParts(kind: string, colour: number, hair: string): Part[] {
  if (kind === 'none') return [];
  const room = roomOf(hair);
  if (kind === 'bandana') {
    const [x, front, back] = [room.side + 0.014, room.front + 0.014, room.back + 0.014];
    const spots: QuadPart[] = [-0.28, -0.14, 0, 0.14, 0.28].map((at, i) => ({ kind: 'quad', bone: 'head', centre: [at, 2.51 + (i % 2 ? 0.022 : -0.022), front + 0.004], width: 0.04, height: 0.04, tile: 'solid', colour: accent(colour) }));
    return [
      block('head', -x, x, 2.445, 2.575, -back, front, colour, 0.08),
      ...spots,
      ball([x + 0.03, 2.51, 0.02], 0.075, shade(colour, 0.85), 0),
      lock([x + 0.03, 2.5, 0.03], [x + 0.16, 2.4, 0.05], [x + 0.3, 2.22, 0.02], 0.085, colour),
      lock([x + 0.03, 2.5, 0], [x + 0.1, 2.34, -0.04], [x + 0.17, 2.1, -0.08], 0.08, shade(colour, 0.85)),
    ];
  }
  if (kind === 'goggles') {
    const [x, front, back] = [room.side + 0.014, room.front + 0.014, room.back + 0.014];
    return [
      block('head', -x, x, 2.49, 2.59, -back, front, shade(CLOTH['brown']!, 0.7), 0.08),
      box('head', -0.07, 0.07, 2.515, 2.575, front, front + 0.06, shade(colour, 0.8)),
      ...mirrored((s) => [
        mesh(limb([[s * 0.2, 2.55, front - 0.02, 0.17], [s * 0.2, 2.56, front + 0.1, 0.165]], colour, 8)),
        mesh(limb([[s * 0.2, 2.56, front + 0.08, 0.12], [s * 0.2, 2.56, front + 0.112, 0.12]], 0x7fe3ff, 8)),
      ]),
    ];
  }
  const [x, top] = [Math.max(0.5, room.ears + 0.03, room.side + 0.03), room.top + 0.06];
  return [
    arch([[-x - 0.05, 2.28], [-x - 0.04, top - 0.26], [-x * 0.6, top], [x * 0.6, top], [x + 0.04, top - 0.26], [x + 0.05, 2.28]], INK),
    mesh(limb([[-x * 0.5, top + 0.02, 0, 0.07], [x * 0.5, top + 0.02, 0, 0.07]], colour, 4)),
    ...mirrored((s) => [
      mesh(limb([[s * (room.ears - 0.02), 2.24, 0.02, 0.17], [s * (x + 0.02), 2.24, 0.02, 0.17]], INK, 8)),
      mesh(limb([[s * (x + 0.01), 2.24, 0.02, 0.21], [s * (x + 0.12), 2.24, 0.02, 0.18]], colour, 8)),
      mesh(limb([[s * (x + 0.11), 2.24, 0.02, 0.09], [s * (x + 0.135), 2.24, 0.02, 0.09]], accent(colour), 6)),
    ]),
  ];
}

/** A bag, cape or wings over a top that stands `thick` off the body. */
export function backParts(kind: string, colour: number, thick: number): Part[] {
  if (kind === 'none') return [];
  const grand = grandBack(kind, colour, thick);
  if (grand) return grand;
  const [front, back] = [0.3 + thick, -0.3 - thick];
  const dark = shade(colour, 0.76);
  if (kind === 'satchel') {
    return [
      block('torso', -0.2, 0.4, 0.92, 1.32, back - 0.22, back, colour, 0.05),
      box('torso', -0.21, 0.41, 1.14, 1.34, back - 0.245, back + 0.005, dark),
      ...[0, 0.2].map((x) => box('torso', x - 0.03, x + 0.03, 1.08, 1.3, back - 0.262, back - 0.22, accent(colour))),
      ...[0, 0.2].map((x) => box('torso', x - 0.04, x + 0.04, 1.07, 1.13, back - 0.272, back - 0.22, GOLD)),
      box('torso', -0.12, 0.12, 1.3, 1.46, back - 0.1, back - 0.04, CLOTH['blue']!),
      box('torso', -0.06, 0.24, 1.3, 1.41, back - 0.18, back - 0.12, CLOTH['red']!),
      onBone('torso', chunk(0.09, 1.02, 0.035, dark, [0.055, 1.5, front + 0.012], 1, 0.72)),
      onBone('torso', chunk(0.1, 0.12, 0.05, GOLD, [-0.12, 1.7, front + 0.014], 1, 0.72)),
      onBone('torso', chunk(0.09, 0.72, 0.035, dark, [-0.13, 1.62, back - 0.012], 1, 0.55)),
      ...[0.4 + thick].map((x) => box('torso', x - 0.02, x + 0.02, 1.08, 1.18, back - 0.02, front + 0.02, dark)),
    ];
  }
  return [
    block('torso', -0.34, 0.34, 1.02, 1.68, back - 0.34, back, colour, 0.1),
    block('torso', -0.36, 0.36, 1.54, 1.76, back - 0.37, back, dark, 0.1),
    block('torso', -0.25, 0.25, 1.07, 1.36, back - 0.44, back - 0.3, shade(colour, 0.9), 0.07),
    box('torso', -0.2, 0.2, 1.3, 1.325, back - 0.45, back - 0.4, GOLD),
    box('torso', 0.13, 0.16, 1.22, 1.31, back - 0.46, back - 0.42, GOLD),
    ...mirrored((s) => [box('torso', s * 0.18 - 0.03, s * 0.18 + 0.03, 1.44, 1.72, back - 0.385, back - 0.3, accent(colour))]),
    onBone('torso', strand([[-0.1, 1.74, back - 0.12, 0.025], [-0.08, 1.84, back - 0.12, 0.025], [0.08, 1.84, back - 0.12, 0.025], [0.1, 1.74, back - 0.12, 0.025]], INK)),
    onBone('torso', mesh(limb([[-0.4, 1.06, back - 0.18, 0.08], [-0.4, 1.36, back - 0.18, 0.08]], CLOTH['teal']!, 6))),
    onBone('torso', mesh(limb([[-0.4, 1.36, back - 0.18, 0.05], [-0.4, 1.43, back - 0.18, 0.05]], CLOTH['white']!, 6))),
    ...straps(front, back, 0.42 + thick, dark),
  ];
}
