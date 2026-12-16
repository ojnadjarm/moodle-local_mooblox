import { describe, expect, it } from 'vitest';
import { DEFAULT_BOAT, FLAG_H, FLAG_W, presetFlag } from '../../src/sea/boat-look';
import { BoatHistory, fillAt, paintCell, paintLine, stampAt } from '../../src/sea/flag-tools';

const at = (f: Uint8Array, x: number, y: number): number => f[y * FLAG_W + x]!;

describe('flag tools', () => {
  it('a fast drag paints every cell between the two samples', () => {
    const f = presetFlag('blank');
    expect(paintLine(f, 0, 0, 15, 11, 2, false)).toBe(true);
    for (let y = 0; y < FLAG_H; y++) expect([...f.slice(y * FLAG_W, (y + 1) * FLAG_W)].some((c) => c === 2)).toBe(true);
    expect(at(f, 0, 0)).toBe(2);
    expect(at(f, 15, 11)).toBe(2);
  });

  it('mirror paints the cell across the middle', () => {
    const f = presetFlag('blank');
    paintCell(f, 2, 5, 6, true);
    expect(at(f, 2, 5)).toBe(6);
    expect(at(f, FLAG_W - 3, 5)).toBe(6);
    expect(f.filter((c) => c === 6).length).toBe(2);
  });

  it('mirror fills both halves split by a wall', () => {
    const f = presetFlag('blank');
    for (let y = 0; y < FLAG_H; y++) f[y * FLAG_W + 7] = 1;
    expect(fillAt(f, 0, 0, 4, true)).toBe(true);
    expect(at(f, 0, 0)).toBe(4);
    expect(at(f, 15, 0)).toBe(4);
  });

  it('a stamp prints centred, clipped at the edge, mirrored when asked', () => {
    const f = presetFlag('blank');
    expect(stampAt(f, 'dot', 0, 0, 3, false)).toBe(true);
    expect(at(f, 0, 0)).toBe(3);
    expect(at(f, 15, 0)).toBe(0);
    stampAt(f, 'heart', 3, 6, 2, true);
    expect(at(f, 3, 8)).toBe(2);
    expect(at(f, FLAG_W - 4, 8)).toBe(2);
  });

  it('undo and redo walk the kept looks; a new step clears redo', () => {
    const h = new BoatHistory(DEFAULT_BOAT);
    expect(h.canUndo).toBe(false);
    const red = { ...DEFAULT_BOAT, hull: 0xe23d2b };
    h.push(red);
    h.push({ ...red });
    expect(h.undo()).toBe(DEFAULT_BOAT);
    expect(h.canUndo).toBe(false);
    expect(h.redo()).toBe(red);
    h.undo();
    h.push({ ...DEFAULT_BOAT, sail: 0x1e88e5 });
    expect(h.canRedo).toBe(false);
  });
});
