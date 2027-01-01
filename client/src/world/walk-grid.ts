import { inFrom, type Island } from './coast';
import { onDeck, type Dressing } from './dressing';
import { segmentDistance } from './island-layout';
import { BRIDGE, landReach, WALK_HALF } from './land-plan';
import type { WorldLayout } from './layout';

const PLAYER = 0.5;
const CELL = 0.5;
/** Room past an island's rim for its headlands (m). */
const OUT = 12;
/** A stream's bank (m); half the width and the reach past the deck's ends of the ground by its bridge; half the lane along the deck. */
const BANK = 0.25;
const FEET = [4, 3] as const;
const LANE = 0.4;
/** Half the middle of a brick walk (m), a cell clear of its kerbs. */
const BRICK = WALK_HALF - CELL;

/** What of a dressing a walk grid reads. */
type Ground = Pick<Dressing, 'obstacles'> & Partial<Pick<Dressing, 'start' | 'landings' | 'streams' | 'decks' | 'paths'>>;

/** Cells the player's centre can stand on (island discs minus solid footprints) and those reached from the start. */
export class WalkGrid {
  readonly grid: Uint8Array;
  /** Cells in a stream's water: walkable, but a walk goes round by the bridge when that is near. */
  readonly wet: Uint8Array;
  /** Cells on a brick walk, which covers a stream it crosses. */
  readonly brick: Uint8Array;
  /** Cells by a stream's bridge and along the middle of its deck: a walk needs no margin there, between lamps and parapets. */
  readonly near: Uint8Array;
  readonly w: number;
  readonly h: number;
  /** Cell edge (m). */
  readonly cellSize = CELL;
  private readonly minX: number;
  private readonly minZ: number;
  private seen: Uint8Array | null = null;

  private readonly landings: readonly { readonly x: number; readonly z: number }[];

