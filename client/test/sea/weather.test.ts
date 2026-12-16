import { describe, expect, it } from 'vitest';
import { Group, type Object3D } from 'three';
import { seededRandom } from '../../src/world/random';
import { SKY_UNIFORMS } from '../../src/world/sky';
import { boatAt } from '../../src/sea/boat-motion';
import { SeaEvents, type SeaContext, type SeaEnv } from '../../src/sea/sea-life';
import { Pacer, PACE } from '../../src/sea/pacer';
import { Weather } from '../../src/sea/weather';
import { blocks, FEATURES, placeFeature, skyTint, WEATHER, WeatherPlan, type WeatherKind, type WeatherLevel } from '../../src/sea/weather-plan';

const islands = [
  { x: 0, z: 0, radius: 22 },
  { x: 160, z: 40, radius: 16 },
  { x: -120, z: 150, radius: 16 },
  { x: 60, z: -210, radius: 18 },
];
const ports = [{ x: 30, z: 10 }, { x: 140, z: 30 }, { x: -110, z: 125 }, { x: 55, z: -185 }];
const KINDS = Object.keys(FEATURES) as WeatherKind[];

/** Runs a plan `minutes` afloat (60 fps steps), each feature its full time; the started kinds in order and their start times. */
function sail(level: WeatherLevel, minutes: number, seed: number, busy = () => false): { kind: WeatherKind; at: number }[] {
  const plan = new WeatherPlan(seededRandom(seed), level);
  const out: { kind: WeatherKind; at: number }[] = [];
  const boat = { x: 20, z: 60, yaw: 0.4 };
  let left = 0;
  for (let t = 0; t < minutes * 60; t += 1 / 60) {
    boat.x += Math.sin(t * 0.02) * 0.1;
    boat.z += Math.cos(t * 0.02) * 0.1;
    if (plan.running) {
      left -= 1 / 60;
      if (left <= 0) plan.end();
      continue;
    }
    const s = plan.step(1 / 60, { afloat: true, busy: busy(), boat, target: ports[1]!, islands, ports });
    if (s) {
      out.push({ kind: s.kind, at: t });
      left = s.seconds;
    }
  }
  return out;
}

describe('ambient weather (FLAWS4 #12)', () => {
  it('places every feature off to the side of the way ahead, far off, clear of islands and ports', () => {
    const rand = seededRandom(5);
    let placed = 0;
    for (let k = 0; k < 400; k++) {
      const boat = { x: (rand() - 0.5) * 300, z: (rand() - 0.5) * 300, yaw: rand() * 6.28 };
      if (islands.some((c) => Math.hypot(boat.x - c.x, boat.z - c.z) < c.radius + 5)) continue;
      const target = ports[k % ports.length]!;
      const kind = KINDS[k % KINDS.length]!;
      const s = placeFeature(kind, boat, target, islands, ports, rand);
      if (!s) continue;
      placed++;
      const f = FEATURES[kind];
      const d = Math.hypot(s.x - boat.x, s.z - boat.z);
      expect(d).toBeGreaterThanOrEqual(f.near);
      expect(blocks(s, f.radius, boat, target)).toBe(false);
      for (const c of islands) expect(Math.hypot(s.x - c.x, s.z - c.z)).toBeGreaterThan(c.radius + f.radius);
      for (const p of ports) expect(Math.hypot(s.x - p.x, s.z - p.z)).toBeGreaterThan(f.radius + WEATHER.portGap - 1e-6);
    }
    expect(placed).toBeGreaterThan(200);
  });

  it('is rare and one at a time: a quiet first stretch, gaps between, calm rarer and without the thunderhead', () => {
    for (const seed of [1, 2, 3]) {
      const lots = sail('lots', 30, seed);
      const calm = sail('calm', 30, seed);
      expect(lots[0]!.at).toBeGreaterThanOrEqual(WEATHER.firstS - 0.02);
      for (let i = 1; i < lots.length; i++) {
        expect(lots[i]!.at - lots[i - 1]!.at).toBeGreaterThanOrEqual(FEATURES[lots[i - 1]!.kind].seconds + WEATHER.gapS[0] - 0.1);
        expect(lots[i]!.kind).not.toBe(lots[i - 1]!.kind);
      }
      expect(lots.length).toBeLessThanOrEqual(20);
      expect(lots.length).toBeGreaterThanOrEqual(8);
      expect(calm.length).toBeLessThan(lots.length / 1.5);
      expect(calm.some((s) => s.kind === 'thunderhead')).toBe(false);
    }
  });

  it('waits while another sea moment runs, and never starts ashore', () => {
    expect(sail('lots', 10, 4, () => true)).toEqual([]);
    const plan = new WeatherPlan(seededRandom(1));
    for (let t = 0; t < 600; t++) expect(plan.step(1, { afloat: false, busy: false, boat: { x: 50, z: 50, yaw: 0 }, target: null, islands, ports })).toBeNull();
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

  it('only looks: no toast, no sound, the boat untouched, the sky restored on dispose', () => {
    const events = new SeaEvents();
    const heard: string[] = [];
    events.on((e) => heard.push(e.kind));
    const scene = new Group();
    const env = { kit: {} as SeaEnv['kit'], tier: 'medium', events, pacer: new Pacer(PACE.medium), add: (o: Object3D) => scene.add(o), splash: () => heard.push('splash'), sparkle: () => heard.push('sparkle'), play: (id: string) => heard.push(`play ${id}`) } as SeaEnv;
    const before = JSON.stringify(SKY_UNIFORMS);
    const w = new Weather(env, { islands, ports, target: () => ports[1]!, busy: () => false }, 'lots', 30);
    const boat = boatAt(20, 60, 0.4);
    const frozen = JSON.stringify(boat);
    const ctx = { boat, afloat: true, time: 0, quiet: false, next: 1 } as unknown as SeaContext & { time: number };
    for (const kind of [...KINDS, 'tint-1']) {
      w.force(kind, ctx);
      for (let i = 0; i < 60 * 60; i++) {
        ctx.time += 1 / 60;
        w.update(ctx, 1 / 60);
      }
    }
    expect(heard).toEqual([]);
    expect(JSON.stringify(boat)).toBe(frozen);
    w.dispose();
    expect(JSON.stringify(SKY_UNIFORMS)).toBe(before);
  });
});
