import { describe, expect, it } from 'vitest';
import { toastTop, type Box } from '../../src/ui/collect-toast';

const hits = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const rect = (vw: number, size: { w: number; h: number }, y: number): Box => ({ x: (vw - size.w) / 2, y, w: size.w, h: size.h });

/** 400x800 touch at sea (T2701 low-raised-taken): Book, sound, My avatar, the rewards card, compass, flag chip, sea tools, counts. */
const LOW_SEA: Box[] = [
  { x: 12, y: 12, w: 112, h: 52 },
  { x: 174, y: 12, w: 52, h: 52 },
  { x: 232, y: 12, w: 156, h: 52 },
  { x: 12, y: 74, w: 376, h: 86 },
  { x: 12, y: 184, w: 376, h: 34 },
  { x: 12, y: 220, w: 158, h: 32 },
  { x: 164, y: 258, w: 58, h: 38 },
  { x: 230, y: 258, w: 62, h: 38 },
  { x: 298, y: 258, w: 90, h: 38 },
  { x: 12, y: 258, w: 92, h: 28 },
  { x: 12, y: 290, w: 92, h: 28 },
  { x: 12, y: 322, w: 44, h: 26 },
];
/** 1366x768 on land: Book, sound, My avatar, the rewards card on the left. */
const MEDIUM_LAND: Box[] = [
  { x: 12, y: 12, w: 140, h: 52 },
  { x: 657, y: 12, w: 52, h: 52 },
  { x: 1198, y: 12, w: 156, h: 52 },
  { x: 12, y: 74, w: 340, h: 86 },
];

describe('the collect / class goal toast never covers the HUD (T2704)', () => {
  it('at 400 px at sea it clears Book, My avatar and every box below them', () => {
    const size = { w: 376, h: 44 };
    const y = toastTop(400, size, 14, LOW_SEA);
    for (const r of LOW_SEA) expect(hits(rect(400, size, y), r), JSON.stringify(r)).toBe(false);
    expect(y).toBeLessThan(400);
  });

  it('at 1366 px on land it sits just under the sound button, clear of all', () => {
    const size = { w: 520, h: 44 };
    const y = toastTop(1366, size, 14, MEDIUM_LAND);
    for (const r of MEDIUM_LAND) expect(hits(rect(1366, size, y), r)).toBe(false);
    expect(y).toBeLessThanOrEqual(72);
  });

  it('with nothing in its way it stays at its own top', () => {
    expect(toastTop(1366, { w: 300, h: 44 }, 14, [{ x: 12, y: 12, w: 140, h: 52 }])).toBe(14);
  });
});
