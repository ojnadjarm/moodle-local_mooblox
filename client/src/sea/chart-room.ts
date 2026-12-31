import { PLAZA } from '../hub/hub-island-plan';
import type { Island } from '../world/coast';
import type { Circle } from '../world/layout';
import type { DrawnIsland } from './chart-islands';
import { LIGHT, portPoint, wrap, type PortKind } from './ports';
import { portParts, type DrawnPort } from './chart-marks';
import { hitsCircle, type Box, type ChartFrame, type Pt } from './chart-plan';

/** An island as the chart needs it: its true circle, its coast where that is not round, and its port's rim point and facing. */
export interface ChartIsland extends Pick<Island, 'x' | 'z' | 'radius' | 'outline'> {
  readonly port: { readonly x: number; readonly z: number; readonly yaw: number; readonly kind?: PortKind };
}

/** A name's box (px). */
export interface NameBox {
  readonly w: number;
  readonly h: number;
}

/** A drawn circle (px). */
export interface Disc extends Pt {
  readonly r: number;
}

/** A true point (m) of `isl`, in radii off its middle. */
const inRadii = (isl: ChartIsland, p: { readonly x: number; readonly z: number }): Pt => ({ x: (p.x - isl.x) / isl.radius, y: (p.z - isl.z) / isl.radius });

/** How an island with a coast of its own is drawn: the coast, and where its plaza lies. */
export function shapeOf(isl: ChartIsland): Pick<DrawnIsland, 'shape' | 'heart'> {
  if (!isl.outline) return {};
  return { shape: isl.outline.filter((_, i) => i % 3 === 0).map((p) => inRadii(isl, p)).reverse(), heart: inRadii(isl, portPoint(isl.port, PLAZA.u, PLAZA.v)) };
}

/** The port of an island drawn as `d`: its bearing, rim point, axes, parts, and its light where that stands on the island's own coast. */
export function portOf(isl: ChartIsland, d: Disc, u: number): { bearing: number; rim: Pt; out: Pt; right: Pt; light: Pt | undefined; port: DrawnPort } {
  const bearing = Math.atan2(isl.port.z - isl.z, isl.port.x - isl.x);
  const on = (q: Pt): Pt => ({ x: d.x + q.x * d.r, y: d.y + q.y * d.r });
  const rim = on(isl.outline ? inRadii(isl, isl.port) : { x: Math.cos(bearing), y: Math.sin(bearing) });
  const out = { x: Math.sin(isl.port.yaw), y: Math.cos(isl.port.yaw) };
  const right = { x: Math.cos(isl.port.yaw), y: -Math.sin(isl.port.yaw) };
  const light = isl.outline && on(inRadii(isl, portPoint(isl.port, LIGHT.u, LIGHT.v)));
  return { bearing, rim, out, right, light, port: portParts(rim, out, right, Math.max(7 * u, Math.min(12 * u, d.r * 0.3)), u, isl.port.kind === 'walled', light) };
}

/** What a drawn port covers: its anchor badge, and its lighthouse or towers. */
export const portDiscs = (p: DrawnPort, u: number): Disc[] => [
  { x: p.badge.x, y: p.badge.y, r: p.badgeR + 2 * u },
  ...p.lights.map(({ x, y }) => (p.walled ? { x, y: y - p.size * 0.5, r: p.size * 0.7 } : { x, y: y - p.size * 0.6, r: p.size * 0.9 })),
];

/** The ground of a drawn island: lawn, cliff and beach. */
export const landDisc = (d: Disc, u: number): Disc => ({ x: d.x, y: d.y + Math.max(3.5 * u, d.r * 0.17), r: d.r * 1.15 });

/** Water kept between two drawn islands, their ports and names (chart units). */
const WATER = 5;
/** Drawn radius (chart units) at least, for a kid to read; and the sizes tried, with and without room for the names. */
const LEAST = 36;
const SIZES = { named: [1, 0.85, 0.72, 0.62], bare: [1, 0.9, 0.8, 0.7, 0.62, 0.55] } as const;
/** Most an island's direction from the main one may turn (rad). */
const TURN = 0.7;
/** Most of the sheet the islands may cover, with and without their names: past it no arrangement fits. */
const FILL = { named: 0.47, bare: 0.62 } as const;
/** Most a crowded sea is first drawn out over the slack side of the sheet. */
const STRETCH = 2.2;
const ROUNDS = 200;
/** Islands still this deep in one another (waters) after a while never come free. */
const STUCK = { round: 60, waters: 3.5 } as const;

/**
 * Where every island is drawn: larger than life, on its true place where it has room, else moved the least that clears the others,
 * their ports and names, all inside `area` and above `bar`. `names` are the name boxes (px) to try in turn, the longest first;
 * `named` says which got room, null for none: then the last ones go on the islands themselves. `spots` are the names' places.
 */
