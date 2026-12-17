import { CourseStore } from '../state/course-store';
import { createOpenerRegistry } from '../interaction/catalog';
import { decodeLook, encodeLook } from '../player/look';
import { DEFAULT_AVATAR_PICKER_STRINGS } from '../ui/avatar-picker';
import { preloadAssets } from '../boot/asset-preload';
import { BOOT_MODELS } from '../boot/boot-assets';
import { bootTier, startActivities, startAvatarPicker } from '../boot/app';
import { courseUrl, fallbackStrings, showFallback } from '../ui/world-fallback';
import { watchContext } from '../world/context-watch';
import { liveHandle } from '../boot/live-handle';
import { startRewards } from '../boot/rewards';
import { startSound, type SoundRuntime } from '../boot/sound';
import { startSea, type SeaRig } from '../boot/sea';
import type { SeaIsland } from '../sea/sea-life';
import type { Harbour } from '../sea/ports';
import { DEFAULT_HUB_BUTTON_STRINGS, hubButton } from '../ui/hub-button';
import { WhiteOut } from '../ui/white-out';
import { dropEKey } from '../ui/e-key';
import { entersCourse, startArrival } from '../boot/arrival';
import { startReturnPortal } from '../boot/return-portal';
import { MARK_PREFERENCE } from '../domain/destination';
import { CourseMarking } from '../marks/course-marking';
import type { Place, PlaceContext } from './place';
import type { CourseEntry } from './place-loader';
import type { PlaceScope } from './place-scope';
import { releaseGpu } from './gpu-release';
import { PortalGate, portalArrival } from '../hub/portal-gate';

const AVATAR_PREFERENCE = 'local_mooblox_avatar';
const RESUME_KEY = 'mooblox-sea-resume-';

/** A course as a place: its islands on the sea with activities, rewards, book and sound wired on (today's course world). */
export class CoursePlace implements Place {
  readonly id: string;
  private rig: SeaRig | null = null;
  private scope: PlaceScope | null = null;

  /** `entry`: the course already fetched (a crossing); `portal`: the student sails out of a portal off the central port. */
  constructor(
    readonly courseid: number,
    private readonly via: { readonly entry?: CourseEntry; readonly portal?: boolean } = {},
  ) {
    this.id = `course:${courseid}`;
  }

  /** The course world's address (the history entry a crossing adds). */
  get playUrl(): string {
    return this.via.entry?.urls.play ?? `play.php?id=${this.courseid}`;
  }

  get islands(): readonly SeaIsland[] {
    return this.rig?.sea.islands ?? [];
  }

  get ports(): readonly Harbour[] {
    return this.rig?.sea.ports ?? [];
  }

