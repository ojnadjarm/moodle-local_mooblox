import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/get_world_demo.json';
import { FakeGateway } from '../../src/moodle/fake-gateway';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { decodeBoat, DEFAULT_BOAT, encodeBoat, EXTRAS, FLAG_COLOURS, FLAG_H, FLAG_W, floodFill, FRONTS, HULLS, PATTERNS, presetFlag, SAILS, shownPattern, TRIMS, TYPES } from '../../src/sea/boat-look';
import { boatAt, sail, Sail, type SailEvents } from '../../src/sea/boat-motion';
import { treasureSpot, X_CLEAR } from '../../src/sea/chart';
import { currentEdges, flowAt, FLOW, routeAround, type Current } from '../../src/sea/currents';
import { Fishing } from '../../src/sea/fishing';
import { raceLead } from '../../src/sea/flying-fish';
import { flockTarget } from '../../src/sea/gulls';
import { SeaLayout } from '../../src/sea/sea-layout';
import { harbours, seaRoute } from '../../src/sea/ports';
import { Pacer, PACE } from '../../src/sea/pacer';
import { bloomLevel } from '../../src/sea/sea-life';
import { SeaSave } from '../../src/sea/sea-save';
import { isPop, SEA_POLICY, SeaStreamer } from '../../src/sea/sea-streamer';
import { bowPlace } from '../../src/sea/squall';
import { pickSurprise, Surprises, type Surprise } from '../../src/sea/surprises';
import type { SeaContext } from '../../src/sea/sea-life';

const world = () => new FakeGateway(fixture).getWorld(30);
const events = (): SailEvents => ({ hopped: false, landed: 0, bumped: false });

