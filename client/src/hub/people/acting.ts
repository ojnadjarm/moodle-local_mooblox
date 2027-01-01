import { ease } from '../../world/trades/people';
import { BUILD, P, POSE, pose, type Pose } from './figure';
import { COOK, FISHER, GARDENER, KEEPER, LAMPLIGHTER, type Trade } from './folk';
import type { Act } from './rounds';

/** How each of them moves: walking, sitting and every kind of work, as poses over the time it has taken. Pure. */

const { sin, cos, PI, max, abs } = Math;
/** Half a step (m), and the metres of two. */
const STEP = 0.37;
export const STRIDE = STEP * 2 / 0.58;

const set = (o: Pose, k: number, x: number, y: number, z: number): void => void ((o[k] = x), (o[k + 1] = y), (o[k + 2] = z));
const REST = pose({});
/** 1 between `a` and `b` of every `every` s, eased over `soft`. */
const span = (t: number, every: number, a: number, b: number, soft = 0.5): number => {
  const k = t % every;
  return ease((k - a) / soft) * (1 - ease((k - b) / soft));
};

/** What is in the hands: tool `k` in hand `s`, `size` big. */
export type Held = readonly (readonly [tool: number, hand: 0 | 1, size: number])[];

/** What each carries on the way. */
const CARRY: Readonly<Record<Trade, { readonly held: Held; hands(o: Pose, swing: number): void }>> = {
  lamplighter: { held: [[LAMPLIGHTER.match, 0, 1], [LAMPLIGHTER.rag, 1, 1]], hands: (o) => (set(o, P.handL, -0.5, 1.5, 0.3), set(o, P.aimL, -0.12, 0.72, -0.62)) },
  cook: { held: [[COOK.basket, 0, 1], [COOK.ladle, 1, 1]], hands: (o, w) => (set(o, P.handL, -0.62, 1.2, 0.14 + w * 0.06), set(o, P.handR, 0.5, 1.42, 0.38 - w * 0.07), set(o, P.aimR, -0.15, -1, 0.25)) },
  gardener: { held: [[GARDENER.can, 0, 1]], hands: (o, w) => (set(o, P.handL, -0.6, 1.02, 0.12 + w * 0.06), set(o, P.aimL, -0.1, 1, 0)) },
  keeper: { held: [[KEEPER.book, 0, 1]], hands: (o) => (set(o, P.handL, -0.45, 1.28, 0.3), set(o, P.aimL, 0.3, 1, 0.1)) },
  fisher: { held: [[FISHER.net, 0, 0.5]], hands: (o, w) => (set(o, P.handL, -0.52, 1.25, 0.32 + w * 0.03), set(o, P.handR, 0.48, 1.06, 0.12 - w * 0.2)) },
};
/** With the broom, the umbrella or the rod along, by the work they go to or come from. */
const ALONG: Partial<Record<Act, { readonly held: Held; hands(o: Pose, swing: number): void }>> = {
  sweep: { held: [[GARDENER.broom, 0, 1]], hands: (o) => (set(o, P.handL, -0.5, 1.5, 0.32), set(o, P.aimL, 0.08, -0.72, 0.6)) },
  read: { held: [[GARDENER.book, 0, 0.8]], hands: (o) => (set(o, P.handL, -0.3, 1.5, 0.36), set(o, P.aimL, 0.5, 1, 0)) },
  soup: { held: [], hands: () => undefined },
  gauge: { held: [[KEEPER.umbrella, 0, 1]], hands: (o) => (set(o, P.handL, -0.3, 1.62, 0.42), set(o, P.aimL, 0.14, 1, -0.12)) },
  stars: { held: [[KEEPER.spyglass, 0, 1]], hands: (o) => (set(o, P.handL, -0.45, 1.3, 0.3), set(o, P.aimL, 0.3, 1, 0.2)) },
  fish: { held: [[FISHER.rod, 0, 1]], hands: (o) => (set(o, P.handL, -0.5, 1.45, 0.3), set(o, P.aimL, -0.1, 0.9, -0.45)) },
};

/** What is held, walking to work `act` (`busy` false) or doing it. */
export function held(trade: Trade, act: Act, busy: boolean): Held {
  return (busy ? WORK[act].held : undefined) ?? (ALONG[act] ?? CARRY[trade]).held;
}

