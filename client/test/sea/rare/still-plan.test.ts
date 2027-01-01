import { describe, expect, it } from 'vitest';
import { parseShape, shapeWorld } from '../../../src/domain/course-shape';
import { harbours, seaRoute } from '../../../src/sea/ports';
import { glide, landNear, LEAST, WHALE, WhaleWay } from '../../../src/sea/rare/still-plan';
import { SeaLayout } from '../../../src/sea/sea-layout';
import { IslandLayout } from '../../../src/world/island-layout';
import { CAMPUS } from '../../../src/world/look';

const line = [{ x: 0, z: 0 }, { x: 0, z: 400 }];

/** Swims with a boat `pace` m/s fast behind it along `way`; seconds it took. */
function swim(w: WhaleWay, way: readonly { x: number; z: number }[], pace: number, each: () => void = () => undefined): number {
  const boat = { ...way[0]! };
  let [i, t] = [1, 0];
  for (; !w.over && t < 200; t += 0.1) {
    for (let left = pace * 0.1; left > 1e-6 && i < way.length; ) {
      const to = way[i]!;
      const d = Math.hypot(to.x - boat.x, to.z - boat.z);
      const k = d ? Math.min(1, left / d) : 1;
      boat.x += (to.x - boat.x) * k;
      boat.z += (to.z - boat.z) * k;
      left -= d * k;
      if (k === 1) i++;
    }
    w.update(0.1, boat);
    each();
  }
  return t;
}

describe('the star whale’s way', () => {
  it('leads a boat that follows right up to its goal', () => {
    const way = [line[0]!, { x: 0, z: 250 }];
    const w = new WhaleWay(way, []);
    swim(w, way, 8);
    expect(250 - w.z).toBeLessThan(WHALE.goal + 1);
  });

  it('waits near a boat that lies still, and goes down after a while', () => {
    const w = new WhaleWay(line, []);
    expect(swim(w, line, 0)).toBeCloseTo(WHALE.long, 0);
    expect(w.z).toBeLessThan(WHALE.lost + 2);
  });

  it('goes down when the boat turns away', () => {
    const w = new WhaleWay(line, []);
    expect(swim(w, [line[0]!, { x: 0, z: -400 }], 8)).toBeLessThan(10);
  });

  it('does not come up for a near goal or between islands', () => {
    expect(new WhaleWay([line[0]!, { x: 0, z: LEAST - 1 }], []).fits(glide(1))).toBe(false);
    expect(new WhaleWay(line, [{ x: 0, z: 90, radius: 26 }]).fits()).toBe(false);
    expect(new WhaleWay(line, []).fits()).toBe(true);
  });

  it('keeps clear of a rock in the sea, and does not come up where the boat would meet one', () => {
    const rock = [{ x: 0, z: 90, radius: 3 }];
    expect(new WhaleWay(line, [], false, rock).clear(glide(1), [], 45, 25)).toBe(false);
    expect(new WhaleWay(line, []).clear(glide(1), [], 45, 25)).toBe(true);
    const w = new WhaleWay(line, [], false, [{ x: 15, z: 130, radius: 3 }, { x: -15, z: 130, radius: 3 }]);
    swim(w, line, 8);
    expect(w.z).toBeLessThan(130 - WHALE.rock);
  });

  for (const shape of ['3x8', '6x8', '12x6', '24x8']) {
    it(`finds room on some trips of ${shape}, and never swims over land`, () => {
      const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(shapeWorld(399, parseShape(shape)));
      const circles = [...layout.hubs, ...layout.zones];
      const ports = harbours(layout);
      let room = 0;
      for (let a = 0; a < ports.length; a++) {
        for (const b of [a + 1, a + 2]) {
          if (!ports[b]) continue;
          const way = seaRoute(ports[a]!.mouth, ports[b]!.mouth, circles, ports);
          // Off the port, 48 m on.
          let [i, d] = [1, 48];
          for (; i < way.length - 1 && Math.hypot(way[i]!.x - way[i - 1]!.x, way[i]!.z - way[i - 1]!.z) < d; i++) d -= Math.hypot(way[i]!.x - way[i - 1]!.x, way[i]!.z - way[i - 1]!.z);
          const k = d / Math.hypot(way[i]!.x - way[i - 1]!.x, way[i]!.z - way[i - 1]!.z);
          const rest = [{ x: way[i - 1]!.x + (way[i]!.x - way[i - 1]!.x) * k, z: way[i - 1]!.z + (way[i]!.z - way[i - 1]!.z) * k }, ...way.slice(i)];
          const w = new WhaleWay(rest, circles);
          if (!w.fits()) continue;
          room++;
          swim(w, rest, 7, () => expect(landNear(w, circles)).toBeGreaterThan(14));
        }
      }
      expect(room).toBeGreaterThan(0);
    });
  }
});
