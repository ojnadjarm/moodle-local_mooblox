import type { BeastKind } from '../beasts';
import { pose, type Pose, type PoseSpec, type Turn } from './rig';

export type PoseName =
  | 'stand' | 'sit' | 'lie' | 'sleep' | 'peek' | 'bow' | 'leap' | 'stalk' | 'dive' | 'reach' | 'roll' | 'huddle' | 'show';

/** What a pair of ears, or a young dragon's wings, does: at rest, listening or half open, laid back or spread. */
interface Ears {
  readonly rest: Turn;
  readonly up: Turn;
  readonly back: Turn;
  readonly wide: Turn;
}
const EARS: Ears = { rest: [0, 0, 0], up: [-0.15, 0.1, 0], back: [0.3, -0.7, -0.35], wide: [0, 0.15, -0.2] };
const WINGS: Ears = { rest: [1.0, 0, 0.35], up: [0.75, 0, 0.55], back: [1.15, 0, 0.25], wide: [0.1, 0, 0.25] };

/** The poses of what walks on four legs. */
const four = (e: Ears): Record<PoseName, PoseSpec> => ({
  stand: { ears: e.rest, tail: [0, 0.1, 0], tip: [0, 0.3, 0] },
  sit: { y: -0.15, nod: -0.62, arms: [0, 0.6, 0], legs: [0.3, -0.85, 0, 0.62], head: [0, 0.6, 0], ears: e.up, tail: [-0.85, 0.5, 0], tip: [-1.0, 0.05, 0] },
  lie: { y: -0.3, arms: [0.06, -1.42, 0], legs: [0.35, -1.25, 0, 0.75], head: [0, 0.08, 0], ears: e.rest, tail: [-0.5, -0.1, 0], tip: [-0.7, 0.05, 0] },
  sleep: { y: -0.31, rump: [-0.95, 0, 0], head: [1.15, 0.38, 0.12], eyes: [0, 0, 0, 0.14], arms: [0.9, -1.45, 0, 0.3], legs: [0.9, -1.45, 0, 0.3], ears: e.back, tail: [-1.05, -0.16, 0], tip: [-1.0, 0, 0] },
  peek: { y: -0.31, rump: [-0.95, 0, 0], head: [0.55, -0.2, 0], arms: [0.9, -1.45, 0, 0.3], legs: [0.9, -1.45, 0, 0.3], ears: e.up, tail: [-1.05, -0.16, 0], tip: [-1.0, 0, 0] },
  bow: { y: -0.06, nod: 0.5, arms: [0, -1.75, 0], legs: [0, -0.5, 0], head: [0, -0.72, 0.1], ears: e.up, tail: [0, 0.65, 0], tip: [0, 0.35, 0] },
  leap: { arms: [0, -1.15, 0], legs: [0, 1.05, 0], head: [0, 0.1, 0], ears: e.back, tail: [0, 0.2, 0], tip: [0, 0.15, 0] },
  stalk: { y: -0.17, nod: 0.08, arms: [0, -0.35, 0, 0.72], legs: [0, 0.2, 0, 0.62], head: [0, 0.05, 0], ears: e.up, tail: [0, -0.1, 0], tip: [0, 0.1, 0] },
  dive: { y: 0, nod: 1.0, arms: [0, -0.6, 0, 0.5], legs: [0, -0.75, 0, 1.3], head: [0, 0.45, 0], ears: e.back, tail: [0, 0.35, 0], tip: [0, 0.3, 0] },
  reach: { y: 0.14, nod: -1.0, arms: [0, -0.55, 0], legs: [0, 1.0, 0, 0.9], head: [0, 0.55, 0], ears: e.up, tail: [0, 0.75, 0], tip: [0, 0.2, 0] },
  roll: { y: -0.16, roll: 2.7, arms: [0.1, -0.7, -0.3, 0.8], legs: [0.1, 0.6, -0.3, 0.8], head: [0.2, -0.25, 0.2], ears: e.wide, tail: [0.3, -0.2, 0], tip: [0.3, 0, 0] },
  huddle: { y: -0.27, arms: [0, -1.3, 0, 0.5], legs: [0.3, -1.2, 0, 0.6], head: [0, 0.34, 0], eyes: [0, 0, 0, 0.55], ears: e.back, tail: [-0.9, -0.12, 0], tip: [-1.0, 0, 0] },
  show: { y: 0.02, nod: -0.12, arms: [0, 0.12, 0], legs: [0, 0.12, 0], head: [0, -0.1, 0], ears: e.wide, tail: [0, 0.5, 0], tip: [0, 0.35, 0] },
});

