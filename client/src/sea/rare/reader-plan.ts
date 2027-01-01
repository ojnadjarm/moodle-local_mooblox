import { smooth } from '../../world/climate';
import type { Circle } from '../../world/layout';

interface Spot {
  readonly x: number;
  readonly z: number;
}

/** Where the Reader stops before a child on a beach, and which way it wades. */
export interface Wade {
  readonly at: Spot;
  readonly along: Spot;
}

/** Metres: how far from the land's edge a beach still is, the port it keeps away from, how far out the Reader wades, its way to either side of its stop, and the water it keeps to every island and harbour. */
export const BEACH = { edge: 13, port: 26, out: [165, 150, 180], half: 84, keep: 30 } as const;
/** Bearings off straight out to sea it may stop at (rad), best first. */
const ASIDE = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9] as const;

/** Where the Reader may wade past a child at `kid` on island `own` of `islands`: over open water, with nothing between the two; null where the child is no beach, or too near a port. Pure. */
export function wadePast(kid: Spot, own: number, islands: readonly Circle[], ports: readonly Spot[]): Wade | null {
  const c = islands[own]!;
  const off = Math.hypot(kid.x - c.x, kid.z - c.z);
  if (off < c.radius - BEACH.edge || ports.some((p) => Math.hypot(p.x - kid.x, p.z - kid.z) < BEACH.port)) return null;
  const straight = Math.atan2(kid.x - c.x, kid.z - c.z);
  // A harbour reaches out past its island's rim.
  const all = [...islands.map((i) => ({ x: i.x, z: i.z, r: i.radius })), ...ports.map((p) => ({ ...p, r: 16 }))];
  const near = (p: Spot, keep: number, but = -1): boolean => all.some((i, k) => k !== but && Math.hypot(i.x - p.x, i.z - p.z) < i.r + keep);
  for (const out of BEACH.out) {
    for (const aside of ASIDE) {
      const a = straight + aside;
      const at = { x: kid.x + Math.sin(a) * out, z: kid.z + Math.cos(a) * out };
      const along = { x: Math.cos(a), z: -Math.sin(a) };
      const way = (s: number): Spot => ({ x: at.x + along.x * s, z: at.z + along.z * s });
      let clear = true;
      for (let s = -BEACH.half; clear && s <= BEACH.half; s += 12) clear = !near(way(s), BEACH.keep);
      for (let k = 0.15; clear && k < 1; k += 0.1) clear = !near({ x: kid.x + (at.x - kid.x) * k, z: kid.z + (at.z - kid.z) * k }, 6, own);
      if (clear) return { at, along };
    }
  }
  return null;
}

/** How the Reader moves: metres a second, metres two steps take it, seconds to come out of the mist, to turn, one hello, its patience without a wave, what it gives a child that goes on waving, and seconds of its hello until a page slips out of the book. */
export const GAIT = { speed: 8.5, stride: 40, fade: 6, turn: 2.2, hello: 5.6, wait: 7, longest: 34, page: 2.4 } as const;

/**
 * The Reader's visit: out of the mist, a stop before the child, a hello back for every wave (one of its own when none comes), on
 * into the mist. `leave` sends it on its way from wherever it is. Pure.
 */
export class Visit {
  phase: 'come' | 'stand' | 'go' | 'gone' = 'come';
  /** Metres along its way: 0 is its stop. */
  s = -BEACH.half;
  /** How far it has come out of the mist, turned to the child and raised its hand (0-1); radians its hand swings; what its stride has reached (rad). */
  here = 0;
  turn = 0;
  arm = 0;
  swing = 0;
  step = 0;
  /** A page has slipped out of its book. */
  page = false;
  private v: number = GAIT.speed;
  private stood = 0;
  private since = 0;
  private hello = 0;
  private waved = false;

  /** The child waved. */
  wave(): void {
    this.waved = true;
  }

  update(dt: number, leave: boolean): void {
    if (this.phase === 'gone') return;
    if (leave) this.phase = 'go';
    const standing = this.phase === 'stand';
    if (this.phase === 'come' && this.s >= -0.3) this.phase = 'stand';
    if (standing) this.stand(dt);
    // It slows over its last steps and takes up its pace again.
    const want = this.phase === 'come' ? GAIT.speed * Math.min(1, Math.sqrt(Math.max(0, -this.s) / 16) + 0.06) : standing ? 0 : GAIT.speed * (1 - this.turn);
    this.v += (want - this.v) * Math.min(1, dt * 2.5);
    this.s += this.v * dt;
    this.step += (this.v / GAIT.stride) * 2 * Math.PI * dt;
    const faced = standing ? 1 : 0;
    this.turn += Math.sign(faced - this.turn) * Math.min(Math.abs(faced - this.turn), dt / GAIT.turn);
    const up = this.hello > 0.9 ? 1 : 0;
    this.arm += Math.sign(up - this.arm) * Math.min(Math.abs(up - this.arm), dt / 1.1);
    this.swing = Math.sin(this.stood * 3.9) * 0.34 * smooth(this.arm * 2 - 1);
    const gone = this.phase === 'go' && (leave || this.s > BEACH.half - GAIT.fade * GAIT.speed);
    this.here = Math.min(1, Math.max(0, this.here + ((gone ? -1 : 1) * dt) / GAIT.fade));
    if (gone && this.here === 0) this.phase = 'gone';
  }

  private stand(dt: number): void {
    this.stood += dt;
    this.since += dt;
    if (this.hello > 0) {
      this.hello = Math.max(0, this.hello - dt);
      this.page ||= this.hello < GAIT.hello - GAIT.page;
      this.since = 0;
      // Waves during its hello are part of it.
      if (this.hello > 1.5) this.waved = false;
    } else if (this.turn === 1 && (this.waved || (!this.page && this.since > GAIT.wait))) {
      this.waved = false;
      this.hello = GAIT.hello;
    } else if (this.page && this.since > 3.5) this.phase = 'go';
    if (this.stood > GAIT.longest) this.phase = 'go';
  }
}
