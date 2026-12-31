import type { WorldLayout } from './layout';
import type { WalkGrid } from './walk-grid';

/** A point on the ground plane (metres). */
export interface GroundPoint {
  readonly x: number;
  readonly z: number;
}

/** A turn of a walk, and how close to it counts as reached (m). */
interface Turn extends GroundPoint {
  readonly r: number;
}

const CLEAR = 2;
const STEP = 0.25;
/** Cells a dry way counts for one in the water, and how much longer than wading it may be: so many times, and metres more. */
const WADE = 50;
const ROUND = { times: 1.5, more: 8 } as const;
/** Metres from a turn at which it counts as reached, and by a stream or on its bridge, where a cut corner ends in the water or a parapet. */
const TURN = 1.2;
const TIGHT = 0.5;

const cleared = new WeakMap<WalkGrid, Uint8Array>();

/** Walkable cells at least CLEAR cells from any unwalkable one (a margin round solids, rims and deck edges), and all of those by a stream's bridge; worked out once per grid. */
function clearCells(grid: WalkGrid): Uint8Array {
  const known = cleared.get(grid);
  if (known) return known;
  const { w, h } = grid;
  const out = new Uint8Array(w * h);
  for (let j = CLEAR; j < h - CLEAR; j++) {
    for (let i = CLEAR; i < w - CLEAR; i++) {
      const m = grid.near[j * w + i] ? 0 : CLEAR;
      let ok = 1;
      for (let dj = -m; ok && dj <= m; dj++) for (let di = -m; ok && di <= m; di++) ok = grid.grid[(j + dj) * w + i + di]!;
      out[j * w + i] = ok;
    }
  }
  cleared.set(grid, out);
  return out;
}

/** 8-way search over `cells` from `start`, a cell in the water counting as `wade`: the previous cell of each reached cell (-1 at the start, -2 unreached). Stops once `end` is reached. */
function search({ w, wet }: WalkGrid, cells: Uint8Array, start: number, wade = 1, end = -1): Int32Array {
  const prev = new Int32Array(cells.length).fill(-2);
  const cost = new Int32Array(cells.length);
  // Each queue stays in order of cost on its own; the cheaper head goes first.
  const queue = new Int32Array(cells.length);
  const wading: number[] = [];
  let [head, tail, waded] = [0, 0, 0];
  prev[start] = -1;
  queue[tail++] = start;
  while ((prev[end] ?? -2) === -2 && (head < tail || waded < wading.length)) {
    const c = head < tail && !(waded < wading.length && cost[wading[waded]!]! < cost[queue[head]!]!) ? queue[head++]! : wading[waded++]!;
    const x = c % w;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = c + dz * w + dx;
        if ((dx || dz) && x + dx >= 0 && x + dx < w && n >= 0 && n < cells.length && cells[n] && prev[n] === -2) {
          prev[n] = c;
          cost[n] = cost[c]! + (wet[n] ? wade : 1);
          if (wet[n]) wading.push(n);
          else queue[tail++] = n;
        }
      }
    }
  }
  return prev;
}

/** The walkable cell nearest `c` (itself when walkable): a kid can stand inside a solid's walk margin. */
function nearestOpen(grid: WalkGrid, c: number): number {
  const { w, h } = grid;
  const [x, z] = [c % w, Math.floor(c / w)];
  for (let r = 0; r < Math.max(w, h); r++) {
    for (let j = Math.max(0, z - r); j <= Math.min(h - 1, z + r); j++) {
      for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) {
        if (Math.max(Math.abs(i - x), Math.abs(j - z)) === r && grid.grid[j * w + i]) return j * w + i;
      }
    }
  }
  return c;
}

/** Whether a turn's reach round `p` touches a stream or the ground by its bridge. */
function byStream(grid: WalkGrid, p: GroundPoint): boolean {
  const n = Math.ceil(TURN / grid.cellSize);
  const c = grid.cell(p.x, p.z);
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) if (grid.wet[c + j * grid.w + i] || grid.near[c + j * grid.w + i]) return true;
  return false;
}

/** Whether the straight line a-b stays on `cells`, with at most `wade` metres of it in the water. */
function clearLine(grid: WalkGrid, cells: Uint8Array, a: GroundPoint, b: GroundPoint, wade: number): boolean {
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.ceil(d / STEP);
  let wet = 0;
  for (let k = 1; k < n; k++) {
    const c = grid.cell(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n);
    if (!cells[c] || (grid.wet[c] && (wet += d / n) > wade)) return false;
  }
  return true;
}

