import fixture from '../../test/fixtures/get_world_demo.json';
import type { WorldDto } from '../domain/dto';
import { CompletionState } from '../domain/types';
import { FakeGateway } from '../moodle/fake-gateway';
import { modelIds } from '../world/dressing';
import { ModelLibrary } from '../world/model-library';
import { preloadAssets } from './asset-preload';
import { BOOT_MODELS } from './boot-assets';
import { startSea } from './sea';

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
    ...(to !== null || params.has('autosail') ? { start: { to: Number(to ?? 2), autopilot: params.has('autosail') } } : {}),
  });
  Object.assign(window, { mooblox: rig.sea });
}

boot().catch((e: unknown) => console.error('mooblox: sea failed', e));
