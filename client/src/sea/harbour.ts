import { PORT, portPoint, wrap, type Harbour, type Pose } from './ports';

/** A scripted run on the water: timed poses the boat follows (docking, casting off). */
export interface Glide {
  readonly poses: readonly (Pose & { readonly t: number })[];
  readonly duration: number;
}

/** Docking speeds (m/s): the least glide speed, the most, and the creep alongside the stage. */
const DOCK = { min: 5, max: 9, creep: 1.4, slow: 7 } as const;
/** Casting off: reverse out of the slip, swing the bow round, run out past the mouth (seconds and metres). */
const CAST = { back: PORT.tip + 1.5, reverse: 1.5, swing: 1.3, out: 0.8 } as const;
/** How far in front of the mouth a boat must be to glide straight in; otherwise it rounds this outer point first. */
const OUTER = 8;

/**
 * Docking: from the boat's pose along a curve that leaves on its heading and arrives on the slip axis heading in (straight
 * to the mouth when the boat is in front of the harbour, round an outer point when it is beside it), then bow first up the
 * slip to the berth, easing to a creep at the end.
 */
export function dockGlide(from: Pose, speed: number, h: Harbour): Glide {
  const inward = wrap(h.yaw + Math.PI);
  const local = toPort(h, from.x, from.z);
  const via = local.u >= PORT.mouth + OUTER * 0.5 && Math.abs(local.v) < local.u - PORT.mouth + 4 ? h.mouth : { ...portPoint(h, PORT.mouth + OUTER, 0), yaw: h.yaw };
  const pts: Pose[] = hermite(from, via, inward, 28);
  if (via !== h.mouth) pts.push(...line(via, h.mouth, inward, 6).slice(1));
  pts.push(...line(h.mouth, h.berth, inward, 14).slice(1));
  const v0 = Math.max(DOCK.min, Math.min(DOCK.max, speed));
  return timed(pts, (left) => (left < DOCK.slow ? DOCK.creep + (v0 - DOCK.creep) * (left / DOCK.slow) ** 1.5 : v0));
}

/** The slide from inside the harbour: creep speed (m/s), the least time, the lane half-width and the way round a pier. */
const SLIDE = { speed: 3.8, min: 1.8, lane: PORT.finger - PORT.fingerHalf - 1, outU: PORT.tip + 3, left: -8.6, right: 8.6 } as const;

/** Docking from where the boat is: a glide in from off the mouth, the berth slide from inside the harbour. */
export function dockRun(from: Pose, speed: number, h: Harbour): Glide {
  return toPort(h, from.x, from.z).u >= PORT.tip + 1 ? dockGlide(from, speed, h) : berthSlide(from, h);
}

/**
 * The berth slide (auto-align): from inside the harbour the boat slides to the berth, turning bow in on the way; beside a
 * finger pier it first slips out past the tips and onto the slip axis. Creeps in, never fast.
 */
export function berthSlide(from: Pose, h: Harbour): Glide {
  const inward = wrap(h.yaw + Math.PI);
  const l = toPort(h, from.x, from.z);
  const pts: Pose[] = [from];
  if (Math.abs(l.v) > SLIDE.lane) {
    const v = Math.max(SLIDE.left, Math.min(SLIDE.right, l.v));
    const out = portPoint(h, SLIDE.outU, v);
    pts.push(...line(from, out, h.yaw, 6).slice(1));
    const axis = portPoint(h, SLIDE.outU, 0);
    pts.push(...line(out, axis, v < 0 ? wrap(h.yaw + Math.PI / 2) : wrap(h.yaw - Math.PI / 2), 4).slice(1));
  }
  const last = pts[pts.length - 1]!;
  const n = 12;
  for (let i = 1; i <= n; i++) {
    const u = ease(i / n);
    // Bow swings in over the first two thirds of the slide.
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
  const out = portPoint(h, PORT.mouth + 4, 2.5);
  const poses: (Pose & { t: number })[] = [];
  const n = 10;
  for (let k = 0; k <= n; k++) {
    const u = ease(k / n);
    poses.push({ x: h.berth.x + (back.x - h.berth.x) * u, z: h.berth.z + (back.z - h.berth.z) * u, yaw: inward, t: (CAST.reverse * k) / n });
  }
  // The swing turns through the side away from the breakwater.
  for (let k = 1; k <= n; k++) {
    const u = ease(k / n);
    const p = portPoint(h, CAST.back + 1.8 * u, 1.6 * Math.sin(u * Math.PI * 0.5));
    poses.push({ ...p, yaw: wrap(inward - Math.PI * u), t: CAST.reverse + (CAST.swing * k) / n });
  }
  const from = poses[poses.length - 1]!;
  for (let k = 1; k <= n; k++) {
    const u = k / n;
    poses.push({ x: from.x + (out.x - from.x) * u, z: from.z + (out.z - from.z) * u, yaw: h.yaw, t: CAST.reverse + CAST.swing + (CAST.out * k) / n });
  }
  return { poses, duration: poses[poses.length - 1]!.t };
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
