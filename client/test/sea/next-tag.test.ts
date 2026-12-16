import { describe, expect, it } from 'vitest';
import { placeTag, type Box } from '../../src/sea/next-mark';

const hits = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const SIZE = { w: 72, h: 38 };
const rectOf = (p: { x: number; y: number; below: boolean }): Box => ({ x: p.x - SIZE.w / 2, y: p.below ? p.y : p.y - SIZE.h, w: SIZE.w, h: SIZE.h });

/** The sea HUD at 400x800 touch during a voyage (T2699 low-2-voyage): compass strip, flag chip, Map/Boat/Logbook, counters. */
const LOW: Box[] = [
  { x: 12, y: 184, w: 376, h: 34 },
  { x: 136, y: 220, w: 131, h: 32 },
  { x: 164, y: 258, w: 58, h: 38 },
  { x: 230, y: 258, w: 62, h: 38 },
  { x: 298, y: 258, w: 90, h: 38 },
  { x: 12, y: 258, w: 92, h: 28 },
  { x: 12, y: 290, w: 92, h: 28 },
  { x: 12, y: 322, w: 44, h: 26 },
];
/** The same HUD at 1366x768: a narrow strip up top, the tools on the right. */
const MEDIUM: Box[] = [
  { x: 463, y: 84, w: 440, h: 34 },
  { x: 620, y: 120, w: 131, h: 32 },
  { x: 1120, y: 148, w: 234, h: 40 },
];

describe('the sea island tag never sits under the HUD (T2700)', () => {
  it('at 400 px it clears the chip, the strip and the button row wherever the island is', () => {
    for (let x = 60; x <= 340; x += 10) {
      for (let y = 200; y <= 330; y += 5) {
        const p = placeTag({ x, y }, SIZE, LOW, false);
        if (p === null) continue;
        for (const r of LOW) expect(hits(rectOf(p), r), `anchor ${x},${y}`).toBe(false);
      }
    }
  });

  it('at 400 px the T2699 voyage tag (under the chip) stays shown, hung below the HUD', () => {
    const p = placeTag({ x: 175, y: 272 }, SIZE, LOW, false);
    expect(p).not.toBeNull();
    expect(p!.below).toBe(true);
    expect(p!.y).toBeGreaterThanOrEqual(296);
  });

  it('at 1366 px a tag on the open horizon sits over its island, as before', () => {
    expect(placeTag({ x: 500, y: 330 }, SIZE, MEDIUM, false)).toEqual({ x: 500, y: 330, below: false });
  });

  it('it stays below until there is clear room above (no flicker on the swell)', () => {
    const p = placeTag({ x: 175, y: 337 }, SIZE, LOW, true);
    expect(p!.below).toBe(true);
    expect(placeTag({ x: 175, y: 337 }, SIZE, LOW, false)!.below).toBe(false);
  });

  it('it hides when no room is near the island', () => {
    const wall: Box[] = [{ x: 0, y: 0, w: 400, h: 600 }];
    expect(placeTag({ x: 175, y: 272 }, SIZE, wall, false)).toBeNull();
  });
});
