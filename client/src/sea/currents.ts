import type { Circle } from '../world/layout';

/** A learning current: the way from a finished island's dock to the next open island's dock (chart data; nothing pushes the boat). */
export interface Current {
  readonly from: number;
  readonly to: number;
  readonly points: readonly { x: number; z: number }[];
}

/** Ribbon half-width (m), the push at its centre (m/s) and how far a polyline keeps from islands on the way. */
export const FLOW = { half: 6, push: 6, clear: 36 } as const;

/** Island pairs (index into `circles`) that get a current: from a finished step to the next open one. */
export function currentEdges(steps: readonly { island: number; finished: boolean; open: boolean }[]): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < steps.length; i++) if (steps[i]!.finished && steps[i + 1]!.open) out.push([steps[i]!.island, steps[i + 1]!.island]);
  return out;
}

/** A polyline from a to b that bends round every other island in the way (one detour per island, in the order they come). */
export function routeAround(a: { x: number; z: number }, b: { x: number; z: number }, islands: readonly Circle[], skip: readonly number[], clear: number = FLOW.clear): { x: number; z: number }[] {
  const turns: { x: number; z: number; t: number }[] = [];
  for (let i = 0; i < islands.length; i++) {
    if (skip.includes(i)) continue;
    const c = islands[i]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / len2));
    const px = a.x + dx * t - c.x;
    const pz = a.z + dz * t - c.z;
    const d = Math.hypot(px, pz);
    const need = c.radius + clear;
    if (d >= need) continue;
    // Out past the island on the side the line already leans to.
    const nx = d > 0.01 ? px / d : -dz / Math.sqrt(len2);
    const nz = d > 0.01 ? pz / d : dx / Math.sqrt(len2);
    turns.push({ x: c.x + nx * need, z: c.z + nz * need, t });
  }
  turns.sort((p, q) => p.t - q.t);
  return [a, ...turns.map(({ x, z }) => ({ x, z })), b];
}

/** An island a way goes round, or a harbour's wall or a rock: those are passed closer. */
export interface Shore extends Circle {
  readonly wall?: true;
  readonly rock?: true;
}
/** The water kept off a wall (m), and the share of an island's when there is little. */
const WALL_KEEP = { most: 9, share: 0.36 } as const;
const off = (c: Shore, keep: number): number => c.radius + (c.rock ? ROCK_KEEP : c.wall ? Math.min(WALL_KEEP.most, keep * WALL_KEEP.share) : keep);

/** Nearer a rim than this (m) a bent line counts as blocked; the water a way round then keeps, less where there is no more; the points tried round an island. */
const BLOCKED = 26;
const KEEP = [34, 28, 14] as const;
const RING = 12;

/** `routeAround`, or where that runs onto an island (several close together) or a wall the shortest way that does not. */
export function openWay(a: { x: number; z: number }, b: { x: number; z: number }, islands: readonly Shore[]): { x: number; z: number }[] {
  const bent = routeAround(a, b, islands.filter((c) => !c.wall), []);
  if (bent.every((p, i) => i === 0 || !blockers(bent[i - 1]!, p, a, b, islands, BLOCKED).length)) return bent;
  for (const keep of KEEP) {
    const way = shortestWay(a, b, islands, keep);
    if (way) return way;
  }
  return bent;
}

/** The water kept off a rock (m), and how much longer (m) a way round one may be to keep more off the islands. */
export const ROCK_KEEP = 9;
const LONGER = 20;
/** Shores farther than this (m) from a leg do not matter to the way round a rock on it. */
const AROUND = 90;

/** Whether the run from p to q keeps `keep` m off every rock, or off one p is nearer to already comes no nearer. */
export const clearRun = (p: Spot, q: Spot, rocks: readonly Circle[], keep: number): boolean => !hits(p, q, rocks, rocks.map((c) => Math.min(c.radius + keep, Math.hypot(p.x - c.x, p.z - c.z) - 0.1))).length;

/** The way `points`, clear of `islands`, bent round the `rocks` it would run into; the rest of it stays as it is. */
export function roundRocks(points: readonly Spot[], islands: readonly Shore[], rocks: readonly Circle[]): { x: number; z: number }[] {
  const stones = rocks.map((c): Shore => ({ x: c.x, z: c.z, radius: c.radius, rock: true }));
  const turns = points.filter((p, i) => i === 0 || i === points.length - 1 || rocks.every((c) => Math.hypot(p.x - c.x, p.z - c.z) >= c.radius + ROCK_KEEP));
  return turns.flatMap((q, i) => {
    const p = turns[i - 1];
    if (!p) return [q];
    const cut = points.indexOf(q) - points.indexOf(p) > 1;
    return cut || blockers(p, q, p, q, stones, 0).length ? (shortWay(p, q, [...islands, ...stones])?.slice(1) ?? [q]) : [q];
  });
}

/** Of the ways from a to b with more or less water off the islands the widest that is hardly longer than the shortest; looked for among the shores nearby first. */
function shortWay(a: Spot, b: Spot, shores: readonly Shore[], around = AROUND): { x: number; z: number }[] | null {
  const near = hits(a, b, shores, shores.map((c) => c.radius + around));
  const ways = (near.every((c) => c.rock) ? KEEP.slice(-1) : KEEP).flatMap((keep) => {
    const way = shortestWay(a, b, near, keep);
    return way ? [{ way, length: way.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - way[i - 1]!.x, p.z - way[i - 1]!.z) : 0), 0) }] : [];
  });
  const least = Math.min(...ways.map((w) => w.length));
  const way = ways.find((w) => w.length <= least + LONGER)?.way;
  const clear = way?.every((p, i) => i === 0 || !blockers(way[i - 1]!, p, a, b, shores, KEEP[2]).length);
  return way && !clear && around < Infinity ? shortWay(a, b, shores, Infinity) : (way ?? null);
}

