import type { Circle } from '../../world/layout';

interface Spot {
  readonly x: number;
  readonly z: number;
}

/** The star whale's swim: metres from the boat it comes up (ahead, aside), how many more it aims for once it swims, to any land and to a rock in the sea; m/s slowest and fastest; how fast it turns (rad/s); how near the goal it goes down, how far behind the boat may fall, seconds it stays at most. */
export const WHALE = { ahead: 30, aside: 15, more: 4, land: 22, rock: 12, slow: 0.6, fast: 18, turn: 0.42, goal: 30, lost: 75, long: 40 } as const;
/** Metres the whale swims at least. */
const SWIM = 25;
/** Metres the boat is on, from its `pace` into the calm, when the whale comes up. */
export const glide = (pace: number): number => 30 * pace + 25;
/** Metres from the boat its goal is at least when the sea begins to still. */
export const LEAST = glide(1) + WHALE.ahead + SWIM + WHALE.goal;

/** Metres from `p` to the nearest land. */
export const landNear = (p: Spot, lands: readonly Circle[]): number => lands.reduce((d, c) => Math.min(d, Math.hypot(c.x - p.x, c.z - p.z) - c.radius), Infinity);

/** Metres along `way` each of its points is. */
function miles(way: readonly Spot[]): number[] {
  const out = [0];
  for (let i = 1; i < way.length; i++) out.push(out[i - 1]! + Math.hypot(way[i]!.x - way[i - 1]!.x, way[i]!.z - way[i - 1]!.z));
  return out;
}

/** The star whale on its way from the boat towards its goal along `way`, never over land. Pure. */
export class WhaleWay {
  x: number;
  z: number;
  yaw: number;
  /** Which way it is turning (-1 to 1). */
  bend = 0;
  /** It goes down. */
  over = false;
  private v: number = WHALE.slow;
  private t = 0;
  private readonly at: number[];
  /** Metres along the way the boat and the whale have got to. */
  private boat = 0;
  private own: number;
  /** Metres it keeps ahead: a tall screen needs more. */
  private readonly lead: number;
  /** Metres beside the way it swims, and on which side. */
  private side: number;

  constructor(private readonly way: readonly Spot[], private readonly lands: readonly Circle[], narrow = false, private readonly rocks: readonly Circle[] = []) {
    this.at = miles(way);
    this.own = this.lead = WHALE.ahead + (narrow ? 14 : 0);
    const q = this.point(this.own);
    const r = this.point(this.own + 12);
    this.yaw = Math.atan2(r.x - q.x, r.z - q.z);
    this.side = narrow ? WHALE.aside * 0.55 : WHALE.aside;
    const [a, b] = [this.beside(this.own), ((this.side *= -1), this.beside(this.own))];
    if (landNear(a, lands) >= landNear(b, lands)) this.side *= -1;
    ({ x: this.x, z: this.z } = this.beside(this.own));
  }

  /** Whether it has room to come up and swim once the boat is `on` metres further. */
  fits(on = 0): boolean {
    const from = on + this.lead;
    const free = [0, 15, SWIM].every((s) => landNear(this.point(from + s), this.lands) > WHALE.land + 6 && landNear(this.beside(from + s), this.rocks) > WHALE.rock + 4);
    return free && this.at[this.at.length - 1]! > from + SWIM + WHALE.goal && (on > 0 || landNear(this, this.lands) > WHALE.land + 6);
  }

  /** Whether the boat's next `on` metres of the way, and some more, keep `off` metres from every one of `ports`, `shore` from land, and clear of rocks. */
  clear(on: number, ports: readonly Spot[], off: number, shore: number): boolean {
    for (let s = 0; s <= on + 30; s += 10) {
      const p = this.point(s);
      if (landNear(p, this.lands) < shore || landNear(p, this.rocks) < WHALE.rock || ports.some((h) => Math.hypot(h.x - p.x, h.z - p.z) < off)) return false;
    }
    return true;
  }

  update(dt: number, boat: Spot): void {
    if (this.over) return;
    this.t += dt;
    this.boat = this.along(boat, this.boat);
    this.own = this.along(this, this.own);
    const want = this.boat + this.lead + WHALE.more - this.own;
    this.v += (Math.min(WHALE.fast, Math.max(WHALE.slow, WHALE.slow + want)) - this.v) * Math.min(1, dt * 0.9);
    const to = this.beside(this.own + 24);
    const off = Math.atan2(to.x - this.x, to.z - this.z) - this.yaw;
    const turn = Math.max(-WHALE.turn, Math.min(WHALE.turn, Math.atan2(Math.sin(off), Math.cos(off)) * 0.8));
    this.bend += (turn / WHALE.turn - this.bend) * Math.min(1, dt * 1.2);
    this.yaw += this.bend * WHALE.turn * dt;
    this.x += Math.sin(this.yaw) * this.v * dt;
    this.z += Math.cos(this.yaw) * this.v * dt;
    const head = { x: this.x + Math.sin(this.yaw) * 14, z: this.z + Math.cos(this.yaw) * 14 };
    const end = this.way[this.way.length - 1]!;
    this.over = this.t > WHALE.long || Math.hypot(end.x - this.x, end.z - this.z) < WHALE.goal || Math.hypot(boat.x - this.x, boat.z - this.z) > WHALE.lost || landNear(head, this.lands) < WHALE.land || landNear(head, this.rocks) < WHALE.rock;
  }

  /** The place `s` metres along the way. */
  private point(s: number): Spot {
    const i = Math.max(1, this.at.findIndex((d) => d >= s));
    const [a, b] = [this.way[i - 1]!, this.way[i] ?? this.way[i - 1]!];
    const k = Math.min(1, Math.max(0, (s - this.at[i - 1]!) / ((this.at[i] ?? 0) - this.at[i - 1]! || 1)));
    return s >= this.at[this.at.length - 1]! ? this.way[this.way.length - 1]! : { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k };
  }

  /** The place `s` metres along the way, on its side of it. */
  private beside(s: number): Spot {
    const [p, a, b] = [s, s - 8, s + 8].map((d) => this.point(d)) as [Spot, Spot, Spot];
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    return { x: p.x + Math.cos(yaw) * this.side, z: p.z - Math.sin(yaw) * this.side };
  }

  /** How far along the way `p` is, looked for from `from` on and never back. */
  private along(p: Spot, from: number): number {
    let [best, at] = [Infinity, from];
    for (let s = from; s < from + 30; s += 2) {
      const q = this.point(s);
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < best) [best, at] = [d, s];
    }
    return Math.min(at, this.at[this.at.length - 1]!);
  }
}
