import type { Circle } from '../world/layout';
import { chartPoint, placeIslands, type ChartIsland, type Disc, type NameBox } from './chart-room';
import { routeAround } from './currents';

/** Chart projection: world metres to canvas pixels (north, -z, up). */
export interface ChartFrame {
  readonly k: number;
  px(x: number): number;
  py(z: number): number;
}

/** A point or direction on the canvas (px). */
export interface Pt {
  readonly x: number;
  readonly y: number;
}

/** A label's box on the chart (px). */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Fits every island (and `reach` m of water round it for its port) into the `w` × `h` canvas inside `pad` px. */
export function chartFrame(islands: readonly Circle[], w: number, h: number, pad: { x: number; top: number; bottom: number }, reach = 30): ChartFrame {
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const c of islands) {
    x0 = Math.min(x0, c.x - c.radius - reach);
    x1 = Math.max(x1, c.x + c.radius + reach);
    z0 = Math.min(z0, c.z - c.radius - reach);
    z1 = Math.max(z1, c.z + c.radius + reach);
  }
  const iw = w - pad.x * 2;
  const ih = h - pad.top - pad.bottom;
  const k = Math.min(iw / Math.max(1, x1 - x0), ih / Math.max(1, z1 - z0));
  const ox = pad.x + (iw - (x1 - x0) * k) / 2 - x0 * k;
  const oy = pad.top + (ih - (z1 - z0) * k) / 2 - z0 * k;
  return { k, px: (x) => ox + x * k, py: (z) => oy + z * k };
}

/** The chart's plan on a w × h px canvas at `u` px per chart unit: paper margin, scale band, the sea, the title strip, the projection and every island as drawn. */
export interface ChartLayout {
  readonly m: number;
  readonly band: number;
  readonly sea: Box;
  readonly titleY: number;
  readonly titleH: number;
  /** Islands as drawn: larger than life so a kid can read them, and moved apart where that makes them touch. */
  readonly discs: readonly Disc[];
  /** Which of the names tried got room beside its island; null for none. */
  readonly named: number | null;
  /** Each name's place (px): beside its island, or on it without room; [] with no names given. */
  readonly spots: readonly Box[];
  /** Where a true point (m) lies among the drawn islands (px). */
  at(x: number, z: number): Pt;
}

/** `bar` is the controls' box, kept clear; `names` the islands' name boxes (px) to try in turn. */
export function chartLayout(islands: readonly ChartIsland[], w: number, h: number, u: number, titlePx: number, bar: Box | null = null, names: readonly (readonly NameBox[])[] = []): ChartLayout {
  const m = 10 * u;
  const band = 6 * u;
  const sea = { x: m + band, y: m + band, w: w - 2 * (m + band), h: h - 2 * (m + band) };
  const titleY = sea.y + 8 * u;
  const titleH = titlePx * 1.9 * 1.22;
  const frame = chartFrame(islands, w, h, { x: sea.x + 50 * u, top: titleY + titleH + 46 * u, bottom: m + band + 62 * u });
  const top = titleY + titleH + 4 * u;
  const area = { x: sea.x + 6 * u, y: top, w: sea.w - 12 * u, h: sea.y + sea.h - top - 6 * u };
  const { discs, named, spots } = placeIslands(islands, frame, u, area, bar, names);
  return { m, band, sea, titleY, titleH, discs, named, spots, at: (x, z) => chartPoint(islands, discs, frame.k, x, z) };
}

/** Nudges marks apart so no two centres sit closer than `gap` px (later marks move away from earlier ones). */
export function spread(points: readonly Pt[], gap: number): Pt[] {
  const out: Pt[] = [];
  for (const p of points) {
    let { x, y } = p;
    for (let round = 0; round < 4; round++)
      for (const q of out) {
        const d = Math.hypot(x - q.x, y - q.y);
        if (d >= gap) continue;
        const ux = d > 0.01 ? (x - q.x) / d : 1;
        const uy = d > 0.01 ? (y - q.y) / d : 0;
        x = q.x + ux * gap;
        y = q.y + uy * gap;
      }
    out.push({ x, y });
  }
  return out;
}

const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
export const hitsCircle = (a: Box, c: { x: number; y: number; r: number }): boolean => {
  const nx = Math.max(a.x, Math.min(c.x, a.x + a.w));
  const ny = Math.max(a.y, Math.min(c.y, a.y + a.h));
  return (nx - c.x) ** 2 + (ny - c.y) ** 2 < c.r * c.r;
};

/**
 * Places each island's label (w × h px) beside its disc (x, y, r): below, above, right, left, then the diagonals, taking the
 * first spot inside `bounds` that clears every placed label, every disc and every `obstacles` disc; else the least overlap.
 */
