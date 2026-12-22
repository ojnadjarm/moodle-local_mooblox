import { afterEach, describe, expect, it, vi } from 'vitest';
import { Group, PerspectiveCamera, type Object3D } from 'three';
import { seededRandom } from '../../src/world/random';
import { boatAt, sail, Sail, type BoatState, type SailEvents } from '../../src/sea/boat-motion';
import { Logbook } from '../../src/sea/logbook';
import { Pacer, PACE } from '../../src/sea/pacer';
import { Phenomena } from '../../src/sea/phenomena';
import { SeaEvents, type SeaContext, type SeaEnv } from '../../src/sea/sea-life';
import { Weather } from '../../src/sea/weather';
import { halfView, hides, PHENOMENA, placePhenomenon, WEATHER, WeatherPlan, type PhenomenonKind, type WeatherLevel } from '../../src/sea/weather-plan';
import { islands, ports } from './sea-fixture';

const KINDS = Object.keys(PHENOMENA) as PhenomenonKind[];
const VIEWS = [halfView(55, 1366 / 768), halfView(55, 400 / 800)];
const DT = 1 / 60;

/** A sea with the sky, the phenomena and an open boat far from the islands; `heard` logs events, sounds and spins. */
function sea(level: WeatherLevel = 'lots', at = { x: 400, z: 400 }) {
  const events = new SeaEvents();
  const heard: string[] = [];
  events.on((e) => heard.push(e.kind === 'spot' ? `spot ${e.what}` : e.kind === 'toast' ? `toast ${e.text}` : e.kind));
  const scene = new Group();
  const pacer = new Pacer(PACE.medium);
  const env = { kit: {} as SeaEnv['kit'], tier: 'medium', events, pacer, add: (o: Object3D) => scene.add(o), splash: () => undefined, sparkle: () => undefined, play: (id: string) => heard.push(`play ${id}`) } as SeaEnv;
  const world = { islands, ports, target: () => null, busy: () => false };
  const weather = new Weather(env, world, level, 30);
  const boat = boatAt(at.x, at.z, 0.6);
  const spins: number[] = [];
  const ph = new Phenomena(env, weather.plan, world, weather, { boat, spin: (s) => spins.push(s) }, null, { deep: 0x4688d2, foam: 0xffffff, sun: [0.6, 0.62, 0.5] });
  // Only shades the water, and takes most of the time.
  ph.swell.mesh.geometry.computeVertexNormals = () => undefined;
  const ctx = { boat, afloat: true, time: 0, quiet: false, next: null, camera: new PerspectiveCamera(55, 1366 / 768) } as unknown as SeaContext & { time: number; afloat: boolean };
  return { events, heard, scene, pacer, weather, boat, spins, ph, ctx };
}

/** Steps the boat (stick along `stick` yaw, or idle) and the systems one frame. */
function step(s: ReturnType<typeof sea>, stick: number | null, ev: SailEvents): void {
  s.ctx.time += DT;
  sail(s.boat, stick === null ? 0 : Math.sin(stick), stick === null ? 0 : Math.cos(stick), false, false, DT, [], ev);
  s.pacer.step(DT, s.boat.speed * DT, true);
  s.ph.update(s.ctx, DT);
  s.weather.update(s.ctx, DT);
}

