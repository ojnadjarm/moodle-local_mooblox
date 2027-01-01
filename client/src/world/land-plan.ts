import { Vector3 } from 'three';
import type { Circle } from './layout';

/** An island seen from its port: `u` metres from the middle towards the port, `v` to the right as you sail in. */
export class Frame {
  readonly ux: number;
  readonly uz: number;
  readonly yaw: number;
  constructor(readonly c: Circle, entry: number) {
    this.ux = Math.cos(entry);
    this.uz = Math.sin(entry);
    this.yaw = Math.atan2(this.ux, this.uz);
  }
  at(u: number, v: number, y = 0): Vector3 {
    return new Vector3(this.c.x + this.ux * u + this.uz * v, y, this.c.z + this.uz * u - this.ux * v);
  }
}

/** The frame of a section's island: its port lies opposite its bearing from the plaza. */
export const zoneFrame = (z: Circle & { readonly angle: number }): Frame => new Frame(z, z.angle + Math.PI);

/** A point of the island's frame. */
export type UV = readonly [number, number];

/** One row of activities round the plan's centre: its radius and the span (rad) its walk covers. */
export interface Row {
  readonly r: number;
  readonly from: number;
  readonly to: number;
}

/** How a section's island is laid: rows open to the port like the seats of a theatre, each prop in a gap of the row before it. */
export interface LandPlan {
  /** Centre of the rows, metres towards the port. */
  readonly off: number;
  readonly rows: readonly Row[];
  /** Where the activities stand, in course order. */
  readonly spots: readonly UV[];
  /** Where on the first row the stream runs through (rad). */
  readonly gap: number;
}

/** Metres in front of a row where its walk runs, and that walk's half width. */
export const ROW_WALK = 4.3;
export const WALK_HALF = 1.1;
/** Centre to centre along a row, between rows, and half the gap the avenue takes through a row to the next. */
const PITCH = 6.8;
const ROW_STEP = 9;
const AVENUE_GAP = 4.4;
/** The most props one row holds, and the widest half span (rad) of the rows behind it. */
const FIRST_ROW = 8;
const WIDE = 1.45;
/** Lawn (m) kept between a prop's middle and the round rim. */
const RIM = 6;
/** Where a kid stands inside the gate, metres in from the rim. */
const GATE_IN = 4;
/** Half the width a prop takes in a look from the gate (m). */
const SEEN = 2.2;

const wrap = (a: number): number => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const bump = (d: number, at: number, w: number): number => Math.exp(-((wrap(d - at) / w) ** 2));

/** A point `inner` metres inside a row at `t` rad from its middle (positive to the right). */
export const rowPoint = (p: Pick<LandPlan, 'off'>, r: number, t: number, inner = 0): UV => [p.off - (r - inner) * Math.cos(t), (r - inner) * Math.sin(t)];

/** `make`'s answers, each worked out once. */
function once<T>(make: (count: number, radius: number, whale: boolean) => T): (count: number, radius?: number, whale?: boolean) => T {
  const made = new Map<string, T>();
  return (count, radius = 0, whale = false) => {
    const key = `${count} ${radius} ${whale}`;
    if (!made.has(key)) made.set(key, make(count, radius, whale));
    return made.get(key)!;
  };
}

/** Island radius for a section of `count` activities. */
export const landRadius: (count: number) => number = once((count) => {
  if (count <= 1) return 16;
  if (count <= 5) return 19.5;
  let radius = 26.5;
  while (count > FIRST_ROW && landPlan(count, radius).spots.length < count) radius += 0.5;
  return radius;
});