/** On the way: `walked` m so far, at `go` (0..1) of the pace. */
export function walkPose(o: Pose, trade: Trade, act: Act, walked: number, go: number, t: number): void {
  o.set(REST);
  const phase = (walked / STRIDE) % 1;
  for (const s of [0, 1]) {
    const q = (phase + s * 0.5) % 1;
    const foot = P.footL + s * 3;
    const x = (s ? 1 : -1) * (0.18 - 0.03 * go);
    if (q < 0.58) {
      const k = q / 0.58;
      set(o, foot, x, max(0, k - 0.72) * 0.34 * go, STEP * (1 - 2 * k) * go);
      o[P.toeL + s] = (k < 0.16 ? -0.3 * (1 - k / 0.16) : max(0, k - 0.68) * 1.9) * go;
    } else {
      const k = (q - 0.58) / 0.42;
      set(o, foot, x, (0.095 * (1 - k) + 0.17 * sin(k * PI)) * go, STEP * (2 * ease(k) - 1) * go);
      o[P.toeL + s] = (0.6 * (1 - k) * (1 - k) - 0.3 * k * k) * go;
    }
  }
  const swing = cos(phase * PI * 2) * go;
  const breath = sin(t * 1.9) * 0.008;
  set(o, P.hip, sin(phase * PI * 2) * 0.035 * go, BUILD.hip - 0.012 - (0.055 + 0.03 * cos(phase * PI * 4)) * go + breath, 0);
  o[P.lean] = 0.05 * go, o[P.twist] = swing * 0.11;
  set(o, P.handL, -0.5, 1.07, 0.1 - swing * 0.3), set(o, P.handR, 0.5, 1.07, 0.1 + swing * 0.3);
  (ALONG[act] ?? CARRY[trade]).hands(o, swing);
}

/** Seated on a seat `h` over the feet's ground, the lap flat. */
function seated(o: Pose, h: number, wide = 0.2, swing = 0): void {
  const hip = h + 0.16;
  set(o, P.hip, 0, hip, 0);
  for (const s of [0, 1]) {
    // Feet that do not reach the ground dangle.
    const low = max(0, hip - 0.17 - BUILD.shin - BUILD.ankle);
    const k = low > 0.05 ? sin(swing + s * 2) * 0.07 : 0;
    set(o, P.footL + s * 3, (s ? 1 : -1) * wide, low, 0.52 + k);
    o[P.toeL + s] = low > 0.05 ? 0.25 + k : 0;
  }
}

interface Work { readonly held: Held; pose(o: Pose, t: number, seat: number): void }
const breathe = (o: Pose, t: number): void => void (o[P.hip + 1]! += sin(t * 1.8) * 0.01 - 0.012);

