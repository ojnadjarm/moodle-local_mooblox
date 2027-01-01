import { describe, expect, it } from 'vitest';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { GuidedWalk } from '../../src/player/guided-walk';
import { NO_INPUT } from '../../src/player/input';
import { designWorld } from '../../src/world/dressing';
import { IslandLayout, segmentDistance } from '../../src/world/island-layout';
import { BRIDGE, landPlan, streamOf, WALK_HALF, zoneFrame } from '../../src/world/land-plan';
import { CAMPUS } from '../../src/world/look';
import { plotRoute } from '../../src/world/plot-route';
import { WalkGrid } from '../../src/world/walk-grid';
import { walkPath, type GroundPoint } from '../../src/world/walk-tour';
import { spotRoute, type Leg } from '../../src/sea/ashore';
import { portArt } from '../../src/sea/port-art';
import { harbours, portSites } from '../../src/sea/ports';
import { seaDressing } from '../../src/sea/sea-dressing';
import { SeaLayout } from '../../src/sea/sea-layout';

/** Half the deck's room between its parapets for the middle of a child. */
const ROOM = 0.87;

function islands(shape: string) {
  const world = shapeWorld(399, parseShape(shape));
  const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
  const sites = portSites(layout);
  const ports = harbours(layout, sites);
  const designed = designWorld(layout, world.courseId, CAMPUS.palette, undefined, sites);
  const grid = new WalkGrid(layout, seaDressing(designed, ports.map((h) => portArt(h, CAMPUS.palette)), [...layout.hubs, ...layout.zones], ports));
  return layout.zones.map((zone, i) => {
    const f = zoneFrame(zone);
    const stream = streamOf(landPlan(zone.plots.length, zone.radius), zone.plots.length, zone.radius, designed.landmarks.some((l) => l.theme === 'harbour' && Math.hypot(l.x - zone.x, l.z - zone.z) < zone.radius));
    const o = f.at(0, 0);
    const [eu, ev] = [f.at(1, 0).sub(o), f.at(0, 1).sub(o)];
    /** A ground point as [metres from the bridge's middle towards the port, metres to the side]. */
    const local = (p: GroundPoint): [number, number] => [(p.x - o.x) * eu.x + (p.z - o.z) * eu.z - stream.bridge, (p.x - o.x) * ev.x + (p.z - o.z) * ev.z];
    const at = (u: number, v: number): GroundPoint => ({ x: f.at(stream.bridge + u, v).x, z: f.at(stream.bridge + u, v).z });
    /** Whether a point is in the stream, more than a toe over its edge; a brick walk covers it. */
    const inWater = (p: GroundPoint): boolean => {
      const [u, v] = local(p);
      if (designed.paths.some((s) => segmentDistance(p.x, p.z, s) < WALK_HALF)) return false;
      if (Math.abs(u) < BRIDGE.half && Math.abs(v) < BRIDGE.wide) return false;
      return stream.line.some(([a, b, w], k) => {
        const [c, d] = stream.line[k + 1] ?? [a, b];
        const t = Math.min(1, Math.max(0, ((u + stream.bridge - a) * (c - a) + (v - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1)));
        return Math.hypot(u + stream.bridge - a - (c - a) * t, v - b - (d - b) * t) < w - 0.3;
      });
    };
    return { zone, port: ports[layout.hubs.length + i]!, grid, stream, at, local, inWater };
  });
}

/** Where a child guided along `legs` steps, every 5 cm. */
function steps(from: GroundPoint, legs: readonly Leg[]): GroundPoint[] {
  const p = { ...from };
  const out: GroundPoint[] = [];
  let t = 0;
  const walk = new GuidedWalk({ read: () => NO_INPUT }, () => p, { yaw: 0, behind: false }, () => (t += 8));
  walk.start(legs);
  while (walk.active && out.length < 20_000) {
    const i = walk.read();
    p.x += i.x * 0.05;
    p.z -= i.z * 0.05;
    out.push({ ...p });
  }
  return out;
}

describe.each(['1x3', '3,0,5', '4x8', '4x12', '2x20', '2x30'])('%s: a walk across an island stream', (shape) => {
  const all = islands(shape);

  it('goes over the bridge both ways, dry and clear of its parapets', () => {
    const bad: string[] = [];
    for (const { zone, port, grid, at, local, inWater } of all) {
      for (const [a, b] of [[at(4, 0), at(-4.5, 0)], [at(4, 4), at(-4.5, 5)], [at(4.5, -4), at(-4.5, 0)], [at(6, 1), at(-6, -1)]] as const) {
        for (const [from, to] of [[a, b], [b, a]] as const) {
          const where = `r ${zone.radius.toFixed(0)} ${local(from).map((n) => n.toFixed(1))} > ${local(to).map((n) => n.toFixed(1))}`;
          if (inWater(from) || inWater(to) || !grid.reachable(from.x, from.z) || !grid.reachable(to.x, to.z)) continue;
          const walked = steps(from, spotRoute(grid, port, from, to)!);
          if (walked.some(inWater)) bad.push(`${where}: wades`);
          const deck = walked.map(local).filter(([u, v]) => Math.abs(u) < BRIDGE.half && Math.abs(v) < BRIDGE.wide);
          if (!deck.length) bad.push(`${where}: not over the bridge`);
          if (deck.some(([, v]) => Math.abs(v) > ROOM)) bad.push(`${where}: into a parapet`);
        }
      }
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('from the port to every activity stays dry', () => {
    const bad: string[] = [];
    for (const { zone, grid, at, inWater } of all) {
      const from = at(zone.radius * 0.53 - 3, 0);
      for (const plot of zone.plots) if (steps(from, plotRoute(grid, from, plot)!).some(inWater)) bad.push(`cm ${plot.activityId}`);
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('from anywhere on the bridge to every activity never turns back to the port', () => {
    const bad: string[] = [];
    for (const { zone, grid, at, local } of all) {
      for (const u of [BRIDGE.half, 1.5, 0, -1.5, -BRIDGE.half]) {
        for (const plot of zone.plots) {
          const from = at(u, 0);
          const back = Math.max(...steps(from, plotRoute(grid, from, plot)!).map((p) => local(p)[0])) - u;
          if (back > 0.5) bad.push(`r ${zone.radius.toFixed(0)} cm ${plot.activityId} from ${u}: ${back.toFixed(1)} m back`);
        }
      }
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('still wades to a click on the water, and across where the bridge is far', () => {
    for (const { zone, grid, port, stream, at, local, inWater } of all) {
      const [u, v] = stream.line.at(-3)!;
      const water = at(u - stream.bridge, v);
      expect(inWater(water)).toBe(true);
      if (grid.reachable(water.x, water.z)) expect(spotRoute(grid, port, at(4, 0), water)!.at(-1)).toMatchObject(water);
      const [a, b] = [at(u - stream.bridge + 2.5, v), at(u - stream.bridge - 2.5, v)];
      if (!grid.reachable(a.x, a.z) || !grid.reachable(b.x, b.z)) continue;
      const legs = [a, ...walkPath(grid, a, [b])];
      const metres = legs.reduce((n, p, k) => (k ? n + Math.hypot(p.x - legs[k - 1]!.x, p.z - legs[k - 1]!.z) : 0), 0);
      expect(metres, `r ${zone.radius} to ${local(b)}`).toBeLessThan(25);
    }
  }, 60_000);
});