  /** Builds the course on its central island (island 0), or on the island a restart left the kid on. */
  async enter(ctx: PlaceContext): Promise<void> {
    const { root, config, assets, scope } = ctx;
    this.scope = scope;
    const courseid = this.courseid;
    const { entry, portal: viaPortal = false } = this.via;
    const gateway = entry ? firstRewards(ctx.gateway, entry) : ctx.gateway;
    const preloaded = preloadAssets(assets, BOOT_MODELS);
    const fallback = (): HTMLElement => showFallback(root, courseUrl(config.wwwroot, courseid), fallbackStrings(config.strings));
    const arriving = !viaPortal && entersCourse();
    const whiteOut = new WhiteOut(root, arriving ? 1 : 0);
    const store = new CourseStore();
    store.set(entry?.world ?? (await gateway.getWorld(courseid)));
    root.dataset['courseid'] = String(courseid);
    const xhigh = bootTier() === 'xhigh';
    await preloaded;
    const models = await ctx.models();
    const progress = ctx.progress(courseid, entry?.sea);
    const resumeKey = `${RESUME_KEY}${courseid}`;
    const resume = takeResume(resumeKey);
    // The sea is laid out once: when the course changes shape (or the GPU drops the scene) the page starts again on the same island.
    const restart = (sectionId: number | null): void => {
      progress.flush();
      keepResume(resumeKey, sectionId);
      location.reload();
    };
    let sound: SoundRuntime | null = null;
    let marking: CourseMarking | null = null;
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
      markIsland: (island) => marking?.island(island),
      tools: [{ label: 'Spyglass', key: 'Q', afloat: true, run: () => marking?.spyglass.toggle() }],
      ...(resume !== null ? { resume } : {}),
      ...(viaPortal ? { greeting: store.world!.courseName } : {}),
    });
    this.rig = rig;
    const { view, player, sea, avatars, outfitter: dressed } = rig;
    scope.defer(() => {
      view.gate.stop();
      if (document.pointerLockElement) document.exitPointerLock();
      releaseGpu(view.stage.scene, view.stage.renderer);
      view.stage.dispose();
      view.stage.renderer.forceContextLoss();
    });
    let card: HTMLElement | null = null;
    // Stopped before the context is forced away on leaving, so the loss is not taken for a stuck GPU.
    scope.defer(watchContext(view.stage.renderer.domElement, {
      stuck: () => (card ??= fallback()),
      restored: () => restart(null),
    }));
    if (xhigh) void view.kit.loadDetail(assets);
    const look = decodeLook(config.avatar, avatars.bodies.map((b) => b.id));
    const course = { store, gateway };
    const interaction = startActivities(view, player, createOpenerRegistry(gateway), course);
    const strings = config.strings;
    const keep = (l: typeof look) => gateway.savePreference(AVATAR_PREFERENCE, encodeLook(l));
    const picker = startAvatarPicker(view, player, dressed, look, keep, { ...DEFAULT_AVATAR_PICKER_STRINGS, ...strings });
    scope.defer(() => picker.preview.dispose());
    const rewards = await startRewards(view, interaction, { gateway, courseId: courseid, userId: config.userid, strings, assets, player, outfitter: dressed, picker, course: store });
    const counters = (): void => sea.setRewards(!!rewards.store.rewards?.enabled);
    counters();
    rewards.store.subscribe(counters);
    const huburl = config.huburl || (viaPortal ? ctx.hubUrl : '');
    if (huburl) hubButton(root, huburl, { ...DEFAULT_HUB_BUTTON_STRINGS, ...strings });
    sound = startSound(view, player, { assets, stored: config.sound, gateway, strings, store, rewards: rewards.store, collectibles: () => rewards.collectibles, goal: () => rewards.goal, badges: rewards.badges, muteKey: false });
    const audio = sound;
    scope.defer(() => {
      audio.music.stop();
      audio.engine.close();
    });
    // Back to the hub crosses through the portal in this page; the return portal's warp ends in that crossing.
    const portal = huburl ? startReturnPortal(view, player, { huburl, navigate: () => ctx.travel({ kind: 'hub', from: courseid }), whiteOut, engine: () => audio.engine }) : null;
    scope.defer(() => {
      delete root.dataset['navigated'];
      delete root.dataset['warping'];
    });
    const arrival = arriving ? startArrival(view, player, whiteOut, audio.arrive) : null;
    let gate: PortalGate | null = null;
    if (viaPortal) {
      gate = portalArrival(sea, sea.ports[0]!);
      view.stage.add(gate.group);
      scope.defer(() => gate?.dispose());
      audio.arrive();
      view.onFrame((dt) => {
        if (gate && !gate.update(dt)) {
          gate.dispose();
          gate = null;
        }
      });
    }
    const marks = (marking = new CourseMarking({
      root,
      course: courseid,
      stored: config.mark,
      save: (v) => gateway.savePreference(MARK_PREFERENCE, v),
      world: () => store.world!,
      islands: () => sea.islands,
      camera: view.stage.camera,
      redraw: () => view.gate.invalidate(),
      kid: () => player.body.position,
      boat: () => sea.boat,
      walking: () => sea.mode === 'walk',
      at: () => interaction.nearId,
      interaction,
      book: interaction.book,
      hub: () => gateway.getHub(),
      aim: (a) => sea.setAim(a),
    }));
    scope.defer(() => marks.dispose());
    window.addEventListener('keydown', (e) => marks.key(e));
    view.onFrame((dt) => {
      marks.spyglass.step();
      marks.step(dt);
    });
    Object.assign(window, { mooblox: liveHandle(sea, { view, player, interaction, store, picker, rewards, sound, portal, arrival, marks }) });
    Object.assign((window as unknown as { mooblox: object }).mooblox, { place: this.id, arrivalGate: () => gate?.probe ?? null });
    scope.defer(() => {
      progress.flush();
      dropEKey();
      delete (window as { mooblox?: unknown }).mooblox;
      delete root.dataset['ready'];
      delete root.dataset['courseid'];
    });
  }

  /** Frees the course: stops its loop, drops its GPU context, sound, listeners and nodes. */
  dispose(): void {
    this.scope?.close();
    this.scope = null;
    this.rig = null;
  }
}

/** `gateway` with the entry's rewards served once, for the first read of them. */
function firstRewards(gateway: PlaceContext['gateway'], entry: CourseEntry): PlaceContext['gateway'] {
  let first = true;
  return Object.assign(Object.create(gateway) as PlaceContext['gateway'], {
    getRewards: (id: number) => (first && id === entry.world.courseId ? ((first = false), Promise.resolve(entry.rewards)) : gateway.getRewards(id)),
  });
}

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
