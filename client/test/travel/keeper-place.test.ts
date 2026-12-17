import { describe, expect, it } from 'vitest';
import { BOARD_REACH, boardDistance } from '../../src/sea/dock-reach';
import { harbours, keeperPoint, portSites } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { toWorld } from '../../src/domain/mapper';
import fixture from '../fixtures/get_world_e2e90.json';
import type { WorldDto } from '../../src/domain/dto';

const world = toWorld(fixture as unknown as WorldDto);
const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
const ports = harbours(layout, portSites(layout));

describe('keeper placement', () => {
  it('stands one keeper on every island, within 5 m of its moored boat', () => {
    expect(ports.length).toBe(layout.hubs.length + layout.zones.length);
    for (const h of ports) {
      const k = keeperPoint(h);
      expect(Math.hypot(k.x - h.berth.x, k.z - h.berth.z)).toBeLessThanOrEqual(5);
    }
  });

  it('lands the kid beside the keeper, nearer the keeper than the boarding step, facing inland', () => {
    for (const h of ports) {
      const k = keeperPoint(h);
      const d = Math.hypot(k.land.x - k.x, k.land.z - k.z);
      expect(d).toBeGreaterThan(0.8);
      expect(d).toBeLessThan(2);
      expect(d).toBeLessThan(boardDistance(h, k.land.x, k.land.z));
      expect(boardDistance(h, k.land.x, k.land.z)).toBeLessThanOrEqual(BOARD_REACH.near);
      expect(Math.cos(k.land.yaw - h.yaw)).toBeCloseTo(-1);
    }
  });
});
