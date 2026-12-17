import { describe, expect, it } from 'vitest';
import { ALL_CARDS, cardSize, dodge, overlaps, rectOf, shown, type CardView } from '../../src/hub/horizon-cards';
import { plan, type Slot } from '../../src/hub/horizon-plan';

const mouth = { x: 0, z: 0, yaw: 0 };
const courses = (n: number) => Array.from({ length: n }, (_, i) => ({ id: 10 + i }));

/** A view looking straight out from the mouth: x on screen from the bearing (`pxPerRad`), one height for every slot. */
const view = (width: number, pxPerRad: number, centreBearing = 0): CardView => ({
  card: cardSize(width),
  centre: { x: width / 2, y: 300 },
  project: (s: Slot) => {
    const x = width / 2 + (s.bearing - centreBearing) * pxPerRad;
    return x < 0 || x > width ? null : { x, y: 100 + s.row * 6 };
  },
});

describe('horizon-cards', () => {
  it('sizes cards 150-240 px wide, 2:1', () => {
    expect(cardSize(400)).toEqual({ w: 150, h: 75 });
    expect(cardSize(1366).w).toBeGreaterThanOrEqual(150);
    expect(cardSize(2560)).toEqual({ w: 240, h: 120 });
  });

  for (const n of [1, 3, 10]) {
    it(`shows every card up to 10 courses (${n})`, () => {
      const slots = plan(courses(n), mouth);
      expect(shown(slots, view(1366, 800), null, null)).toEqual(slots.map((s) => s.course));
      expect(shown(slots, view(400, 800), 12, 13)).toHaveLength(n);
    });
  }

  for (const n of [11, 40, 100]) {
    it(`shows at most 3 over 10 (${n}): picked, Next, the one looked at`, () => {
      const slots = plan(courses(n), mouth);
      const v = view(1366, 800, 0.3);
      expect(shown(slots, v, null, null)).toHaveLength(1);
      const picked = slots[0]!.course;
      const next = slots[n - 1]!.course;
      const out = shown(slots, v, picked, next);
      expect(out.length).toBeLessThanOrEqual(3);
      expect(out.slice(0, 2)).toEqual([picked, next]);
      const rects = out.map((c) => rectOf(slots.find((s) => s.course === c)!, v)).filter((r) => r !== null);
      for (const a of rects) for (const b of rects) if (a !== b) expect(overlaps(a, b)).toBe(false);
    });
  }

  it('reads the horizon like a dial: the card nearest the centre of view', () => {
    const slots = plan(courses(40), mouth);
    for (const k of [3, 17, 30]) {
      const [look] = shown(slots, view(1366, 800, slots[k]!.bearing), null, null);
      const s = slots.find((x) => x.course === look)!;
      expect(Math.abs(s.bearing - slots[k]!.bearing)).toBeLessThan(0.07);
    }
  });

  it('keeps the card looked at until another is clearly nearer', () => {
    const slots = plan(courses(40), mouth);
    const a = slots.find((s) => s.row === 0 && s.index === 15)!;
    const b = slots.find((s) => s.row === 0 && s.index === 16)!;
    const between = (a.bearing + b.bearing) / 2 + 0.001;
    expect(shown(slots, view(1366, 800, between), null, null, a.course)).toEqual([a.course]);
  });

  it('skips a looked-at card that would overlap the picked one', () => {
    const slots = plan(courses(40), mouth);
    const picked = slots[10]!;
    const out = shown(slots, view(1366, 800, picked.bearing), picked.course, null);
    expect(out[0]).toBe(picked.course);
    const v = view(1366, 800, picked.bearing);
    if (out[1] !== undefined) expect(overlaps(rectOf(picked, v)!, rectOf(slots.find((s) => s.course === out[1])!, v)!)).toBe(false);
  });

  it('drops a card straight down below the HUD box over it, leaving the others', () => {
    const rects = [
      { course: 1, x: 100, y: 120, w: 150, h: 75 },
      { course: 2, x: 600, y: 120, w: 150, h: 75 },
    ];
    const out = dodge(rects, [{ left: 500, right: 900, top: 80, bottom: 130 }]);
    expect(out[0]).toBe(rects[0]);
    expect(out[1]!.x).toBe(600);
    expect(out[1]!.y - out[1]!.h / 2).toBeGreaterThanOrEqual(130);
  });

  it(`uses one atlas cell per card, at most ${ALL_CARDS}`, () => {
    expect(ALL_CARDS).toBeLessThanOrEqual(12);
  });
});
