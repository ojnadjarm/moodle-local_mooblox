import { encodeBoat, FLAG_H, FLAG_W, floodFill, type BoatLook } from './boat-look';

export type FlagStamp = 'star' | 'heart' | 'dot' | 'fish';

/** Small shapes the stamp tool prints in the pen colour, centred on the tapped cell. */
export const STAMPS: Readonly<Record<FlagStamp, readonly string[]>> = {
  star: ['..#..', '.###.', '#####', '.###.', '.#.#.'],
  heart: ['.#.#.', '#####', '#####', '.###.', '..#..'],
  dot: ['.###.', '#####', '#####', '#####', '.###.'],
  fish: ['.###.#', '#.####', '######', '.###.#'],
};

/** Sets cell (x, y), and its mirror across the middle when `mirror`; true when a cell changed. */
export function paintCell(flag: Uint8Array, x: number, y: number, c: number, mirror: boolean): boolean {
  let changed = false;
  for (const px of mirror ? [x, FLAG_W - 1 - x] : [x]) {
    if (px < 0 || y < 0 || px >= FLAG_W || y >= FLAG_H || flag[y * FLAG_W + px] === c) continue;
    flag[y * FLAG_W + px] = c;
    changed = true;
  }
  return changed;
}

/** Paints every cell on the straight line from (x0, y0) to (x1, y1), so a fast drag leaves no gaps. */
export function paintLine(flag: Uint8Array, x0: number, y0: number, x1: number, y1: number, c: number, mirror: boolean): boolean {
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let changed = false;
  for (;;) {
    changed = paintCell(flag, x0, y0, c, mirror) || changed;
    if (x0 === x1 && y0 === y1) return changed;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

/** Bucket fill from (x, y), and from its mirror cell when `mirror`. */
export function fillAt(flag: Uint8Array, x: number, y: number, c: number, mirror: boolean): boolean {
  const n = floodFill(flag, x, y, c);
  return (mirror ? floodFill(flag, FLAG_W - 1 - x, y, c) : 0) + n > 0;
}

/** Prints a stamp centred on (x, y); the mirrored copy is flipped so shapes face each other. */
export function stampAt(flag: Uint8Array, name: FlagStamp, x: number, y: number, c: number, mirror: boolean): boolean {
  const art = STAMPS[name];
  const w = art[0]!.length;
  const left = x - Math.floor(w / 2);
  const top = y - Math.floor(art.length / 2);
  let changed = false;
  art.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch === '#') changed = paintCell(flag, left + i, top + j, c, false) || changed;
      if (ch === '#' && mirror) changed = paintCell(flag, FLAG_W - 1 - (left + i), top + j, c, false) || changed;
    }),
  );
  return changed;
}

/** Undo and redo over whole boat looks; the current one is the last kept. */
export class BoatHistory {
  private readonly past: BoatLook[] = [];
  private future: BoatLook[] = [];

  constructor(
    private now: BoatLook,
    private readonly limit = 60,
  ) {}

  get current(): BoatLook {
    return this.now;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  /** Keeps `look` as a step; one equal to the current is ignored. */
  push(look: BoatLook): void {
    if (encodeBoat(look) === encodeBoat(this.now)) return;
    this.past.push(this.now);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
    this.now = look;
  }

  undo(): BoatLook {
    const prev = this.past.pop();
    if (prev) {
      this.future.push(this.now);
      this.now = prev;
    }
    return this.now;
  }

  redo(): BoatLook {
    const next = this.future.pop();
    if (next) {
      this.past.push(this.now);
      this.now = next;
    }
    return this.now;
  }
}