describe('sea layout', () => {
  it('pushes sections out to sea', async () => {
    const base = new IslandLayout(CAMPUS.size).layout(await world());
    const l = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(await world());
    const gap = (z: (typeof l.zones)[number]) => Math.hypot(z.x - z.anchor.x, z.z - z.anchor.z) - z.radius - z.anchor.radius;
    l.zones.forEach((z, i) => expect(gap(z)).toBeGreaterThan(gap(base.zones[i]!) + 200));
  });

  it('sails from home to every port round the islands in the way, plazas of a big course included', async () => {
    const big = structuredClone(fixture);
    const extra = Array.from({ length: 14 }, (_, k) => ({ ...structuredClone(fixture.sections[1]!), id: 100 + k, name: `Extra ${k}`, modules: fixture.sections[1]!.modules.map((m) => ({ ...m, id: 1000 + k })) }));
    big.sections.push(...extra);
    const l = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(await new FakeGateway(big).getWorld(30));
    expect(l.hubs.length).toBeGreaterThan(1);
    const all = [...l.hubs, ...l.zones];
    const ports = harbours(l);
    for (const h of ports.slice(1)) {
      const route = seaRoute(ports[0]!.mouth, h.mouth, all);
      for (let k = 0; k + 1 < route.length; k++) {
        const a = route[k]!;
        const b = route[k + 1]!;
        for (let t = 0; t <= 1; t += 0.05) {
          const x = a.x + (b.x - a.x) * t;
          const z = a.z + (b.z - a.z) * t;
          expect(all.every((c) => Math.hypot(c.x - x, c.z - z) > c.radius)).toBe(true);
        }
      }
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(Math.hypot(all[i]!.x - all[j]!.x, all[i]!.z - all[j]!.z)).toBeGreaterThan(all[i]!.radius + all[j]!.radius + 20);
  });
});

describe('sea streamer', () => {
  const islands = [
    { x: 0, z: 0, radius: 30 },
    { x: 300, z: 0, radius: 20 },
  ];
  it('keeps the island underfoot until the kid stands on another, and hazes round the boat afloat', () => {
    const s = new SeaStreamer(islands, SEA_POLICY['medium']!);
    s.update(150, 0, true);
    expect(s.current).toBe(0);
    expect(s.hazeTarget(150, 0)).toEqual({ x: 150, z: 0, r: SEA_POLICY['medium']!.view });
    expect(s.metric(null, 0, 150, 0)).toBe(120);
    s.update(295, 0, false);
    expect(s.current).toBe(1);
    expect(s.hazeTarget(295, 0)).toEqual({ x: 300, z: 0, r: 20 });
    expect(s.metric(null, 1, 0, 0)).toBe(0);
  });
  it('shows a built island once the haze thins and counts only a clear switch-on as a pop', () => {
    const s = new SeaStreamer(islands, SEA_POLICY['low']!);
    s.update(150, 0, true);
    expect(s.shows(1, true, 1).on).toBe(false);
    const r = s.shows(1, true, 0.95).reveal!;
    expect(isPop(r)).toBe(false);
    expect(s.shows(1, true, 0.9).reveal).toBeNull();
    s.shows(1, false, 0.5);
    expect(isPop(s.shows(1, true, 0.5).reveal!)).toBe(true);
  });
});

describe('boat motion', () => {
  it('reaches cruise speed, boosts, hops and bounces off a shore', () => {
    const b = boatAt(0, 0, 0);
    const ev = events();
    for (let i = 0; i < 300; i++) sail(b, 0, 1, false, false, 1 / 60, [], ev);
    expect(b.speed).toBeCloseTo(Sail.cruise, 0);
    for (let i = 0; i < 300; i++) sail(b, 0, 1, true, false, 1 / 60, [], ev);
    expect(b.speed).toBeGreaterThan(Sail.cruise + 2);
    sail(b, 0, 1, false, true, 1 / 60, [], ev);
    expect(ev.hopped).toBe(true);
    const wall = [{ x: 0, z: b.z + 6, radius: 3 }];
    let bumped = false;
    for (let i = 0; i < 120; i++) bumped = sail(b, 0, 1, false, false, 1 / 60, wall, ev).bumped || bumped;
    expect(bumped).toBe(true);
    expect(Math.hypot(b.x, b.z - wall[0]!.z)).toBeGreaterThanOrEqual(wall[0]!.radius - 1e-6);
  });
});

describe('boat look', () => {
  it('round-trips through the preference and falls back on junk', () => {
    const look = { ...DEFAULT_BOAT, flag: presetFlag('heart') };
    expect(decodeBoat(encodeBoat(look))).toEqual(look);
    expect(decodeBoat('h123456.sxyz.p9.f12')).toMatchObject(DEFAULT_BOAT);
    expect(decodeBoat(null)).toEqual(DEFAULT_BOAT);
  });
  it('a missing, unknown or broken part falls back alone', () => {
    const red = { ...DEFAULT_BOAT, hull: 0xe23d2b };
    expect(decodeBoat('he23d2b')).toEqual(red);
    expect(decodeBoat(`${encodeBoat(red)}.bnarwhal`)).toMatchObject(red);
    expect(decodeBoat(encodeBoat(red).replace('p1', 'p7'))).toMatchObject(red);
    expect(decodeBoat('..he23d2b.')).toEqual(red);
  });
  it('a boat from a newer version is saved again with what this one does not know', () => {
    const newer = `${encodeBoat(DEFAULT_BOAT).replace('p1', 'p7').replace('.b0.n0', '.b9.nfox')}.wrainbow`;
    expect(encodeBoat(decodeBoat(newer))).toBe(newer);
    expect(encodeBoat({ ...decodeBoat(newer), hull: 0xe23d2b })).toBe(newer.replace('h1e88e5', 'he23d2b'));
    expect(encodeBoat({ ...decodeBoat(newer), pattern: 'half' })).toBe(newer.replace('p7', 'p2'));
    expect(encodeBoat({ ...decodeBoat(newer), type: 'paddle' })).toBe(newer.replace('b9', 'b2'));
  });
  it('keeps every type, front, sail and extra, and a boat saved before them is today\'s', () => {
    for (const type of TYPES) for (const front of FRONTS) for (const pattern of PATTERNS) for (const extra of EXTRAS) {
      const look = { ...DEFAULT_BOAT, type, front, pattern, [extra]: true };
      expect(decodeBoat(encodeBoat(look))).toEqual(look);
    }
    expect(decodeBoat(encodeBoat(DEFAULT_BOAT).replace(/\.b0.*/, ''))).toEqual({ ...DEFAULT_BOAT, type: 'sailboat', front: 'dragon', lanterns: false, bunting: false, petbed: false });
  });
  it('never shows an empty sail to a child who has drawn nothing', () => {
    expect(shownPattern({ pattern: 'drawing', flag: presetFlag('blank') })).toBe('plain');
    expect(shownPattern({ pattern: 'drawing', flag: presetFlag('heart') })).toBe('drawing');
  });
  it('the colours children have saved stay on the palette', () => {
    expect(HULLS).toEqual(expect.arrayContaining([0xe23d2b, 0x1e88e5, 0xf5cd30, 0x2fbf4a, 0x8e5ad8, 0xff7fb6, 0xff9a2e, 0xf8f8f8, 0x2b2f3a, 0xb97a4a]));
    expect(SAILS).toEqual(expect.arrayContaining([0xfff8ee, 0xe23d2b, 0x1e88e5, 0xf5cd30, 0x5ed8d2, 0xff7fb6, 0x8e5ad8, 0x2fbf4a]));
    expect(TRIMS).toEqual(expect.arrayContaining([0xf8f8f8, 0xf5cd30, 0xe23d2b, 0x1e88e5, 0x2b2f3a, 0x5ed8d2]));
    expect(FLAG_COLOURS.slice(0, 8)).toEqual([0xf8f8f8, 0x2b2f3a, 0xe23d2b, 0xff9a2e, 0xf5cd30, 0x2fbf4a, 0x1e88e5, 0x8e5ad8]);
    expect(encodeBoat(DEFAULT_BOAT)).toMatch(/^h1e88e5\.sfff8ee\.tf5cd30\.p1\.f6/);
  });
  it('fills one connected colour region', () => {
    const flag = presetFlag('blank');
    for (let y = 0; y < FLAG_H; y++) flag[y * FLAG_W + 8] = 1;
    expect(floodFill(flag, 0, 0, 2)).toBe(8 * FLAG_H);
    expect(floodFill(flag, 0, 0, 2)).toBe(0);
  });
});

describe('fishing', () => {
  const run = (hold: (f: Fishing) => boolean): Fishing => {
    const f = new Fishing(() => 0.5);
    f.cast();
    for (let i = 0; i < 6000 && f.phase !== 'bite'; i++) f.step(1 / 60, false);
    expect(f.phase).toBe('bite');
    f.press();
    for (let i = 0; i < 6000 && f.phase === 'reel'; i++) f.step(1 / 60, hold(f));
    return f;
  };
  it('lands a fish when the kid eases off during tugs', () => {
    const f = run((x) => !x.tugging);
    expect(f.phase).toBe('caught');
    expect(f.catch?.name).toBeTruthy();
  });
  it('snaps the line when the kid holds through the tugs', () => {
    expect(run(() => true).phase).toBe('lost');
  });
  it('loses a bite nobody strikes', () => {
    const f = new Fishing(() => 0.5);
    f.cast();
    for (let i = 0; i < 6000 && f.phase !== 'lost'; i++) f.step(1 / 60, false);
    expect(f.phase).toBe('lost');
  });
});

describe('surprises', () => {
  const list = [
    { name: 'Whale', weight: 1 },
    { name: 'Flying fish', weight: 1 },
    { name: 'Rain squall', weight: 1 },
  ];
  it('picks the same surprise for the same seed, never the last one again, none when nothing fits', () => {
    expect(pickSurprise(list, 42, null)).toBe(pickSurprise(list, 42, null));
    for (let seed = 0; seed < 50; seed++) expect(pickSurprise(list, seed, 'Whale')).not.toBe('Whale');
    expect(pickSurprise([], 1, null)).toBeNull();
    expect(pickSurprise([list[0]!], 1, 'Whale')).toBe('Whale');
  });

  const stub = (name: string, log: string[]): Surprise => {
    let left = 0;
    return {
      name,
      weight: 1,
      canStart: () => true,
      start: () => {
        log.push(name);
        left = 2;
      },
      update: (_c, dt) => (left -= dt) > 0,
      dispose: () => undefined,
    };
  };
  const sea = (afloat: boolean, quiet = false) => ({ afloat, quiet, boat: boatAt(0, 0, 0), islands: [], next: null }) as unknown as SeaContext;
  const pacer = new Pacer(PACE.medium);
  const sailFor = (d: Surprises, s: number, ctx: SeaContext): void => {
    for (let t = 0; t < s; t += 0.1) {
      pacer.step(0.1, ctx.afloat ? 1 : 0, ctx.afloat);
      d.update({ ...ctx, boat: { ...ctx.boat, speed: 10 } }, 0.1);
    }
  };

  it('opens with the whale, runs one per crossing, waits out the quiet near a port and varies the next crossing', () => {
    const log: string[] = [];
    const d = new Surprises(['Whale', 'Flying fish', 'Rain squall'].map((n) => stub(n, log)), 7, 'Whale', pacer);
    sailFor(d, 5, sea(true));
    expect(log).toEqual([]);
    sailFor(d, 30, sea(true, true));
    expect(log).toEqual([]);
    sailFor(d, 30, sea(true));
    expect(log).toEqual(['Whale']);
    sailFor(d, 1, sea(false));
    sailFor(d, 30, sea(true));
    expect(log).toHaveLength(2);
    expect(log[1]).not.toBe('Whale');
  });

  it('flying fish pull ahead at cruise and fall back under a boost', () => {
    expect(raceLead(6, Sail.cruise, 1)).toBeGreaterThan(6);
    expect(raceLead(6, Sail.boost, 1)).toBeLessThan(6);
    expect(raceLead(0, Sail.boost, 10)).toBe(-2);
  });

  it('stands the rainbow toward the next step, facing the boat', () => {
    const r = bowPlace({ x: 0, z: 0, yaw: 0 }, { x: 100, z: 0 });
    expect(r.x).toBeCloseTo(90);
    expect(r.z).toBeCloseTo(0);
    expect(r.yaw).toBeCloseTo(Math.PI / 2);
    expect(bowPlace({ x: 0, z: 0, yaw: 0 }, null).z).toBeCloseTo(90);
  });
});

describe('currents', () => {
  const islands = [
    { x: 0, z: 0, radius: 20 },
    { x: 100, z: 0, radius: 10 },
    { x: 200, z: 0, radius: 20 },
  ];
  it('runs from a finished step to the next open one', () => {
    const steps = [
      { island: 1, finished: true, open: true },
      { island: 2, finished: false, open: true },
      { island: 3, finished: false, open: false },
    ];
    expect(currentEdges(steps)).toEqual([[1, 2]]);
  });
  it('bends round an island in the way and pushes along its middle only', () => {
    const pts = routeAround(islands[0]!, islands[2]!, islands, [0, 2]);
    expect(pts).toHaveLength(3);
    expect(Math.hypot(pts[1]!.x - 100, pts[1]!.z)).toBeCloseTo(10 + FLOW.clear);
    const c: Current[] = [{ from: 0, to: 2, points: [{ x: 0, z: 50 }, { x: 200, z: 50 }] } as Current];
    const out = { x: 0, z: 0 };
    expect(flowAt(c, 100, 50, out).x).toBeGreaterThan(0);
    expect(flowAt(c, 100, 50 + FLOW.half + 1, out)).toEqual({ x: 0, z: 0 });
  });
});

describe('treasure chart', () => {
  it('buries the treasure on open water, the same spot every time', () => {
    const islands = [
      { x: 0, z: 0, radius: 30 },
      { x: 120, z: 40, radius: 25 },
    ];
    const p = treasureSpot(30, 5, islands[0]!, islands, []);
    expect(p).toEqual(treasureSpot(30, 5, islands[0]!, islands, []));
    for (const c of islands) expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeGreaterThan(c.radius + X_CLEAR);
  });
});

describe('gulls and bloom', () => {
  it('lead over the next island when close, ahead towards it when far, and perch when the course is done', () => {
    const islands = [{ index: 0, x: 0, z: 0, radius: 20, section: null, bloom: 2, awake: true }, { index: 1, x: 0, z: 300, radius: 20, section: null, bloom: 0, awake: false }];
    const far = flockTarget({ boat: boatAt(0, 30, 0), islands, next: 1 } as never)!;
    expect(far.x).toBeCloseTo(0);
    expect(far.z).toBeCloseTo(75);
    expect(flockTarget({ boat: boatAt(0, 290, 0), islands, next: 1 } as never)).toEqual({ x: 0, z: 300 });
    expect(flockTarget({ boat: boatAt(0, 0, 0), islands, next: null } as never)).toBeNull();
  });
  it('grows with the share of the island done', () => {
    expect([bloomLevel(0, 4), bloomLevel(2, 4), bloomLevel(4, 4), bloomLevel(0, 0)]).toEqual([0, 2, 4, 2]);
  });
});

describe('sea save', () => {
  it('remembers per course, survives junk and starts fresh on demand', () => {
    const map = new Map<string, string>();
    const store = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
    const a = new SeaSave(30, store);
    a.add('awake', 5);
    a.add('awake', 5);
    expect(new SeaSave(30, store).data.awake).toEqual([5]);
    expect(new SeaSave(31, store).data.awake).toEqual([]);
    expect(new SeaSave(30, store, true).has('awake', 5)).toBe(false);
    map.set('mooblox-sea-30', '{oops');
    expect(new SeaSave(30, store).data).toEqual({ awake: [], lit: [], hauled: [], taken: [], counts: {} });
  });
});
