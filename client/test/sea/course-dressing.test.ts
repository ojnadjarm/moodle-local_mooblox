import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import type { BufferGeometry } from 'three';
import demo from '../fixtures/get_world_demo.json';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { toWorld } from '../../src/domain/mapper';
import type { WorldData } from '../../src/domain/types';
import { courseDressing, courseThemes, layOut, unpackCourse } from '../../src/sea/course-dressing';
import { PortPlan } from '../../src/sea/port-plan';
import { SeaLayout } from '../../src/sea/sea-layout';
import type { District } from '../../src/world/dressing';
import { packGeometry } from '../../src/world/geometry-pack';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';

const print = (g: BufferGeometry): string => {
  const hash = createHash('sha1');
  const { attributes, index } = packGeometry(g);
  for (const [name, a] of Object.entries(attributes)) hash.update(`${name}${a.itemSize}`).update(a.array);
  if (index) hash.update(index);
  return hash.digest('hex');
};
const plain = (d: District) => ({ ...d, terrain: d.terrain.map((t) => ({ ...t, geometry: print(t.geometry) })), glow: d.glow.map(print), blockers: d.blockers.map(print) });

it.each<[string, WorldData]>([
  ['the demo course', toWorld(demo as Parameters<typeof toWorld>[0])],
  ['a course of 1, 5 and 12 activities', shapeWorld(7, parseShape('1,5,12'))],
])('lays %s out in the worker exactly as the page does', (_, world) => {
  const sent = unpackCourse(structuredClone(layOut(world, false)));
  const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
  const plan = new PortPlan(layout);
  const { districts, occupancy, ...rest } = courseDressing(world, layout, [...layout.hubs, ...layout.zones], plan, courseThemes(world, layout), false);
  const { districts: sentDistricts, occupancy: sentGround, ...sentRest } = sent.dressing;
  expect(sentRest).toEqual(rest);
  expect(sentDistricts.map(plain)).toEqual(districts.map(plain));
  expect(sent.arts.map((a) => plain(a.district))).toEqual(plan.drawn.map((a) => plain(a.district)));
  expect(sent.arts.map((a) => a.life)).toEqual(plan.drawn.map((a) => a.life));
  expect(JSON.stringify([...(sentGround as unknown as { cells: Map<string, unknown> }).cells])).toBe(JSON.stringify([...(occupancy as unknown as { cells: Map<string, unknown> }).cells]));
});
