import { AjaxGateway } from '../moodle/ajax-gateway';
import { keepSessionAlive } from '../moodle/session-keeper';
import { CourseStore } from '../state/course-store';
import { createOpenerRegistry } from '../interaction/catalog';
import { decodeLook, encodeLook } from '../player/look';
import { DEFAULT_GUIDE_STRINGS } from '../tutor/guide';
import { DEFAULT_TUTOR_STRINGS, ScriptedTutor } from '../tutor/scripted-tutor';
import { DEFAULT_AVATAR_PICKER_STRINGS } from '../ui/avatar-picker';
import { preloadAssets } from './asset-preload';
import { BOOT_MODELS } from './boot-assets';
import { bootTier, startActivities, startAvatarPicker, startGuide } from './app';
import { readConfig, type PlayConfig } from './config';
import { courseUrl, fallbackStrings, showFallback } from '../ui/world-fallback';
import { watchContext } from '../world/context-watch';
import { liveHandle } from './live-handle';
import { startRewards } from './rewards';
import { startSound, type SoundRuntime } from './sound';
import { startSea } from './sea';
import { ProgressStore, SEA_PREFERENCE } from '../sea/progress-store';
import { startHub } from './hub';
import { DEFAULT_HUB_BUTTON_STRINGS, hubButton } from '../ui/hub-button';
import { WhiteOut } from '../ui/white-out';
import { brandMark } from '../ui/brand-mark';
import { dismissLoading } from '../ui/loading-screen';
import { entersCourse, startArrival } from './arrival';
import { startReturnPortal } from './return-portal';
import { modelIds } from '../world/dressing';
import { ModelLibrary } from '../world/model-library';

const SESSION_TOUCH_MS = 5 * 60 * 1000;
const AVATAR_PREFERENCE = 'local_mooblox_avatar';

/** Composition root: reads the play.php config and wires the client. */
async function boot(): Promise<void> {
  const root = document.getElementById('mooblox-root');
  if (!root) {
    throw new Error('missing #mooblox-root');
  }
  const assets = new URL(/* @vite-ignore */ './assets/', import.meta.url).href;
  const config = readConfig(document.getElementById('mooblox-config')?.textContent);
  if (config.mode === 'hub') {
    try {
      await openHub(root, config, assets);
    } catch (e) {
      showFallback(root, `${config.wwwroot}/my/courses.php`, fallbackStrings(config.strings));
      throw e;
    } finally {
      dismissLoading();
    }
    brandMark(root);
    return;
  }
  const preloaded = preloadAssets(assets, BOOT_MODELS);
  const fallback = () => showFallback(root, courseUrl(config.wwwroot, config.courseid), fallbackStrings(config.strings));
  try {
    await play(root, config, assets, preloaded, fallback);
  } catch (e) {
    fallback();
    throw e;
  } finally {
    dismissLoading();
  }
  brandMark(root);
}

/** Builds the hub with a portal to every course the user can play. */
async function openHub(root: HTMLElement, config: PlayConfig, assets: string): Promise<void> {
  const gateway = new AjaxGateway(config);
  keepSessionAlive(gateway, SESSION_TOUCH_MS, (e) => console.error('mooblox: session touch failed', e));
  const deps = { gateway, strings: config.strings, assets, avatar: config.avatar, sound: config.sound, from: config.courseid, navigate: (url: string) => location.assign(url) };
  Object.assign(window, { mooblox: await startHub(root, deps) });
}

