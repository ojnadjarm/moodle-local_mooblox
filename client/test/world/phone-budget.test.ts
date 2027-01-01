import { expect, it } from 'vitest';
import { parseShape, shapeWorld } from '../../src/domain/course-shape';
import { QUALITY } from '../../src/perf/quality';
import { courseDressing, courseThemes } from '../../src/sea/course-dressing';
import { PortPlan } from '../../src/sea/port-plan';
import { SeaLayout } from '../../src/sea/sea-layout';
import { KINDS, prepDistrict, runPrep } from '../../src/world/district-prep';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { bakeKit } from '../../tools/kit-bake';

const kit = await bakeKit(new URL('../../public/assets/kit.glb', import.meta.url).pathname);
const lib = { get: (id: string) => kit.get(id)!.model };

it.each(['1x12', '2x3', '24x6'])('%s: the main island fits a phone with all its detail, or it would show none', (shape) => {
  const world = shapeWorld(496, parseShape(shape));
  const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
  const d = courseDressing(world, layout, [...layout.hubs, ...layout.zones], new PortPlan(layout), courseThemes(world, layout), true).districts[0]!;
  const { meshes } = runPrep(prepDistrict({ terrain: d.terrain, placements: d.placements, blockers: d.blockers, minor: false, rich: false, apart: true }, lib));
  const tris = meshes.reduce((n, m, i) => n + (m && i % KINDS !== 6 ? m.index.length / 3 : 0), 0);
  expect(tris).toBeLessThan(QUALITY.low.sceneryTris);
}, 60_000);
