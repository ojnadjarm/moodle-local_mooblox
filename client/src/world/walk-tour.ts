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
/** What a cell of a brick walk and of open ground costs: a walk keeps to the bricks unless the lawn is much shorter. */
const [ON_BRICK, ON_LAWN] = [2, 5];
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

/** 8-way search over `cells` from `start`, a cell in the water counting as `wade` of open ground: the previous cell of each reached cell (-1 at the start, -2 unreached). Stops once `end` is reached. */
function search({ w, wet, brick }: WalkGrid, cells: Uint8Array, start: number, wade = 1, end = -1): Int32Array {
  const prev = new Int32Array(cells.length).fill(-2);
  const cost = new Int32Array(cells.length);
  // Bricks, open ground, water: each queue stays in order of cost on its own; the cheapest head goes first.
  const queues: number[][] = [[], [start], []];
  const heads = [0, 0, 0];
  const costs = [ON_BRICK, ON_LAWN, ON_LAWN * wade];
  prev[start] = -1;
  while ((prev[end] ?? -2) === -2) {
    let q = -1;
    for (let k = 0; k < 3; k++) if (heads[k]! < queues[k]!.length && (q < 0 || cost[queues[k]![heads[k]!]!]! < cost[queues[q]![heads[q]!]!]!)) q = k;
    if (q < 0) break;
    const c = queues[q]![heads[q]!++]!;
    const x = c % w;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const n = c + dz * w + dx;
        if ((dx || dz) && x + dx >= 0 && x + dx < w && n >= 0 && n < cells.length && cells[n] && prev[n] === -2) {
          const k = wet[n] ? 2 : brick[n] ? 0 : 1;
          prev[n] = c;
          cost[n] = cost[c]! + costs[k]!;
          queues[k]!.push(n);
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
