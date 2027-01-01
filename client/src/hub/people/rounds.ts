import { smooth, type Season } from '../../world/climate';
import type { Trade } from './folk';

/** Where each of the town's people works, the ways between, and what has them go: the hour, the sky, or the work done. In the port's frame (`hub-island-plan.ts`), pure. */

export type Act = 'polish' | 'light' | 'tend' | 'pick' | 'stir' | 'water' | 'sweep' | 'read' | 'soup' | 'note' | 'clouds' | 'gauge' | 'stars' | 'mend' | 'fish';

/** A place to work: the node it is at, what it faces, and, for who sits down there, the seat and how high it is over the ground. */
export interface Post {
  readonly node: string;
  readonly act: Act;
  readonly to: readonly [number, number];
  readonly seat?: readonly [number, number, number];
  /** How long (s) the work here takes before the next place has its turn. */
  readonly work: number;
  /** When a lamp's turn comes at dusk (0..1, `world/night.ts`). */
  readonly turn?: number;
}

/** The sky as one of them feels it. */
export interface Air {
  night: boolean;
  wet: boolean;
  /** Snow on the ground. */
  white: boolean;
  /** 0..1: how dark it is. */
  dark: number;
  season: Season;
}

export interface Beat {
  /** Steps of one pace, and how near they come to what they pass. */
  readonly pace: number;
  readonly nodes: Readonly<Record<string, readonly [number, number]>>;
  readonly ways: readonly (readonly string[])[];
  readonly posts: Readonly<Record<string, Post>>;
  /** The places that have their turn now, in order. */
  plan(air: Air): readonly string[];
}

const LAMPS = ['a', 'f', 'e', 'd', 'c', 'b'] as const;
const ROUND = ['a', 'b', 'e', 'f', 'd', 'c'] as const;
const lit = (n: string, [to, turn]: readonly [readonly [number, number], number]): Record<string, Post> => ({
  [n]: { node: n, act: 'polish', to, work: 19 }, [`${n}-dusk`]: { node: n, act: 'light', to, work: 2.2, turn }, [`${n}-night`]: { node: n, act: 'tend', to, work: 24 },
});
/** How dark it is between the first of the dusk and the last lamp lit. */
const DUSK = { from: 0.03, to: 0.62 } as const;
/** Whether the lamp whose turn is `turn` burns when it is `dark`. */
export const burns = (turn: number, dark: number): boolean => smooth((dark - 0.25) / 0.35) > turn * 0.6 + 0.08;

const DRY: readonly string[] = ['bed', 'bed2'];
const SWEEP: readonly string[] = ['street', 'step'];