/** The cell path `chain` from `from` pulled to the fewest straight legs, never deeper into the water than the path itself. */
function pull(grid: WalkGrid, cells: Uint8Array, from: GroundPoint, chain: readonly GroundPoint[]): { legs: Turn[]; metres: number; wet: boolean } {
  const legs: Turn[] = [];
  let [anchor, metres, wade, wet] = [from, 0, 0, false];
  const turn = (p: GroundPoint, r: number): void => {
    legs.push({ x: p.x, z: p.z, r });
    metres += Math.hypot(p.x - anchor.x, p.z - anchor.z);
    anchor = p;
  };
  for (let k = 1; k < chain.length; k++) {
    const [a, b] = [chain[k - 1]!, chain[k]!];
    const step = grid.wet[grid.cell(b.x, b.z)] ? Math.hypot(b.x - a.x, b.z - a.z) : 0;
    wade += step;
    wet ||= step > 0;
    if (!clearLine(grid, cells, anchor, b, wade)) {
      turn(a, byStream(grid, a) ? TIGHT : TURN);
      wade = step;
    }
  }
  turn(chain.at(-1)!, TURN);
  return { legs, metres, wet };
}

/**
 * Waypoints of a walk from `from` through every goal over the walkable cells: shortest cell path kept off solids and rims
 * (plain walkable cells where that margin cuts a goal off) and out of a stream where the way over its bridge is not much longer,
 * then string-pulled to the fewest straight legs. Throws when a goal is unreachable.
 */
export function walkPath(grid: WalkGrid, from: GroundPoint, goals: readonly GroundPoint[]): Turn[] {
  const clear = clearCells(grid);
  const out: Turn[] = [];
  let at = from;
  for (const goal of goals) {
    const start = nearestOpen(grid, grid.cell(at.x, at.z));
    const end = grid.cell(goal.x, goal.z);
    const way = (wade: number): { legs: Turn[]; metres: number; wet: boolean } => {
      let cells = clear;
      let prev = cells[start] ? search(grid, cells, start, wade, end) : null;
      if (!prev || prev[end] === -2) {
        cells = grid.grid;
        prev = search(grid, cells, start, wade, end);
      }
      if (prev[end] === -2) throw new Error(`no walk to ${goal.x.toFixed(1)}, ${goal.z.toFixed(1)}`);
      const chain: GroundPoint[] = [];
      for (let c = end; c >= 0; c = prev[c]!) chain.push(grid.point(c));
      chain.reverse();
      chain[chain.length - 1] = goal;
      return pull(grid, cells, at, chain);
    };
    let best = way(1);
    if (best.wet) {
      const round = way(WADE);
      if (round.metres <= best.metres * ROUND.times + ROUND.more) best = round;
    }
    out.push(...best.legs);
    at = goal;
  }
  return out;
}

/** A tour stop: the plot walked to. */
export interface TourStop extends GroundPoint {
  readonly activityId: number;
  readonly radius: number;
}

/**
 * A tour over several bridges within a walk of about `reach` metres per stop: the entry plots (nearest their bridge) of the
 * `near` districts closest to the start by walk, nearest next first, then that of the farthest district within `reach` of the
 * start. On one hub it crosses into and out of each district; on an archipelago the last stop also crosses plaza links.
 */
export function tourGoals(layout: WorldLayout, grid: WalkGrid, from: GroundPoint, near = 2, reach = 150): TourStop[] {
  const prev = search(grid, grid.grid, grid.cell(from.x, from.z));
  const metres = (c: number): number => {
    let n = 0;
    for (; c >= 0; c = prev[c]!) n++;
    return c === -2 ? -1 : n * grid.cellSize;
  };
  const entries = layout.zones
    .filter((z) => z.plots.length > 0)
    .map((z) => z.plots.reduce((a, b) => (Math.hypot(b.x - z.anchor.x, b.z - z.anchor.z) < Math.hypot(a.x - z.anchor.x, a.z - z.anchor.z) ? b : a)))
    .map((p) => ({ stop: { activityId: p.activityId, x: p.x, z: p.z, radius: p.radius }, d: metres(grid.cell(p.x, p.z)) }))
    .filter((e) => e.d > 0)
    .sort((a, b) => a.d - b.d);
  const far = entries.filter((e) => e.d <= reach).at(-1) ?? entries.at(-1);
  if (!far) return [];
  const pool = entries.filter((e) => e !== far).slice(0, near).map((e) => e.stop);
  const tour: TourStop[] = [];
  let at = from;
  while (pool.length) {
    let k = 0;
    pool.forEach((p, i) => {
      if (Math.hypot(p.x - at.x, p.z - at.z) < Math.hypot(pool[k]!.x - at.x, pool[k]!.z - at.z)) k = i;
    });
    at = pool.splice(k, 1)[0]!;
    tour.push(at as TourStop);
  }
  tour.push(far.stop);
  return tour;
}
