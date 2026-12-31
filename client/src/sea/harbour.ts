import { inBasin, PORT, portPoint, WALL, wrap, type Harbour, type Pose } from './ports';

/** A scripted run on the water: timed poses the boat follows (docking, casting off). */
export interface Glide {
  readonly poses: readonly (Pose & { readonly t: number })[];
  readonly duration: number;
  /** Seconds in from which the kid may take the helm (casting off: the bow is round). */
  readonly free?: number;
}

/** Docking speeds (m/s): the least glide speed, the most, and the creep alongside the stage from `slow` m out. */
const DOCK = { min: 5, max: 9, creep: 1.4, slow: 7 } as const;
/** Casting off: reverse out of the slip, swing the bow round, run out past the mouth, in the Lobby's `lagoon` that far (seconds, metres and m/s). */
const CAST = { back: PORT.tip + 1.5, reverse: 1.5, swing: 1.3, speed: 9, lagoon: 40 } as const;
/** How far in front of the mouth a boat must be to glide straight in; otherwise it rounds this outer point first. */
const OUTER = 8;
/** The slide inside the harbour: creep speed (m/s), the least time, the row across past the piers and the landing, how wide it is, and where one from behind the Lobby's landing comes round to it. */
const SLIDE = { speed: 3.8, min: 1.8, outU: PORT.tip + 4, wide: 8.6, round: -20 } as const;
/** Metres past its clearance a boat may cut by a solid before a way counts as touching it. */
const GRAZE = 0.3;

/** Docking from where the boat is: the first way in that touches nothing, a glide when it has room for one, else a slide. */
export function dockRun(from: Pose, speed: number, h: Harbour): Glide {
  const l = toPort(h, from.x, from.z);
  const inside = inBasin(h, from.x, from.z) || l.u < PORT.tip + 1;
  if (!inside) return dockGlide(from, speed, h);
  const near = { ...portPoint(h, SLIDE.outU, 0), yaw: h.yaw };
  if (l.u > SLIDE.outU + OUTER) {
    const g = glideIn([...hermite(from, near, wrap(h.yaw + Math.PI), 20), ...line(near, h.berth, wrap(h.yaw + Math.PI), 8).slice(1)], speed);
    if (touch(g, h) <= GRAZE) return g;
  }
  return berthSlide(from, h);
}

/**
 * Docking from the sea: from the boat's pose along a curve that leaves on its heading and arrives on the slip axis heading in,
 * then bow first up the slip to the berth, easing to a creep at the end. Straight to the mouth when the boat is in front of the
 * harbour, round an outer point when it is beside it, out along the wall when a tower is in the way.
 */
export function dockGlide(from: Pose, speed: number, h: Harbour): Glide {
  const inward = wrap(h.yaw + Math.PI);
  const l = toPort(h, from.x, from.z);
  const outer = { ...portPoint(h, h.reach + OUTER, 0), yaw: h.yaw };
  const home = line(h.mouth, h.berth, inward, 14).slice(1);
  const straight = (): Pose[] => [...hermite(from, h.mouth, inward, 28), ...home];
  const round = (): Pose[] => [...hermite(from, outer, inward, 28), ...line(outer, h.mouth, inward, 6).slice(1), ...home];
  const aside = (): Pose[] => {
    const v = Math.sign(l.v) * Math.max(Math.abs(l.v), WALL.v + WALL.r + 4);
    const by = [[Math.max(l.u, h.reach), v], [h.reach + OUTER, v * 0.5], [h.reach + OUTER * 0.5, 0]].map(([u, w]) => portPoint(h, u!, w!));
    return [...steered([from, ...by, h.mouth], from.yaw), ...home];
  };
  const front = l.u >= h.reach + OUTER * 0.5 && Math.abs(l.v) < l.u - h.reach + 4;
  const ways = (front ? [straight, round, aside] : [round, aside]).map((way) => glideIn(way(), speed));
  const cuts = ways.map((g) => touch(g, h));
  return ways[cuts.findIndex((c) => c <= GRAZE)] ?? ways[cuts.indexOf(Math.min(...cuts))]!;
}

/** A glide along `pts` at the boat's speed, slowing to a creep by the berth. */
function glideIn(pts: readonly Pose[], speed: number): Glide {
  const v0 = Math.max(DOCK.min, Math.min(DOCK.max, speed));
  return timed(pts, (left) => (left < DOCK.slow ? DOCK.creep + (v0 - DOCK.creep) * (left / DOCK.slow) ** 1.5 : v0));
}

