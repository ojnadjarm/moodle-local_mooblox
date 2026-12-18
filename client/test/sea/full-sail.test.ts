import { describe, expect, it } from 'vitest';
import e2e from '../fixtures/get_world_e2e90.json';
import { toWorld } from '../../src/domain/mapper';
import { boatAt, Sail, sail } from '../../src/sea/boat-motion';
import { FULL_SAIL, FullSail, paceSteps, streamLead } from '../../src/sea/full-sail';
import { castOffGlide, glideAt } from '../../src/sea/harbour';
import { harbours, portSites } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { SEA_POLICY, SeaStreamer } from '../../src/sea/sea-streamer';
import { planVoyage, steerVoyage } from '../../src/sea/voyage';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';

const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(toWorld(e2e));
const circles = [...layout.hubs, ...layout.zones];
const ports = harbours(layout, portSites(layout));
const solids = [...circles.map((c) => ({ x: c.x, z: c.z, radius: c.radius + Sail.shore })), ...ports.flatMap((h) => h.solids)];

/** Port `a` to port `b` on autopilot at `pace`: seconds until docking starts, shore bumps, the track. */
function trip(a: number, b: number, pace: number): { seconds: number; bumps: number; docked: boolean; track: { x: number; z: number }[] } {
  const glide = castOffGlide(ports[a]!);
  const end = glideAt(glide, glide.duration);
  const s = boatAt(end.x, end.z, end.yaw);
  s.speed = 4;
  const v = planVoyage(s, ports[b]!, circles);
  const ev = { hopped: false, landed: 0, bumped: false };
  const dt = 1 / 30;
  const track: { x: number; z: number }[] = [];
  let bumps = 0;
  for (let t = 0; t < 120; t += dt) {
    const aim = steerVoyage(v, s.x, s.z);
    if (aim.dock) return { seconds: t, bumps, docked: true, track };
    const step = paceSteps(dt, v.warp, pace);
    for (let k = 0; k < step.n; k++) {
      sail(s, aim.x, aim.z, aim.boost, false, step.dt, solids, ev);
      if (ev.bumped) bumps++;
    }
    track.push({ x: s.x, z: s.z });
  }
  return { seconds: Infinity, bumps, docked: false, track };
}

describe('full sail on a Go there voyage (T2772)', () => {
  it('is offered only while a voyage sails, toggles there, and drops when the voyage ends', () => {
    const f = new FullSail();
    f.toggle();
    expect(f.on).toBe(false);
    expect(f.pace).toBe(1);
    f.offer(true);
    expect(f.offered).toBe(true);
    f.toggle();
    expect(f.on).toBe(true);
    expect(f.pace).toBe(FULL_SAIL.factor);
    f.offer(false);
    expect(f.offered).toBe(false);
    expect(f.on).toBe(false);
    expect(f.pace).toBe(1);
    f.offer(true);
    expect(f.on).toBe(false);
  });

  it('runs 2-3x faster and F does not clash with a sea key', () => {
    expect(FULL_SAIL.factor).toBeGreaterThanOrEqual(2);
    expect(FULL_SAIL.factor).toBeLessThanOrEqual(3);
    expect(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyM', 'KeyY', 'KeyJ', 'KeyB', 'KeyN', 'KeyQ', 'Space']).not.toContain(FULL_SAIL.key);
  });

  it.each([[0, 3], [1, 4], [2, 0]])('sails port %i to %i along the same route, no bump, in under half the time', (a, b) => {
    const normal = trip(a, b, 1);
    const full = trip(a, b, FULL_SAIL.factor);
    expect(full.docked).toBe(true);
    expect(full.bumps).toBe(0);
    expect(full.seconds).toBeLessThan(normal.seconds / 2);
    // Every full-sail point lies on the normal track.
    for (const p of full.track) {
      const off = Math.min(...normal.track.map((q) => Math.hypot(q.x - p.x, q.z - p.z)));
      expect(off).toBeLessThan(2);
    }
  });

  it('streams islands ahead so full sail keeps the normal build window', () => {
    const policy = SEA_POLICY['medium']!;
    const lead = streamLead(policy.keep, policy.view, FULL_SAIL.factor);
    // Metres from wanted to seen, over the speed: the same seconds at full sail as at normal pace.
    expect((policy.keep + lead - policy.view) / FULL_SAIL.factor).toBeCloseTo(policy.keep - policy.view);
    const sea = new SeaStreamer([{ x: 0, z: 0, radius: 10 }, { x: 0, z: 350, radius: 20 }], policy);
    sea.update(0, 30, true);
    const far = sea.metric(null, 1, 0, 30);
    expect(far).toBeGreaterThan(policy.keep);
    sea.ahead(0, 30, 0, lead);
    expect(sea.metric(null, 1, 0, 30)).toBeLessThanOrEqual(policy.keep);
    sea.ahead(0, 30, 0, 0);
    expect(sea.metric(null, 1, 0, 30)).toBe(far);
  });
});
