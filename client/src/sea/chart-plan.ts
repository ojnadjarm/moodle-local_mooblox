import type { Circle } from '../world/layout';
import { seededRandom } from '../world/random';
import { routeAround } from './currents';
import type { Pose } from './ports';

/** Chart projection: world metres to canvas pixels (north, -z, up). */
export interface ChartFrame {
  readonly k: number;
  px(x: number): number;
  py(z: number): number;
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

const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const hitsCircle = (a: Box, c: { x: number; y: number; r: number }): boolean => {
  const nx = Math.max(a.x, Math.min(c.x, a.x + a.w));
  const ny = Math.max(a.y, Math.min(c.y, a.y + a.h));
  return (nx - c.x) ** 2 + (ny - c.y) ** 2 < c.r * c.r;
};

/**
 * Places each island's label (w × h px) beside its disc (x, y, r): below, above, right, left, then the diagonals, taking the
 * first spot inside `bounds` that clears every placed label and every disc; else the spot with the least overlap.
 */
export function placeLabels(items: readonly { x: number; y: number; r: number; w: number; h: number }[], bounds: Box, gap = 4): Box[] {
  const placed: Box[] = [];
  const discs = items.map((i) => ({ x: i.x, y: i.y, r: i.r }));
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
    const cost = (b: Box): number => placed.filter((p) => overlaps(p, b)).length * 2 + discs.filter((d) => hitsCircle(b, d)).length;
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

function clampBox(b: Box, r: Box): Box {
  return { ...b, x: Math.max(r.x, Math.min(r.x + r.w - b.w, b.x)), y: Math.max(r.y, Math.min(r.y + r.h - b.h, b.y)) };
}

/** A low-poly island outline: `n` corners round the unit circle, each at 0.86-1.04 of the radius, seeded per island. */
export function outline(seed: number, n = 11): { x: number; y: number }[] {
  const rand = seededRandom(seed * 7919 + 17);
  return Array.from({ length: n }, (_, i) => {
    const a = ((i + (rand() - 0.5) * 0.5) / n) * Math.PI * 2;
    const r = 0.86 + rand() * 0.18;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  });
}

/** The way from `from` to a port: round the islands in the way (not the one it is leaving), in on the slip to the berth. */
export function chartRoute(from: { x: number; z: number }, mouth: Pose, berth: { x: number; z: number }, islands: readonly Circle[]): { x: number; z: number }[] {
  const lead = { x: mouth.x + Math.sin(mouth.yaw) * 15, z: mouth.z + Math.cos(mouth.yaw) * 15 };
  const leaving = islands.map((c, i) => (Math.hypot(c.x - from.x, c.z - from.z) < c.radius + 40 ? i : -1)).filter((i) => i >= 0);
  return [{ x: from.x, z: from.z }, ...routeAround(from, lead, islands, leaving).slice(1), { x: mouth.x, z: mouth.z }, { x: berth.x, z: berth.z }];
}

/** Appends (x, z) to a sailed track when it moved `step` m from the last point; keeps the last `max` points. */
export function trackPush(track: { x: number; z: number }[], x: number, z: number, step = 5, max = 500): boolean {
  const last = track[track.length - 1];
  if (last && Math.hypot(last.x - x, last.z - z) < step) return false;
  track.push({ x, z });
  if (track.length > max) track.splice(0, track.length - max);
  return true;
}
