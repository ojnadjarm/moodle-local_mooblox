import { describe, expect, it } from 'vitest';
import { Vector3, type BufferGeometry, type Object3D } from 'three';
import demo from '../fixtures/get_world_demo.json';
import e2e90 from '../fixtures/get_world_e2e90.json';
import type { WorldDto } from '../../src/domain/dto';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { toWorld } from '../../src/domain/mapper';
import { BvhCollider } from '../../src/player/collider';
import { buried, groundAt } from '../../src/player/ground';
import { ashoreLead } from '../../src/sea/ashore';
import { BOARD_REACH, boardDistance } from '../../src/sea/dock-reach';
import { portArt } from '../../src/sea/port-art';
import { harbours, keeperPoint, PORT, portSites, type Harbour } from '../../src/sea/ports';
import { seaDressing } from '../../src/sea/sea-dressing';
import { SeaLayout } from '../../src/sea/sea-layout';
import { KEEPER_REACH } from '../../src/travel/teleporter';
import { designWorld, WATER_Y } from '../../src/world/dressing';
import { IslandBuilder } from '../../src/world/island-builder';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { MaterialKit } from '../../src/world/material-kit';
import { WalkGrid } from '../../src/world/walk-grid';

/** Least metres from the keeper to the moored hull or landing step, to the quay's sea edge, and inside the island's rim. */
const CLEAR = { boat: 6, quay: 3, rim: 1 } as const;
/** The follow camera on arrival: metres behind and above the kid, look height, vertical field of view (deg); the two test rigs' aspects. */
const CAM = { back: 10, up: 3.8, look: 2.1, fov: 55 } as const;
const ASPECTS = { '1366': 1366 / 768, '400x800': 400 / 800 } as const;

/** The sea world as boot builds it: ports, island collision and the walk grid. */
function sea(shape: string) {
  const world = shape === 'demo' ? toWorld(demo) : shape === 'e2e90' ? toWorld(e2e90 as unknown as WorldDto) : shapeWorld(399, parseShape(shape));
  const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
  const sites = portSites(layout);
  const ports = harbours(layout, sites);
  const designed = designWorld(layout, world.courseId, CAMPUS.palette, undefined, sites);
  const dressing = seaDressing(designed, ports.map((h) => portArt(h, CAMPUS.palette)), [...layout.hubs, ...layout.zones], ports);
  const group = new IslandBuilder(new MaterialKit('standard'), CAMPUS).build(world, layout);
  group.updateMatrixWorld(true);
  const land: Object3D[] = group.children.filter((o) => o.name === 'land' || o.name === 'tops');
  const solid: BufferGeometry[] = dressing.districts.flatMap((d) => d.terrain.filter((t) => t.solid).map((t) => t.geometry));
  return { circles: [...layout.hubs, ...layout.zones], ports, collider: BvhCollider.fromMeshes(land, solid), grid: new WalkGrid(layout, dressing) };
}

/** Why the keeper is not plainly in the arrival camera's view at `aspect`, or null. */
function offView(collider: BvhCollider, h: Harbour, aspect: number): string | null {
  const k = keeperPoint(h);
  const eye = new Vector3(h.step.x + Math.sin(h.yaw) * CAM.back, PORT.stageY + CAM.up, h.step.z + Math.cos(h.yaw) * CAM.back);
  const fwd = new Vector3(h.step.x, PORT.stageY + CAM.look, h.step.z).sub(eye).normalize();
  const right = new Vector3().crossVectors(fwd, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(right, fwd);
  const half = Math.tan((CAM.fov / 2) * (Math.PI / 180));
  for (const y of [k.y + 0.3, k.y + 1.4, k.y + 2.4]) {
    const to = new Vector3(k.x, y, k.z).sub(eye);
    const ahead = to.dot(fwd);
    if (ahead <= 0) return `behind the camera at y ${y}`;
    if (Math.abs(to.dot(right) / ahead) > half * aspect * 0.8) return `outside the view's width at y ${y}`;
    if (Math.abs(to.dot(up) / ahead) > half * 0.8) return `outside the view's height at y ${y}`;
    const hit = collider.cast(eye, to.clone().normalize(), to.length());
    if (hit && hit.distance < to.length() - 0.3) return `hidden ${(to.length() - hit.distance).toFixed(1)} m short at y ${y}`;
  }
  return null;
}

describe('the rainbow keeper stands onshore, plainly seen and talkable on arrival (T2732)', () => {
  it.each(['e2e90', 'demo', '3,0,5', '8x12'])('%s: every island\'s keeper is on walkable ground, clear of the boat and the quay edge, seen on arrival, talkable from the landing', (shape) => {
    const { circles, ports, collider, grid } = sea(shape);
    expect(ports.length).toBe(circles.length);
    const bad: string[] = [];
    for (const h of ports) {
      const k = keeperPoint(h);
      const why = (s: string) => bad.push(`island ${h.island}: ${s}`);
      const g = groundAt(collider, k.x, k.z);
      if (g === null || g < WATER_Y + 0.3 || Math.abs(g - k.y) > 0.15) why(`feet at ${k.y} but ground at ${g}`);
      if (!grid.reachable(k.x, k.z)) why('off the walk grid');
      if (buried(collider, k.x, k.y + 0.9, k.z)) why('buried');
      if (boardDistance(h, k.x, k.z) < CLEAR.boat) why(`${boardDistance(h, k.x, k.z).toFixed(1)} m from the boat`);
      const c = circles[h.island]!;
      const inside = c.radius - Math.hypot(k.x - c.x, k.z - c.z);
      if (inside < CLEAR.rim) why(`${inside.toFixed(1)} m inside the rim`);
      const quayEdge = (k.x - h.x) * Math.sin(h.yaw) + (k.z - h.z) * Math.cos(h.yaw);
      if (PORT.quay - quayEdge < CLEAR.quay) why(`${(PORT.quay - quayEdge).toFixed(1)} m from the quay edge`);
      for (const [rig, aspect] of Object.entries(ASPECTS)) {
        const off = offView(collider, h, aspect);
        if (off) why(`${rig}: ${off}`);
      }
      const landing = ashoreLead(h).at(-1)!;
      const talk = Math.hypot(landing.x - k.x, landing.z - k.z);
      if (talk > KEEPER_REACH.talk - 0.3) why(`${talk.toFixed(1)} m from the landing, past talk reach`);
      if (talk >= boardDistance(h, landing.x, landing.z)) why('the boat prompt wins at the landing');
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('a hop lands the kid beside the keeper on the island, facing inland, out of the boat\'s reach', () => {
    const { ports, collider, grid } = sea('e2e90');
    for (const h of ports) {
      const k = keeperPoint(h);
      const d = Math.hypot(k.land.x - k.x, k.land.z - k.z);
      expect(d).toBeGreaterThan(0.8);
      expect(d).toBeLessThan(2);
      expect(grid.reachable(k.land.x, k.land.z)).toBe(true);
      expect(groundAt(collider, k.land.x, k.land.z)).toBeGreaterThan(WATER_Y + 0.3);
      expect(boardDistance(h, k.land.x, k.land.z)).toBeGreaterThan(BOARD_REACH.near);
      expect(Math.cos(k.land.yaw - h.yaw)).toBeCloseTo(-1);
    }
  }, 60_000);
});
