import fixture from '../../test/fixtures/get_world_demo.json';
import type { WorldDto } from '../domain/dto';
import { CompletionState } from '../domain/types';
import { FakeGateway } from '../moodle/fake-gateway';
import { modelIds } from '../world/dressing';
import { ModelLibrary } from '../world/model-library';
import { preloadAssets } from './asset-preload';
import { BOOT_MODELS } from './boot-assets';
import { EARNED } from '../sea/boat-look';
import { startSea } from './sea';
import { MarkStore } from '../domain/destination';
import type { WorldData } from '../domain/types';
import type { HubRow } from '../hub/courses';
import { Marks } from '../marks/marks';
import { courseChartLink } from '../sea/chart-link';
import type { ChartLink } from '../sea/chart-world';

/**
 * Dev page of the sea: the demo course from the captured fixture with some progress (`?done=` activity ids, default the
 * reading island finished and half the cinema), `?fresh=1` forgets woken islands, `?to=` + `?autosail=1` start in the boat.
 */
async function boot(): Promise<void> {
  const root = document.getElementById('mooblox-root')!;
  const params = new URLSearchParams(location.search);
  const assets = new URL('assets/', location.href).href;
  const preloaded = preloadAssets(assets, BOOT_MODELS);
  const dto = JSON.parse(JSON.stringify(fixture).replaceAll('https://moodle.example', location.origin)) as WorldDto;
  const done = (params.get('done') ?? '41,42').split(',').map(Number);
  for (const m of dto.sections.flatMap((s) => s.modules)) if (done.includes(m.id)) m.state = CompletionState.Complete;
  const world = await new FakeGateway(dto).getWorld(dto.courseid);
  await preloaded;
  const models = await ModelLibrary.load(assets, modelIds());
  const to = params.get('to');
  const rig = await startSea(root, {
    world,
    models,
    assets,
    avatar: params.get('avatar') ?? '',
    sound: 'off70',
    boat: params.get('boat') ?? '',
    savePreference: async () => undefined,
    fresh: params.has('fresh'),
    homeSigns: { name: params.get('name') ?? world.courseName, yard: 'Boatyard', tailor: 'Tailor' },
    ...(params.has('chart') ? { chart: devChart(Number(params.get('chart')), world.courseId, root, () => world) } : {}),
    ...(to !== null || params.has('autosail') ? { start: { to: Number(to ?? 2), autopilot: params.has('autosail') } } : {}),
  });
  // `?earned=N`: the parts to earn, the first N the child's (default all).
  const mine = Number(params.get('earned') ?? EARNED.length);
  rig.sea.setEarned(['fox', 'tallship', 'puffs', 'narwhal', 'trail', 'skyboat'].map((part, i) => ({ part, owned: i < mine, left: i < mine ? 0 : (i - mine) * 2 + 1 })));
  Object.assign(window, { mooblox: Object.assign(Object.create(rig.sea) as object, { view: rig.view, player: rig.player }) });
}

boot().catch((e: unknown) => console.error('mooblox: sea failed', e));

/** `?chart=N`: the chart's world level with this course and N - 1 others, the last two locked by a path (marks kept in memory). */
function devChart(n: number, course: number, root: HTMLElement, world: () => WorldData): ChartLink {
  const courses = Array.from({ length: Math.max(1, n) }, (_, i): HubRow => {
    const id = i === 0 ? course : 1000 + i;
    const state = i >= n - 2 && n > 3 ? 'locked' : i === 1 ? 'done' : 'open';
    return { id, fullname: i === 0 ? world().courseName : `Course ${i + 1}`, summary: '', image: '', progress: 0, completed: state === 'done', lastaccess: 0, url: '', xp: 0, level: 1, gems: 0, gemstotal: 0, crystals: 0, stars: 0, trophies: [], state, reason: state === 'locked' ? 'After “Course 2” is finished' : '' };
  });
  const marks = new Marks(new MarkStore('', async () => undefined), root, (d) => JSON.stringify(d));
  return courseChartLink({ course, hubName: 'Mooblox Harbour', hub: async () => ({ courses, paths: [], badges: [], boats: [], kids: [], mark: '', egg: '' }), world, marks: () => marks });
}