export function placeIslands(islands: readonly ChartIsland[], f: ChartFrame, u: number, area: Box, bar: Box | null, names: readonly (readonly NameBox[])[]): { discs: Disc[]; named: number | null; spots: Box[] } {
  const full = islands.map((c) => ({ x: f.px(c.x), y: f.py(c.z), r: Math.max(c.radius * f.k, LEAST * u) }));
  const ground = (d: Disc, i: number): Disc[] => [landDisc(d, u), ...portDiscs(portOf(islands[i]!, d, u).port, u)];
  const starts = [full, drawnOut(full, u, area, bar)];
  let best = full;
  let least = Infinity;
  const onLand = (): Box[] => (names.at(-1) ?? []).map((n, i) => across(best[i]!, n, ground(best[i]!, i)));
  for (const [named, boxes] of [...names.entries(), [null, null] as const])
    for (const s of boxes ? SIZES.named : SIZES.bare)
      for (const from of starts) {
        const discs = from.map((d) => ({ ...d, r: d.r * s }));
        const parts = discs.map((d, i) => {
          const land = ground(d, i);
          return [...land, ...(boxes ? nameDiscs(beside(d, boxes[i]!, land, u)) : [])].map((p) => ({ x: p.x - d.x, y: p.y - d.y, r: p.r }));
        });
        const cover = parts.reduce((sum, ps, i) => sum + Math.PI * ps.slice(0, 3).reduce((a, p) => a + p.r * p.r, 0) + (boxes ? boxes[i]!.w * boxes[i]!.h : 0), 0);
        if (cover > area.w * area.h * (boxes ? FILL.named : FILL.bare) && s > 0.55) break;
        const { at, clear } = settle(discs, parts, area, bar, WATER * u);
        // Too many islands for the sheet at any size: the last, smallest try stands.
        if (!clear && !boxes && least === Infinity) best = at;
        if (!clear) continue;
        const turn = turned(from, at);
        if (turn <= TURN && boxes) return { discs: at, named, spots: at.map((d, i) => beside(d, boxes[i]!, ground(d, i), u)) };
        if (!boxes && turn < least) [best, least] = [at, turn];
        if (least <= TURN) return { discs: best, named: null, spots: onLand() };
      }
  return { discs: best, named: null, spots: onLand() };
}

/** The islands spread over the slack side of the sheet, for a crowded sea. */
function drawnOut(discs: readonly Disc[], u: number, area: Box, bar: Box | null): Disc[] {
  const high = (bar?.y ?? area.y + area.h) - area.y;
  const spread = (at: readonly number[], from: number, room: number): ((v: number) => number) => {
    const lo = Math.min(...at);
    const hi = Math.max(...at);
    const k = Math.max(1, Math.min(STRETCH, (room - 110 * u) / Math.max(1, hi - lo)));
    return (v) => from + room / 2 + (v - (lo + hi) / 2) * k;
  };
  const x = spread(discs.map((d) => d.x), area.x, area.w);
  const y = spread(discs.map((d) => d.y), area.y, high);
  return discs.map((d) => ({ x: x(d.x), y: y(d.y), r: d.r }));
}

/** The most (rad) an island's direction from the main one differs between two drawings. */
function turned(a: readonly Pt[], b: readonly Pt[]): number {
  const dir = (l: readonly Pt[], i: number): number => Math.atan2(l[i]!.y - l[0]!.y, l[i]!.x - l[0]!.x);
  return Math.max(0, ...a.slice(1).map((_, k) => Math.abs(wrap(dir(a, k + 1) - dir(b, k + 1)))));
}

const clearOf = (b: Box, ports: readonly Disc[]): boolean => !ports.some((p) => hitsCircle(b, p));

/** A name's place below its island or, with the port there, above. */
function beside(d: Disc, n: NameBox, ground: readonly Disc[], u: number): Box {
  const below = { ...n, x: d.x - n.w / 2, y: d.y + d.r * 1.4 + 3 * u };
  return clearOf(below, ground.slice(1)) ? below : { ...below, y: d.y - d.r * 1.2 - 3 * u - n.h };
}

/** A name's place on its own island, off the port. */
function across(d: Disc, n: NameBox, ground: readonly Disc[]): Box {
  const low = { ...n, x: d.x - n.w / 2, y: d.y + d.r * 0.4 - n.h / 2 };
  return clearOf(low, ground.slice(1)) ? low : { ...low, y: d.y - d.r * 0.4 - n.h / 2 };
}

/** A name's box as a row of discs. */
function nameDiscs(b: Box): Disc[] {
  const r = b.h / 2;
  const count = Math.max(2, Math.ceil(b.w / b.h) + 1);
  return Array.from({ length: count }, (_, k) => ({ x: b.x + r + ((b.w - b.h) * k) / (count - 1), y: b.y + r, r }));
}

