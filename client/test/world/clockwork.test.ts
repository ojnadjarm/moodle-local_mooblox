import { describe, expect, it } from 'vitest';
import { SeaSave } from '../../src/sea/sea-save';
import { dayTime, handsAt, HomeWorks } from '../../src/world/clockwork';

describe('the Timekeeper', () => {
  it('shows the time where the child is', () => {
    const { hour, minute } = handsAt(dayTime(new Date(2026, 11, 31, 15, 30)));
    expect((hour * 180) / Math.PI).toBeCloseTo(105);
    expect((minute * 180) / Math.PI).toBeCloseTo(180);
  });

  it('rings once per call, and not before it can be heard', () => {
    const works = new HomeWorks();
    let heard = false;
    let rings = 0;
    works.ready = () => heard;
    works.onRing = () => rings++;
    const play = (): void => { for (let i = 0; i < 300; i++) works.step(1 / 30); };
    play();
    works.call();
    play();
    expect(rings).toBe(0);
    heard = true;
    play();
    expect(rings).toBe(1);
    expect(works.swing()).toBe(0);
  });

  it('is due once for each finished section, never for those finished before it was built', () => {
    const memory = new Map<string, string>();
    const store = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v) };
    expect(new SeaSave(5, store).ring([1, 2])).toBe(false);
    expect(new SeaSave(5, store).ring([1, 2, 3])).toBe(true);
    expect(new SeaSave(5, store).ring([1, 2, 3])).toBe(false);
    expect(new SeaSave(5, store).ring([1, 3])).toBe(false);
  });
});
