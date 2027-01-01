import { describe, expect, it } from 'vitest';
import { seededRandom } from '../../src/world/random';
import { BREEZE, Climate, PACE, type Sign, type Sky } from '../../src/world/climate';
import { fitsClimate } from '../../src/sea/weather-plan';

const DT = 0.25;
const store = (): Storage & { kept: Map<string, string> } => {
  const kept = new Map<string, string>();
  return { kept, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) } as never;
};
/** Plays `minutes`; `look` sees every step. */
function play(c: Climate, minutes: number, look: (t: number) => void = () => undefined, busy = false): void {
  for (let t = 0; t < minutes * 60; t += DT) {
    c.step(DT, busy, 0);
    look(t);
  }
}
const opened = (seed: number, calm = false): Climate => {
  const c = new Climate(seededRandom(seed));
  c.calm = calm;
  c.open(null, 0);
  return c;
};

describe('the climate', () => {
  it('is fair most of the time, with spells minutes apart that come and go without a jump', () => {
    for (const seed of [1, 2, 3]) {
      const c = opened(seed);
      const starts: number[] = [];
      let [fair, all, jump, sky, was] = [0, 0, 0, 'fair' as Sky, { ...c.now }];
      play(c, 120, (t) => {
        all++;
        if (c.now.sky === 'fair') fair++;
        if (sky === 'fair' && c.now.sky !== 'fair') starts.push(t);
        sky = c.now.sky;
        for (const k of ['cloud', 'wind', 'rain', 'snow', 'lying', 'wet', 'dark', 'aurora'] as const) jump = Math.max(jump, Math.abs(c.now[k] - was[k]));
        was = { ...c.now };
      });
      expect(jump).toBeLessThanOrEqual(DT / 24);
      expect(fair / all).toBeGreaterThan(0.55);
      expect(starts[0]).toBeGreaterThanOrEqual(PACE.first[0] - 1);
      for (let i = 1; i < starts.length; i++) expect(starts[i]! - starts[i - 1]!).toBeGreaterThan(PACE.gap[0] + PACE.spell[0] - 2);
      expect(starts.length).toBeGreaterThan(12);
    }
  });

  it('starts nothing while a menu is open', () => {
    const c = opened(4);
    play(c, 20, () => expect(c.now.sky).toBe('fair'), true);
    play(c, 0.1);
    expect(c.now.sky).not.toBe('fair');
  });

  it('snows in winter only, under closed clouds, and the snow lies until it has melted', () => {
    const c = opened(5);
    let [snowed, lay] = [0, 0];
    play(c, 300, () => {
      const { snow, rain, lying, cloud } = c.now;
      if (snow > 0) {
        snowed++;
        expect(c.season).toBe('winter');
        expect(cloud).toBeGreaterThan(0.55);
      }
      expect(Math.min(snow, rain)).toBe(0);
      if (rain > 0) expect(c.season).not.toBe('winter');
      if (lying > 0.5 && snow === 0) lay++;
    });
    expect(snowed).toBeGreaterThan(0);
    expect(lay).toBeGreaterThan(0);
  });

  it('tells what comes next, a spell or a night, and keeps its word', () => {
    const c = opened(6);
    const shows = (): Sign => (c.now.sky === 'fair' && c.now.night ? 'night' : c.now.sky);
    let [told, sky, night, spells, nights] = [c.forecast, c.now.sky, c.now.night, 0, 0];
    play(c, 400, () => {
      if (c.now.sky !== sky) {
        expect(shows()).toBe(told);
        spells++;
      } else if (c.now.night !== night) {
        expect(c.now.night ? 'night' : 'fair').toBe(told);
        nights++;
      }
      [told, sky, night] = [c.forecast, c.now.sky, c.now.night];
    });
    expect(spells).toBeGreaterThan(40);
    expect(nights).toBeGreaterThan(20);
  });

  it('starts by day, turns to night over minutes after a good while, and most of it is day', () => {
    for (const seed of [11, 12, 13]) {
      const c = opened(seed);
      let [first, full, dark, all] = [0, 0, 0, 0];
      play(c, 240, (t) => {
        all++;
        if (c.now.dark > 0 && !first) first = t;
        if (c.now.dark >= 1 && !full) full = t;
        if (c.now.dark > 0.5) dark++;
      });
      expect(first).toBeGreaterThanOrEqual(PACE.dusk[0] - 1);
      expect(first).toBeLessThanOrEqual(PACE.dusk[1] + 1);
      expect(full - first).toBeGreaterThan(150);
      expect(dark / all).toBeGreaterThan(0.25);
      expect(dark / all).toBeLessThan(0.45);
    }
  });

  it('starts no dusk or dawn while a menu is open', () => {
    const c = opened(14);
    play(c, 30, () => expect(c.now.dark).toBe(0), true);
    play(c, 1);
    expect(c.now.dark).toBeGreaterThan(0);
    play(c, 30, () => expect(c.now.night).toBe(true), true);
  });

  it('gets less dark, and less often, when the player asked for calm', () => {
    const nights = (calm: boolean): { n: number; most: number } => {
      const c = opened(15, calm);
      let [n, most, was] = [0, 0, false];
      play(c, 400, () => {
        if (c.now.night && !was) n++;
        was = c.now.night;
        most = Math.max(most, c.now.dark);
      });
      return { n, most };
    };
    const [lots, calm] = [nights(false), nights(true)];
    expect(calm.n).toBeLessThan(lots.n / 1.4);
    expect(calm.most).toBeLessThan(0.75);
  });

  it('shows the northern lights on a clear winter night only', () => {
    const c = opened(16);
    let seen = 0;
    play(c, 600, () => {
      if (c.now.aurora < 0.5) return;
      seen++;
      expect(c.season).toBe('winter');
      expect(c.now.dark).toBeGreaterThan(0.5);
      expect(c.now.snow).toBe(0);
    });
    expect(seen).toBeGreaterThan(0);
  });

  it('is rarer and gentler when the player asked for calm', () => {
    const count = (calm: boolean): { spells: number; most: number } => {
      const c = opened(7, calm);
      let [spells, most, sky] = [0, 0, 'fair' as Sky];
      play(c, 240, () => {
        if (sky === 'fair' && c.now.sky !== 'fair') spells++;
        sky = c.now.sky;
        most = Math.max(most, c.now.wind - BREEZE, c.now.rain, c.now.snow);
      });
      return { spells, most };
    };
    const [lots, calm] = [count(false), count(true)];
    expect(calm.spells).toBeLessThan(lots.spells / 1.4);
    expect(calm.most).toBeLessThan(lots.most * 0.7);
  });

  it('is the same after a reload, and a later visit is in the next season', () => {
    const s = store();
    const c = new Climate(seededRandom(8));
    c.open(s, 0);
    expect(c.season).toBe('autumn');
    play(c, 3.5);
    const back = new Climate(seededRandom(9));
    back.open(s, 60_000);
    expect(back.now.sky).toBe(c.now.sky);
    expect(back.now.cloud).toBeCloseTo(c.now.cloud, 0);
    const later = new Climate(seededRandom(9));
    later.open(s, PACE.visit * 1000 + 1);
    expect(later.season).toBe('winter');
    expect(later.now.sky).toBe('fair');
    for (const bad of ['{', '{"seen":1}', '{"seen":1,"at":{"season":9}}']) {
      const broken = store();
      broken.setItem('mooblox-climate', bad);
      const first = new Climate(seededRandom(9));
      first.open(broken, 2);
      expect(first.season).toBe('autumn');
    }
  });

  it('never lets the sea contradict the land', () => {
    const c = opened(10);
    play(c, 300, () => {
      if (c.now.snow > 0 || c.now.lying > 0.1) for (const k of ['rays', 'shower', 'storm', 'thunderhead'] as const) expect(fitsClimate(k, c)).toBe(false);
      if (c.now.dark > 0.5) for (const k of ['rays', 'shower'] as const) expect(fitsClimate(k, c)).toBe(false);
      if (c.now.cloud > 0.8) expect(fitsClimate('rays', c)).toBe(false);
    });
  });
});
