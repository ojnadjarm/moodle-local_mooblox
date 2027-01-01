import { limb, loft, plate } from '../../world/loft';
import { lowerBody, upperBody, type Lower } from './outfit';
import { block, box, mirrored, shade, type BoneName, type Part } from './parts';
import { chunk, mesh, onBone } from './shapes';

const INK = 0x2b2f3a;
const HORN = 0xfff3d6;
const WHITE = 0xffffff;

/** What a suit needs to know of the kid in it. */
export interface Inside {
  readonly skin: number;
  readonly hair: number;
  /** No lock shows under the hood of a kid without hair. */
  readonly bald: boolean;
  /** The hair is under cloth: a band of it shows, no locks. */
  readonly wrapped: boolean;
  readonly blade: string;
  readonly bladeColour: number;
  /** The hood is over the head, not down on the back. */
  readonly hooded: boolean;
  /** Something hangs on the back: no fin there, and the tail only without a cape. */
  readonly back: boolean;
  readonly tail: boolean;
}

/** An animal: its belly, its paws, and what is its own on the hood, the back and the tail. */
interface Animal {
  readonly belly: number;
  /** A belly of plates, not one patch. */
  readonly plates?: boolean;
  readonly claw: number;
  /** Hands and feet in this shade of the suit. */
  readonly paw: number;
  readonly hood: (c: number) => Part[];
  readonly spine?: (c: number) => Part[];
  readonly tail: (c: number) => Part[];
}

const on = (bone: BoneName, ...g: Parameters<typeof mesh>[0][]): Part[] => g.map((x) => mesh(x, undefined, bone));
/** The fins of a dragon: orange, or teal on a warm one. */
const finOf = (c: number): number => ((c >> 16) & 255) > 200 && (c & 255) < 110 ? 0x2fa39a : 0xf0803a;