/** The plan for `count` activities on an island of `radius`; fewer spots than `count` when it is too small for them. */
export const landPlan: (count: number, radius: number) => LandPlan = once((count, radius) => {
  const n = Math.min(Math.max(1, count), FIRST_ROW);
  const r = Math.max(9, ((n - 1) * PITCH) / 2.6);
  const off = r - 0.28 * radius;
  const step = PITCH / r;
  const more = count > FIRST_ROW;
  // With a row behind it, the first one parts in the middle for the avenue.
  const open = more ? (AVENUE_GAP - PITCH / 2) / r : 0;
  const ts = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * step).map((t) => t + Math.sign(t) * open);
  const first: Row = { r, from: ts[0]!, to: ts[n - 1]! };
  const gap = -step * (n % 2 ? 0.5 : 1) - open;
  const plan: LandPlan = { off, rows: [first], spots: count ? ts.map((t) => rowPoint({ off }, r, t)) : [], gap };
  return more ? rowsBehind(plan, count, radius) : plan;
});

/** Rows behind the first: one prop after another at the bearing where it shows best from the gate. */
function rowsBehind(plan: LandPlan, count: number, radius: number): LandPlan {
  const gate: UV = [radius - GATE_IN, 0];
  const look = ([u, v]: UV) => ({ at: Math.atan2(v, gate[0] - u), half: SEEN / Math.hypot(gate[0] - u, v) });
  const beast = beastDiscs(count, radius);
  const keep = [...beast, ...streamOf(plan, count, radius).line.map(([u, v, w]): readonly [number, number, number] => [u, v, w - 0.4])];
  const rows = [...plan.rows];
  const all: { row: number; t: number; at: UV; seen: ReturnType<typeof look> }[] = plan.spots.map((at, i) => ({ row: 0, t: i, at, seen: look(at) }));
  const free = (r: number, t: number): boolean => {
    const p = rowPoint(plan, r, t);
    const w = rowPoint(plan, r, t, ROW_WALK);
    return Math.hypot(...p) <= radius - RIM && beast.every(([u, v, d]) => Math.hypot(w[0] - u, w[1] - v) > d + WALK_HALF);
  };
  for (let row = 1; all.length < count; row++) {
    const r = rows[0]!.r + row * ROW_STEP;
    const ts = [1, -1].flatMap((s) => {
      const side: number[] = [];
      for (let t = s > 0 ? 0 : -0.25 / r; Math.abs(t) < WIDE && free(r, t); t += (s * 0.25) / r) side.push(t);
      return side;
    });
    // The bearings still open on this row; `low` is the least room to a prop already placed, seen from the gate.
    let open = ts.map((t) => {
      const at = rowPoint(plan, r, t);
      return { t, at, seen: look(at), low: 0 };
    }).filter(({ at }) => !keep.some(([u, v, d]) => Math.hypot(at[0] - u, at[1] - v) < d + 2.9));
    const pass = (c: (typeof open)[number], seen: (typeof open)[number]['seen']): void => {
      c.low = Math.min(c.low, Math.abs(seen.at - c.seen.at) - seen.half - c.seen.half);
    };
    for (const c of open) for (const { seen } of all) pass(c, seen);
    const mine: number[] = [];
    while (all.length < count && open.length) {
      const room = (c: (typeof open)[number]): number => c.low - Math.abs(c.t) * 0.02;
      const best = open.reduce((a, b) => (room(b) > room(a) ? b : a));
      mine.push(best.t);
      all.push({ row, t: best.t, at: best.at, seen: best.seen });
      open = open.filter((c) => Math.abs(best.t - c.t) * r >= PITCH);
      for (const c of open) pass(c, best.seen);
    }
    if (!mine.length) break;
    rows.push({ r, from: Math.min(0, ...mine), to: Math.max(0, ...mine) });
  }
  return { ...plan, rows, spots: all.sort((a, b) => a.row - b.row || a.t - b.t).map((s) => s.at) };
}

