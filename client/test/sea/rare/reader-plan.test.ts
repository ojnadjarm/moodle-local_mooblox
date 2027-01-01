import { describe, expect, it } from 'vitest';
import { parseShape, shapeWorld } from '../../../src/domain/course-shape';
import { harbours } from '../../../src/sea/ports';
import { SeaLayout } from '../../../src/sea/sea-layout';
import { IslandLayout } from '../../../src/world/island-layout';
import { CAMPUS } from '../../../src/world/look';
import { BEACH, GAIT, Visit, wadePast } from '../../../src/sea/rare/reader-plan';

const isle = (x: number, z: number, radius = 26) => ({ x, z, radius });
const kid = { x: 0, z: 22 };
const port = { x: 0, z: -40 };

describe('where the Reader wades', () => {
  it('stops straight out to sea from the child, its whole way over open water', () => {
    const w = wadePast(kid, 0, [isle(0, 0)], [port])!;
    expect([w.at.x, w.at.z]).toEqual([0, 22 + BEACH.out[0]]);
    expect(Math.abs(w.along.x)).toBe(1);
  });

  it('keeps off every island and never has one between it and the child', () => {
    const islands = [isle(0, 0), isle(20, 170), isle(-150, 90), isle(160, 60)];
    for (let a = 0; a < 6.28; a += 0.2) {
      const from = { x: Math.sin(a) * 24, z: Math.cos(a) * 24 };
      const w = wadePast(from, 0, islands, [port]);
      if (!w) continue;
      for (let s = -BEACH.half; s <= BEACH.half; s += 4) for (const i of islands) expect(Math.hypot(w.at.x + w.along.x * s - i.x, w.at.z + w.along.z * s - i.z)).toBeGreaterThan(i.radius + 20);
    }
  });

  it('comes to no child inland, by the port or with islands all round', () => {
    expect(wadePast({ x: 0, z: 4 }, 0, [isle(0, 0)], [port])).toBeNull();
    expect(wadePast({ x: 0, z: -24 }, 0, [isle(0, 0)], [port])).toBeNull();
    const ring = Array.from({ length: 9 }, (_, k) => isle(Math.sin(k * 0.7) * 110, Math.cos(k * 0.7) * 110));
    expect(wadePast(kid, 0, [isle(0, 0), ...ring], [port])).toBeNull();
  });
});

describe('the Reader’s visit', () => {
  const play = (v: Visit, s: number, leave = false, each: () => void = () => undefined): void => {
    for (let t = 0; t < s && v.phase !== 'gone'; t += 1 / 30) v.update(1 / 30, leave), each();
  };
  const until = (v: Visit, phase: Visit['phase']): number => {
    let t = 0;
    while (v.phase !== phase && t < 120) v.update(1 / 30, false), (t += 1 / 30);
    return t;
  };

  it('comes, stops before the child, says hello by itself, and is gone within a minute', () => {
    const v = new Visit();
    const come = until(v, 'stand');
    expect(come).toBeLessThan(20);
    let most = 0;
    play(v, GAIT.wait + GAIT.hello, false, () => (most = Math.max(most, v.arm)));
    expect([most, v.page]).toEqual([1, true]);
    expect(Math.abs(v.s)).toBeLessThan(3);
    expect(come + until(v, 'gone')).toBeLessThan(60);
  });

  it('answers each wave', () => {
    const v = new Visit();
    until(v, 'stand');
    let ups = 0;
    let was = 0;
    const count = (): void => void (was < 0.5 && v.arm >= 0.5 && ups++, (was = v.arm));
    for (let k = 0; k < 2; k++) v.wave(), play(v, 8, false, count);
    expect(ups).toBe(2);
  });

  it('goes on its way from anywhere when the child leaves, without a jump', () => {
    for (const at of [2, 12, 20]) {
      const v = new Visit();
      play(v, at);
      let was = v.s;
      play(v, 12, true, () => {
        expect(Math.abs(v.s - was)).toBeLessThan(0.5);
        was = v.s;
      });
      expect(v.phase).toBe('gone');
    }
  });
});

describe('on real seas', () => {
  for (const shape of ['3x8', '6x8', '12x6', '24x8']) {
    it(`has beaches it can come to on most islands of ${shape}`, () => {
      const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(shapeWorld(399, parseShape(shape)));
      const circles = [...layout.hubs, ...layout.zones];
      const ports = harbours(layout);
      const share = circles.map((c, i) => {
        const beach = Array.from({ length: 48 }, (_, k) => ({ x: c.x + Math.sin(k * 0.1309) * (c.radius - 4), z: c.z + Math.cos(k * 0.1309) * (c.radius - 4) }));
        return beach.filter((p) => wadePast(p, i, circles, ports.map((h) => h.mouth))).length / beach.length;
      });
      expect(share.filter((s) => s > 0.15).length / share.length).toBeGreaterThan(0.6);
    });
  }
});
