import { describe, expect, it } from 'vitest';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import type { WorldData } from '../../src/domain/types';
import { designWorld, type District, type Redesign } from '../../src/world/dressing';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { walkReach, WalkGrid } from '../../src/world/walk-grid';
import type { WorldLayout } from '../../src/world/layout';
import { portArt } from '../../src/sea/port-art';
import { layFinds, type Lane } from '../../src/sea/pickups';
import { harbours, portSites } from '../../src/sea/ports';
import { seaDressing } from '../../src/sea/sea-dressing';
import { keepSea } from '../../src/sea/sea-keep';
import { SeaLayout } from '../../src/sea/sea-layout';

const full = shapeWorld(399, parseShape('4x5'));
const layoutOf = (w: WorldData): WorldLayout => new SeaLayout(new IslandLayout(CAMPUS.size)).layout(w);
const design = (l: WorldLayout, part?: Redesign) => designWorld(l, full.courseId, CAMPUS.palette, undefined, portSites(l), undefined, part);
/** The course with the last activity of section `k` still hidden (its island already sized for it). */
const hidden = (k: number): WorldData => ({ ...full, sections: full.sections.map((s, i) => ({ ...s, slots: s.activities.length, activities: i === k ? s.activities.slice(0, -1) : s.activities })) });
const pieces = (d: District): string => JSON.stringify([d.placements, d.terrain.map((t) => Array.from(t.geometry.getAttribute('position').array))]);

describe('an activity that appears', () => {
  const before = layoutOf(hidden(2));
  const after = keepSea(before, layoutOf(full));

  it('leaves the other islands as they are, whatever order the course packs them in', () => {
    after.zones.forEach((z, i) => (i === 2 ? expect(z.plots).toHaveLength(5) : expect(z).toBe(before.zones[i])));
  });

  it('designs its island as the whole design would, and no other', () => {
    const old = design(before);
    const whole = design(after);
    const part = design(after, { zones: new Set([2]), draws: old.draws });
    // The whole design strews a few islets over the open sea after the islands.
    const own = (d: District): District => ({ ...d, placements: d.placements.filter((p) => p.id !== 'pirate/grass-plant'), terrain: d.terrain.slice(0, part.districts[3]!.terrain.length) });
    expect(pieces(own(part.districts[3]!))).toBe(pieces(own(whole.districts[3]!)));
    for (const i of [0, 1, 2, 4]) expect(part.districts[i]!.placements).toEqual([]);
  }, 30_000);
});

describe('walkReach', () => {
  it('finds at sea, island by island, what one grid over the whole sea finds', () => {
    const l = layoutOf(full);
    const ports = harbours(l, portSites(l));
    const dressing = seaDressing(design(l), ports.map((h) => portArt(h, CAMPUS.palette)), [...l.hubs, ...l.zones], ports);
    const whole = new WalkGrid(l, dressing);
    const each = walkReach(l, dressing);
    const spots = l.zones.flatMap((z) => z.plots.map((p) => ({ x: p.x + Math.sin(p.facing) * 1.6, z: p.z + Math.cos(p.facing) * 1.6 })));
    expect(spots.map((s) => each.reachable(s.x, s.z))).toEqual(spots.map((s) => whole.reachable(s.x, s.z)));
    expect(each.reachable(l.extent * 2, 0)).toBe(false);
  });
});

describe('layFinds', () => {
  it('numbers the finds of a lane that joins on from the lanes there are', () => {
    const lane: Lane = { points: [{ x: 0, z: 0 }, { x: 300, z: 0 }], sectionId: 1, cmid: null };
    const ids = layFinds([lane, lane], 7).map((f) => f.id);
    expect(layFinds([lane], 7, 2).map((f) => f.id)).toEqual(ids.slice(0, 6).map((id) => id + 12));
  });
});
