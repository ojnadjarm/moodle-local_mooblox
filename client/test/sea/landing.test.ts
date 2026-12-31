import { describe, expect, it } from 'vitest';
import type { BufferGeometry, Object3D } from 'three';
import fixture from '../fixtures/get_world_demo.json';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { toWorld } from '../../src/domain/mapper';
import { BvhCollider } from '../../src/player/collider';
import { buried, groundAt } from '../../src/player/ground';
import { designWorld, WATER_Y } from '../../src/world/dressing';
import { IslandBuilder } from '../../src/world/island-builder';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { MaterialKit } from '../../src/world/material-kit';
import { plotRoute, STAND_OFF } from '../../src/world/plot-route';
import { WalkGrid } from '../../src/world/walk-grid';
import { ashoreLead, onLand } from '../../src/sea/ashore';
import { portArt } from '../../src/sea/port-art';
import { harbours, PORT, portPoint, portSites, type Harbour } from '../../src/sea/ports';
import { seaDressing } from '../../src/sea/sea-dressing';
import { SeaLayout } from '../../src/sea/sea-layout';

/** Highest rise (m) the kid climbs between two samples 0.2 m apart (a stair riser is 0.3), and dry ground's lowest top. */
const CLIMB = 0.45;
const DRY = WATER_Y + 0.3;

/** The sea world as boot builds its collision: island land and tops, every port's and district's solid terrain. */
function sea(shape: string) {
  const world = shape === 'demo' ? toWorld(fixture) : shapeWorld(399, parseShape(shape));
  const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
  const sites = portSites(layout);
  const ports = harbours(layout, sites);
  const designed = designWorld(layout, world.courseId, CAMPUS.palette, undefined, sites);
  const dressing = seaDressing(designed, ports.map((h) => portArt(h, CAMPUS.palette)), [...layout.hubs, ...layout.zones], ports);
  const group = new IslandBuilder(new MaterialKit('standard'), CAMPUS).build(world, layout);
  group.updateMatrixWorld(true);
  const land: Object3D[] = group.children.filter((o) => o.name === 'land' || o.name === 'tops');
  const solid: BufferGeometry[] = dressing.districts.flatMap((d) => d.terrain.filter((t) => t.solid).map((t) => t.geometry));
  const collider = BvhCollider.fromMeshes(land, solid);
  return { layout, circles: [...layout.hubs, ...layout.zones], ports, collider, grid: new WalkGrid(layout, dressing) };
}

/** Where a walk along `legs` from `from` meets no dry ground or a ledge too high to climb. */
function badSteps(collider: BvhCollider, from: { x: number; z: number }, legs: readonly { x: number; z: number }[]): string[] {
  const bad: string[] = [];
  let at = from;
  let prev = groundAt(collider, at.x, at.z);
  for (const leg of legs) {
    const n = Math.max(1, Math.ceil(Math.hypot(leg.x - at.x, leg.z - at.z) / 0.2));
    for (let k = 1; k <= n; k++) {
      const x = at.x + ((leg.x - at.x) * k) / n;
      const z = at.z + ((leg.z - at.z) * k) / n;
      const g = groundAt(collider, x, z);
      if (g === null || g < DRY) bad.push(`no dry ground at ${x.toFixed(1)}, ${z.toFixed(1)} (${g?.toFixed(2)})`);
      else if (prev !== null && g - prev > CLIMB) bad.push(`a ${(g - prev).toFixed(2)} m ledge at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      if (bad.length) return bad;
      prev = g;
    }
    at = leg;
  }
  return bad;
}

const islandPorts = (ports: readonly Harbour[], hubs: number) => ports.filter((h) => h.island >= hubs);

describe('auto-travel lands the kid on walkable ground (T2724, FLAWS4 #17)', () => {
  it.each(['demo', '3,0,5', '8x12'])('%s: every port walks from its landing stage up onto its island', (shape) => {
    const { ports, collider } = sea(shape);
    const bad = ports.flatMap((h) => badSteps(collider, h.step, ashoreLead(h)).map((b) => `island ${h.island}: ${b}`));
    expect(bad).toEqual([]);
  }, 60_000);

  it.each(['demo', '3,0,5', '8x12'])('%s: after docking, the walk to every activity on every island stays on climbable dry ground', (shape) => {
    const { layout, ports, collider, grid } = sea(shape);
    const bad: string[] = [];
    for (const h of islandPorts(ports, layout.hubs.length)) {
      for (const plot of layout.zones[h.island - layout.hubs.length]!.plots) {
        const route = plotRoute(grid, h.step, plot, ashoreLead(h));
        if (!route) bad.push(`island ${h.island} activity ${plot.activityId}: no walk from the landing stage`);
        else bad.push(...badSteps(collider, h.step, route).map((b) => `island ${h.island} activity ${plot.activityId}: ${b}`));
      }
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it.each(['demo', '8x12'])('%s: every activity\'s stand spot (Skip, teleport fallback) has dry ground under it', (shape) => {
    const { layout, collider } = sea(shape);
    const bad = layout.zones
      .flatMap((z) => z.plots)
      .filter((p) => (groundAt(collider, p.x + Math.sin(p.facing) * STAND_OFF, p.z + Math.cos(p.facing) * STAND_OFF) ?? -Infinity) < DRY)
      .map((p) => p.activityId);
    expect(bad).toEqual([]);
  }, 60_000);

  it('the trap check finds the old landing inside the island and none on the ground or the landing stage', () => {
    const { layout, ports, collider } = sea('demo');
    for (const p of layout.zones.flatMap((z) => z.plots)) {
      const x = p.x + Math.sin(p.facing) * STAND_OFF;
      const z = p.z + Math.cos(p.facing) * STAND_OFF;
      expect(buried(collider, x, PORT.stageY - 0.2 + 0.9, z), `activity ${p.activityId} at the stage height`).toBe(true);
      expect(buried(collider, x, groundAt(collider, x, z)! + 0.9, z), `activity ${p.activityId} on its ground`).toBe(false);
    }
    for (const h of ports) expect(buried(collider, h.step.x, groundAt(collider, h.step.x, h.step.z)! + 0.9, h.step.z), `port ${h.island} stage`).toBe(false);
  }, 60_000);

  it('counts islands, beaches and port walks as land, open water as lost', () => {
    const { circles, ports } = sea('demo');
    for (const h of ports) {
      for (const [u, v] of [[PORT.stage, 0], [PORT.tip - 0.5, PORT.finger], [PORT.quay - 1, 0], [-5, 0]] as const) expect(onLand(circles, ports, portPoint(h, u, v).x, portPoint(h, u, v).z), `port ${h.island} u ${u} v ${v}`).toBe(true);
      const far = portPoint(h, PORT.mouth + 10, 0);
      expect(onLand(circles, ports, far.x, far.z), `port ${h.island} past its mouth`).toBe(false);
    }
  }, 60_000);
});

