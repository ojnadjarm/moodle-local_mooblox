import { describe, expect, it } from 'vitest';
import { Vector3, type BufferGeometry, type Object3D } from 'three';
import demo from '../fixtures/get_world_demo.json';
import e2e90 from '../fixtures/get_world_e2e90.json';
import type { WorldDto } from '../../src/domain/dto';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { toWorld } from '../../src/domain/mapper';
import { BvhCollider } from '../../src/player/collider';
import { buried, groundAt } from '../../src/player/ground';
import { quayLead } from '../../src/sea/ashore';
import { BOARD_REACH, boardDistance } from '../../src/sea/dock-reach';
import { portArt } from '../../src/sea/port-art';
import { harbours, keeperPoint, PORT, portPoint, portSites, type Harbour } from '../../src/sea/ports';
import { seaDressing } from '../../src/sea/sea-dressing';
import { SeaLayout } from '../../src/sea/sea-layout';
import { KEEPER_REACH } from '../../src/travel/teleporter';
import { DECK_Y, designWorld, WATER_Y } from '../../src/world/dressing';
import { IslandBuilder } from '../../src/world/island-builder';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { MaterialKit } from '../../src/world/material-kit';
import { WalkGrid } from '../../src/world/walk-grid';

/** Least metres from the keeper to the moored hull or landing step. */
const BOAT_CLEAR = 6;
/** The sail camera as the boat comes up to the mouth: where the boat is (metres out), metres behind and above it, look height, vertical field of view (deg); the two test rigs' aspects. */
const CAM = { boat: 60, back: 12, up: 5, look: 1, fov: 55 } as const;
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

/** Whether the walk from `from` along `legs` keeps clear of every solid at waist height. */
function clearWalk(collider: BvhCollider, from: { x: number; z: number }, legs: readonly { x: number; z: number }[]): boolean {
  let at = from;
  for (const to of legs) {
    const o = new Vector3(at.x, groundAt(collider, at.x, at.z)! + 1, at.z);
    const d = new Vector3(to.x, groundAt(collider, to.x, to.z)! + 1, to.z).sub(o);
    const len = d.length();
    if (len > 0.01 && collider.cast(o, d.normalize(), len)) return false;
    at = to;
  }
  return true;
}

/** Why the keeper is not plainly in the view of a kid sailing in at `aspect`, or null. */
function offView(collider: BvhCollider, h: Harbour, aspect: number): string | null {
  const k = keeperPoint(h);
  const [from, boat] = [portPoint(h, CAM.boat + CAM.back, 0), portPoint(h, CAM.boat, 0)];
  const eye = new Vector3(from.x, WATER_Y + CAM.up, from.z);
  const fwd = new Vector3(boat.x, WATER_Y + CAM.look, boat.z).sub(eye).normalize();
  const right = new Vector3().crossVectors(fwd, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(right, fwd);
  const half = Math.tan((CAM.fov / 2) * (Math.PI / 180));
  for (const y of [k.y + 1.4, k.y + 2.4]) {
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

describe('the rainbow keeper stands on his step on the rainbow\'s landing', () => {
  it.each(['e2e90', 'demo', '3,0,5', '8x12'])('%s: on every island, clear of the boat, seen sailing in, reached from the island and the boat', (shape) => {
    const { circles, ports, collider, grid } = sea(shape);
    expect(ports.length).toBe(circles.length);
    const bad: string[] = [];
    for (const h of ports) {
      const k = keeperPoint(h);
      const why = (s: string) => bad.push(`island ${h.island}: ${s}`);
      const g = groundAt(collider, k.x, k.z);
      if (g === null || Math.abs(g - k.y) > 0.05) why(`feet at ${k.y} but ground at ${g}`);
      if (buried(collider, k.x, k.y + 0.9, k.z)) why('buried');
      if (boardDistance(h, k.x, k.z) < BOAT_CLEAR) why(`${boardDistance(h, k.x, k.z).toFixed(1)} m from the boat`);
      for (const [rig, aspect] of Object.entries(ASPECTS)) {
        const off = offView(collider, h, aspect);
        if (off) why(`${rig}: ${off}`);
      }
      for (const [name, spot] of [['talk spot', k.talk], ['sun', k.land]] as const) {
        const talk = Math.hypot(spot.x - k.x, spot.z - k.z);
        if (talk > KEEPER_REACH.talk - 0.3) why(`${talk.toFixed(1)} m from the ${name}, past talk reach`);
        if (boardDistance(h, spot.x, spot.z) <= BOARD_REACH.near) why(`the boat is offered at the ${name}`);
        const lead = quayLead(h, spot);
        if (!lead.length || !grid.reachable(lead.at(-1)!.x, lead.at(-1)!.z)) why(`no walk from the ${name} onto the island`);
        else if (!clearWalk(collider, spot, lead)) why(`the walk from the ${name} runs into something`);
      }
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('a hop lands the kid on the sun in the landing, facing inland', () => {
    const { ports, collider } = sea('e2e90');
    for (const h of ports) {
      const { land } = keeperPoint(h);
      expect(groundAt(collider, land.x, land.z)).toBeCloseTo(PORT.stageY + 0.2, 1);
      // The rim's middle lies ahead.
      expect(Math.cos(land.yaw - Math.atan2(h.x - land.x, h.z - land.z))).toBeCloseTo(1);
    }
  }, 60_000);

  it('a further plaza keeps the small port and his stand on its quay', () => {
    const small = ports16().filter((h) => h.kind === 'small');
    expect(small.length).toBeGreaterThan(0);
    for (const h of small) {
      const k = keeperPoint(h);
      expect(h.reach).toBe(PORT.mouth);
      expect(k.y).toBeCloseTo(DECK_Y + 0.1);
      expect(Math.hypot(k.land.x - k.x, k.land.z - k.z)).toBeLessThan(2);
    }
  });
});

/** The ports of a course of 16 long sections, which has further plazas. */
const ports16 = (): Harbour[] => harbours(new SeaLayout(new IslandLayout(CAMPUS.size)).layout(shapeWorld(476, Array<number>(16).fill(30))));
