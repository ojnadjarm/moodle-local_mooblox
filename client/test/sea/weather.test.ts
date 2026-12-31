import { describe, expect, it } from 'vitest';
import { Group, PerspectiveCamera, type Object3D } from 'three';
import { seededRandom } from '../../src/world/random';
import { SKY_UNIFORMS } from '../../src/world/sky';
import { boatAt } from '../../src/sea/boat-motion';
import { SeaEvents, type SeaContext, type SeaEnv } from '../../src/sea/sea-life';
import { Pacer, PACE } from '../../src/sea/pacer';
import { Weather } from '../../src/sea/weather';
import { islands, ports } from './sea-fixture';
import { FEATURES, halfView, hides, placeFeature, skyTint, WEATHER, WeatherPlan, type WeatherKind, type WeatherLevel } from '../../src/sea/weather-plan';

const KINDS = Object.keys(FEATURES) as WeatherKind[];
/** Half the view on the two rigs: medium 1366x768 and low 400x800. */
const VIEWS = [halfView(55, 1366 / 768), halfView(55, 400 / 800)];

/** Sails a plan `minutes` at 10 m/s (60 fps), each mood its full time; the started kinds and the metres sailed at each start. */
function sail(level: WeatherLevel, minutes: number, seed: number, busy = () => false): { kind: WeatherKind; at: number }[] {
  const plan = new WeatherPlan(seededRandom(seed), level);
  const out: { kind: WeatherKind; at: number }[] = [];
  const boat = { x: 20, z: 60, yaw: 0.4 };
  let left = 0;
  let metres = 0;
  for (let t = 0; t < minutes * 60; t += 1 / 60) {
    metres += 10 / 60;
    if (plan.running) {
      left -= 1 / 60;
      if (left <= 0) plan.end();
      continue;
    }
    const s = plan.step(1 / 60, { afloat: true, busy: busy(), moved: 10 / 60, boat, target: ports[1]!, islands, ports });
    if (s) {
      out.push({ kind: s.kind, at: metres });
      left = s.seconds;
    }
  }
  return out;
}

