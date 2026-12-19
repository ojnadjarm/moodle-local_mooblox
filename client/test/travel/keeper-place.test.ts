import { describe, expect, it } from 'vitest';
import { Vector3, type BufferGeometry, type Object3D } from 'three';
import demo from '../fixtures/get_world_demo.json';
import e2e90 from '../fixtures/get_world_e2e90.json';
import type { WorldDto } from '../../src/domain/dto';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { toWorld } from '../../src/domain/mapper';
import { BvhCollider } from '../../src/player/collider';
import { buried, groundAt } from '../../src/player/ground';
import { ashoreLead, quayLead } from '../../src/sea/ashore';
import { BOARD_REACH, boardDistance } from '../../src/sea/dock-reach';
import { portArt } from '../../src/sea/port-art';
import { harbours, keeperPoint, PORT, portSites, type Harbour } from '../../src/sea/ports';
import { seaDressing } from '../../src/sea/sea-dressing';
import { SeaLayout } from '../../src/sea/sea-layout';
import { KEEPER_REACH } from '../../src/travel/teleporter';
import { DECK_Y, designWorld, WATER_Y } from '../../src/world/dressing';
import { IslandBuilder } from '../../src/world/island-builder';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { MaterialKit } from '../../src/world/material-kit';
import { WalkGrid } from '../../src/world/walk-grid';

/** Least metres from the keeper to the moored hull or landing step, to the quay's sea edge, and from the island's entry walk (the slip axis; the arch posts stand at 1.9). */
const CLEAR = { boat: 6, quay: 3, entry: 2.5 } as const;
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

/** Whether the walk from `from` along `legs` keeps clear of every solid at knee height. */
function clearWalk(collider: BvhCollider, from: { x: number; z: number }, legs: readonly { x: number; z: number }[]): boolean {
  let at = from;
  for (const to of legs) {
    const o = new Vector3(at.x, DECK_Y + 0.5, at.z);
    const d = new Vector3(to.x - at.x, 0, to.z - at.z);
    const len = d.length();
    if (len > 0.01 && collider.cast(o, d.normalize(), len)) return false;
    at = to;
  }
  return true;
}

/** Why the keeper is not plainly in the arrival camera's view at `aspect`, or null. */
function offView(collider: BvhCollider, h: Harbour, aspect: number): string | null {
  const k = keeperPoint(h);
  const eye = new Vector3(h.step.x + Math.sin(h.yaw) * CAM.back, PORT.stageY + CAM.up, h.step.z + Math.cos(h.yaw) * CAM.back);
  const fwd = new Vector3(h.step.x, PORT.stageY + CAM.look, h.step.z).sub(eye).normalize();
  const right = new Vector3().crossVectors(fwd, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(right, fwd);
  const half = Math.tan((CAM.fov / 2) * (Math.PI / 180));
  // Behind his counter he shows from the waist up.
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

describe('the rainbow keeper stands at his hop stand on the quay, plainly seen on arrival, out of the entry (T2732, T2807)', () => {
  it.each(['e2e90', 'demo', '3,0,5', '8x12'])('%s: every island\'s keeper stands on his stand, clear of the boat, the quay edge and the entry walk, seen on arrival, talkable from the counter', (shape) => {
    const { circles, ports, collider, grid } = sea(shape);
    expect(ports.length).toBe(circles.length);
    const bad: string[] = [];
    for (const h of ports) {
      const k = keeperPoint(h);
      const why = (s: string) => bad.push(`island ${h.island}: ${s}`);
      const g = groundAt(collider, k.x, k.z);
      if (g === null || g < WATER_Y + 0.3 || Math.abs(g - k.y) > 0.15) why(`feet at ${k.y} but ground at ${g}`);
      if (buried(collider, k.x, k.y + 0.9, k.z)) why('buried');
      if (boardDistance(h, k.x, k.z) < CLEAR.boat) why(`${boardDistance(h, k.x, k.z).toFixed(1)} m from the boat`);
      const aside = Math.abs((k.x - h.x) * Math.cos(h.yaw) - (k.z - h.z) * Math.sin(h.yaw));
      if (aside < CLEAR.entry) why(`${aside.toFixed(1)} m from the entry walk`);
      const quayEdge = (k.x - h.x) * Math.sin(h.yaw) + (k.z - h.z) * Math.cos(h.yaw);
      if (PORT.quay - quayEdge < CLEAR.quay) why(`${(PORT.quay - quayEdge).toFixed(1)} m from the quay edge`);
      for (const [rig, aspect] of Object.entries(ASPECTS)) {
        const off = offView(collider, h, aspect);
        if (off) why(`${rig}: ${off}`);
      }
      const counter = k.land;
      const g0 = groundAt(collider, counter.x, counter.z);
      if (g0 === null || Math.abs(g0 - DECK_Y) > 0.15) why(`the counter's front is not on the quay (ground ${g0})`);
      const lead = quayLead(h, counter);
      if (!lead.length || !grid.reachable(lead.at(-1)!.x, lead.at(-1)!.z)) why('no walk from the counter onto the island');
      else if (!clearWalk(collider, counter, lead.slice(0, 1))) why('the walk from the counter runs into the stand');
      const talk = Math.hypot(counter.x - k.x, counter.z - k.z);
      if (talk > KEEPER_REACH.talk - 0.3) why(`${talk.toFixed(1)} m from the counter, past talk reach`);
      if (talk >= boardDistance(h, counter.x, counter.z)) why('the boat prompt wins at the counter');
      const landing = ashoreLead(h).at(-1)!;
      if (Math.hypot(landing.x - k.x, landing.z - k.z) <= KEEPER_REACH.talk) why('talkable from the island entry');
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('a hop lands the kid at the keeper\'s counter, facing inland (him), out of the boat\'s reach', () => {
    const { ports, collider } = sea('e2e90');
    for (const h of ports) {
      const k = keeperPoint(h);
      const d = Math.hypot(k.land.x - k.x, k.land.z - k.z);
      expect(d).toBeGreaterThan(0.8);
      expect(d).toBeLessThan(2);
      expect(quayLead(h, k.land).length).toBe(2);
      expect(groundAt(collider, k.land.x, k.land.z)).toBeGreaterThan(WATER_Y + 0.3);
      expect(boardDistance(h, k.land.x, k.land.z)).toBeGreaterThan(BOARD_REACH.near);
      expect(Math.cos(k.land.yaw - h.yaw)).toBeCloseTo(-1);
    }
  }, 60_000);
});