/** Bearing of the sleeping beast's hill: behind the props, left of the gate as you sail in. */
export const HILL = -2.38;
/** How far the beast's body is turned from the port (rad): it lies across, so what stands on its back is clear of its head. */
export const BEAST_TURN = -0.85;
/** How far its face is turned from the port (rad): back over its shoulder, to whoever comes over the bridge. */
export const BEAST_LOOK = 0.36;
/** The beast's size on an island of `radius`. */
export const beastScale = (radius: number): number => Math.min(1.25, Math.max(0.8, (1.25 * radius) / 26.5));
/** Where a beast wears its landmark, along its own body, and the middle of its face as [x, z] (m, unscaled): one that lifts its head, and the whale that lies long. */
const LIFTED = { back: -4.9, face: [1.6, 2.6] } as const;
const LONG = { back: -1.7, face: [0.8, 7.3] } as const;
/** The spot the beast lies on: by the rim, slid along its own length until its landmark shows between two of the `count` activities from the port, and its face between two from the bridge. */
const beastAt: (count: number, radius: number, whale: boolean) => UV = once((count, radius, whale) => {
  const s = beastScale(radius);
  const r = radius - 0.9 * s;
  const [c, n] = [Math.cos(BEAST_TURN), Math.sin(BEAST_TURN)];
  const at = (slide: number): UV => [Math.cos(HILL) * r + c * slide, Math.sin(HILL) * r + n * slide];
  if (!count || count > FIRST_ROW) return at(0);
  const { spots } = landPlan(count, radius);
  const clear = ([gu, gv]: UV, [u, v]: UV): number => Math.min(...spots.map((p) => Math.abs(Math.atan2(p[1] - gv, gu - p[0]) - Math.atan2(v - gv, gu - u))));
  const { back, face: [x, z] } = whale ? LONG : LIFTED;
  const room = (slide: number): number => {
    const [u, v] = at(slide);
    // The landmark is wider than a face, so its gap counts for less.
    return Math.min(0.09, 0.7 * clear([radius - 3, 0], at(slide + back * s)), clear([radius * 0.47 + 8.7, 1], [u + (z * c - x * n) * s, v + (z * n + x * c) * s]));
  };
  const slides = Array.from({ length: 41 }, (_, i) => Math.ceil(i / 2) * (i % 2 ? -0.2 : 0.2));
  return at(slides.reduce((a, b) => (room(b) > room(a) + 1e-9 ? b : a)));
});
/** The spot (x, z) of the beast's own frame on an island of `count` activities: +z to its chest, +x to its near side. */
export function beastSpot(count: number, radius: number, x: number, z: number, whale = false): UV {
  const s = beastScale(radius);
  const [u, v] = beastAt(count, radius, whale);
  const [c, n] = [Math.cos(BEAST_TURN), Math.sin(BEAST_TURN)];
  return [u + (z * c - x * n) * s, v + (z * n + x * c) * s];
}
/** Ground the beast lies on, as [u, v, r]: rump and chest with what it curls in front, and its tail end. */
export const beastDiscs = (count: number, radius: number, whale = false): (readonly [number, number, number])[] =>
  ([[1.2, -5.8, 6.6], [1.6, 1.8, 6.6], [1.5, -12, 3]] as const).map(([x, z, r]) => [...beastSpot(count, radius, x, z, whale), r * beastScale(radius)]);

/** Bearings of the two headlands that hold the island's bays (right, left). */
export const HEADLANDS = [1.42, -1.62] as const;
/** Extra land (m) past the round rim at bearing `d` from the port: a hill behind, two headlands, bays between; none by the port. */
export function headland(d: number, radius: number): number {
  const k = Math.min(1, radius / 26);
  const open = Math.min(1, Math.max(0, (Math.abs(d) - 0.78) / 0.4));
  return open * k * (8 * bump(d, HILL, 0.46) + 4.6 * bump(d, HEADLANDS[0], 0.2) + 4 * bump(d, HEADLANDS[1], 0.24) + 0.7 * (1 + Math.sin(d * 5 + radius)));
}
/** How far (m) the grass of island `c` runs from its middle towards (x, z): out to its headlands on a section's island, its round rim on a plaza. */
export function landReach(c: Circle & { readonly angle?: number }, x: number, z: number): number {
  if (c.angle === undefined) return c.radius;
  return c.radius + headland(wrap(c.angle + Math.PI - Math.atan2(z - c.z, x - c.x)), c.radius);
}
/** How far (m) the beach runs out past the land at bearing `d`. */
export const beachAt = (d: number): number => 1.7 + 3.4 * (bump(d, 0.98, 0.17) + bump(d, 2.15, 0.3) + bump(d, -2.4, 0.3));