  constructor(layout: WorldLayout, dressing: Ground, private readonly spawn = dressing.start ?? layout.spawn) {
    this.landings = dressing.landings ?? [];
    const islands: Island[] = [...layout.hubs, ...layout.zones];
    this.minX = Math.min(...islands.map((c) => c.x - c.radius)) - OUT;
    this.minZ = Math.min(...islands.map((c) => c.z - c.radius)) - OUT;
    this.w = Math.ceil((Math.max(...islands.map((c) => c.x + c.radius)) + OUT - this.minX) / CELL);
    this.h = Math.ceil((Math.max(...islands.map((c) => c.z + c.radius)) + OUT - this.minZ) / CELL);
    this.grid = new Uint8Array(this.w * this.h);
    this.wet = new Uint8Array(this.w * this.h);
    this.brick = new Uint8Array(this.w * this.h);
    this.near = new Uint8Array(this.w * this.h);
    for (const c of islands) {
      const r = c.radius + OUT;
      this.paint(c.x - r, c.z - r, c.x + r, c.z + r, (x, z) => {
        if (c.coast) return inFrom(c, x, z) >= PLAYER;
        const d = Math.hypot(x - c.x, z - c.z);
        return d <= c.radius - PLAYER || (d <= r && d <= landReach(c, x, z) - PLAYER);
      }, 1);
    }
    for (const d of dressing.decks ?? []) {
      const r = d.half;
      this.paint(Math.min(d.ax, d.bx) - r, Math.min(d.az, d.bz) - r, Math.max(d.ax, d.bx) + r, Math.max(d.az, d.bz) + r, (x, z) => onDeck([d], x, z, -PLAYER), 1);
    }
    for (const o of dressing.obstacles) {
      const r = o.r + PLAYER;
      this.paint(o.x - r, o.z - r, o.x + r, o.z + r, (x, z) => Math.hypot(x - o.x, z - o.z) < r, 0);
    }
    for (const s of dressing.paths ?? []) {
      const r = BRICK;
      this.paint(Math.min(s.ax, s.bx) - r, Math.min(s.az, s.bz) - r, Math.max(s.ax, s.bx) + r, Math.max(s.az, s.bz) + r, (x, z) => segmentDistance(x, z, s) <= BRICK, 1, this.brick);
    }
    for (const { water, bridge: b } of dressing.streams ?? []) {
      for (let k = 1; k < water.length; k++) {
        const [p, q] = [water[k - 1]!, water[k]!];
        const [dx, dz, r] = [q.x - p.x, q.z - p.z, Math.max(p.r, q.r) + BANK];
        this.paint(Math.min(p.x, q.x) - r, Math.min(p.z, q.z) - r, Math.max(p.x, q.x) + r, Math.max(p.z, q.z) + r, (x, z) => {
          const t = Math.min(1, Math.max(0, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz)));
          return Math.hypot(x - p.x - dx * t, z - p.z - dz * t) <= p.r + (q.r - p.r) * t + BANK;
        }, 1, this.wet);
      }
      const len = Math.hypot(b.bx - b.ax, b.bz - b.az);
      const [ux, uz] = [(b.bx - b.ax) / len, (b.bz - b.az) / len];
      const along = (cells: Uint8Array, half: number, past: number, value: number): void => {
        const m = half + past;
        this.paint(Math.min(b.ax, b.bx) - m, Math.min(b.az, b.bz) - m, Math.max(b.ax, b.bx) + m, Math.max(b.az, b.bz) + m, (x, z) => {
          const t = (x - b.ax) * ux + (z - b.az) * uz;
          return t >= -past && t <= len + past && Math.abs((x - b.ax) * uz - (z - b.az) * ux) <= half;
        }, value, cells);
      };
      along(this.wet, BRIDGE.wide, 0, 0);
      along(this.near, ...FEET, 1);
      along(this.near, BRIDGE.wide, 1, 0);
      along(this.near, LANE, 1, 1);
    }
    for (let c = 0; c < this.wet.length; c++) if (this.brick[c]) this.wet[c] = 0;
  }

  /** Grid index of the cell nearest (x, z). */
  cell(x: number, z: number): number {
    return Math.round((z - this.minZ) / CELL) * this.w + Math.round((x - this.minX) / CELL);
  }

  /** Centre of a grid cell (x, z in metres). */
  point(cell: number): { x: number; z: number } {
    return { x: this.minX + (cell % this.w) * CELL, z: this.minZ + Math.floor(cell / this.w) * CELL };
  }

  /** Whether the player can walk from the spawn (or a landing) to (x, z). */
  reachable(x: number, z: number): boolean {
    const i = Math.round((x - this.minX) / CELL);
    const j = Math.round((z - this.minZ) / CELL);
    if (i < 0 || j < 0 || i >= this.w || j >= this.h) return false;
    return this.reached()[j * this.w + i] === 1;
  }

  /** Cells reached from the spawn and the landings by a 4-way flood fill (computed once). */
  reached(): Uint8Array {
    if (this.seen) return this.seen;
    const { grid, w, h } = this;
    const seen = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let [head, tail] = [0, 0];
    for (const p of [this.spawn, ...this.landings]) {
      const start = this.cell(p.x, p.z);
      if (start < 0 || start >= w * h || !grid[start] || seen[start]) continue;
      queue[tail++] = start;
      seen[start] = 1;
    }
    while (head < tail) {
      const c = queue[head++]!;
      const x = c % w;
      for (const n of [x > 0 ? c - 1 : -1, x < w - 1 ? c + 1 : -1, c - w, c + w]) {
        if (n >= 0 && n < w * h && grid[n] && !seen[n]) {
          seen[n] = 1;
          queue[tail++] = n;
        }
      }
    }
    return (this.seen = seen);
  }

  private paint(x0: number, z0: number, x1: number, z1: number, test: (x: number, z: number) => boolean, value: number, cells = this.grid): void {
    const { w, h, minX, minZ } = this;
    for (let j = Math.max(0, Math.floor((z0 - minZ) / CELL)); j <= Math.min(h - 1, Math.ceil((z1 - minZ) / CELL)); j++) {
      for (let i = Math.max(0, Math.floor((x0 - minX) / CELL)); i <= Math.min(w - 1, Math.ceil((x1 - minX) / CELL)); i++) {
        if (test(minX + i * CELL, minZ + j * CELL)) cells[j * w + i] = value;
      }
    }
  }
}

/** The walk grid of island `i` (hubs, then zones) alone: at sea no walk leaves it. */
export function islandGrid(layout: WorldLayout, dressing: Ground, i: number): WalkGrid {
  const hubs = layout.hubs.length;
  return new WalkGrid({ ...layout, hubs: layout.hubs.filter((_, k) => k === i), zones: layout.zones.filter((_, k) => hubs + k === i) }, dressing);
}

/** Where a walk gets to: the course's one grid, or at sea a grid per island, made when first asked for. */
export function walkReach(layout: WorldLayout, dressing: Ground): Pick<WalkGrid, 'reachable'> {
  if (!dressing.landings) return new WalkGrid(layout, dressing);
  const islands = [...layout.hubs, ...layout.zones];
  const grids = new Map<number, WalkGrid>();
  return {
    reachable: (x, z) => {
      const i = islands.findIndex((c) => Math.hypot(x - c.x, z - c.z) <= c.radius + OUT);
      if (i < 0) return false;
      if (!grids.has(i)) grids.set(i, islandGrid(layout, dressing, i));
      return grids.get(i)!.reachable(x, z);
    },
  };
}
