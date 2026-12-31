import { modelIds } from '../world/dressing';
import { ModelLibrary } from '../world/model-library';
import { preloadAssets } from '../boot/asset-preload';
import { BOOT_MODELS } from '../boot/boot-assets';
import { startSea } from '../boot/sea';
import { course } from './course';
import { living, type Moment } from './living';

/** The rough picture's page: the sea with a course of many activity kinds. */
async function boot(): Promise<void> {
  const root = document.getElementById('mooblox-root')!;
  const assets = new URL('assets/', location.href).href;
  await preloadAssets(assets, BOOT_MODELS);
  const models = await ModelLibrary.load(assets, modelIds());
  const moment = new URLSearchParams(location.search).get('moment');
  const world = course();
  const rig = await startSea(root, {
    world, models, assets, avatar: '', sound: 'off70', boat: '', savePreference: async () => undefined, keeper: 501,
    // Every island awake: the picture is of a visited course.
    store: { getItem: () => JSON.stringify({ awake: world.sections.map((x) => x.id) }), setItem: () => undefined },
    homeSigns: { name: world.courseName, yard: 'Boatyard', tailor: 'Tailor' },
  });
  if (moment) living(rig, moment as Moment, moment === 'show' ? 2 : 1);
  Object.assign(window, { mooblox: Object.assign(Object.create(rig.sea) as object, { view: rig.view, player: rig.player }) });
}

boot().catch((e: unknown) => console.error('rough failed', e));