/** How far (m) the sand of island `c` runs from its middle towards (x, z). */
export function sandReach(c: Circle & { readonly angle?: number }, x: number, z: number): number {
  return landReach(c, x, z) + (c.angle === undefined ? PLAZA_SAND : beachAt(wrap(c.angle + Math.PI - Math.atan2(z - c.z, x - c.x))) + 0.9);
}
/** How far (m) a plaza's round beach runs out past its rim. */
const PLAZA_SAND = 4;

/** The sea arch off the right headland: its middle and its scale. */
export function seaArch(radius: number): { readonly at: UV; readonly k: number; readonly turn: number } {
  const k = Math.min(1, radius / 26);
  const d = HEADLANDS[0];
  const r = radius + headland(d, radius) + 6.5 * k;
  return { at: [Math.cos(d) * r, Math.sin(d) * r], k, turn: 0.5 };
}

/** The sea arch's feet and the rock under it, as [u, v, r]: a boat goes round them. */
export function seaArchFeet(radius: number): (readonly [number, number, number])[] {
  const { at: [u, v], k, turn } = seaArch(radius);
  return ([[-3.9, 2], [3.3, 1.7]] as const).map(([x, r]) => [u + x * k * -Math.sin(turn), v + x * k * -Math.cos(turn), r * k]);
}

/** The stream in the island's frame: [u, v, half width]; the avenue crosses it on `bridge`, ducks live on `pond`. */
export type StreamPoint = readonly [number, number, number];
export interface Stream {
  readonly line: readonly StreamPoint[];
  /** Where the avenue crosses it, metres from the middle towards the port. */
  readonly bridge: number;
  readonly pond: { readonly u: number; readonly v: number; readonly r: number };
}

/** From the spring under the beast's chin, through a gap in the first row, under the avenue and over the rim beside the port. */
export function streamOf(p: LandPlan, count: number, radius: number, whale = false): Stream {
  const s = beastScale(radius);
  const [bu, bv] = beastSpot(count, radius, 0, 0, whale);
  const spring: UV = [bu + Math.cos(BEAST_LOOK) * 4.6 * s, bv + Math.sin(BEAST_LOOK) * 4.6 * s];
  const r = p.rows[0]!.r;
  const g = rowPoint(p, r, p.gap);
  const w = rowPoint(p, r, p.gap, ROW_WALK);
  const bridge = radius * 0.47;
  const pond = { u: (w[0] + bridge) * 0.5 - 0.6, v: Math.max(-r * 0.52, w[1] - 0.6), r: 2.3 };
  const end = STREAM_END;
  const eu = Math.sqrt((radius - 0.3) ** 2 - end * end);
  const line = smooth([[spring[0], spring[1], 1.2], [(spring[0] + g[0]) / 2 - 0.5, (spring[1] + g[1]) / 2, 0.9], [g[0], g[1], 0.75], [w[0], w[1], 0.75], [pond.u, pond.v, 1.5], [bridge - 1.7, -2.7, 1.0], [bridge, 0, 0.95], [bridge + 1.4, 3, 1.0], [(bridge + 1.4 + eu) / 2 + 0.6, 7.6, 1.1], [eu, end, 1.35]], 1.5);
  return { line, bridge, pond };
}
/** The avenue's bridge over the stream: half its length and its half width to the parapets' middles (m). */
export const BRIDGE = { half: 3.1, wide: 1.55 } as const;
/** Where the stream leaves the land, metres to the right of the port's axis. */
export const STREAM_END = 11.2;

/** Points along a smooth line through `pts` about `step` m apart, each with its half width. */
function smooth(pts: readonly StreamPoint[], step: number): StreamPoint[] {
  const out: StreamPoint[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b, c, d] = [pts[Math.max(0, i - 1)]!, pts[i]!, pts[i + 1]!, pts[Math.min(pts.length - 1, i + 2)]!];
    const n = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const at = (j: 0 | 1 | 2): number => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      out.push([at(0), at(1), at(2)]);
    }
  }
  out.push(pts[pts.length - 1]!);
  return out;
}