/** How deep (m) a glide cuts into a solid of port `h`, counted from where it starts by one. */
function touch(g: Glide, h: Harbour): number {
  const from = g.poses[0]!;
  return Math.max(0, ...h.solids.map((c) => {
    const r = Math.min(c.radius, Math.hypot(from.x - c.x, from.z - c.z));
    return r - Math.min(...g.poses.map((p) => Math.hypot(p.x - c.x, p.z - c.z)));
  }));
}

/** Samples along the corners `at`, the bow turning after the way it goes. */
function steered(at: readonly { x: number; z: number }[], yaw: number): Pose[] {
  const out: Pose[] = [{ x: at[0]!.x, z: at[0]!.z, yaw }];
  for (let i = 1; i < at.length; i++) {
    const [a, b] = [at[i - 1]!, at[i]!];
    const far = Math.hypot(b.x - a.x, b.z - a.z);
    if (far < 0.5) continue;
    for (const q of line(a, b, Math.atan2(b.x - a.x, b.z - a.z), Math.ceil(far)).slice(1)) {
      const was = out[out.length - 1]!.yaw;
      out.push({ ...q, yaw: wrap(was + wrap(q.yaw - was) * 0.35) });
    }
  }
  return out;
}

/**
 * The berth slide (auto-align): from inside the harbour the boat slides to the berth, turning bow in on the way; with a pier or
 * the landing between, it first slips out past them and onto the slip axis. Creeps in, never fast.
 */
export function berthSlide(from: Pose, h: Harbour): Glide {
  const inward = wrap(h.yaw + Math.PI);
  const direct = slideHome([from], h, inward);
  if (touch(direct, h) <= GRAZE) return direct;
  const l = toPort(h, from.x, from.z);
  const v = Math.max(-SLIDE.wide, Math.min(SLIDE.wide, l.v));
  const behind = h.kind === 'lobby' && l.v < -SLIDE.wide && l.u < SLIDE.outU;
  const start = behind ? [from, ...line(from, portPoint(h, SLIDE.outU, SLIDE.round), h.yaw, 6).slice(1)] : [from];
  const out = portPoint(h, SLIDE.outU, v);
  const axis = portPoint(h, SLIDE.outU, 0);
  return slideHome([...start, ...line(start[start.length - 1]!, out, h.yaw, 6).slice(1), ...line(out, axis, wrap(h.yaw + (v < 0 ? 1 : -1) * (Math.PI / 2)), 4).slice(1)], h, inward);
}

/** The slide along `pts` and on to the berth, the bow swinging in over the first two thirds of that last leg. */
function slideHome(pts: Pose[], h: Harbour, inward: number): Glide {
  const last = pts[pts.length - 1]!;
  const n = 12;
  for (let i = 1; i <= n; i++) {
    const u = ease(i / n);
    const turn = Math.min(1, ease(Math.min(1, (i / n) * 1.5)));
    pts.push({ x: last.x + (h.berth.x - last.x) * u, z: last.z + (h.berth.z - last.z) * u, yaw: wrap(last.yaw + wrap(inward - last.yaw) * turn) });
  }
  const g = timed(pts, (left) => Math.max(1.2, Math.min(SLIDE.speed, left)));
  return g.duration >= SLIDE.min ? g : { poses: g.poses.map((p) => ({ ...p, t: (p.t * SLIDE.min) / Math.max(1e-6, g.duration) })), duration: SLIDE.min };
}