export function placeLabels(
  items: readonly { x: number; y: number; r: number; w: number; h: number }[],
  bounds: Box,
  gap = 4,
  obstacles: readonly { x: number; y: number; r: number }[] = [],
  keepOut: readonly Box[] = [],
): Box[] {
  const placed: Box[] = [];
  const discs = [...items.map((i) => ({ x: i.x, y: i.y, r: i.r })), ...obstacles];
  for (const it of items) {
    const g = it.r + gap;
    const spots: Box[] = [
      { x: it.x - it.w / 2, y: it.y + g, w: it.w, h: it.h },
      { x: it.x - it.w / 2, y: it.y - g - it.h, w: it.w, h: it.h },
      { x: it.x + g, y: it.y - it.h / 2, w: it.w, h: it.h },
      { x: it.x - g - it.w, y: it.y - it.h / 2, w: it.w, h: it.h },
      { x: it.x + g * 0.7, y: it.y + g * 0.7, w: it.w, h: it.h },
      { x: it.x - g * 0.7 - it.w, y: it.y - g * 0.7 - it.h, w: it.w, h: it.h },
      { x: it.x + g * 0.7, y: it.y - g * 0.7 - it.h, w: it.w, h: it.h },
      { x: it.x - g * 0.7 - it.w, y: it.y + g * 0.7, w: it.w, h: it.h },
    ].map((b) => clampBox(b, bounds));
    const cost = (b: Box): number => [...placed, ...keepOut].filter((p) => overlaps(p, b)).length * 2 + discs.filter((d) => hitsCircle(b, d)).length;
    let best = spots[0]!;
    let low = Infinity;
    for (const s of spots) {
      const c = cost(s);
      if (c < low) {
        low = c;
        best = s;
      }
      if (c === 0) break;
    }
    placed.push(best);
  }
  return placed;
}

/** The first of `spots` (w × h boxes) that clears every disc and box, else null. */
export function freeSpot(spots: readonly Box[], discs: readonly { x: number; y: number; r: number }[], boxes: readonly Box[]): Box | null {
  return spots.find((b) => !boxes.some((p) => overlaps(p, b)) && !discs.some((d) => hitsCircle(b, d))) ?? null;
}

function clampBox(b: Box, r: Box): Box {
  return { ...b, x: Math.max(r.x, Math.min(r.x + r.w - b.w, b.x)), y: Math.max(r.y, Math.min(r.y + r.h - b.h, b.y)) };
}

/** The chart's way to a port's badge, in drawn px: from `start` round the drawn `isles` in the way, in on the port's axis; out along `leave` first when the straight way would cross the island it leaves. */
export function chartWay(start: Pt, isles: readonly { x: number; y: number; r: number }[], to: number, end: { badge: Pt; out: Pt; gap: number; lead: number }, leave?: Pt): Pt[] {
  const stop = { x: end.badge.x + end.out.x * end.gap, y: end.badge.y + end.out.y * end.gap };
  const lead = { x: stop.x + end.out.x * end.lead, y: stop.y + end.out.y * end.lead };
  // Water kept round each island, as the boat's onWater; the target's never past its lead, so it is rounded only from behind.
  const discs = isles.map((k, i) => ({ x: k.x, z: k.y, radius: i === to ? Math.min(k.r * 1.3, Math.hypot(lead.x - k.x, lead.y - k.y) - 1) : k.r * 1.3 }));
  const home = isles.find((k) => Math.hypot(start.x - k.x, start.y - k.y) < k.r * 1.3);
  const go = end.gap + end.lead;
  const off = leave && home && reach(start, lead, home) < home.r * 1.1 ? [start, { x: start.x + leave.x * go, y: start.y + leave.y * go }] : [start];
  const a = off[off.length - 1]!;
  const skip = discs.flatMap((d, i) => (Math.hypot(a.x - d.x, a.y - d.z) < d.radius ? [i] : []));
  const mid = routeAround({ x: a.x, z: a.y }, { x: lead.x, z: lead.y }, discs, skip, 0).slice(1, -1);
  return [...off, ...mid.map((p) => ({ x: p.x, y: p.z })), lead, stop];
}

/** The nearest the segment a-b comes to c (px). */
function reach(a: Pt, b: Pt, c: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a.x + dx * t - c.x, a.y + dy * t - c.y);
}

/** Appends (x, z) to a sailed track when it moved `step` m from the last point; keeps the last `max` points. */
export function trackPush(track: { x: number; z: number }[], x: number, z: number, step = 5, max = 500): boolean {
  const last = track[track.length - 1];
  if (last && Math.hypot(last.x - x, last.z - z) < step) return false;
  track.push({ x, z });
  if (track.length > max) track.splice(0, track.length - max);
  return true;
}

/** The hit under (x, y): the nearest whose centre is within its `r`, or whose port is under it; null for none. */
export function hitAt<T extends Disc & { readonly port?: Disc }>(hits: readonly T[], x: number, y: number): T | null {
  let best: T | null = null;
  let bestD = Infinity;
  for (const h of hits)
    for (const at of h.port ? [h, h.port] : [h]) {
      const d = Math.hypot(at.x - x, at.y - y);
      if (d <= at.r && d < bestD) {
        best = h;
        bestD = d;
      }
    }
  return best;
}
