import type { Circle } from '../world/layout';

/** Sailing feel: speeds (m/s), rates (per s), the hop and how close to a rim the hull may come. */
export const Sail = {
  cruise: 10,
  boost: 15,
  accel: 4.5,
  drag: 3,
  turnSlow: 1.9,
  turnFast: 1.05,
  hop: 6.2,
  gravity: 17,
  /** Hull clearance past an island rim (the beach ring reaches 1.6 m). */
  shore: 3.2,
} as const;

/** The boat on the water: position, heading (yaw, bow = +z turned by yaw), speed, hop height and its lean. */
export interface BoatState {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  /** Yaw rate this step (rad/s), for the lean and the wake. */
  turn: number;
  /** Height of a hop above the water and its vertical speed. */
  hop: number;
  vy: number;
}

/** What pushes the hull back out: with `ends` (m) it is met by the boat's length, as by its middle alone without. */
export interface SailSolid extends Circle {
  readonly ends?: number;
}

/** What one sailing step did: a hop started, a hop landed (with its fall speed), the hull touched a shore. */
export interface SailEvents {
  hopped: boolean;
  landed: number;
  bumped: boolean;
}

export function boatAt(x: number, z: number, yaw: number): BoatState {
  return { x, z, yaw, speed: 0, turn: 0, hop: 0, vy: 0 };
}

/**
 * One step: the bow turns towards the stick's world direction (`wx`, `wz`, length = throttle), slower the faster it goes;
 * speed eases to throttle x cruise (boost held: boost speed), easing off while the bow still points away; jump hops;
 * `solids` (island rims plus clearance, jetties) push the hull back out. Writes `out` (reused).
 */
export function sail(s: BoatState, wx: number, wz: number, boost: boolean, jump: boolean, dt: number, solids: readonly SailSolid[], out: SailEvents): SailEvents {
  out.hopped = false;
  out.landed = 0;
  out.bumped = false;
  const throttle = Math.min(1, Math.hypot(wx, wz));
  let want = 0;
  const prevYaw = s.yaw;
  if (throttle > 0.08) {
    const target = Math.atan2(wx, wz);
    const delta = wrap(target - s.yaw);
    const k = Math.min(1, s.speed / Sail.boost);
    const rate = Sail.turnSlow + (Sail.turnFast - Sail.turnSlow) * k;
    s.yaw = wrap(s.yaw + Math.max(-rate * dt, Math.min(rate * dt, delta)));
    const facing = Math.max(0, Math.cos(delta));
    want = throttle * (boost ? Sail.boost : Sail.cruise) * (0.25 + 0.75 * facing);
  }
  const rate = want > s.speed ? Sail.accel : Sail.drag;
  s.speed += Math.max(-rate * dt, Math.min(rate * dt, want - s.speed));
  s.turn = dt > 0 ? wrap(s.yaw - prevYaw) / dt : 0;
  s.x += Math.sin(s.yaw) * s.speed * dt;
  s.z += Math.cos(s.yaw) * s.speed * dt;
  if (jump && s.hop === 0 && s.vy === 0) {
    s.vy = Sail.hop;
    out.hopped = true;
  }
  if (s.hop > 0 || s.vy > 0) {
    s.vy -= Sail.gravity * dt;
    s.hop += s.vy * dt;
    if (s.hop <= 0) {
      out.landed = -s.vy;
      s.hop = 0;
      s.vy = 0;
    }
  }
  for (const c of solids) {
    for (let end = c.ends ? -1 : 0; end <= (c.ends ? 1 : 0); end++) {
      const along = end * (c.ends ?? 0);
      const dx = s.x + Math.sin(s.yaw) * along - c.x;
      const dz = s.z + Math.cos(s.yaw) * along - c.z;
      const d = Math.hypot(dx, dz);
      const min = c.radius;
      if (d >= min || d === 0) continue;
      s.x += (dx / d) * (min - d);
      s.z += (dz / d) * (min - d);
      // Heading into the rim: most of the speed goes.
      const into = -(Math.sin(s.yaw) * dx + Math.cos(s.yaw) * dz) / d;
      if (into > 0) s.speed *= 1 - 0.6 * into;
      out.bumped = into > 0.2;
    }
  }
  return out;
}

export function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
