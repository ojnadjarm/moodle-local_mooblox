import { describe, expect, it } from 'vitest';
import { CALM_TIMES, Crossing, TIMES, type CrossingFx } from '../../src/shell/crossing';

/** A fake veil and clock: logs every step with the time it ran at. */
function fx(): CrossingFx & { log: string[]; clock: number } {
  const f = {
    log: [] as string[],
    clock: 0,
    close: async (s: number) => void (f.log.push(`close ${s}`), (f.clock += s * 1000)),
    open: async (s: number) => void (f.log.push(`open ${s}`), (f.clock += s * 1000)),
    painted: async () => void f.log.push('painted'),
    now: () => f.clock,
    wait: async (ms: number) => void (f.log.push(`wait ${Math.round(ms)}`), (f.clock += ms)),
  };
  return f;
}

describe('Crossing', () => {
  it('closes, swaps under the veil once it is painted, holds the least tunnel, then opens', async () => {
    const f = fx();
    const c = new Crossing(f);
    const seen: string[] = [];
    const ok = await c.run(async () => {
      seen.push(c.phase);
      f.log.push('swap');
      f.clock += 100;
    });
    expect(ok).toBe(true);
    expect(seen).toEqual(['tunnel']);
    expect(f.log).toEqual([`close ${TIMES.swallow}`, 'painted', 'swap', 'painted', `wait ${TIMES.tunnel * 1000 - 100}`, `open ${TIMES.emerge}`]);
    expect(c.phase).toBe('idle');
  });

  it('crosses in about a second and a half when the swap is quick, never longer than the swap plus the veil', async () => {
    const f = fx();
    await new Crossing(f).run(async () => void (f.clock += 50));
    expect(f.clock / 1000).toBeLessThanOrEqual(1.5);
    const g = fx();
    await new Crossing(g).run(async () => void (g.clock += 700));
    expect(g.clock).toBe((TIMES.swallow + TIMES.emerge) * 1000 + 700);
  });

  it('refuses a second crossing while one runs', async () => {
    const f = fx();
    const c = new Crossing(f);
    let release = (): void => undefined;
    const first = c.run(() => new Promise<void>((r) => (release = r)));
    await Promise.resolve();
    await Promise.resolve();
    expect(c.phase).toBe('tunnel');
    expect(await c.run(async () => undefined)).toBe(false);
    release();
    expect(await first).toBe(true);
    expect(await c.run(async () => undefined)).toBe(true);
  });

  it('still opens the veil when the swap fails, then rethrows', async () => {
    const f = fx();
    const c = new Crossing(f);
    await expect(c.run(async () => Promise.reject(new Error('no course')))).rejects.toThrow('no course');
    expect(f.log.at(-1)).toBe(`open ${TIMES.emerge}`);
    expect(c.phase).toBe('idle');
  });

  it('is a short fade with reduced motion: no tunnel hold', async () => {
    const f = fx();
    await new Crossing(f, CALM_TIMES).run(async () => undefined);
    expect(f.log).toEqual([`close ${CALM_TIMES.swallow}`, 'painted', 'painted', `open ${CALM_TIMES.emerge}`]);
  });
});
