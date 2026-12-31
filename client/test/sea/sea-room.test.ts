import { describe, expect, it } from 'vitest';
import { shapeWorld } from '../../src/domain/course-shape';
import { boatAt, sail, Sail } from '../../src/sea/boat-motion';
import { harbours } from '../../src/sea/ports';
import { CROSSING, pushOut, SeaLayout } from '../../src/sea/sea-layout';
import { apart, berthedHubs, berthedZone, makeRoom } from '../../src/sea/sea-room';
import { planVoyage, steerVoyage } from '../../src/sea/voyage';
import { IslandLayout } from '../../src/world/island-layout';
import type { WorldLayout } from '../../src/world/layout';
import { CAMPUS } from '../../src/world/look';
import { seededRandom } from '../../src/world/random';

const base = new IslandLayout(CAMPUS.size);
const sea = new SeaLayout(base);
const random = seededRandom(3287);
const KINDS: Record<string, () => number> = { few: () => 2, ten: () => 10, many: () => 30, mixed: () => Math.floor(random() * 31) };
/** Each course's name, its sea as every island pushed out the same distance, and as the game lays it. */
const COURSES: { name: string; was: WorldLayout; now: WorldLayout }[] = [];
for (const n of [...Array.from({ length: 22 }, (_, k) => k + 3), 52]) {
  for (const [kind, count] of Object.entries(KINDS)) {
    const was = pushOut(base.layout(shapeWorld(n * 100 + kind.length, Array.from({ length: n }, count))), CROSSING);
    COURSES.push({ name: `${n} sections, ${kind}`, was, now: makeRoom(was) });
  }
}

/** Pairs of islands (index, hubs first) that lie too near each other. */
function crowded(l: WorldLayout): string[] {
  const all = [...berthedHubs(l), ...l.zones.map(berthedZone)];
  return all.flatMap((a, i) => all.flatMap((b, j) => (j > i && !apart(a, b) ? [`${i}-${j}`] : [])));
}

describe('room round the islands', () => {
  it('stands every island whole in open water, with room for a 45 m harbour and a way in', () => {
    expect(COURSES.flatMap(({ name, now }) => crowded(now).map((pair) => `${name}: ${pair}`))).toEqual([]);
  });

  it('keeps a course that has the room as it was, carries sections with their plaza, and moves a section on its own only straight out from the main island', () => {
    let kept = 0;
    let moved = 0;
    const wrong: string[] = [];
    const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;
    for (const { name, was, now } of COURSES) {
      const changed = now.zones.filter((z, k) => z !== was.zones[k]);
      if (!crowded(was).length) {
        kept++;
        if (changed.length || now.extent !== was.extent || now.hubs.some((h, k) => h !== was.hubs[k])) wrong.push(`${name}: had room and changed`);
      }
      if (now.hubs[0] !== was.hubs[0]) wrong.push(`${name}: the main island moved`);
      now.zones.forEach((z, k) => {
        const o = was.zones[k]!;
        if (z === o) return;
        moved++;
        const hub = was.hubs.indexOf(o.anchor);
        const [x, y] = [o.x + now.hubs[hub]!.x - o.anchor.x, o.z + now.hubs[hub]!.z - o.anchor.z];
        const [a, b] = [Math.hypot(x, y), Math.hypot(z.x, z.z)];
        const out = b > a - 1e-9 && near(z.x / b, x / a) && near(z.z / b, y / a);
        const same = z.angle === o.angle && z.radius === o.radius && z.anchor === now.hubs[hub];
        const carried = z.plots.every((p, i) => near(p.x - z.x, o.plots[i]!.x - o.x) && near(p.z - z.z, o.plots[i]!.z - o.z) && p.facing === o.plots[i]!.facing);
        if (!out || !same || !carried) wrong.push(`${name}: section ${k}`);
      });
    }
    expect(wrong).toEqual([]);
    expect(kept).toBeGreaterThan(20);
    expect(moved).toBeGreaterThan(20);
  });

  it('moves no island when the course gets more sections at its end', () => {
    for (const n of [8, 12, 18]) {
      const short = sea.layout(shapeWorld(n, Array<number>(n).fill(10)));
      const long = sea.layout(shapeWorld(n, Array<number>(n + 3).fill(10)));
      short.zones.forEach((z, k) => expect([long.zones[k]!.x, long.zones[k]!.z]).toEqual([z.x, z.z]));
    }
  });

  it('sails to every section island and docks, in a long course too', () => {
    for (const [n, count] of [[9, 10], [12, 10], [16, 30]] as const) {
      const l = sea.layout(shapeWorld(476, Array<number>(n).fill(count)));
      const islands = [...l.hubs, ...l.zones];
      const ports = harbours(l);
      const solids = [...islands.map((c) => ({ x: c.x, z: c.z, radius: c.radius + Sail.shore })), ...ports.flatMap((p) => p.solids)];
      const arrives = (from: number, to: number): boolean => {
        const [a, out] = [ports[from]!.mouth, { hopped: false, landed: 0, bumped: false }];
        const boat = boatAt(a.x, a.z, a.yaw);
        const trip = planVoyage(a, ports[to]!, islands, ports);
        for (let t = 0; t < 90; t += 1 / 20) {
          const s = steerVoyage(trip, boat.x, boat.z);
          if (s.dock) return true;
          sail(boat, s.x, s.z, s.boost, false, 1 / 20, solids, out);
        }
        return false;
      };
      l.zones.forEach((_, k) => {
        const i = l.hubs.length + k;
        expect(arrives(0, i), `${n} sections: main island to ${i}`).toBe(true);
        if (k) expect(arrives(i - 1, i), `${n} sections: ${i - 1} to ${i}`).toBe(true);
      });
    }
  });
});