type Spot = { readonly x: number; readonly z: number };

/** The islands the leg p-q passes within `keep` m of; one that a trip starts or ends near may be passed as near as that. */
function blockers(p: Spot, q: Spot, a: Spot, b: Spot, islands: readonly Shore[], keep: number): Shore[] {
  return hits(p, q, islands, reaches(a, b, islands, keep));
}

/** How near (m, from its middle) each island may be passed on a trip from a to b that keeps `keep` m off. */
const reaches = (a: Spot, b: Spot, islands: readonly Shore[], keep: number): number[] =>
  islands.map((c) => Math.min(off(c, keep), Math.min(Math.hypot(a.x - c.x, a.z - c.z), Math.hypot(b.x - c.x, b.z - c.z)) - 0.5));

const hits = (p: Spot, q: Spot, islands: readonly Shore[], reach: readonly number[]): Shore[] => islands.filter((c, i) => crosses(p, q, c, reach[i]!));

/** Whether the leg p-q passes within `r` m of `c`'s middle. */
function crosses(p: Spot, q: Spot, c: Circle, r: number): boolean {
  if (r <= 0) return false;
  const dx = q.x - p.x;
  const dz = q.z - p.z;
  const t = Math.max(0, Math.min(1, ((c.x - p.x) * dx + (c.z - p.z) * dz) / (dx * dx + dz * dz || 1)));
  const x = p.x + dx * t - c.x;
  const z = p.z + dz * t - c.z;
  return x * x + z * z < r * r;
}

/** The shortest way from a to b by points round the islands met on the way, `keep` m off every rim; null when there is none. */
function shortestWay(a: Spot, b: Spot, islands: readonly Shore[], keep: number): { x: number; z: number }[] | null {
  const reach = reaches(a, b, islands, keep);
  const met = new Map<Shore, Node[]>();
  const known = islands.map(() => false);
  const [start, end]: [Node, Node] = [node(a), node(b)];
  const round = (c: Shore): Node[] => {
    const r = (off(c, keep) + 1) / Math.cos(Math.PI / RING);
    return Array.from({ length: RING }, (_, k) => node({ x: c.x + Math.cos((k / RING) * 2 * Math.PI) * r, z: c.z + Math.sin((k / RING) * 2 * Math.PI) * r })).filter((p) => !hits(p, p, islands, reach).length);
  };
  for (;;) {
    const nodes = [start, ...[...met.values()].flat(), end];
    for (const n of nodes) Object.assign(n, { d: Infinity, from: null, done: false });
    start.d = 0;
    const before = met.size;
    for (;;) {
      let n: Node | null = null;
      for (const m of nodes) if (!m.done && m.d < (n?.d ?? Infinity)) n = m;
      if (!n || n === end) break;
      n.done = true;
      for (const m of nodes) {
        if (m.done) continue;
        const d = n.d + Math.hypot(m.x - n.x, m.z - n.z);
        if (d >= m.d) continue;
        // A leg looked at in an earlier round is as clear, or as blocked by islands already met, as it was.
        let clear = n.legs.get(m);
        if (clear === undefined) {
          clear = true;
          for (let i = 0; i < islands.length; i++) {
            // Blocked already: only an island not met yet still matters.
            if ((!clear && known[i]) || !crosses(n, m, islands[i]!, reach[i]!)) continue;
            clear = false;
            if (known[i]) continue;
            known[i] = true;
            met.set(islands[i]!, round(islands[i]!));
          }
          n.legs.set(m, clear);
          m.legs.set(n, clear);
        }
        if (clear) [m.d, m.from] = [d, n];
      }
    }
    if (end.d < Infinity) {
      const way: { x: number; z: number }[] = [];
      for (let n: Node | null = end; n; n = n.from) way.unshift({ x: n.x, z: n.z });
      return way;
    }
    if (met.size === before) return null;
  }
}

/** A point a way may turn at: how far it is from the start, the point before it, and which legs to others are clear. */
interface Node extends Spot {
  d: number;
  from: Node | null;
  done: boolean;
  readonly legs: Map<Node, boolean>;
}
const node = ({ x, z }: Spot): Node => ({ x, z, d: Infinity, from: null, done: false, legs: new Map() });

/** The current's push at (x, z): along the nearest segment, full in the middle, fading to the ribbon's edge; written to `out`. */
export function flowAt(currents: readonly Current[], x: number, z: number, out: { x: number; z: number }): { x: number; z: number } {
  out.x = 0;
  out.z = 0;
  let best: number = FLOW.half;
  for (const c of currents) {
    for (let i = 0; i + 1 < c.points.length; i++) {
      const a = c.points[i]!;
      const b = c.points[i + 1]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const t = ((x - a.x) * dx + (z - a.z) * dz) / (len * len);
      if (t < 0 || t > 1) continue;
      const d = Math.abs((x - a.x) * dz - (z - a.z) * dx) / len;
      if (d >= best) continue;
      best = d;
      const k = FLOW.push * (1 - (d / FLOW.half) ** 2);
      out.x = (dx / len) * k;
      out.z = (dz / len) * k;
    }
  }
  return out;
}