describe('sky moods (FLAWS4 #12 reopened, T2683)', () => {
  it('tells the next mood ahead, and keeps its word', () => {
    const plan = new WeatherPlan(seededRandom(3), 'lots');
    const boat = { x: 20, z: 60, yaw: 0.4 };
    let [kept, told] = [0, plan.next];
    for (let k = 0; k < 200_000 && kept < 12; k++) {
      const s = plan.step(1 / 60, { afloat: true, busy: false, moved: 10 / 60, boat, target: ports[1]!, islands, ports });
      if (s) {
        expect(s.kind).toBe(told);
        kept++;
        plan.end();
      }
      told = plan.next;
    }
    expect(kept).toBe(12);
  });

  it('stands every mood in the camera view on both rigs, never dead ahead or in front of a near port, clear of islands and ports', () => {
    const rand = seededRandom(5);
    let placed = 0;
    for (let k = 0; k < 600; k++) {
      const boat = { x: (rand() - 0.5) * 300, z: (rand() - 0.5) * 300, yaw: rand() * 6.28 };
      if (islands.some((c) => Math.hypot(boat.x - c.x, boat.z - c.z) < c.radius + 5)) continue;
      const target = ports[k % ports.length]!;
      const kind = KINDS[k % KINDS.length]!;
      const half = VIEWS[k % 2]!;
      const s = placeFeature(kind, boat, target, islands, ports, rand, half);
      if (!s) continue;
      placed++;
      const f = FEATURES[kind];
      const d = Math.hypot(s.x - boat.x, s.z - boat.z);
      expect(d).toBeGreaterThanOrEqual(f.near);
      expect(d).toBeLessThanOrEqual(f.far);
      const off = Math.abs(Math.atan2(Math.sin(Math.atan2(s.x - boat.x, s.z - boat.z) - boat.yaw), Math.cos(Math.atan2(s.x - boat.x, s.z - boat.z) - boat.yaw)));
      expect(off).toBeLessThan(half * 0.75);
      expect(off).toBeGreaterThan(half * 0.25);
      expect(hides(s, f.radius, boat, target)).toBe(false);
      for (const c of islands) expect(Math.hypot(s.x - c.x, s.z - c.z)).toBeGreaterThan(c.radius + f.radius);
      for (const p of ports) expect(Math.hypot(s.x - p.x, s.z - p.z)).toBeGreaterThan(f.radius + WEATHER.portGap - 1e-6);
    }
    expect(placed).toBeGreaterThan(300);
  });

  it('a near port is never hidden: anything in front of it on screen counts, anything past it does not', () => {
    const boat = { x: 0, z: 0, yaw: 0 };
    const port = { x: 0, z: 100 };
    expect(hides({ x: 4, z: 60 }, 10, boat, port)).toBe(true);
    expect(hides({ x: 4, z: 160 }, 10, boat, port)).toBe(false);
    expect(hides({ x: 60, z: 60 }, 10, boat, port)).toBe(false);
    expect(hides({ x: 4, z: 60 }, 10, boat, { x: 0, z: 400 })).toBe(false);
  });

  it('paced by metres sailed: a quiet first stretch, long gaps, never the same twice running; calm rarer and without the thunderhead', () => {
    for (const seed of [1, 2, 3]) {
      const lots = sail('lots', 30, seed);
      const calm = sail('calm', 30, seed);
      expect(lots[0]!.at).toBeGreaterThanOrEqual(WEATHER.skyFirstM - 0.2);
      for (let i = 1; i < lots.length; i++) {
        expect(lots[i]!.at - lots[i - 1]!.at).toBeGreaterThanOrEqual(FEATURES[lots[i - 1]!.kind].seconds * 10 + WEATHER.skyGapM[0] - 1);
        expect(lots[i]!.kind).not.toBe(lots[i - 1]!.kind);
      }
      // 30 min at cruise is 18 km: one mood per 600-900 m.
      expect(lots.length).toBeGreaterThanOrEqual(18);
      expect(lots.length).toBeLessThanOrEqual(32);
      expect(calm.length).toBeLessThan(lots.length / 1.5);
      expect(calm.some((s) => s.kind === 'thunderhead')).toBe(false);
    }
  });

  it('waits while the sky is taken, and never starts ashore', () => {
    expect(sail('lots', 10, 4, () => true)).toEqual([]);
    const plan = new WeatherPlan(seededRandom(1));
    for (let t = 0; t < 600; t++) expect(plan.step(1, { afloat: false, busy: false, moved: 10, boat: { x: 50, z: 50, yaw: 0 }, target: null, islands, ports })).toBeNull();
  });

  it('tints the sky gently half the time on lots, never on calm', () => {
    let plain = 0;
    for (let t = 0; t < 1080; t += 1) {
      const w = skyTint(t, 'lots').weight;
      expect(w).toBeGreaterThanOrEqual(0);
      expect(w).toBeLessThanOrEqual(1);
      if (w === 0) plain++;
      expect(skyTint(t, 'calm').weight).toBe(0);
    }
    expect(plain).toBeGreaterThanOrEqual(1080 / 2 - 2);
  });

  it('each mood spawns visible, despawns hidden, writes one sighting line and nothing else, never moves the boat, and restores the sky', () => {
    const events = new SeaEvents();
    const heard: string[] = [];
    events.on((e) => heard.push(e.kind === 'spot' ? `spot ${e.what}` : e.kind));
    const scene = new Group();
    const env = { kit: {} as SeaEnv['kit'], tier: 'medium', events, pacer: new Pacer(PACE.medium), add: (o: Object3D) => scene.add(o), splash: () => heard.push('splash'), sparkle: () => heard.push('sparkle'), play: (id: string) => heard.push(`play ${id}`) } as SeaEnv;
    const before = JSON.stringify(SKY_UNIFORMS);
    const lights = { sun: { intensity: 2.8 }, hemi: { intensity: 1.45 } };
    const w = new Weather(env, { islands, ports, target: () => ports[1]!, busy: () => false }, 'lots', 30, lights);
    const boat = boatAt(20, 60, 0.4);
    const frozen = JSON.stringify(boat);
    const camera = new PerspectiveCamera(55, 400 / 800);
    const ctx = { boat, afloat: true, time: 0, quiet: false, next: 1, camera } as unknown as SeaContext & { time: number };
    for (const kind of KINDS) {
      w.force(kind, ctx);
      expect(w.running).toBe(kind);
      expect(scene.children.filter((c) => c.visible)).toHaveLength(1);
      for (let i = 0; i < 60 * 60 && w.running; i++) {
        ctx.time += 1 / 60;
        w.update(ctx, 1 / 60);
      }
      expect(w.running).toBeNull();
      expect(scene.children.filter((c) => c.visible)).toHaveLength(0);
    }
    w.force('tint-1', ctx);
    for (let i = 0; i < 600; i++) w.update(ctx, 1 / 60);
    expect(JSON.stringify(SKY_UNIFORMS)).not.toBe(before);
    expect(heard).toEqual(KINDS.map((k) => `spot ${FEATURES[k].name}`));
    expect(JSON.stringify(boat)).toBe(frozen);
    w.darken(1);
    w.flash(1);
    w.update(ctx, 1 / 60);
    expect(lights.sun.intensity).not.toBe(2.8);
    w.dispose();
    expect(JSON.stringify(SKY_UNIFORMS)).toBe(before);
    expect(lights).toEqual({ sun: { intensity: 2.8 }, hemi: { intensity: 1.45 } });
  });
});
