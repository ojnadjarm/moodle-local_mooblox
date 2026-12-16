import { afterEach, describe, expect, it, vi } from 'vitest';
import { Group, PerspectiveCamera, type Object3D } from 'three';
import { boatAt, sail, type SailEvents } from '../../src/sea/boat-motion';
import { Logbook } from '../../src/sea/logbook';
import { Pacer, PACE } from '../../src/sea/pacer';
import { Phenomena } from '../../src/sea/phenomena';
import { SeaEvents, type SeaContext, type SeaEnv } from '../../src/sea/sea-life';
import { Weather } from '../../src/sea/weather';
import { islands, ports } from './sea-fixture';

/** Just enough DOM for the caption: elements keep their text and listeners. */
const fake = (): Record<string, unknown> => {
  const on: Record<string, (e: unknown) => void> = {};
  return { style: {}, hidden: false, textContent: '', innerHTML: '', setAttribute: () => undefined, append: () => undefined, remove: () => undefined, addEventListener: (t: string, f: (e: unknown) => void) => (on[t] = f), on };
};

async function demoSea() {
  const keys: ((e: unknown) => void)[] = [];
  vi.stubGlobal('document', { getElementById: () => null, createElement: fake, head: fake() });
  vi.stubGlobal('HTMLInputElement', class {});
  vi.stubGlobal('window', { addEventListener: (_t: string, f: (e: unknown) => void) => keys.push(f), removeEventListener: () => undefined });
  const { SeaDemo, DEMO } = await import('../../src/sea/sea-demo');
  const events = new SeaEvents();
  const heard: string[] = [];
  events.on((e) => heard.push(e.kind));
  const scene = new Group();
  const pacer = new Pacer(PACE.medium);
  const env = { kit: {} as SeaEnv['kit'], tier: 'medium', events, pacer, add: (o: Object3D) => scene.add(o), splash: () => undefined, sparkle: () => undefined, play: () => undefined } as SeaEnv;
  const world = { islands, ports, target: () => null, busy: () => false };
  const weather = new Weather(env, world, 'lots', 30);
  const boat = boatAt(500, 500, 0.6);
  const ph = new Phenomena(env, weather.plan, world, weather, { boat, spin: () => undefined }, null, { deep: 0, foam: 0xffffff, sun: [0.6, 0.62, 0.5] });
  const demo = new SeaDemo(fake() as unknown as HTMLElement, ph, weather, pacer);
  const ctx = { boat, afloat: false, time: 0, quiet: false, next: null, camera: new PerspectiveCamera(55, 400 / 800) } as unknown as SeaContext & { time: number; afloat: boolean };
  const ev: SailEvents = { hopped: false, landed: 0, bumped: false };
  const step = (): void => {
    ctx.time += 1 / 60;
    if (ctx.afloat) sail(boat, Math.sin(0.6), Math.cos(0.6), false, false, 1 / 60, [], ev);
    pacer.step(1 / 60, boat.speed / 60, ctx.afloat);
    demo.update(ctx, 1 / 60);
    ph.update(ctx, 1 / 60);
    weather.update(ctx, 1 / 60);
  };
  return { demo, DEMO, ph, weather, ctx, step, heard, pacer, events, keys };
}

describe('the sea show Demo (?seademo=1, T2683)', { timeout: 60_000 }, () => {
  afterEach(() => vi.unstubAllGlobals());

  it('waits ashore, then plays every phenomenon and sky mood in turn and ends with "Demo done", writing nothing in the logbook', async () => {
    const s = await demoSea();
    const store = new Map<string, string>();
    const book = new Logbook(2, { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) });
    s.events.on((e) => e.kind === 'spot' && book.note('spot', e.what));
    for (let i = 0; i < 600; i++) s.step();
    expect(s.demo.phase).toBe('wait');
    s.ctx.afloat = true;
    const shown: string[] = [];
    for (let i = 0; i < 60 * 400 && s.demo.phase !== 'done'; i++) {
      s.step();
      const now = s.ph.running ?? s.weather.running;
      if (s.demo.phase === 'show' && now && shown[shown.length - 1] !== now) shown.push(now);
      // Nothing else takes the stage while it runs.
      expect(s.pacer.running === 'demo' || s.pacer.running === null).toBe(true);
    }
    expect(s.demo.phase).toBe('done');
    expect(shown).toEqual(['swell', 'storm', 'spout', 'geyser', 'shower', 'fog', 'thunderhead', 'rays']);
    expect(s.DEMO.length).toBe(11);
    expect(s.heard.filter((h) => h === 'spot')).toEqual([]);
    expect(book.entries).toEqual([]);
  });

  it('N skips to the next stop at once, and plays it all again from the end', async () => {
    const s = await demoSea();
    s.ctx.afloat = true;
    for (let i = 0; i < 60 * 4; i++) s.step();
    expect(s.demo.phase).toBe('show');
    expect(s.ph.running).toBe('swell');
    for (let k = 1; k < s.DEMO.length; k++) {
      s.keys.forEach((f) => f({ code: 'KeyN', repeat: false }));
      for (let i = 0; i < 60; i++) s.step();
      expect(s.demo.index).toBe(k);
      expect(s.demo.phase).toBe('show');
    }
    s.demo.next();
    s.step();
    expect(s.demo.phase).toBe('done');
    s.demo.next();
    for (let i = 0; i < 60 * 3; i++) s.step();
    expect(s.demo.index).toBe(0);
    expect(s.demo.phase).toBe('show');
  });

  it('N lets go of the stop it skips: the last phenomenon fades out when the sky stops begin', async () => {
    const s = await demoSea();
    s.ctx.afloat = true;
    for (let i = 0; i < 60 * 4; i++) s.step();
    for (let k = 1; k <= 4; k++) {
      s.demo.next();
      for (let i = 0; i < 60; i++) s.step();
    }
    expect(s.demo.index).toBe(4);
    expect(s.weather.running).toBe('shower');
    for (let i = 0; i < 60 * 4; i++) s.step();
    expect(s.ph.running).toBeNull();
  });

  it('pauses ashore and starts the stop over on the next sail', async () => {
    const s = await demoSea();
    s.ctx.afloat = true;
    for (let i = 0; i < 60 * 8; i++) s.step();
    expect(s.demo.phase).toBe('show');
    s.ctx.afloat = false;
    for (let i = 0; i < 60 * 5; i++) s.step();
    expect(s.demo.phase).toBe('wait');
    expect(s.ph.running).toBeNull();
    s.ctx.afloat = true;
    for (let i = 0; i < 60 * 4; i++) s.step();
    expect(s.demo.index).toBe(0);
    expect(s.ph.running).toBe('swell');
  });
});
