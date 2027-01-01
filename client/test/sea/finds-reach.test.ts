import { describe, expect, it } from 'vitest';
import demo from '../fixtures/get_world_demo.json';
import e2e from '../fixtures/get_world_e2e90.json';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { toWorld } from '../../src/domain/mapper';
import type { WorldData } from '../../src/domain/types';
import type { Circle } from '../../src/world/layout';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { boatAt, sail, Sail, type SailEvents, type SailSolid } from '../../src/sea/boat-motion';
import { laneEnds, layFinds, reaches, type Find, type Lane } from '../../src/sea/pickups';
import { harbours, portSites, seaRoute } from '../../src/sea/ports';
import { ProgressStore } from '../../src/sea/progress-store';
import { SeaLayout } from '../../src/sea/sea-layout';
import { SeaSave } from '../../src/sea/sea-save';
import { placeSights } from '../../src/sea/sights';

/** The finds and the hull's solids as `startSea` lays them for a course (every other lane with an open step: a chest). */
function seaOf(world: WorldData) {
  const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
  const circles: Circle[] = [...layout.hubs, ...layout.zones];
  const ports = harbours(layout, portSites(layout));
  const lanes: Lane[] = laneEnds(layout).map(([from, to]) => ({ points: seaRoute(ports[from]!.mouth, ports[to]!.mouth, circles, ports), sectionId: to, cmid: to % 2 ? to : null }));
  const finds = layFinds(lanes, world.courseId);
  const solids: SailSolid[] = [
    ...circles.map((c) => ({ x: c.x, z: c.z, radius: c.radius + Sail.shore })),
    ...ports.flatMap((h) => h.solids),
    ...ports.map((h) => ({ ...h.light, radius: 2.6 + 1.6 })),
    ...placeSights(lanes, { islands: circles, ports, taken: finds.map(({ x, z }) => ({ x, z, radius: 3 })) }).hulls,
  ];
  return { finds, solids };
}

/** Sails at `f` from 16 m off on bearing `a` (hopping 4.5 m short of a raised one) at `fps`; true once the boat takes it. */
function sailInto(f: Find, a: number, solids: readonly SailSolid[], fps: number): boolean {
  const s = boatAt(f.x + Math.sin(a) * 16, f.z + Math.cos(a) * 16, a + Math.PI);
  if (solids.some((c) => Math.hypot(c.x - s.x, c.z - s.z) < c.radius)) return false;
  const ev: SailEvents = { hopped: false, landed: 0, bumped: false };
  let hopped = false;
  for (let t = 0; t < 5; t += 1 / fps) {
    const d = Math.hypot(f.x - s.x, f.z - s.z);
    const jump: boolean = f.y >= 2 && !hopped && d < 4.5;
    hopped ||= jump;
    sail(s, (f.x - s.x) / (d || 1), (f.z - s.z) / (d || 1), false, jump, 1 / fps, solids, ev);
    if (reaches(f, s)) return true;
  }
  return false;
}

const COURSES: [string, WorldData][] = [
  ['course 90 (live e2e)', toWorld(e2e)],
  ['demo', toWorld(demo)],
  ['8x12', shapeWorld(77, parseShape('8x12'))],
];

describe.each(COURSES)('every find on the sea of %s', (_, world) => {
  const { finds, solids } = seaOf(world);

  it('lays every kind the boat can take: flat and raised stars, chests, bottles', () => {
    expect(new Set(finds.map((f) => (f.what === 'star' && f.y >= 2 ? 'raised' : f.what)))).toEqual(new Set(['star', 'raised', 'chest', 'bottle']));
  });

  it.each([60, 30])('is taken by sailing into it (and hopping for a raised star) at %i fps', (fps) => {
    const missed = finds.filter((f) => !Array.from({ length: 16 }, (_, k) => (k / 16) * Math.PI * 2).some((a) => sailInto(f, a, solids, fps)));
    expect(missed.map((f) => `${f.what} y ${f.y.toFixed(1)} at ${f.x.toFixed(0)},${f.z.toFixed(0)}`)).toEqual([]);
  });
});

describe('the catch at sea survives a reload', () => {
  it('gives every find its own id', () => {
    const { finds } = seaOf(toWorld(e2e));
    expect(new Set(finds.map((f) => f.id)).size).toBe(finds.length);
  });

  it('keeps the taken finds and the HUD counts in the sea memory, through the user preference', () => {
    let saved = '';
    const first = new ProgressStore('', async (v) => void (saved = v));
    const memory = new SeaSave(90, first);
    memory.add('taken', 7);
    memory.count('star');
    expect(memory.count('star')).toBe(2);
    first.flush();
    // The plugin re-encodes the preference: an empty object comes back as [].
    const again = new SeaSave(90, new ProgressStore(saved.replace('"counts":{}', '"counts":[]'), async () => undefined));
    expect(again.has('taken', 7)).toBe(true);
    expect(again.data.counts).toEqual({ star: 2 });
    expect(new SeaSave(90, new ProgressStore('{"mooblox-sea-90":{"awake":[],"counts":[]}}', async () => undefined)).data.counts).toEqual({});
  });
});
