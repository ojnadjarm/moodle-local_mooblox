import { describe, expect, it } from 'vitest';
import type { BufferGeometry, Object3D } from 'three';
import fixture from '../fixtures/get_world_demo.json';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { toWorld } from '../../src/domain/mapper';
import { BvhCollider } from '../../src/player/collider';
import { groundAt } from '../../src/player/ground';
import { designWorld, WATER_Y } from '../../src/world/dressing';
import { IslandBuilder } from '../../src/world/island-builder';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { MaterialKit } from '../../src/world/material-kit';
import { STAND_OFF } from '../../src/world/plot-route';
import { WalkGrid } from '../../src/world/walk-grid';
import { departureRoute, spotRoute } from '../../src/sea/ashore';
import { toPort } from '../../src/sea/harbour';
import { portArt } from '../../src/sea/port-art';
import { harbours, PORT, portPoint, portSites } from '../../src/sea/ports';
import { seaDressing } from '../../src/sea/sea-dressing';
import { SeaLayout } from '../../src/sea/sea-layout';

const CLIMB = 0.45;
const DRY = WATER_Y + 0.3;

/** The sea world as boot builds its collision (as in landing.test.ts). */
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
  return { layout, ports, collider: BvhCollider.fromMeshes(land, solid), grid: new WalkGrid(layout, dressing) };
}

/** Where a walk along `legs` from `from` meets no dry ground or a ledge too high to climb (going down a stair is fine). */
function badSteps(collider: BvhCollider, from: { x: number; z: number }, legs: readonly { x: number; z: number }[]): string[] {
  let at = from;
  let prev = groundAt(collider, at.x, at.z);
  for (const leg of legs) {
    const n = Math.max(1, Math.ceil(Math.hypot(leg.x - at.x, leg.z - at.z) / 0.2));
    for (let k = 1; k <= n; k++) {
      const x = at.x + ((leg.x - at.x) * k) / n;
      const z = at.z + ((leg.z - at.z) * k) / n;
      const g = groundAt(collider, x, z);
      if (g === null || g < DRY) return [`no dry ground at ${x.toFixed(1)}, ${z.toFixed(1)}`];
      if (prev !== null && g - prev > CLIMB) return [`a ${(g - prev).toFixed(2)} m ledge at ${x.toFixed(1)}, ${z.toFixed(1)}`];
      prev = g;
    }
    at = leg;
  }
  return [];
}

describe('a Book pick for another island walks the kid to its port, then boards (T2737)', () => {
  it.each(['demo', '3,0,5', '8x12'])('%s: from every activity, the far side and all over every island the walk ends on the boarding step', (shape) => {
    const { layout, ports, collider, grid } = sea(shape);
    const bad: string[] = [];
    let walks = 0;
    for (const h of ports.filter((p) => p.island >= layout.hubs.length)) {
      const zone = layout.zones[h.island - layout.hubs.length]!;
      const far = { x: zone.x - (h.x - zone.x) * 0.6, z: zone.z - (h.z - zone.z) * 0.6 };
      // Every activity, the far side, and a 10 m lattice over the island (lanes, doorways, corners).
      const lattice: { x: number; z: number }[] = [];
      for (let dx = -zone.radius; dx <= zone.radius; dx += 10) for (let dz = -zone.radius; dz <= zone.radius; dz += 10) if (Math.hypot(dx, dz) < zone.radius) lattice.push({ x: zone.x + dx, z: zone.z + dz });
      const starts = [...zone.plots.flatMap((p) => [{ x: p.x + Math.sin(p.facing) * STAND_OFF, z: p.z + Math.cos(p.facing) * STAND_OFF }, { x: p.x, z: p.z }]), far];
      for (const from of [...starts, ...lattice].filter((s) => grid.reachable(s.x, s.z))) {
        const route = departureRoute(grid, h, from);
        const where = `island ${h.island} from ${from.x.toFixed(1)}, ${from.z.toFixed(1)}`;
        walks++;
        if (!route) bad.push(`${where}: no walk to the port`);
        else if (Math.hypot(route.at(-1)!.x - h.step.x, route.at(-1)!.z - h.step.z) > 0.01) bad.push(`${where}: ends off the step`);
        // Lattice spots can stand by a prop the walk grid does not know (the guided walk sidesteps those): the climb check is for activities and the far side.
        else if (starts.includes(from)) bad.push(...badSteps(collider, from, route).map((b) => `${where}: ${b}`));
      }
    }
    expect(walks).toBeGreaterThan(0);
    expect(bad).toEqual([]);
  }, 300_000);

  it('from the quay or the stair it walks straight down to the step, off the walk grid', () => {
    const { layout, ports, grid } = sea('demo');
    for (const h of ports.filter((p) => p.island >= layout.hubs.length)) {
      for (const u of [PORT.quay - 1, PORT.stage]) {
        const route = departureRoute(grid, h, portPoint(h, u, 0));
        expect(route?.at(-1), `port ${h.island} u ${u}`).toMatchObject({ x: h.step.x, z: h.step.z });
      }
    }
  }, 60_000);
});

describe('a click walks to the spot', () => {
  it('between the lawn, both quay wings, the stage and a finger pier of every island, down and up by the stair only', () => {
    const { layout, ports, grid } = sea('demo');
    const circles = [...layout.hubs, ...layout.zones];
    const bad: string[] = [];
    for (const h of ports) {
      const c = circles[h.island]!;
      const lawn = Array.from({ length: 12 }, (_, k) => ({ x: c.x + Math.sin(k) * c.radius * 0.6, z: c.z + Math.cos(k) * c.radius * 0.6 })).filter((p) => grid.reachable(p.x, p.z));
      const spots = [...lawn.slice(0, 3), portPoint(h, 2, 4), portPoint(h, 2, -2.8), h.step, portPoint(h, PORT.tip - 2, PORT.finger)];
      for (const from of spots) {
        for (const to of spots) {
          if (from === to) continue;
          const legs = spotRoute(grid, h, from, to);
          const where = `island ${h.island} ${spots.indexOf(from)} > ${spots.indexOf(to)}`;
          const end = legs?.at(-1);
          if (!end || Math.hypot(end.x - to.x, end.z - to.z) > 1) {
            bad.push(`${where}: no walk there`);
            continue;
          }
          let at: { x: number; z: number } = from;
          for (const leg of legs!) {
            for (let k = 0; k <= 1; k += 0.02) {
              const l = toPort(h, at.x + (leg.x - at.x) * k, at.z + (leg.z - at.z) * k);
              const wet = (l.u > PORT.quay && l.u < PORT.stage && Math.abs(l.v) > 1.3) || (l.u > PORT.stageEnd && Math.abs(Math.abs(l.v) - PORT.finger) > 0.6);
              if (wet) bad.push(`${where}: in the water at u ${l.u.toFixed(1)}, v ${l.v.toFixed(1)}`);
            }
            at = leg;
          }
        }
      }
    }
    expect([...new Set(bad)]).toEqual([]);
  }, 60_000);
});