export const BEATS: Readonly<Record<Trade, Beat>> = {
  lamplighter: {
    pace: 1.75,
    nodes: { a: [-8.14, 5.56], b: [-8.14, -5.56], e: [-16.55, -8.65], f: [-20.65, -9.2], d: [-20.65, 9.05], c: [-16.6, 8.85], quay: [-7.4, 0], be: [-12.3, -9.75], ca: [-12.5, 9.6], k1: [-23.7, -5], k0: [-24.2, 0], k2: [-23.7, 5] },
    ways: [['a', 'quay', 'b', 'be', 'e', 'f', 'k1', 'k0', 'k2', 'd', 'c', 'ca', 'a']],
    posts: { ...lit('a', [[-7.38, 6.16], 0.047]), ...lit('b', [[-7.38, -6.16], 1]), ...lit('e', [[-16.83, -9.61], 0.36]), ...lit('f', [[-20.79, -10.16], 0.049]), ...lit('d', [[-20.93, 10], 0.96]), ...lit('c', [[-16.93, 9.8], 0.95]) },
    plan: (air) => (!air.night ? ROUND : air.dark < DUSK.to ? LAMPS.map((l) => `${l}-dusk`) : ROUND.map((l) => `${l}-night`)),
  },
  cook: {
    pace: 1.35,
    nodes: { pot: [-24.46, -17.72], hatch: [-25.6, -16.8], lane: [-28.3, -18.2], gate: [-30.3, -20.6], row: [-31.48, -23.69] },
    ways: [['pot', 'hatch', 'lane', 'gate', 'row']],
    posts: { pot: { node: 'pot', act: 'stir', to: [-23.70, -18.07], work: 75 }, row: { node: 'row', act: 'pick', to: [-32, -24.5], work: 48 } },
    plan: (air) => (air.night || air.wet || air.white ? ['pot'] : ['pot', 'row']),
  },
  gardener: {
    pace: 1.5,
    nodes: { bed: [-19.55, 19.05], bed2: [-24, 16.55], step: [-17.9, 20.7], street: [-17.95, 13.6], eave: [-20.27, 22.67], mid: [-18.4, 20.3], way: [-18.7, 12], d: [-18.9, 8.9], k2: [-23.4, 4.6], k0: [-23.9, 0], k1: [-23.4, -4.6], f: [-18.9, -8.9], lane: [-18.3, -14.5], stool: [-20.6, -16.7] },
    ways: [['eave', 'mid', 'street', 'way', 'd', 'k2', 'k0', 'k1', 'f', 'lane', 'stool'], ['mid', 'bed'], ['mid', 'step'], ['way', 'bed2', 'bed']],
    posts: {
      bed: { node: 'bed', act: 'water', to: [-20.9, 19.4], work: 24 }, bed2: { node: 'bed2', act: 'water', to: [-24.4, 17.9], work: 24 },
      street: { node: 'street', act: 'sweep', to: [-17.1, 15.6], work: 32 }, step: { node: 'step', act: 'sweep', to: [-16.4, 19.6], work: 32 },
      eave: { node: 'eave', act: 'read', to: [-17, 22.2], work: 60 }, stool: { node: 'stool', act: 'soup', to: [-22.5, -20.6], seat: [-21.4, -17.8, 0.45], work: 90 },
    },
    plan: (air) => (air.night ? ['stool'] : air.wet ? ['eave'] : air.white || air.season === 'autumn' || air.season === 'winter' ? SWEEP : DRY),
  },
  keeper: {
    pace: 1.45,
    nodes: { box: [-27.78, 17.3], turn: [-25.3, 15.7], open: [-24.3, 12.5] },
    ways: [['box', 'turn', 'open']],
    posts: {
      box: { node: 'box', act: 'note', to: [-28.9, 17.8], work: 40 }, open: { node: 'open', act: 'clouds', to: [-18, 9], work: 26 },
      rain: { node: 'open', act: 'gauge', to: [-18, 9], work: 60 }, stars: { node: 'open', act: 'stars', to: [-18, 6], work: 60 },
    },
    plan: (air) => (air.wet ? ['rain'] : air.night ? ['stars'] : ['box', 'open']),
  },
  fisher: {
    pace: 1.4,
    nodes: { crate: [0.3, -28.7], deck: [1.6, -26.9], mouth: [3.7, -28.2], out: [20.5, -26.9], bend: [24, -26.6], tub: [26.5, -27.15] },
    ways: [['crate', 'deck', 'mouth'], ['deck', 'out', 'bend', 'tub']],
    posts: {
      crate: { node: 'crate', act: 'mend', to: [1.2, -24], seat: [0.05, -30.5, 0.5], work: 120 },
      mouth: { node: 'mouth', act: 'mend', to: [3.7, -20], seat: [3.7, -29.1, 1.18], work: 120 },
      tub: { node: 'tub', act: 'fish', to: [27.3, -40], seat: [27.3, -27.76, 0.6], work: 120 },
    },
    plan: (air) => (air.wet || air.white ? ['mouth'] : air.night ? ['tub'] : ['crate']),
  },
};

