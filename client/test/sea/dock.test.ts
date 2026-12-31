import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/get_world_demo.json';
import { FakeGateway } from '../../src/moodle/fake-gateway';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { BOARD_REACH, boardDistance, DOCK_REACH, dockDistance, Offer } from '../../src/sea/dock-reach';
import { berthSlide, dockRun, glideAt, toPort } from '../../src/sea/harbour';
import { harbours, PORT, portPoint, wrap, type Harbour } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';

const ports = async (): Promise<Harbour[]> => harbours(new SeaLayout(new IslandLayout(CAMPUS.size)).layout(await new FakeGateway(fixture).getWorld(30)));
const inSolid = (h: Harbour, x: number, z: number, slack = 0): boolean => h.solids.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius - slack);

describe('dock prompt (FLAWS4 #10)', () => {
  it('is offered off the mouth and alongside the jetties, not out at sea', async () => {
    for (const h of await ports()) {
      // His still: the boat in the slip right beside the landing stage.
      for (const [u, v] of [[10, -0.6], [13, 0.5], [h.reach, 0], [h.reach + 15, 8], [PORT.tip - 2, 5.5]] as const) {
        const p = portPoint(h, u, v);
        expect(dockDistance(h, p.x, p.z), `u ${u} v ${v}`).toBeLessThanOrEqual(0);
      }
      for (const [u, v] of [[h.reach + 30, 0], [h.reach, 30], [h.reach + 20, -20]] as const) {
        const p = portPoint(h, u, v);
        expect(dockDistance(h, p.x, p.z)).toBeGreaterThan(0);
      }
    }
  });

  it('does not flicker at the edge: shown inside, kept a margin past it, gone beyond', async () => {
    const h = (await ports())[1]!;
    const offer = new Offer<Harbour>();
    const at = (d: number): Harbour | null => {
      const p = portPoint(h, h.reach + DOCK_REACH.mouth + d, 0);
      return offer.pick([h], (x) => dockDistance(x, p.x, p.z) <= 0, (x) => dockDistance(x, p.x, p.z) <= DOCK_REACH.keepM);
    };
    expect(at(1)).toBeNull();
    expect(at(-0.5)).toBe(h);
    let flips = 0;
    let was: Harbour | null = h;
    for (let k = 0; k < 200; k++) {
      const now = at(Math.sin(k * 0.7) * 1.5 + 0.5);
      if (now !== was) flips++;
      was = now;
    }
    expect(flips).toBe(0);
    expect(at(DOCK_REACH.keepM + 0.5)).toBeNull();
  });

  it('docks from inside the harbour: slides to the berth bow in, clear of the piers, in a few seconds', async () => {
    for (const h of await ports()) {
      let tried = 0;
      for (let u = PORT.stageEnd + 1; u <= PORT.tip + 0.5; u += 1) {
        for (let v = -9; v <= 9; v += 1) {
          const p = portPoint(h, u, v);
          if (inSolid(h, p.x, p.z) || toPort(h, p.x, p.z).u >= PORT.tip + 1) continue;
          tried++;
          for (const yaw of [h.yaw, wrap(h.yaw + Math.PI), wrap(h.yaw + 1.3)]) {
            const g = dockRun({ ...p, yaw }, 3, h);
            for (let t = 0; t <= g.duration; t += 0.05) {
              const q = glideAt(g, t);
              expect(inSolid(h, q.x, q.z, 1.3), `from u ${u} v ${v}`).toBe(false);
            }
            const end = glideAt(g, g.duration);
            expect(Math.hypot(end.x - h.berth.x, end.z - h.berth.z)).toBeLessThan(1e-6);
            expect(Math.abs(wrap(end.yaw - h.berth.yaw))).toBeLessThan(1e-6);
            expect(g.duration).toBeLessThan(9);
          }
        }
      }
      expect(tried).toBeGreaterThan(5);
    }
  }, 30_000);

  it('docks from anywhere within a wall and beside it, touching neither wall, tower nor landing', async () => {
    for (const h of await ports()) {
      let tried = 0;
      for (let u = PORT.stageEnd + 1; u <= h.reach + 20; u += 3) {
        for (let v = -27; v <= 27; v += 3) {
          const p = portPoint(h, u, v);
          // Behind the landing the wall leaves a closed pocket no boat gets into.
          if (inSolid(h, p.x, p.z) || dockDistance(h, p.x, p.z) > 0 || (h.kind !== 'small' && u < 18 && v < -9)) continue;
          tried++;
          for (const yaw of [h.yaw, wrap(h.yaw + Math.PI), wrap(h.yaw + 1.3), wrap(h.yaw - 1.3)]) {
            const g = dockRun({ ...p, yaw }, 8, h);
            for (let t = 0; t <= g.duration; t += 0.05) {
              const q = glideAt(g, t);
              expect(inSolid(h, q.x, q.z, 0.6), `${h.kind} from u ${u} v ${v} yaw ${(yaw - h.yaw).toFixed(1)} at ${JSON.stringify(toPort(h, q.x, q.z))}`).toBe(false);
            }
            expect(g.duration).toBeLessThan(15);
          }
        }
      }
      expect(tried).toBeGreaterThan(40);
    }
  }, 60_000);

  it('the slide auto-aligns even from a standstill pointing out to sea', async () => {
    const h = (await ports())[0]!;
    const p = portPoint(h, 12.5, 0.4);
    const g = berthSlide({ ...p, yaw: h.yaw }, h);
    expect(g.duration).toBeGreaterThanOrEqual(1.8);
    expect(Math.abs(wrap(glideAt(g, g.duration).yaw - h.berth.yaw))).toBeLessThan(1e-6);
  });

  it('lands the kid on the jetty, where the set-sail prompt is offered back, also from the finger beside the boat', async () => {
    for (const h of await ports()) {
      const s = toPort(h, h.step.x, h.step.z);
      expect(s.u).toBeGreaterThan(PORT.stage);
      expect(s.u).toBeLessThan(PORT.stageEnd);
      expect(Math.abs(s.v)).toBeLessThan(PORT.finger);
      expect(boardDistance(h, h.step.x, h.step.z)).toBe(0);
      for (const side of [-1, 1]) {
        const f = portPoint(h, PORT.berth + 1, side * PORT.finger);
        expect(boardDistance(h, f.x, f.z)).toBeLessThanOrEqual(BOARD_REACH.near);
      }
      const quay = portPoint(h, 1, 0);
      expect(boardDistance(h, quay.x, quay.z)).toBeGreaterThan(BOARD_REACH.near + BOARD_REACH.keepM);
    }
  });
});