/** Builds the course's sea and its people for the course in `config`. */
async function play(root: HTMLElement, config: PlayConfig, assets: string, preloaded: Promise<void>, fallback: () => HTMLElement): Promise<void> {
  const gateway = new AjaxGateway(config);
  const arriving = entersCourse();
  const whiteOut = new WhiteOut(root, arriving ? 1 : 0);
  const store = new CourseStore();
  keepSessionAlive(gateway, SESSION_TOUCH_MS, (e) => console.error('mooblox: session touch failed', e));
  store.set(await gateway.getWorld(config.courseid));
  root.dataset['courseid'] = String(config.courseid);
  const xhigh = bootTier() === 'xhigh';
  await preloaded;
  const models = await ModelLibrary.load(assets, modelIds());
  const progress = new ProgressStore(config.sea, (value) => gateway.savePreference(SEA_PREFERENCE + config.courseid, value));
  window.addEventListener('pagehide', () => progress.flush());
  const resumeKey = `${RESUME_KEY}${config.courseid}`;
  const resume = takeResume(resumeKey);
  // The sea is laid out once: when the course changes shape (or the GPU drops the scene) the page starts again on the same island.
  const restart = (sectionId: number | null): void => {
    progress.flush();
    keepResume(resumeKey, sectionId);
    location.reload();
  };
  let sound: SoundRuntime | null = null;
  const rig = await startSea(root, {
    world: store.world!,
    models,
    assets,
    avatar: config.avatar,
    sound: config.sound,
    boat: config.boat,
    savePreference: (name, value) => gateway.savePreference(name, value),
    store: progress,
    audio: () => sound?.engine ?? null,
    strings: config.strings,
    restructured: restart,
    course: true,
    ...(resume !== null ? { resume } : {}),
  });
  const { view, player, sea, avatars, outfitter: dressed } = rig;
  let card: HTMLElement | null = null;
  watchContext(view.stage.renderer.domElement, {
    stuck: () => (card ??= fallback()),
    restored: () => restart(null),
  });
  if (xhigh) void view.kit.loadDetail(assets);
  const look = decodeLook(config.avatar, avatars.bodies.map((b) => b.id));
  const course = { store, gateway };
  const interaction = startActivities(view, player, createOpenerRegistry(gateway), course);
  const strings = config.strings;
  const keep = (l: typeof look) => gateway.savePreference(AVATAR_PREFERENCE, encodeLook(l));
  const picker = startAvatarPicker(view, player, dressed, look, keep, { ...DEFAULT_AVATAR_PICKER_STRINGS, ...strings });
  const rewards = await startRewards(view, interaction, { gateway, courseId: config.courseid, userId: config.userid, strings, assets, player, outfitter: dressed, picker, course: store });
  const counters = (): void => sea.setRewards(!!rewards.store.rewards?.enabled);
  counters();
  rewards.store.subscribe(counters);
  if (config.huburl) hubButton(root, config.huburl, { ...DEFAULT_HUB_BUTTON_STRINGS, ...strings });
  const guide = await startGuide(view, player, avatars, new ScriptedTutor({ ...DEFAULT_TUTOR_STRINGS, ...strings }), course, { ...DEFAULT_GUIDE_STRINGS, ...strings });
  sound = startSound(view, player, { assets, stored: config.sound, gateway, strings, store, rewards: rewards.store, bubble: guide.bubble, collectibles: () => rewards.collectibles, goal: () => rewards.goal, badges: rewards.badges, muteKey: false });
  const audio = sound;
  const portal = config.huburl ? startReturnPortal(view, player, { huburl: config.huburl, navigate: (url) => window.open(url, '_top'), whiteOut, engine: () => audio.engine }) : null;
  const arrival = arriving ? startArrival(view, player, whiteOut, audio.arrive) : null;
  Object.assign(window, { mooblox: liveHandle(sea, { view, player, interaction, store, guide, picker, rewards, sound, portal, arrival }) });
}

const RESUME_KEY = 'mooblox-sea-resume-';

/** The section a restart left the kid on (read once), or null. */
function takeResume(key: string): number | null {
  try {
    const v = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return v === null || !/^\d+$/.test(v) ? null : Number(v);
  } catch {
    return null;
  }
}

/** Remembers the kid's section across a restart of the page. */
function keepResume(key: string, sectionId: number | null): void {
  try {
    if (sectionId !== null) sessionStorage.setItem(key, String(sectionId));
  } catch {
    // Blocked storage: the restart begins at the home island.
  }
}

boot().catch((e: unknown) => console.error('mooblox: boot failed', e));
