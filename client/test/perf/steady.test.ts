import { describe, expect, it } from 'vitest';
import { Steady } from '../../src/perf/steady';

const VSYNC = 1000 / 60;

/** A device on a 60 Hz screen: `gpu` ms a full picture, of which `fixed` does not shrink with its pixels; `cap` ms the screen's own pace. */
function device(steady: Steady, gpu: { ms: number; fixed?: number; cap?: number }) {
  let behind = 0;
  const changes: number[] = [];
  let t = 0;
  return {
    changes,
    set: (ms: number) => (gpu = { ...gpu, ms }),
    play(seconds: number, calm = true): void {
      for (const end = t + seconds * 1000; t < end; ) {
        const fixed = gpu.fixed ?? 1;
        const work = fixed + (gpu.ms - fixed) * steady.ease.sharp ** 2;
        const pace = Math.max(gpu.cap ?? VSYNC, steady.ease.gap > 0 ? 2 * VSYNC : 0);
        // A missed refresh leaves the rest of its time to the next frames.
        behind = Math.max(-VSYNC, behind + work - pace);
        const missed = Math.max(0, Math.ceil(behind / VSYNC - 1e-9));
        behind -= missed * VSYNC;
        const ms = pace + missed * VSYNC;
        t += ms;
        if (steady.frame(ms, calm)) changes.push(Math.round(t / 100) / 10);
      }
    },
  };
}

function memory() {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
}

describe('Steady', () => {
  it('leaves a good device alone', () => {
    const s = new Steady(null);
    s.open('medium');
    const d = device(s, { ms: 9 });
    d.play(600);
    expect(d.changes).toEqual([]);
  });

  it('softens the picture of a slow device within ten seconds, and stays there', () => {
    const s = new Steady(null);
    s.open('medium');
    const d = device(s, { ms: 21 });
    d.play(50);
    expect(s.ease).toEqual({ sharp: 0.84, gap: 0 });
    expect(d.changes).toHaveLength(1);
    expect(d.changes[0]).toBeLessThan(10);
  });

  it('tries the better picture ever more rarely: no swinging', () => {
    const s = new Steady(null);
    s.open('medium');
    const d = device(s, { ms: 21 });
    d.play(3600);
    // One step down, then a try and its way back after 1, 4, 16 minutes.
    expect(d.changes.length).toBeLessThanOrEqual(7);
    expect(s.ease.sharp).toBe(0.84);
  });

  it('forgets a slow moment, a tab in the background and a world still being built', () => {
    const s = new Steady(null);
    s.open('medium');
    const d = device(s, { ms: 9 });
    for (let i = 0; i < 20; i++) {
      d.set(40);
      d.play(2.5);
      d.set(9);
      d.play(8);
      s.frame(30_000, true);
    }
    d.set(40);
    d.play(60, false);
    expect(d.changes).toEqual([]);
  });

  it('comes back to the full picture after a busy spell', () => {
    const s = new Steady(null);
    s.open('medium');
    const d = device(s, { ms: 30 });
    d.play(20);
    expect(s.ease.sharp).toBeLessThan(1);
    d.set(9);
    d.play(300);
    expect(s.ease).toEqual({ sharp: 1, gap: 0 });
  });

  it('keeps the free pace at the softest step while few frames are late', () => {
    const s = new Steady(null);
    s.open('medium');
    device(s, { ms: 37 }).play(40);
    expect(s.ease).toEqual({ sharp: 0.7, gap: 0 });
  });

  it('gives the sharp picture back where a softer one does not help, and evens the pace', () => {
    const s = new Steady(null);
    s.open('low');
    const d = device(s, { ms: 24, fixed: 23.5 });
    d.play(40);
    expect(s.ease.sharp).toBe(1);
    expect(s.ease.gap).toBeGreaterThan(0);
  });

  it('opens the next place a level lower when even the last step was needed, and forgets that after a week', () => {
    const store = memory();
    let now = 1e12;
    const s = new Steady(store, false, () => now);
    expect(s.open('medium')).toBe('medium');
    device(s, { ms: 55 }).play(30);
    expect(s.ease.gap).toBeGreaterThan(0);
    expect(s.open('medium')).toBe('low');
    expect(s.ease).toEqual({ sharp: 1, gap: 0 });
    now += 86_400_000;
    expect(new Steady(store, false, () => now).open('medium')).toBe('low');
    now += 7 * 86_400_000;
    expect(new Steady(store, false, () => now).open('medium')).toBe('medium');
  });

  it('starts the next visit where the last one ended', () => {
    const store = memory();
    const s = new Steady(store);
    s.open('low');
    device(s, { ms: 21 }).play(20);
    expect(new Steady(store).ease.sharp).toBe(0.84);
    expect(new Steady(store, true).ease.sharp).toBe(1);
  });

  it('survives a broken or blocked store', () => {
    expect(new Steady({ getItem: () => '{"level":99,"wait":"x","tier":"ultra","until":9e99}', setItem: () => undefined }).open('medium')).toBe('medium');
    expect(new Steady({ getItem: () => 'no json', setItem: () => { throw new Error('full'); } }).open('high')).toBe('high');
  });
});
