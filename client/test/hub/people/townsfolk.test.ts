import { MeshBasicMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { POSE } from '../../../src/hub/people/figure';
import { walkPose } from '../../../src/hub/people/acting';
import { TRADES } from '../../../src/hub/people/folk';
import { Townsfolk } from '../../../src/hub/people/townsfolk';
import { hubIsland } from '../../../src/hub/hub-island';
import { HUB_ISLAND_R, HUB_WORLD } from '../../../src/hub/hub-layout';
import { SeaLayout } from '../../../src/sea/sea-layout';
import { IslandLayout } from '../../../src/world/island-layout';
import { CAMPUS } from '../../../src/world/look';
import { harbours, portSites } from '../../../src/sea/ports';

const layout = new SeaLayout(new IslandLayout({ ...CAMPUS.size, hubRadius: HUB_ISLAND_R })).layout(HUB_WORLD);
const port = harbours(layout, portSites(layout))[0]!;

describe('the figures of the Lobby\'s people', () => {
  it('stands in place of the strolling kids', () => {
    expect(hubIsland().design(layout, port, CAMPUS.palette).people).toBe(port);
  });

  it('is at work on the ground and in nobody\'s way but for a body\'s width', () => {
    const all = new Townsfolk(port, { floor: () => null, things: [], puff: () => undefined, seen: () => true }, new MeshBasicMaterial(), true);
    const none = { near: false, x: 0, z: 0 };
    for (let i = 0; i < 90; i++) all.step(1 / 30, { x: port.x, z: port.z }, none);
    for (const p of all.people) {
      for (const b of p.rig.mesh.skeleton.bones) expect(b.matrixWorld.elements.every(Number.isFinite), p.trade).toBe(true);
      const at = new Vector3(p.x + 0.2, p.y + 0.5, p.z);
      const push = all.resolve(at, at.clone().setY(p.y + 2), 0.5).clone();
      expect(push.y).toBe(0);
      expect(Math.hypot(at.x + push.x - p.x, at.z + push.z - p.z), p.trade).toBeCloseTo(0.95);
      expect(all.resolve(at.setX(p.x + 1.1), at.clone().setY(p.y + 2), 0.5).length(), p.trade).toBe(0);
    }
  });

  it('keeps the foot that carries still on the ground while walking', () => {
    const o = new Float32Array(POSE);
    for (const t of TRADES) {
      let [still, before] = [0, NaN];
      for (let m = 0; m < 0.5; m += 0.02) {
        walkPose(o, t, 'polish', m, 1, 0);
        const z = o[15]! + m;
        if (!Number.isNaN(before)) still = Math.max(still, Math.abs(z - before));
        before = z;
      }
      expect(still, t).toBeLessThan(0.002);
    }
  });
});