/** Pushes the islands apart until no two parts touch, each drawn back to its true place meanwhile; `clear` when they all fit. */
function settle(start: readonly Disc[], parts: readonly (readonly Disc[])[], area: Box, bar: Box | null, gap: number): { at: Disc[]; clear: boolean } {
  const at = start.map((d) => ({ ...d }));
  const reach = parts.map((ps) => Math.max(...ps.map((p) => Math.hypot(p.x, p.y) + p.r)));
  for (let round = 0; round < ROUNDS; round++) {
    const pull = Math.max(0, 0.06 * (1 - round / (ROUNDS * 0.6)));
    at.forEach((d, i) => {
      d.x += (start[i]!.x - d.x) * pull;
      d.y += (start[i]!.y - d.y) * pull;
    });
    let worst = 0;
    for (let i = 0; i < at.length; i++)
      for (let j = i + 1; j < at.length; j++) {
        const [a, b] = [at[i]!, at[j]!];
        if (Math.hypot(a.x - b.x, a.y - b.y) > reach[i]! + reach[j]! + gap) continue;
        let deep = 0;
        let nx = 0;
        let ny = 0;
        for (const p of parts[i]!)
          for (const q of parts[j]!) {
            const dx = b.x + q.x - a.x - p.x;
            const dy = b.y + q.y - a.y - p.y;
            const d = Math.hypot(dx, dy);
            const over = p.r + q.r + gap - d;
            if (over <= deep) continue;
            deep = over;
            nx = d > 0.01 ? dx / d : 1;
            ny = d > 0.01 ? dy / d : 0;
          }
        worst = Math.max(worst, deep);
        a.x -= (nx * deep) / 2;
        a.y -= (ny * deep) / 2;
        b.x += (nx * deep) / 2;
        b.y += (ny * deep) / 2;
      }
    at.forEach((d, i) => {
      let [x0, x1, y0, y1] = [-Infinity, Infinity, -Infinity, Infinity];
      for (const p of parts[i]!) {
        const under = bar && d.x + p.x + p.r > bar.x && d.x + p.x - p.r < bar.x + bar.w;
        x0 = Math.max(x0, area.x + p.r - p.x);
        x1 = Math.min(x1, area.x + area.w - p.r - p.x);
        y0 = Math.max(y0, area.y + p.r - p.y);
        y1 = Math.min(y1, (under ? bar.y : area.y + area.h) - p.r - p.y);
      }
      const x = Math.max(x0, Math.min(x1, d.x));
      const y = Math.max(y0, Math.min(y1, d.y));
      worst = Math.max(worst, Math.abs(x - d.x), Math.abs(y - d.y));
      d.x = x;
      d.y = y;
    });
    if (round === STUCK.round && worst > gap * STUCK.waters) break;
    if (worst < gap * 0.2 && pull === 0) return { at, clear: true };
  }
  return { at, clear: false };
}

/**
 * Where a true point (m) lies on the drawn chart: on an island it keeps its place on the drawn one; at sea it goes with the
 * islands near it, so the boat, its track and the marks stay right beside islands drawn larger and moved.
 */
export function chartPoint(islands: readonly Circle[], discs: readonly Disc[], k: number, x: number, z: number): Pt {
  let sx = 0;
  let sy = 0;
  let sum = 0;
  for (let i = 0; i < islands.length; i++) {
    const c = islands[i]!;
    const d = discs[i]!;
    const dx = x - c.x;
    const dz = z - c.z;
    const far = Math.hypot(dx, dz);
    if (far <= c.radius) return { x: d.x + (dx / c.radius) * d.r, y: d.y + (dz / c.radius) * d.r };
    const r = (d.r + (far - c.radius) * k) / far;
    const w = 1 / (far - c.radius) ** 2;
    sx += (d.x + dx * r) * w;
    sy += (d.y + dz * r) * w;
    sum += w;
  }
  let at = { x: sx / sum, y: sy / sum };
  for (const d of discs) {
    const far = Math.hypot(at.x - d.x, at.y - d.y);
    if (far < d.r && far > 0.01) at = { x: d.x + ((at.x - d.x) / far) * d.r, y: d.y + ((at.y - d.y) / far) * d.r };
  }
  return at;
}

/** Where marks of radius `r` at `points` are drawn: each on the free water nearest to it, off `discs`, `boxes` and the marks before it, inside `area`. */
export function markSpots(points: readonly Pt[], r: number, discs: readonly Disc[], boxes: readonly Box[], area: Box): Pt[] {
  const out: Pt[] = [];
  const free = (p: Pt): boolean =>
    p.x - r > area.x && p.x + r < area.x + area.w && p.y - r > area.y && p.y + r < area.y + area.h &&
    !discs.some((d) => Math.hypot(p.x - d.x, p.y - d.y) < d.r + r) && !boxes.some((b) => hitsCircle(b, { ...p, r })) && !out.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < r * 2);
  for (const p of points) {
    let spot = p;
    search: for (let far = 0; far < r * 24; far += r / 4)
      for (let k = 0; k < 24; k++) {
        const q = { x: p.x + Math.cos((k / 24) * Math.PI * 2) * far, y: p.y + Math.sin((k / 24) * Math.PI * 2) * far };
        if (!free(q)) continue;
        spot = q;
        break search;
      }
    out.push(spot);
  }
  return out;
}