/** The way from node `a` to node `b`, both in it, by the shortest links. */
export function way(beat: Beat, a: string, b: string): string[] {
  const far = new Map<string, number>([[a, 0]]);
  const from = new Map<string, string>();
  const open = [a];
  while (open.length) {
    open.sort((p, q) => far.get(p)! - far.get(q)!);
    const n = open.shift()!;
    if (n === b) break;
    for (const line of beat.ways) for (let i = 0; i < line.length; i++) {
      if (line[i] !== n) continue;
      for (const m of [line[i - 1], line[i + 1]]) {
        if (!m) continue;
        const d = far.get(n)! + Math.hypot(beat.nodes[n]![0] - beat.nodes[m]![0], beat.nodes[n]![1] - beat.nodes[m]![1]);
        if (d < (far.get(m) ?? Infinity)) far.set(m, d), from.set(m, n), open.push(m);
      }
    }
  }
  const out = [b];
  while (out[0] !== a) out.unshift(from.get(out[0]!)!);
  return out;
}

/** One who may be in the way: where and how wide. */
export interface Body { readonly u: number; readonly v: number }
/** What stands in the town, and its girth. */
export interface Thing extends Body { readonly r: number }

/** Passing: how far ahead (m) someone is seen, how wide round them, how near they are let, how long (s) a stop lasts before going round wide. */
const PASS = { ahead: 4.2, wide: 1.25, stop: 1.2, wait: 1.6 } as const;
/** Turning (rad/s), getting going (m/s²), sitting down or getting up (s). */
const TURN = 4.2;
const START = 3.2;
/** Room (m) kept to what stands about. */
const ELBOW = 0.35;
/** As near (m) as one on the way comes to anybody. */
const APART = 1;
export const SIT = 1.15;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const LATE = { night: [0.3, 0.16], wet: [0.2, 0.06], white: [0.5, 0.3] } as const;

/** One of them on the round: where, which way, how fast, and at what work. */
export class Round {
  readonly beat: Beat;
  u = 0;
  v = 0;
  /** The bearing faced (rad, off the sea towards `v`). */
  turn = 0;
  speed = 0;
  /** Metres walked. */
  walked = 0;
  post = '';
  /** Whether the work is being done, and for how long (s) it has been. */
  busy = false;
  t = 0;
  /** How far on the seat (0..1). */
  sat = 0;
  /** Who is waited for, or null. */
  held: Body | null = null;
  readonly air: Air = { night: false, wet: false, white: false, dark: 0, season: 'summer' };
  private path: string[] = [];
  private last = '';
  private waited = 0;

  private readonly things: readonly Thing[];

  /** `late` (0..1) sets each a little apart from the others; `things` is what stands in the town. */
  constructor(readonly trade: Trade, private readonly late: number, things: readonly Thing[] = []) {
    this.beat = BEATS[trade];
    const nodes = Object.values(this.beat.nodes);
    const box = [0, 1].map((k) => [Math.min(...nodes.map((n) => n[k]!)) - 2, Math.max(...nodes.map((n) => n[k]!)) + 2] as const);
    this.things = things.filter((o) => o.u > box[0]![0] - o.r && o.u < box[0]![1] + o.r && o.v > box[1]![0] - o.r && o.v < box[1]![1] + o.r);
  }

  get at(): Post {
    return this.beat.posts[this.post]!;
  }

  /** Where they last stood at a node. */
  get stand(): readonly [number, number] {
    return this.beat.nodes[this.last]!;
  }

  /** Takes in the sky: each a little later than the one before, so that they do not all turn at once. */
  feel(dark: number, falling: number, lying: number, season: Season): void {
    const { air, late } = this;
    const over = (was: boolean, k: number, [on, off]: readonly [number, number]): boolean => k > (was ? off : on + late * 0.1);
    // The lamplighter is out at the first of the dusk, and done as it gets light.
    if (this.trade === 'lamplighter') air.night = air.night ? dark > DUSK.from / 2 && !(dark < air.dark && dark < 0.5) : dark > 0.5 || (dark > DUSK.from && dark > air.dark);
    else air.night = over(air.night, dark, LATE.night);
    air.wet = over(air.wet, falling, LATE.wet), air.white = over(air.white, lying, LATE.white);
    air.dark = dark, air.season = season;
  }