const FOLD: PoseSpec = { arms: [0.25, -0.5, -1.38], legs: [1.75, 0, 0], tail: [0, 0, 0] };
const AIR: PoseSpec = { nod: 1.0, head: [0, -0.9, 0], tail: [0, 0.15, 0], ears: [0, -0.5, -0.2], arms: [-0.05, -0.9, 0.1], legs: [0.1, 0, 0] };
const OWL: Record<PoseName, PoseSpec> = {
  stand: FOLD,
  sit: { ...FOLD, head: [0, 0.05, 0.25] },
  lie: { ...FOLD, y: -0.03, head: [0, 0.1, 0], eyes: [0, 0, 0, 0.5] },
  sleep: { ...FOLD, y: -0.04, head: [0, 0.22, 0], eyes: [0, 0, 0, 0.1], ears: [0, -0.3, -0.25] },
  peek: { ...FOLD, head: [0, 0.05, 0.12], eyes: [0, 0, 0, 0.6] },
  bow: { ...FOLD, nod: 0.5, head: [0, -0.3, 0.35], ears: [0, 0.2, 0.1] },
  leap: AIR,
  stalk: { ...FOLD, nod: 0.35, head: [0, -0.2, 0] },
  dive: { ...AIR, nod: 1.45, arms: [0.55, -0.7, 0.7], legs: [0.6, 0, 0] },
  reach: { nod: 0.1, arms: [0.3, -0.3, 0.9], legs: [0.3, 0, 0.2], head: [0, -0.05, 0] },
  roll: FOLD,
  huddle: { ...FOLD, y: -0.05, head: [0, 0.3, 0], eyes: [0, 0, 0, 0.35], arms: [0.25, -0.5, -1.22], ears: [0, -0.5, -0.3] },
  show: { arms: [0.1, -0.25, 0.25], legs: [0.15, 0, 0.1], head: [0, 0, 0], ears: [0, 0.2, 0.1] },
};

const FLOAT: PoseSpec = { y: 0.14, arms: [0, 0, -0.1] };
const WHALE: Record<PoseName, PoseSpec> = {
  stand: FLOAT,
  sit: { y: 0.18, nod: -0.95, arms: [0, 0, 0.1], rump: [0, 0.35, 0], tail: [0, 0.3, 0] },
  lie: FLOAT,
  sleep: { y: 0.08, eyes: [0, 0, 0, 0.12], rump: [0, -0.18, 0], tail: [0, -0.2, 0], arms: [0, 0, -0.3] },
  peek: { y: 0.12, rump: [0, -0.1, 0], arms: [0, 0, -0.2] },
  bow: { y: -0.5, nod: 0.4, rump: [0, 0.5, 0], tail: [0, 0.35, 0] },
  leap: { arms: [0, 0, 0.45], rump: [0, 0.28, 0], tail: [0, 0.3, 0] },
  stalk: { y: -0.3 },
  dive: { y: -1.5, nod: 0.3, rump: [0, 0.3, 0] },
  reach: { y: 0.18, nod: -0.95, arms: [0, 0, 0.1], rump: [0, 0.35, 0] },
  roll: { y: 0.08, roll: 0.75, arms: [0, 0, 0.5], rump: [0.15, 0, 0] },
  huddle: FLOAT,
  show: { y: -0.35, nod: 0.5, rump: [0, 0.75, 0], tail: [0, 0.55, 0], arms: [0, 0, -0.2] },
};

const all = (specs: Record<PoseName, PoseSpec>, own: Partial<Record<PoseName, PoseSpec>> = {}): Readonly<Record<PoseName, Pose>> =>
  Object.fromEntries((Object.keys(specs) as PoseName[]).map((k) => [k, pose({ ...specs[k], ...own[k] })])) as Record<PoseName, Pose>;

export const POSES: Readonly<Record<BeastKind, Readonly<Record<PoseName, Pose>>>> = {
  fox: all(four(EARS)),
  // A bear sleeps on its belly, its chin on the grass.
  bear: all(four(EARS), {
    sleep: { y: -0.27, arms: [0.5, -1.45, 0], legs: [0.7, 1.35, 0, 0.8], head: [0.35, 0.28, 0.1], eyes: [0, 0, 0, 0.14], ears: EARS.back },
    peek: { y: -0.27, arms: [0.5, -1.45, 0], legs: [0.7, 1.35, 0, 0.8], head: [0.1, -0.15, 0], ears: EARS.up },
  }),
  dragon: all(four(WINGS)),
  owl: all(OWL),
  whale: all(WHALE),
};