describe('sea phenomena (FLAWS4 #15, T2683)', { timeout: 60_000 }, () => {
  afterEach(() => vi.unstubAllGlobals());

  it('places each ahead of the bow inside the view on both rigs, never in front of a near port, clear of islands and ports', () => {
    const rand = seededRandom(9);
    let placed = 0;
    for (let k = 0; k < 800; k++) {
      const boat = { x: (rand() - 0.5) * 360, z: (rand() - 0.5) * 360, yaw: rand() * 6.28 };
      if (islands.some((c) => Math.hypot(boat.x - c.x, boat.z - c.z) < c.radius + 5)) continue;
      const kind = KINDS[k % KINDS.length]!;
      const half = VIEWS[k % 2]!;
      const target = ports[k % ports.length]!;
      const s = placePhenomenon(kind, boat, target, islands, ports, rand, half);
      if (!s || kind === 'swell') continue;
      placed++;
      const p = PHENOMENA[kind];
      const ahead = (s.x - boat.x) * Math.sin(boat.yaw) + (s.z - boat.z) * Math.cos(boat.yaw);
      expect(ahead).toBeGreaterThanOrEqual(p.ahead[0] - 1e-6);
      expect(ahead).toBeLessThanOrEqual(p.ahead[1] + 1e-6);
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(s.x - boat.x, s.z - boat.z) - boat.yaw), Math.cos(Math.atan2(s.x - boat.x, s.z - boat.z) - boat.yaw)));
      expect(off).toBeLessThan(half * 0.8);
      expect(hides(s, p.radius, boat, target)).toBe(false);
      for (const c of islands) expect(Math.hypot(s.x - c.x, s.z - c.z)).toBeGreaterThan(c.radius + p.radius);
    }
    expect(placed).toBeGreaterThan(250);
  });

  it('is occasional: one at a time, a long first stretch and long gaps in metres, every kind before a repeat; calm far rarer', () => {
    const run = (level: WeatherLevel, seed: number, busy = () => false) => {
      const plan = new WeatherPlan(seededRandom(seed), level);
      const out: { kind: PhenomenonKind; at: number }[] = [];
      let left = 0;
      let m = 0;
      for (let t = 0; t < 30 * 60 * 60; t++) {
        m += 10 * DT;
        if (plan.sea) {
          expect(plan.stepSea({ afloat: true, busy: false, moved: 10 * DT, boat: { x: 900, z: 900, yaw: 0 }, target: null, islands, ports })).toBeNull();
          if ((left -= DT) <= 0) plan.endSea();
          continue;
        }
        const s = plan.stepSea({ afloat: true, busy: busy(), moved: 10 * DT, boat: { x: 900, z: 900, yaw: 0 }, target: null, islands, ports });
        if (s) {
          out.push({ kind: s.kind, at: m });
          left = s.seconds;
        }
      }
      return out;
    };
    for (const seed of [1, 2, 3]) {
      const lots = run('lots', seed);
      expect(lots[0]!.at).toBeGreaterThanOrEqual(WEATHER.seaFirstM - 0.2);
      for (let i = 1; i < lots.length; i++) expect(lots[i]!.at - lots[i - 1]!.at).toBeGreaterThanOrEqual(PHENOMENA[lots[i - 1]!.kind].seconds * 10 + WEATHER.seaGapM[0] - 1);
      expect(new Set(lots.slice(0, 4).map((s) => s.kind)).size).toBe(4);
      // 18 km sailed: roughly one per 600-950 m.
      expect(lots.length).toBeGreaterThanOrEqual(18);
      expect(lots.length).toBeLessThanOrEqual(30);
      expect(run('calm', seed).length).toBeLessThan(lots.length / 1.5);
      expect(run('lots', seed, () => true)).toEqual([]);
    }
  });

  it('never starts ashore, near a port, slow, or while another sea moment holds the stage', () => {
    const s = sea();
    const ev: SailEvents = { hopped: false, landed: 0, bumped: false };
    s.ctx.afloat = false;
    for (let i = 0; i < 60 * 120; i++) step(s, 0.6, ev);
    expect(s.ph.running).toBeNull();
    s.ctx.afloat = true;
    s.pacer.begin('Whale');
    for (let i = 0; i < 60 * 120; i++) step(s, 0.6, ev);
    expect(s.ph.running).toBeNull();
    s.pacer.end('Whale');
    for (let i = 0; i < 60 * 120 && !s.ph.running; i++) step(s, 0.6, ev);
    expect(s.ph.running).not.toBeNull();
    expect(s.pacer.running).toBe(`sea:${s.ph.running}`);
  });

  for (const kind of KINDS) {
    it(`${kind}: spawns, plays, despawns; the player alone steers during and right after; one sighting line`, () => {
      const s = sea();
      const ctl = sea();
      // Only the forced one: the timetable stays out of it.
      s.weather.plan.demo = ctl.weather.plan.demo = true;
      const ev: SailEvents = { hopped: false, landed: 0, bumped: false };
      for (let i = 0; i < 120; i++) {
        step(s, 0.6, ev);
        step(ctl, 0.6, ev);
      }
      expect(s.ph.force(kind, s.ctx)).toBe(true);
      expect(s.ph.running).toBe(kind);
      const art = s.scene.children.filter((c) => c.visible && c.name.startsWith('phenomenon-'));
      if (kind !== 'swell') expect(art.length).toBe(1);
      // Steer a slow S through it, and straight at it for the spout and geyser, with a control boat beside it.
      let lifted = 0;
      let longest = 0;
      for (let i = 0; i < 60 * 60 && s.ph.running; i++) {
        const stick = 0.6 + Math.sin(i / 90) * 0.5;
        step(s, stick, ev);
        step(ctl, stick, ev);
        expect(s.boat.yaw).toBeCloseTo(ctl.boat.yaw, 9);
        if (s.boat.speed > ctl.boat.speed + 0.05) lifted += DT;
        else lifted = 0;
        longest = Math.max(longest, lifted);
      }
      expect(s.ph.running).toBeNull();
      expect(s.scene.children.filter((c) => c.visible && c.name.startsWith('phenomenon-')).length).toBe(0);
      // A nudge, never a lasting push: under 2 s above the control's speed, gone 2 s after.
      expect(longest).toBeLessThan(2);
      for (let i = 0; i < 120; i++) {
        step(s, 0.6, ev);
        step(ctl, 0.6, ev);
      }
      expect(Math.abs(s.boat.speed - ctl.boat.speed)).toBeLessThan(0.05);
      // Hands off: no drift once the boat stops.
      for (let i = 0; i < 60 * 8; i++) step(s, null, ev);
      const x = s.boat.x;
      const z = s.boat.z;
      for (let i = 0; i < 60 * 4; i++) step(s, null, ev);
      expect(Math.hypot(s.boat.x - x, s.boat.z - z)).toBeLessThan(1e-6);
      expect(s.heard.filter((h) => KINDS.some((k) => h === `spot ${PHENOMENA[k].name}`))).toEqual([`spot ${PHENOMENA[kind].name}`]);
    });
  }

  it('waterspout: sailing into it spins the look once (never the heading) with a splash; calm only splashes', () => {
    for (const level of ['lots', 'calm'] as const) {
      const s = sea(level);
      const ev: SailEvents = { hopped: false, landed: 0, bumped: false };
      s.ph.force('spout', s.ctx);
      const spout = s.scene.children.find((c) => c.visible && c.name.startsWith('phenomenon-'))!;
      for (let i = 0; i < 60 * 30 && s.ph.running; i++) {
        step(s, Math.atan2(spout.position.x - s.boat.x, spout.position.z - s.boat.z), ev);
        expect(Math.hypot(spout.position.x - s.boat.x, spout.position.z - s.boat.z)).toBeGreaterThan(0);
      }
      expect(s.spins.length).toBe(level === 'lots' ? 1 : 0);
      expect(s.heard.some((h) => h.startsWith('toast') && h.includes('waterspout'))).toBe(true);
    }
  });

  it('sea geyser: a boat on the vent when it fires is popped up, harmless', () => {
    const s = sea();
    const ev: SailEvents = { hopped: false, landed: 0, bumped: false };
    s.ph.force('geyser', s.ctx);
    const vent = s.scene.children.find((c) => c.visible && c.name.startsWith('phenomenon-'))!;
    Object.assign(s.boat, { x: vent.position.x + 1, z: vent.position.z, speed: 0 });
    let top = 0;
    for (let i = 0; i < 60 * 8; i++) {
      step(s, null, ev);
      top = Math.max(top, s.boat.hop);
    }
    expect(top).toBeGreaterThan(1);
    expect(s.boat.hop).toBe(0);
  });

  it('storm cell: darkens the sky, heavies the swell, then passes', () => {
    const lights = { sun: { intensity: 2.8 }, hemi: { intensity: 1.45 } };
    const s = sea();
    const w = new Weather({ ...({} as SeaEnv), events: s.events, add: () => undefined } as SeaEnv, { islands, ports, target: () => null, busy: () => false }, 'lots', 30, lights);
    const ph = new Phenomena({ kit: {} as SeaEnv['kit'], tier: 'medium', events: s.events, pacer: s.pacer, add: () => undefined, splash: () => undefined, sparkle: () => undefined, play: () => undefined } as SeaEnv, w.plan, { islands, ports, target: () => null, busy: () => false }, w, { boat: s.boat, spin: () => undefined }, null, { deep: 0, foam: 0, sun: [0, 1, 0] });
    ph.force('storm', s.ctx);
    let dark = 1;
    let swell = 0;
    const ev: SailEvents = { hopped: false, landed: 0, bumped: false };
    for (let i = 0; i < 60 * 60 && ph.running; i++) {
      s.ctx.time += DT;
      sail(s.boat, Math.sin(0.6), Math.cos(0.6), false, false, DT, [], ev);
      ph.update(s.ctx, DT);
      w.update(s.ctx, DT);
      dark = Math.min(dark, lights.sun.intensity / 2.8);
      swell = Math.max(swell, ph.swell.amp);
    }
    expect(ph.running).toBeNull();
    expect(dark).toBeLessThan(0.8);
    expect(swell).toBeGreaterThan(0.8);
    for (let i = 0; i < 60 * 10; i++) {
      ph.update(s.ctx, DT);
      w.update(s.ctx, DT);
    }
    expect(lights.sun.intensity).toBeCloseTo(2.8, 3);
    expect(ph.swell.amp).toBe(0);
  });

  it('the journal says "Spotted X" once ever per phenomenon, however often it comes back', () => {
    const s = sea();
    const store = new Map<string, string>();
    const book = new Logbook(1, { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) });
    s.events.on((e) => e.kind === 'spot' && book.note('spot', e.what));
    s.weather.plan.demo = true;
    const ev: SailEvents = { hopped: false, landed: 0, bumped: false };
    for (const kind of [...KINDS, ...KINDS]) {
      s.ph.force(kind, s.ctx);
      for (let i = 0; i < 60 * 60 && s.ph.running; i++) step(s, 0.6, ev);
    }
    const names = KINDS.map((k) => PHENOMENA[k].name);
    expect(book.entries.filter((e) => e.kind === 'spot' && names.includes(e.name)).map((e) => e.name)).toEqual(names);
  });

  it('the boat rides the swell: up on a crest, down in a trough, flat sea once it is over', () => {
    const s = sea();
    s.ph.force('swell', s.ctx);
    const heights: number[] = [];
    const boat: BoatState = s.boat;
    for (let i = 0; i < 60 * 30 && s.ph.running; i++) {
      s.ctx.time += DT;
      s.ph.update(s.ctx, DT);
      heights.push(s.ph.swell.height(boat.x, boat.z));
    }
    expect(Math.max(...heights)).toBeGreaterThan(0.8);
    expect(Math.min(...heights.slice(300))).toBeLessThan(0.2);
    for (let i = 0; i < 60 * 12; i++) s.ph.update(s.ctx, DT);
    expect(s.ph.swell.height(boat.x, boat.z)).toBe(0);
    expect(Sail.boost).toBeGreaterThan(0);
  });
});