  /** At work at once where the sky has it, as the world opens. */
  settle(): void {
    const plan = this.beat.plan(this.air);
    this.post = plan[Math.floor(this.late * 2.99) % plan.length]!;
    if (this.at.turn !== undefined) this.post = plan.find((p) => !burns(this.beat.posts[p]!.turn!, this.air.dark)) ?? plan[0]!;
    const { node, seat, to } = this.at;
    this.last = node, this.path = [], this.busy = true, this.t = this.late * 7;
    [this.u, this.v] = seat ?? this.beat.nodes[node]!;
    this.sat = seat ? 1 : 0;
    this.turn = Math.atan2(to[1] - this.v, to[0] - this.u);
  }

  /** One frame: `slow` holds the work back while they look at somebody. */
  step(dt: number, others: readonly Body[], slow: number): void {
    const plan = this.beat.plan(this.air);
    if (this.busy) {
      this.t += dt * (1 - slow);
      const { turn, work } = this.at;
      // A lamp is waited for till its turn comes.
      if (turn !== undefined && !burns(turn, this.air.dark)) this.t = Math.min(this.t, 0.6);
      const k = plan.indexOf(this.post);
      const next = k < 0 ? this.nearest(plan) : this.t > work ? plan[(k + 1) % plan.length]! : this.post;
      if (next !== this.post && this.t > 0.8 && slow < 0.5) this.go(next);
      else if (k >= 0 && this.t > work) this.t = work > 50 ? this.t : 0.8;
    } else if (!plan.includes(this.post) && !this.sat) this.go(this.nearest(plan));
    if (!this.busy) this.walk(dt, others);
    else if (this.at.seat) this.sit(dt, 1);
    else this.face(this.at.to, dt);
  }

  private nearest(plan: readonly string[]): string {
    const dusk = plan.find((p) => { const t = this.beat.posts[p]!.turn; return t !== undefined && !burns(t, this.air.dark); });
    if (dusk) return dusk;
    const d = (p: string): number => Math.hypot(this.beat.nodes[this.beat.posts[p]!.node]![0] - this.u, this.beat.nodes[this.beat.posts[p]!.node]![1] - this.v);
    return plan.reduce((a, b) => (d(b) < d(a) ? b : a));
  }

  private go(post: string): void {
    const to = this.beat.posts[post]!.node;
    // Half way along a link they may turn back or go on.
    const ahead = this.busy ? this.last : this.path[0] ?? this.last;
    this.from = this.sat ? this.at.seat ?? null : null;
    this.post = post, this.busy = false, this.t = 0;
    this.path = way(this.beat, ahead, to);
    if (this.path.length > 1 && this.near(this.path[0]!) < 0.4) this.path.shift();
  }

  /** The seat being left. */
  private from: Post['seat'] | null = null;

  private near(n: string): number {
    const [u, v] = this.beat.nodes[n]!;
    return Math.hypot(u - this.u, v - this.v);
  }

  private face([u, v]: readonly [number, number], dt: number): number {
    const off = wrap(Math.atan2(v - this.v, u - this.u) - this.turn);
    this.turn += Math.sign(off) * Math.min(Math.abs(off), TURN * dt * Math.min(1, 0.15 + Math.abs(off) * 1.6));
    return Math.abs(off);
  }

  /** Towards the seat (`way` 1) or off it (-1). */
  private sit(dt: number, to: 1 | -1): void {
    const seat = to > 0 ? this.at.seat! : this.from!;
    this.sat = Math.max(0, Math.min(1, this.sat + (to * dt) / SIT));
    const [u, v] = this.beat.nodes[this.last]!;
    const k = smooth(this.sat);
    this.u = u + (seat[0] - u) * k, this.v = v + (seat[1] - v) * k;
    if (to > 0) this.face([this.at.to[0], this.at.to[1]], dt);
  }