const SUITS: Readonly<Record<string, Animal>> = {
  dragon: {
    belly: 0xf7e7a6,
    plates: true,
    claw: HORN,
    paw: 1,
    hood: (c) => {
      const [dark, fin] = [shade(c, 0.7), finOf(c)];
      return [
        ...on('head', loft([{ z: 0.3, y: 2.78, w: 0.42, h: 0.18 }, { z: 0.6, y: 2.72, w: 0.31, h: 0.14 }, { z: 0.84, y: 2.72, w: 0.26, h: 0.13 }, { z: 0.92, y: 2.72, w: 0.2, h: 0.08 }], c)),
        ...[[2.98, 0.1], [3.0, -0.26], [2.66, -0.54], [2.3, -0.56]].flatMap(([y, z]) => on('head', plate([[0, y! - 0.08, z! + 0.14], [0, y! + 0.24, z! - 0.1], [0, y! - 0.08, z! - 0.16]], 0.08, fin))),
        ...mirrored((s) => [
          box('head', s * 0.13 - 0.04, s * 0.13 + 0.04, 2.79, 2.86, 0.84, 0.91, dark),
          block('head', s * 0.33 - 0.15, s * 0.33 + 0.15, 2.93, 3.23, 0.22, 0.5, c, 0.06),
          ...on('head', plate([[s * 0.2, 2.98, 0.51], [s * 0.46, 2.98, 0.51], [s * 0.47, 3.22, 0.5], [s * 0.2, 3.1, 0.5]], 0.05, 0xffe14d)),
          box('head', s * 0.32 - 0.03, s * 0.32 + 0.03, 2.99, 3.19, 0.5, 0.55, INK),
          ...on('head',
            limb([[s * 0.14, 3.11, 0.48, 0.06], [s * 0.52, 3.28, 0.42, 0.06]], dark, 4),
            limb([[s * 0.3, 2.94, -0.1, 0.16], [s * 0.56, 3.26, -0.26, 0.13], [s * 0.66, 3.6, -0.22, 0.08], [s * 0.58, 3.86, -0.1, 0.015]], HORN, 5),
            plate([[s * 0.52, 2.7, -0.2], [s * 0.86, 2.92, -0.36], [s * 0.8, 2.62, -0.36], [s * 0.52, 2.46, -0.26]], 0.05, 0xf7e7a6)),
          ...[0.12, 0.24].map((x) => chunk(0.08, 0.13, 0.07, WHITE, [s * x, 2.56, 0.82 - x * 0.5], 0.2)),
        ]),
      ];
    },
    tail: (c) => [
      ...on('tail', limb([[0, 0.95, -0.24, 0.27], [0.12, 0.62, -0.72, 0.23], [0.5, 0.38, -0.92, 0.18], [0.92, 0.38, -0.74, 0.13], [1.12, 0.58, -0.5, 0.08], [1.18, 0.8, -0.4, 0.03]], c, 6)),
      ...([[0.16, 0.86, -0.8], [0.52, 0.57, -0.96], [0.9, 0.52, -0.76]] as const).flatMap(([x, y, z]) => on('tail', plate([[x - 0.12, y - 0.06, z], [x + 0.02, y + 0.2, z - 0.05], [x + 0.13, y - 0.08, z + 0.04]], 0.07, finOf(c)))),
      ...on('tail', plate([[1.18, 0.72, -0.4], [1.34, 0.9, -0.38], [1.2, 1.14, -0.4], [1.04, 0.92, -0.42]], 0.06, finOf(c))),
    ],
  },
  fox: {
    belly: 0xfff3e0,
    claw: INK,
    paw: 0.36,
    hood: (c) => [
      ...on('head', loft([{ z: 0.3, y: 2.74, w: 0.36, h: 0.15 }, { z: 0.62, y: 2.69, w: 0.17, h: 0.1 }, { z: 0.82, y: 2.68, w: 0.08, h: 0.06 }], (p, n) => (p.z > 0.4 && n.y < 0.3 ? 0xfff3e0 : c))),
      box('head', -0.07, 0.07, 2.69, 2.79, 0.77, 0.89, INK),
      ...mirrored((s) => [
        ...on('head',
          limb([[s * 0.32, 2.9, 0.02, 0.24, 0.55], [s * 0.37, 3.16, 0, 0.19, 0.5], [s * 0.42, 3.5, -0.02, 0.02, 0.5]], (p) => (p.y > 3.24 ? shade(c, 0.36) : c), 4),
          plate([[s * 0.24, 2.98, 0.16], [s * 0.44, 2.98, 0.15], [s * 0.4, 3.26, 0.11]], 0.03, 0xfff3e0),
          // Eyes shut: a fox asleep on the head.
          limb([[s * 0.16, 2.9, 0.445, 0.024], [s * 0.26, 2.86, 0.452, 0.024], [s * 0.36, 2.91, 0.445, 0.024]], INK, 3),
          plate([[s * 0.5, 2.5, 0.3], [s * 0.5, 2.12, 0.34], [s * 0.66, 2.16, 0.14], [s * 0.53, 2.56, 0.1]], 0.05, 0xfff3e0)),
      ]),
    ],
    tail: (c) => on('tail',
      limb([[0, 0.95, -0.24, 0.12], [0.08, 0.84, -0.56, 0.2], [0.24, 0.92, -0.86, 0.29], [0.42, 1.22, -1.02, 0.31]], c, 6),
      limb([[0.42, 1.22, -1.02, 0.315], [0.54, 1.54, -1.0, 0.22], [0.58, 1.82, -0.92, 0.02]], 0xfff3e0, 6)),
  },
  shark: {
    belly: 0xf3f6f8,
    claw: 0,
    paw: 0.82,
    hood: (c) => [
      ...on('head', loft([{ z: 0.3, y: 2.8, w: 0.45, h: 0.2 }, { z: 0.64, y: 2.78, w: 0.34, h: 0.14 }, { z: 0.96, y: 2.8, w: 0.12, h: 0.06 }], (_, n) => (n.y < -0.3 ? 0xf3f6f8 : c))),
      ...on('head', plate([[0, 2.96, 0.14], [0, 3.46, -0.34], [0, 2.94, -0.42]], 0.1, c)),
      // The child looks out between its teeth.
      ...[-0.3, -0.15, 0, 0.15, 0.3].map((x) => chunk(0.13, 0.15, 0.05, WHITE, [x, 2.53, 0.47], 0.1)),
      ...[-0.27, -0.09, 0.09, 0.27].map((x) => mesh(plate([[x - 0.065, 1.89, 0.44], [x + 0.065, 1.89, 0.44], [x, 2.01, 0.45]], 0.04, WHITE))),
      ...mirrored((s) => [
        ...on('head', limb([[s * 0.4, 2.84, 0.38, 0.085], [s * 0.47, 2.85, 0.4, 0.085]], INK, 6)),
        ...[0, 0.12, 0.24].map((z) => box('head', s > 0 ? 0.52 : -0.53, s > 0 ? 0.53 : -0.52, 2.2, 2.46, -0.3 + z, -0.26 + z, shade(c, 0.6))),
      ]),
    ],
    spine: (c) => [
      ...on('torso', plate([[0, 1.78, -0.3], [0, 1.66, -0.86], [0, 1.3, -0.34]], 0.1, c)),
    ],
    tail: (c) => on('tail',
      limb([[0, 0.95, -0.24, 0.25], [0, 0.84, -0.66, 0.19], [0, 0.84, -1.04, 0.09]], c, 6),
      plate([[0, 0.92, -0.9], [0, 1.44, -1.36], [0, 0.88, -1.14], [0, 0.5, -1.3], [0, 0.76, -0.94]], 0.08, shade(c, 0.9))),
  },
};