const WORK: Readonly<Record<Act, Work>> = {
  // The rag goes round the glass; now and then a step back to see whether it shines.
  polish: { held: CARRY.lamplighter.held, pose(o, t) {
    const back = span(t, 19, 7.5, 9.6) + span(t, 19, 16.2, 18.4);
    const a = t * 4.4;
    breathe(o, t);
    set(o, P.handL, -0.56, 1.1, 0.22), set(o, P.aimL, -0.06, 1, -0.02);
    set(o, P.handR, 0.1 + cos(a) * 0.13 + back * 0.4, 1.56 + sin(a) * 0.14 - back * 0.4, 0.72 - back * 0.42);
    o[P.lean] = 0.13 - back * 0.2, o[P.twist] = -0.14 + cos(a) * 0.02 + back * 0.14, o[P.nod] = -0.02, o[P.yaw] = sin(t * 2.1) * 0.12 * back;
  } },
  light: { held: [[LAMPLIGHTER.match, 0, 1]], pose(o, t) {
    breathe(o, t);
    const up = ease(t / 0.5);
    set(o, P.handL, -0.3, 1.4 - 0.08 * up, 0.24 + 0.05 * up), set(o, P.aimL, 0.26, 0.52, 0.8);
    set(o, P.handR, 0.3, 1.1, 0.28);
    o[P.lean] = 0.08, o[P.twist] = 0.16, o[P.nod] = -0.12;
  } },
  // By night a hand at the glass, a look up at the sky, a look down the street.
  tend: { held: [[LAMPLIGHTER.match, 0, 1], [LAMPLIGHTER.rag, 1, 1]], pose(o, t) {
    const a = span(t, 24, 1, 7, 0.8);
    const sky = span(t, 24, 9, 14, 1);
    breathe(o, t);
    set(o, P.handL, -0.52, 1.12, 0.26), set(o, P.aimL, -0.05, 1, 0);
    set(o, P.handR, 0.5 - 0.38 * a + cos(t * 3) * 0.08 * a, 1.08 + 0.58 * a + sin(t * 3) * 0.08 * a, 0.14 + 0.56 * a);
    o[P.lean] = 0.1 * a - 0.05 * sky, o[P.nod] = -0.42 * sky, o[P.yaw] = 0.5 * sky + sin(t * 0.5) * 0.5 * (1 - a) * (1 - sky);
  } },
  // Bends down, pulls, up it comes, a look at it, into the basket.
  pick: { held: [[COOK.basket, 0, 1], [COOK.carrot, 1, 1]], pose(o, t) {
    const k = t % 6;
    const down = ease((k - 0.3) / 1.1) * (1 - ease((k - 2.9) / 0.9));
    const pull = k > 1.5 && k < 2.9 ? abs(sin((k - 1.5) * 6.5)) : 0;
    const show = ease((k - 3.1) / 0.7) * (1 - ease((k - 4.5) / 0.5));
    const drop = ease((k - 4.6) / 0.5) * (1 - ease((k - 5.3) / 0.5));
    breathe(o, t);
    set(o, P.hip, 0, BUILD.hip - 0.012 - down * 0.34, -down * 0.24);
    o[P.lean] = down * 1.02 - pull * 0.05, o[P.nod] = down * 0.62 - show * 0.02 + drop * 0.25, o[P.twist] = drop * 0.24, o[P.yaw] = drop * 0.3;
    set(o, P.handL, -0.6, 1.1 - down * 0.18, 0.16 + down * 0.12);
    set(o, P.handR, 0.42 - down * 0.24 - show * 0.24 - drop * 0.6, 1.06 - down * (0.58 - pull * 0.07) + show * 0.66 + drop * 0.36, 0.14 + down * 0.66 + show * 0.42 + drop * 0.24);
    set(o, P.footL, -0.24, 0, 0.1), set(o, P.footR, 0.24, 0, -0.06);
  } },
  // Round and round the pot; every so often a taste, and a nod.
  stir: { held: [[COOK.ladle, 1, 1]], pose(o, t) {
    const taste = span(t, 13, 8.6, 11.2, 0.7);
    const good = span(t, 13, 10, 12, 0.3);
    const a = t * 2.5;
    breathe(o, t);
    set(o, P.handL, -0.3, 1.32, 0.52);
    set(o, P.handR, 0.34 + cos(a) * 0.1 * (1 - taste) + taste * 0.04, 1.82 + taste * 0.6, 0.72 + sin(a) * 0.08 * (1 - taste) - taste * 0.18);
    set(o, P.aimR, 0.5 + cos(a) * 0.1 + taste * 0.16, 1, -0.3 + sin(a) * 0.1 + taste * 0.3);
    o[P.lean] = 0.12 - taste * 0.08, o[P.nod] = 0.24 - taste * 0.28 + good * abs(sin(t * 5)) * 0.14, o[P.twist] = cos(a) * 0.04;
  } },
  water: { held: [[GARDENER.can, 1, 1]], pose(o, t) {
    const pour = pouring(t);
    breathe(o, t);
    const side = sin(t * 0.7) * 0.2 * pour;
    set(o, P.handR, 0.3 - pour * 0.12 + side, 1.06 + pour * 0.3, 0.2 + pour * 0.34), set(o, P.aimR, 0, 1 - pour * 0.28, 0.62 * pour);
    set(o, P.handL, -0.42 + pour * 0.1, 1.12, 0.2);
    o[P.lean] = 0.2 * pour, o[P.nod] = 0.34 * pour - 0.1 * (1 - pour), o[P.yaw] = side * 0.6, o[P.twist] = side * 0.5;
  } },
  // Long strokes across; then both hands on the top, for a breath.
  sweep: { held: [[GARDENER.broom, 0, 1]], pose(o, t) {
    const lean = span(t, 16, 12, 15.2, 0.6);
    const [a, b] = [stroke(t) * (1 - lean), 1 - lean];
    breathe(o, t);
    set(o, P.handL, -0.3 * b + a * 0.2, 1.06 + lean * 0.38, 0.42);
    const foot = [a * 0.72, 0.1, 0.82] as const;
    set(o, P.aimL, (o[P.handL]! - foot[0]) * b, lean + b, (o[P.handL + 2]! - foot[2]) * b * 0.8);
    set(o, P.handR, 0.12 * b - 0.02 + a * 0.04, 1.06 + 0.42 * b + lean * 0.42, 0.34 + lean * 0.08);
    o[P.twist] = a * 0.24, o[P.lean] = 0.16 * b + 0.06, o[P.nod] = 0.28 * b - 0.05, o[P.yaw] = a * 0.1 + lean * sin(t * 1.1) * 0.5;
    set(o, P.footL, -0.24, 0, 0.14), set(o, P.footR, 0.22, 0, -0.1);
  } },
  // A page turned, a laugh at what it says, a look at the rain.
  read: { held: [[GARDENER.book, 0, 1]], pose(o, t) {
    const turn = span(t, 11, 7, 7.5, 0.35);
    const out = span(t, 23, 15, 18, 0.8);
    const laugh = span(t, 23, 9, 10.6, 0.3) * abs(sin(t * 9)) * 0.035;
    breathe(o, t);
    set(o, P.handL, -0.1, 1.46 + laugh, 0.52), set(o, P.aimL, 0, 0.86, 0.5);
    set(o, P.handR, 0.24 - turn * 0.42, 1.44 + turn * 0.12 + laugh, 0.56);
    o[P.nod] = 0.36 - out * 0.56 + laugh * 2, o[P.yaw] = sin(t * 1.5) * 0.06 + out * 0.3, o[P.lean] = -0.03;
    set(o, P.footR, 0.1, 0, 0.16);
  } },
  soup: { held: [[GARDENER.bowl, 0, 1], [GARDENER.spoon, 1, 1]], pose(o, t, seat) {
    const sip = span(t, 4.6, 1.5, 2.6, 0.55);
    seated(o, seat);
    const h = o[P.hip + 1]!;
    set(o, P.handL, -0.13, h + 0.34, 0.5);
    set(o, P.handR, 0.2 - sip * 0.02, h + 0.56 + sip * 0.38, 0.5 - sip * 0.06);
    set(o, P.aimR, -0.5, -0.6 + sip * 0.75, sip * -0.1);
    o[P.lean] = 0.1, o[P.nod] = 0.24 - sip * 0.18, o[P.hip + 1]! += sin(t * 1.8) * 0.006;
  } },
  // Reads the glass, writes it down, reads again.
  note: { held: [[KEEPER.book, 0, 1], [KEEPER.pencil, 1, 1]], pose(o, t) {
    const write = span(t, 8, 2.6, 6.6, 0.6);
    breathe(o, t);
    set(o, P.handL, -0.14, 1.42, 0.5), set(o, P.aimL, 0, 0.92, 0.38);
    set(o, P.handR, 0.32 - write * (0.2 + sin(t * 2.3) * 0.05), 1.3 + write * (0.12 + sin(t * 13) * 0.014), 0.36 + write * 0.06), set(o, P.aimR, 0.35, 0.8, -0.5);
    o[P.nod] = 0.06 + write * 0.4, o[P.lean] = 0.1 * (1 - write), o[P.yaw] = 0.05;
  } },
  // A hand over the eyes, along the sky; then it goes in the book.
  clouds: { held: [[KEEPER.book, 0, 1], [KEEPER.pencil, 1, 0]], pose(o, t) {
    const look = span(t, 13, 0.6, 7.4, 0.8);
    breathe(o, t);
    set(o, P.handL, -0.2, 1.38, 0.46), set(o, P.aimL, 0, 0.94, 0.34);
    set(o, P.handR, 0.3 - look * 0.02, 1.3 + look * 1.05, 0.38 + look * 0.1);
    o[P.nod] = 0.36 - look * 0.72, o[P.yaw] = look * sin(t * 0.8) * 0.62, o[P.twist] = look * sin(t * 0.8) * 0.16, o[P.lean] = -0.05 * look;
  } },
  // Under the umbrella, the glass held out into the wet and then up to the eyes.
  gauge: { held: [[KEEPER.umbrella, 0, 1], [KEEPER.glass, 1, 1]], pose(o, t) {
    const see = span(t, 12, 6.4, 10.4, 0.8);
    breathe(o, t);
    set(o, P.handL, -0.26, 1.6, 0.34), set(o, P.aimL, 0.12 + sin(t * 1.3) * 0.02, 1, -0.16 + sin(t * 1.7) * 0.02);
    set(o, P.handR, 0.86 - see * 0.62, 1.5 + see * 0.3, 0.72 - see * 0.06);
    o[P.twist] = -0.2 * (1 - see), o[P.yaw] = 0.34 * (1 - see) + 0.05, o[P.nod] = -0.3 * span(t, 24, 1, 5, 1) + 0.1 * see;
  } },
  // The long glass at one eye, slowly along the stars.
  stars: { held: [[KEEPER.spyglass, 0, 1]], pose(o, t) {
    const down = span(t, 20, 15, 18, 1);
    const [yaw, up] = [sin(t * 0.22) * 0.42, 0.62 + sin(t * 0.31) * 0.14];
    breathe(o, t);
    const k = 1 - down;
    o[P.twist] = yaw * k, o[P.yaw] = yaw * 0.4 * k, o[P.nod] = -up * k - 0.3 * down, o[P.lean] = -0.1 * k;
    // The eye's place, then along its look.
    const a = yaw;
    const [dx, dy, dz] = [sin(a) * cos(up), sin(up), cos(a) * cos(up)];
    set(o, P.handL, (0.12 + dx * 0.72) * k - 0.35 * down, (2.28 + dy * 0.72) * k + 1.35 * down, (0.06 + dz * 0.72) * k + 0.34 * down);
    set(o, P.aimL, dx + down * 0.4, dy + down, dz);
    set(o, P.handR, (0.24 + dx * 0.5) * k + 0.4 * down, (2.16 + dy * 0.5) * k + 1.2 * down, (0.06 + dz * 0.5) * k + 0.2 * down);
  } },
  // Needle down through the mesh and up again, the thread drawn tight.
  mend: { held: [[FISHER.net, 0, 1], [FISHER.needle, 1, 1]], pose(o, t, seat) {
    const k = (t % 2.6) / 2.6;
    const [pull, down] = [ease((k - 0.45) / 0.3) * (1 - ease((k - 0.85) / 0.15)), ease(k / 0.25) * (1 - ease((k - 0.4) / 0.2))];
    seated(o, seat, 0.3, t * 1.3);
    const h = o[P.hip + 1]!;
    set(o, P.handL, -0.28, h + 0.28 + sin(t * 1.2) * 0.02, 0.48), set(o, P.aimL, 0, 1, 0);
    set(o, P.handR, 0.16 + pull * 0.34, h + 0.42 - down * 0.13 + pull * 0.34, 0.5 - pull * 0.06), set(o, P.aimR, -0.6, -0.4 + pull * 0.9, 0.1);
    o[P.lean] = 0.14, o[P.nod] = 0.4 - 0.5 * span(t, 21, 15, 18, 0.8), o[P.yaw] = 0.45 * span(t, 21, 15, 18, 0.8);
  } },
  // Waits; a small lift of the rod, and waits again.
  fish: { held: [[FISHER.rod, 0, 1]], pose(o, t, seat) {
    const lift = span(t, 17, 11, 12.4, 0.5);
    seated(o, seat, 0.22);
    const h = o[P.hip + 1]!;
    set(o, P.handL, -0.06, h + 0.42 + lift * 0.08, 0.5), set(o, P.aimL, 0, 0.42 + lift * 0.34 + sin(t * 1.1) * 0.012, 0.9);
    set(o, P.handR, 0.1, h + 0.3 + lift * 0.06, 0.34);
    o[P.lean] = 0.08 - lift * 0.1, o[P.nod] = 0.2, o[P.yaw] = 0.12 * sin(t * 0.3);
  } },
};

/** How far the can is tipped. */
export const pouring = (t: number): number => span(t, 9, 1, 7, 0.7);
/** -1..1: where the broom is; it pushes one way and comes back over the ground. */
export const stroke = (t: number): number => cos((t / 1.7) * PI * 2);

/** At work `act` for `t` s, on a seat `seat` high (0: on foot). */
export function workPose(o: Pose, act: Act, t: number, seat: number): void {
  o.set(REST);
  WORK[act].pose(o, t, seat);
}

/** From `a` to `b` by `k` into `o`. */
export function blend(o: Pose, a: Pose, b: Pose, k: number): void {
  for (let i = 0; i < POSE; i++) o[i] = a[i]! + (b[i]! - a[i]!) * k;
}