  private walk(dt: number, others: readonly Body[]): void {
    if (this.from) {
      this.sit(dt, -1);
      if (!this.sat) this.from = null;
      return;
    }
    const n = this.path[0]!;
    const end = this.path.length === 1;
    const d = this.near(n);
    if (d < (end ? 0.07 : 0.45) || (!end && d < 2 && this.past(n, this.path[1]!, others))) {
      this.last = n;
      this.path.shift();
      if (end) return this.arrive();
      return;
    }
    const [tu, tv] = this.beat.nodes[n]!;
    let aim = Math.atan2(tv - this.v, tu - this.u);
    let go = Math.min(1, 0.25 + d * (end ? 1.1 : 9));
    this.held = null;
    for (const o of others) {
      const [du, dv] = [o.u - this.u, o.v - this.v];
      const far = Math.hypot(du, dv);
      if (far > PASS.ahead || far > d + PASS.stop) continue;
      const off = wrap(Math.atan2(dv, du) - aim);
      const side = Math.sin(off) * far;
      if (Math.cos(off) < 0 || Math.abs(side) > PASS.wide) continue;
      // By the left of who stands right of the way; dead ahead, always by the same side.
      const by = side > 0.12 ? -1 : 1;
      aim += by * Math.min(1.5, Math.atan2(PASS.wide - Math.abs(side), Math.max(0.35, far * Math.cos(off) * 0.75)));
      if (far < PASS.stop + 0.35 && Math.abs(wrap(Math.atan2(dv, du) - this.turn)) < 0.75) this.held = o;
    }
    this.waited = this.held ? this.waited + dt : Math.max(0, this.waited - dt * 2);
    if (this.held && this.waited < PASS.wait) go = 0;
    const off = wrap(aim - this.turn);
    this.turn += Math.sign(off) * Math.min(Math.abs(off), TURN * dt * Math.min(1, Math.abs(off) * 2.5));
    const want = this.beat.pace * (this.air.wet || this.at.act === 'light' ? 1.25 : 1) * go * Math.max(0, Math.cos(off)) ** 2;
    this.speed += Math.max(-START * 2 * dt, Math.min(START * dt, want - this.speed));
    let step = Math.min(this.speed * dt, d);
    // Never into anybody.
    for (const o of others) {
      const [du, dv] = [o.u - this.u, o.v - this.v];
      if (Math.hypot(du, dv) < PASS.stop - 0.15 && du * Math.cos(this.turn) + dv * Math.sin(this.turn) > 0.15) (step = 0), (this.speed = 0);
    }
    this.u += Math.cos(this.turn) * step, this.v += Math.sin(this.turn) * step;
    this.walked += step;
    // Going round somebody does not lead through a bench or a wall; at the work itself they stand close.
    if (!end || d > 1) for (const o of this.things) this.clear(o, o.r + ELBOW);
    for (const o of others) this.clear(o, APART);
  }

  private clear(o: Body, r: number): void {
    const [du, dv] = [this.u - o.u, this.v - o.v];
    const far = Math.hypot(du, dv);
    if (far < r && far > 0.01) this.u = o.u + (du / far) * r, this.v = o.v + (dv / far) * r;
  }

  /** Whether node `n` is behind already, or somebody stands on it. */
  private past(n: string, next: string, others: readonly Body[]): boolean {
    const [a, b] = [this.beat.nodes[n]!, this.beat.nodes[next]!];
    return (this.u - a[0]) * (b[0] - a[0]) + (this.v - a[1]) * (b[1] - a[1]) > 0 || others.some((o) => Math.hypot(o.u - a[0], o.v - a[1]) < PASS.wide);
  }

  private arrive(): void {
    this.busy = true, this.speed = 0, this.t = 0, this.held = null;
  }
}