/** Where an arm's far side is. */
const arm = (s: 1 | -1): BoneName => (s > 0 ? 'arm-left' : 'arm-right');

/** An animal suit from hood to tail, over the whole kid; a running blade stays in sight. */
export function suitParts(id: string, c: number, w: Inside): Part[] {
  const a = SUITS[id]!;
  const paw = shade(c, a.paw);
  const legs: Lower = { bottom: 'trousers', colour: c, socks: 'none', socksColour: c, shoes: 'boots', shoeColour: paw, otherShoe: paw, blade: w.blade, bladeColour: w.bladeColour, under: false, loose: false };
  const runs = (s: 1 | -1): boolean => w.blade === 'both' || w.blade === (s > 0 ? 'left' : 'right');
  return [
    ...upperBody('longsleeve', c, c, w.skin, false),
    ...lowerBody(legs, w.skin),
    block('root', -0.45, 0.45, 0.82, 1.05, -0.34, 0.34, c, 0.08),
    ...(a.plates ? [1.1, 1.3, 1.5, 1.7] : []).map((y, i) => box('torso', -0.25 + (i % 2) * 0.02, 0.25 - (i % 2) * 0.02, y - 0.085, y + 0.085, 0.3, 0.335, i % 2 ? shade(a.belly, 0.93) : a.belly)),
    ...(a.plates ? [] : [onBone('torso', chunk(0.56, 0.86, 0.05, a.belly, [0, 1.46, 0.305], 1)), onBone('torso', chunk(0.44, 0.2, 0.05, a.belly, [0, 0.98, 0.345], 0.5))]),
    ...mirrored((s) => [
      ...(a.paw < 1 ? [block(arm(s), (s > 0 ? 0.4 : -0.8) - 0.014, (s > 0 ? 0.8 : -0.4) + 0.014, 0.9, 1.16, -0.314, 0.114, paw, 0.07)] : []),
      ...(a.claw ? [...[0.48, 0.6, 0.72].map((x) => onBone(arm(s), chunk(0.07, 0.12, 0.09, a.claw, [s * x, 0.9, 0.12], 0.4))), ...(runs(s) ? [] : [0.09, 0.2, 0.31].map((x) => onBone(s > 0 ? 'leg-left' : 'leg-right', chunk(0.07, 0.1, 0.1, a.claw, [s * x, 0.07, 0.28], 0.6))))] : []),
    ]),
    ...(w.back ? [] : (a.spine?.(c) ?? [])),
    ...(w.tail ? a.tail(c) : []),
    ...(w.hooded ? hood(c, w, a) : [block('torso', -0.36, 0.36, 1.62, 1.96, -0.5, -0.3, shade(c, 0.9), 0.08)]),
  ];
}

/** The hood round the face, and what shows of the hair in it. */
function hood(c: number, w: Inside, a: Animal): Part[] {
  const locks = w.wrapped ? [box('head', -0.4, 0.4, 2.44, 2.6, 0.39, 0.42, w.hair)] : w.bald ? [] : ([[-0.24, 2.42, 0.06], [0, 2.38, 0.08], [0.24, 2.44, 0.04]] as const).map(([x, tip, to], i) => chunk(0.24, 2.62 - tip, 0.08, i % 2 ? shade(w.hair, 0.93) : w.hair, [x + to / 2, (tip + 2.62) / 2, 0.42], 0.45, to * 2));
  return [
    ...locks,
    block('head', -0.52, 0.52, 2.56, 3.0, -0.54, 0.44, c, 0.14),
    block('head', -0.51, 0.51, 1.66, 2.6, -0.56, -0.1, c, 0.1),
    ...mirrored((s) => [box('head', s > 0 ? 0.4 : -0.52, s > 0 ? 0.52 : -0.4, 1.74, 2.58, -0.2, 0.42, c)]),
    ...a.hood(c),
  ];
}