/** Casting off: astern out of the slip, a swing of the bow towards open water, then ahead past the mouth. */
export function castOffGlide(h: Harbour): Glide {
  const inward = wrap(h.yaw + Math.PI);
  const back = portPoint(h, CAST.back, 0);
  const out = h.kind === 'walled' ? portPoint(h, h.reach + 4, 0) : portPoint(h, CAST.lagoon, 2.5);
  const poses: (Pose & { t: number })[] = [];
  const n = 10;
  for (let k = 0; k <= n; k++) {
    const u = ease(k / n);
    poses.push({ x: h.berth.x + (back.x - h.berth.x) * u, z: h.berth.z + (back.z - h.berth.z) * u, yaw: inward, t: (CAST.reverse * k) / n });
  }
  // The swing turns through the side away from the landing.
  for (let k = 1; k <= n; k++) {
    const u = ease(k / n);
    const p = portPoint(h, CAST.back + 1.8 * u, 1.6 * Math.sin(u * Math.PI * 0.5));
    poses.push({ ...p, yaw: wrap(inward - Math.PI * u), t: CAST.reverse + (CAST.swing * k) / n });
  }
  const from = poses[poses.length - 1]!;
  const run = Math.hypot(out.x - from.x, out.z - from.z) / CAST.speed;
  for (let k = 1; k <= n; k++) {
    const u = k / n;
    poses.push({ x: from.x + (out.x - from.x) * u, z: from.z + (out.z - from.z) * u, yaw: h.yaw, t: CAST.reverse + CAST.swing + (run * k) / n });
  }
  return { poses, duration: poses[poses.length - 1]!.t, free: CAST.reverse + CAST.swing };
}

/** The pose `t` seconds into a glide (clamped), positions and yaw (shortest turn) blended between samples. */
export function glideAt(g: Glide, t: number): Pose {
  const p = g.poses;
  if (t <= 0) return p[0]!;
  if (t >= g.duration) return p[p.length - 1]!;
  let lo = 0;
  let hi = p.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (p[mid]!.t <= t) lo = mid;
    else hi = mid;
  }
  const a = p[lo]!;
  const b = p[hi]!;
  const u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 1;
  return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, yaw: wrap(a.yaw + wrap(b.yaw - a.yaw) * u) };
}

/** (x, z) in a port's frame: metres out from its rim point and to its right. */
export function toPort(h: Pick<Harbour, 'x' | 'z' | 'yaw'>, x: number, z: number): { u: number; v: number } {
  const dx = x - h.x;
  const dz = z - h.z;
  const s = Math.sin(h.yaw);
  const c = Math.cos(h.yaw);
  return { u: dx * s + dz * c, v: dx * c - dz * s };
}

/** Samples of a cubic Hermite from `a` (leaving on its yaw) to `b` (arriving on `arrive`), yaw along the tangent. */
function hermite(a: Pose, b: { x: number; z: number }, arrive: number, n: number): Pose[] {
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  const k = Math.max(4, d * 0.9);
  const t0 = { x: Math.sin(a.yaw) * k, z: Math.cos(a.yaw) * k };
  const t1 = { x: Math.sin(arrive) * k, z: Math.cos(arrive) * k };
  const out: Pose[] = [];
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const h00 = 2 * s ** 3 - 3 * s ** 2 + 1;
    const h10 = s ** 3 - 2 * s ** 2 + s;
    const h01 = -2 * s ** 3 + 3 * s ** 2;
    const h11 = s ** 3 - s ** 2;
    const x = h00 * a.x + h10 * t0.x + h01 * b.x + h11 * t1.x;
    const z = h00 * a.z + h10 * t0.z + h01 * b.z + h11 * t1.z;
    const dx = (6 * s ** 2 - 6 * s) * a.x + (3 * s ** 2 - 4 * s + 1) * t0.x + (-6 * s ** 2 + 6 * s) * b.x + (3 * s ** 2 - 2 * s) * t1.x;
    const dz = (6 * s ** 2 - 6 * s) * a.z + (3 * s ** 2 - 4 * s + 1) * t0.z + (-6 * s ** 2 + 6 * s) * b.z + (3 * s ** 2 - 2 * s) * t1.z;
    out.push({ x, z, yaw: i === 0 ? a.yaw : Math.atan2(dx, dz) });
  }
  return out;
}

function line(a: { x: number; z: number }, b: { x: number; z: number }, yaw: number, n: number): Pose[] {
  return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n, yaw }));
}

/** Times each pose by the speed `at(metres left)` along the path. */
function timed(pts: readonly Pose[], at: (left: number) => number): Glide {
  const lens = [0];
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z));
  const total = lens[lens.length - 1]!;
  let t = 0;
  const poses = pts.map((p, i) => {
    if (i > 0) t += (lens[i]! - lens[i - 1]!) / at(total - (lens[i]! + lens[i - 1]!) / 2);
    return { ...p, t };
  });
  return { poses, duration: t };
}

function ease(u: number): number {
  return u * u * (3 - 2 * u);
}
