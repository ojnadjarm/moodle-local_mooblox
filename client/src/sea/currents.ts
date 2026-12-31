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

/** An island a way goes round, or a harbour's wall: that one is passed closer. */
export interface Shore extends Circle {
  readonly wall?: true;
}
/** The water kept off a wall (m), and the share of an island's when there is little. */
const WALL_KEEP = { most: 9, share: 0.36 } as const;
const off = (c: Shore, keep: number): number => c.radius + (c.wall ? Math.min(WALL_KEEP.most, keep * WALL_KEEP.share) : keep);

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

/** The islands the leg p-q passes within `keep` m of; one that a trip starts or ends near may be passed as near as that. */
function blockers(p: { x: number; z: number }, q: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }, islands: readonly Shore[], keep: number): Shore[] {
  const [dx, dz] = [q.x - p.x, q.z - p.z];
  const len2 = dx * dx + dz * dz || 1;
  return islands.filter((c) => {
    const t = Math.max(0, Math.min(1, ((c.x - p.x) * dx + (c.z - p.z) * dz) / len2));
    const ends = Math.min(Math.hypot(a.x - c.x, a.z - c.z), Math.hypot(b.x - c.x, b.z - c.z));
    return Math.hypot(p.x + dx * t - c.x, p.z + dz * t - c.z) < Math.min(off(c, keep), ends - 0.5);
  });
}

/** The shortest way from a to b by points round the islands met on the way, `keep` m off every rim; null when there is none. */
function shortestWay(a: { x: number; z: number }, b: { x: number; z: number }, islands: readonly Shore[], keep: number): { x: number; z: number }[] | null {
  const met = new Set<Shore>();
  for (;;) {
    const ring = [...met].flatMap((c) => Array.from({ length: RING }, (_, k) => {
      const r = (off(c, keep) + 1) / Math.cos(Math.PI / RING);
      return { x: c.x + Math.cos((k / RING) * 2 * Math.PI) * r, z: c.z + Math.sin((k / RING) * 2 * Math.PI) * r };
    }));
    const nodes = [{ ...a, d: 0, from: -1, done: false }, ...[...ring.filter((p) => !blockers(p, p, a, b, islands, keep).length), b].map((p) => ({ ...p, d: Infinity, from: -1, done: false }))];
    const end = nodes.length - 1;
    const before = met.size;
    for (;;) {
      let i = -1;
      nodes.forEach((n, k) => !n.done && n.d < (nodes[i]?.d ?? Infinity) && (i = k));
      if (i < 0 || i === end) break;
      const n = nodes[i]!;
      n.done = true;
      nodes.forEach((m) => {
        const d = n.d + Math.hypot(m.x - n.x, m.z - n.z);
        if (m.done || d >= m.d) return;
        const hit = blockers(n, m, a, b, islands, keep);
        if (hit.length) return hit.forEach((c) => met.add(c));
        Object.assign(m, { d, from: i });
      });
    }
    if (nodes[end]!.d < Infinity) {
      const way: { x: number; z: number }[] = [];
      for (let k = end; k >= 0; k = nodes[k]!.from) way.unshift({ x: nodes[k]!.x, z: nodes[k]!.z });
      return way;
    }
    if (met.size === before) return null;
  }
}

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
