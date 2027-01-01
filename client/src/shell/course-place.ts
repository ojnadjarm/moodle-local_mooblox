import { CourseStore } from '../state/course-store';
import { createOpenerRegistry } from '../interaction/catalog';
import { decodeLook, encodeLook } from '../player/look';
import { DEFAULT_AVATAR_PICKER_STRINGS } from '../ui/avatar-picker';
import { preloadAssets } from '../boot/asset-preload';
import { BOOT_MODELS } from '../boot/boot-assets';
import { startActivities, startAvatarPicker } from '../boot/app';
import { courseUrl, fallbackStrings, showFallback } from '../ui/world-fallback';
import { watchContext } from '../world/context-watch';
import { liveHandle } from '../boot/live-handle';
import { startRewards } from '../boot/rewards';
import { startSound, type SoundRuntime } from '../boot/sound';
import { startSea } from '../boot/sea';
import type { SeaRig, SeaStay } from '../boot/sea-rig';
import type { SeaIsland } from '../sea/sea-life';
import type { Harbour } from '../sea/ports';
import { DEFAULT_SCREEN_STRINGS } from '../ui/screen-strings';
import { dropEKey, eKey } from '../ui/e-key';
import { ActivityPrompt } from '../ui/prompt';
import { REACH } from '../hub/hub-layout';
import { MARK_PREFERENCE } from '../domain/destination';
import type { HubData } from '../hub/courses';
import { CourseGate } from '../hub/course-gate';
import { hubStrings } from '../hub/hub-strings';
import { awayHops } from '../travel/away';
import { sharedPrep } from '../world/build-worker';
import type { Circle } from '../world/layout';
import { CourseMarking } from '../marks/course-marking';
import { courseChartLink } from '../sea/chart-link';
import type { Place, PlaceContext } from './place';
import { PlaceLoader, type CourseEntry } from './place-loader';
import type { PlaceScope } from './place-scope';
import { releaseGpu } from './gpu-release';
import { PortalGate, portalArrival } from '../hub/portal-gate';
import { islandTarget } from '../marks/mark-target';
import { DEFAULT_UNLOCK_STRINGS, UnlockCard, type UnlockNotice } from '../ui/unlock-card';
import { courseLockables, islandLockables, unlockWatch } from '../ui/unlocks';
import { nextCourses, pathDone } from '../travel/path-voyage';
import { courseProgress, courseShare, GrowingPort } from '../travel/growing-port';
import { arrivalTint, tintFor } from '../travel/voyage-moments';
import { nextActivity } from '../domain/next-step';
import type { WorldData } from '../domain/types';
import { fill } from '../hub/hub-strings';

const AVATAR_PREFERENCE = 'local_mooblox_avatar';
/** sessionStorage key of the courses whose Sail on card was told in this tab (a reload stays quiet). */
const SAILED_KEY = 'mooblox-sailed';
const SAILED = new Set<number>();

/** A course as a place: its islands on the sea with activities, rewards, book and sound wired on (today's course world). */
export class CoursePlace implements Place {
  readonly id: string;
  private rig: SeaRig | null = null;
  private scope: PlaceScope | null = null;

  /**
   * `entry`: the course already fetched (a crossing); `portal`: the student sails out of a portal off the central port;
   * `foot`: a keeper's hop, landing beside the keeper of the entry's island; `stay`: the course built again, the kid on that spot.
   */
  constructor(
    readonly courseid: number,
    private readonly via: { readonly entry?: CourseEntry; readonly portal?: boolean; readonly foot?: boolean; readonly stay?: SeaStay } = {},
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
    const { entry, portal: viaPortal = false, foot = false, stay } = this.via;
    const gateway = entry ? firstRewards(ctx.gateway, entry) : ctx.gateway;
    const preloaded = preloadAssets(assets, BOOT_MODELS);
    const fallback = (): HTMLElement => showFallback(root, courseUrl(config.wwwroot, courseid), fallbackStrings(config.strings));
    const store = new CourseStore();
    store.set(entry?.world ?? (await gateway.getWorld(courseid)));
    root.dataset['courseid'] = String(courseid);
    // The islands are laid out in the build worker while the models load.
    const laid = sharedPrep()?.layOut(store.world!, false).catch(() => null);
    await preloaded;
    const models = await ctx.models();
    const progress = ctx.progress(courseid, entry?.sea);
    // A course whose islands change is built again in this page, the kid on the same spot; a lost GPU context reloads the page.
    let restarting = false;
    const rebuild = (): void => {
      if (restarting) return;
      restarting = true;
      progress.flush();
      ctx.travel({ kind: 'course', course: courseid, entry: ctx.gateway.enterCourse(courseid), stay: this.stay() });
    };
    const reloadOnContextLoss = (): void => ((restarting = true), progress.flush(), location.reload());
    let sound: SoundRuntime | null = null;
    let marking: CourseMarking | null = null;
    const s = hubStrings(config.strings);
    let hubData: Promise<HubData> | null = null;
    const hub = (): Promise<HubData> => (hubData ??= ctx.gateway.getHub().catch((e: unknown) => ((hubData = null), Promise.reject(e))));
    const loader = new PlaceLoader(ctx.gateway);
    const rocks: Circle[] = [];
    let gateAt = (): { x: number; z: number; yaw: number } | null => null;
    const rig = await startSea(root, {
      world: store.world!,
      ...(laid ? { laid } : {}),
      models,
      assets,
      avatar: config.avatar,
      sound: config.sound,
      boat: config.boat,
      savePreference: (name, value) => gateway.savePreference(name, value),
      store: progress,
      audio: () => sound?.engine ?? null,
      strings: config.strings,
      restructured: rebuild,
      course: true,
      markIsland: (island) => marking?.island(island),
      controls: ctx.controls,
      chart: courseChartLink({ course: courseid, hubName: s.hub_port, hub, world: () => store.world!, marks: () => marking?.marks ?? null, where: () => marking?.where() ?? null }),
      ...(stay ? { stay } : {}),
      homeSigns: { name: store.world!.courseName, yard: s.hub_boatyard, tailor: s.hub_tailor },
      ...(foot ? { keeper: entry?.sectionid ?? 0 } : {}),
      rocks: () => rocks,
      farClear: () => ({ arches: [gateAt() ?? []].flat(), home: null }),
      away: awayHops({ hub, here: courseid, hubName: s.hub_port, loader, travel: ctx.travel }),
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
      restored: reloadOnContextLoss,
    }));
    const look = decodeLook(config.avatar, avatars.bodies.map((b) => b.id));
    const course = { store, gateway };
    const interaction = startActivities(view, player, createOpenerRegistry(gateway), course, config.strings);
    const strings = config.strings;
    const words = { ...DEFAULT_SCREEN_STRINGS, ...strings };
    const keep = (l: typeof look) => gateway.savePreference(AVATAR_PREFERENCE, encodeLook(l));
    const picker = startAvatarPicker(view, player, dressed, look, keep, { ...DEFAULT_AVATAR_PICKER_STRINGS, ...strings }, (done) => sea.draw(done));
    scope.defer(() => (picker.preview.dispose(), sea.closeYard()));
    // The main island's small shops: the Tailor opens the look, the Boatyard the boat (as the hub's shops do).
    for (const shop of sea.home ? [{ at: sea.home.tailor.door, body: sea.home.tailor, name: s.hub_tailor, run: () => picker.open() }, { at: sea.home.yard.door, body: sea.home.yard, name: s.hub_boatyard, run: () => sea.openYard(true) }] : []) {
      const near = (): number | null => {
        const b = player.body.position;
        const d = Math.hypot(b.x - shop.at.x, b.z - shop.at.z);
        return d <= REACH && !picker.isOpen && sea.mode === 'walk' ? d : null;
      };
      const run = (): void => void (near() !== null && shop.run());
      const prompt = new ActivityPrompt(root, run, s.hub_open);
      prompt.element.dataset['fixture'] = shop.name;
      let shown = false;
      eKey().add({ distance: near, run, prompt });
      sea.pointing.add(() => (sea.mode === 'walk' && sea.current === 0 ? [{ key: `shop:${shop.name}`, name: shop.name, x: shop.body.x, y: 2, z: shop.body.z, r: 2.3, run: () => void view.goUse?.(shop.at, 1.4, shop.run) }] : []));
      view.onFrame(() => {
        const on = near() !== null;
        if (on !== shown) prompt.show((shown = on) ? { name: shop.name, locked: null, openable: true } : null);
      });
    }
    const rewards = await startRewards(view, interaction, { gateway, courseId: courseid, userId: config.userid, strings, assets, player, outfitter: dressed, picker, course: store, petPerch: () => sea.petPerch() });
    const counters = (): void => {
      sea.setRewards(!!rewards.store.rewards?.enabled);
      sea.setEarned(rewards.store.rewards?.boats ?? []);
      picker.setEarned(rewards.store.rewards?.kids ?? []);
    };
    counters();
    rewards.store.subscribe(counters);
    sound = startSound(view, player, { assets, stored: config.sound, gateway, strings, store, rewards: rewards.store, collectibles: () => rewards.collectibles, goal: () => rewards.goal, badges: rewards.badges });
    const audio = sound;
    scope.defer(() => {
      audio.music.stop();
      audio.engine.close();
    });
    let gate: PortalGate | null = null;
    if (viaPortal) {
      gate = portalArrival(sea, sea.ports[0]!);
      // The boat sails on in and docks by itself, unless the kid steers.
      sea.sailToIsland(0);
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
      stored: ctx.mark.value ?? config.mark,
      save: (v) => ((ctx.mark.value = v), gateway.savePreference(MARK_PREFERENCE, v)),
      world: () => store.world!,
      islands: () => sea.islands,
      drawn: (i) => sea.drawn(i),
      camera: view.stage.camera,
      redraw: () => view.gate.invalidate(),
      kid: () => player.body.position,
      boat: () => sea.boat,
      walking: () => sea.mode === 'walk',
      at: () => interaction.nearId,
      interaction,
      book: interaction.book,
      hub,
      aim: (a) => sea.setAim(a),
      arrived: () => sea.arrived(),
      gateAt: () => gateAt(),
    }));
    scope.defer(() => marks.dispose());
    // The way out by boat: a pick of the hub or another course raises its arch off the port; the Lobby in the bag picks the hub.
    const out = new CourseGate({ root, view, sea, course: courseid, marks: marks.marks, hub, strings: s, book: interaction.book, loader, travel: ctx.travel, engine: () => audio.engine, rocks, beats: ctx.beats });
    gateAt = () => out.probe.spot;
    scope.defer(() => out.dispose());
    view.onFrame((dt) => out.step(dt));
    sea.bag.add('hub', words.bag_lobby, () => out.goHub(), words.bag_lobby_label);
    const glass = sea.bag.add('spyglass', words.bag_spyglass, () => marks.spyglass.toggle());
    let afloat: boolean | null = null;
    view.onFrame(() => {
      if (afloat !== (afloat = sea.mode === 'sail')) glass.show(afloat);
    });
    window.addEventListener('keydown', (e) => marks.key(e));
    // Unlocks: an island or a voyage that opened since the last look (this visit or the last) is told once, played on the chart.
    const unlock = new UnlockCard(root, { ...DEFAULT_UNLOCK_STRINGS, ...strings }, (kind) => kind !== 'arrive' && audio.engine.play('fanfare'));
    scope.defer(() => unlock.dispose());
    // A finish show goes first: it waits for the rewards, the arrival and a card on the screen, and the new cards wait for it.
    unlock.held = () => sea.finish.pending;
    sea.finish.ready = () => !rewards.busy && gate === null && out.clear && !picker.isOpen && unlock.probe.shown === null;
    view.onFrame(() => unlock.step());
    // The growing port: pennants and lit lanterns on the central port, as many as the student has done of the course.
    const dress = new GrowingPort(sea.ports[0]!, courseShare(store.world!), view.kit.scenery);
    view.stage.add(dress.group);
    scope.defer(() => dress.dispose());
    scope.defer(store.subscribe((w) => dress.set(courseShare(w))));
    // Arrived by boat (plan L11): the sky turns, the arrival card (queued with the unlock cards), the port grows; never at the arch.
    const beats = ctx.beats;
    if (viaPortal && beats.arriving(this.id)) {
      beats.request('tint', () => tintFor(sea, arrivalTint(courseid)));
      beats.request('card', () => unlock.add(arrivalNotice(store.world!, strings)));
      beats.request('port', () => dress.grow());
    }
    view.onFrame((dt) => {
      if (dress.update(dt)) view.gate.invalidate();
      beats.step(dt, gate === null && out.clear);
    });
    const islandOf = (section: number): number => sea.islands.findIndex((i) => i.section?.id === section);
    const tellIsland = (o: { readonly id: number; readonly name: string }): void => {
      const i = islandOf(o.id);
      if (i < 0) return;
      unlock.add({
        key: `island:${o.id}`,
        kind: 'island',
        name: o.name,
        shown: () => {
          if (sea.finish.island !== i) sea.celebrate(sea.islands[i]!.x, sea.islands[i]!.z);
          sea.chart.reveal({ kind: 'island', island: i });
        },
        go: () => {
          const t = islandTarget(store.world!, o.id);
          if (t) marks.marks.offer(t);
          sea.sailToIsland(i);
        },
        map: () => {
          sea.chart.setLevel('course');
          sea.openMap(true);
        },
      });
    };
    const islands = unlockWatch(ctx.gateway, courseid, (opened) => opened.forEach(tellIsland));
    // A section that comes into the course open (revealed or added) is a new island, told like an unlock (T2807).
    const known = new Set(store.world!.sections.map((x) => x.id));
    // Sail on (plan LP): once the path counts this course done, a card offers its next course(s), once a page; it stands for their unlock.
    const sailable = (h: HubData) => (sailed(courseid) || !pathDone(h.paths, courseid) ? [] : nextCourses(h.paths, courseid).filter((n) => n.enter));
    let latest: HubData | null = null;
    const opened = new Set<number>();
    const sailOn = (h: HubData): void => {
      const next = sailable(h);
      if (next.length) sailed(courseid, true);
      for (const n of next) {
        unlock.add({
          key: `sail:${n.course}`,
          kind: 'sail',
          name: n.name,
          ...(opened.has(n.course) ? { shown: () => sea.chart.reveal({ kind: 'course', course: n.course }) } : {}),
          go: () => out.go(n.course),
          map: () => {
            sea.chart.setLevel('world');
            sea.openMap(true);
          },
        });
      }
    };
    const voyages = unlockWatch(ctx.gateway, 0, (unlocked) => {
      for (const o of unlocked) {
        if (latest && sailable(latest).some((n) => n.course === o.id)) {
          opened.add(o.id);
          continue;
        }
        unlock.add({
          key: `course:${o.id}`,
          kind: 'course',
          name: o.name,
          shown: () => sea.chart.reveal({ kind: 'course', course: o.id }),
          go: () => out.go(o.id),
          map: () => {
            sea.chart.setLevel('world');
            sea.openMap(true);
          },
        });
      }
    });
    void islands.check(islandLockables(store.world!));
    hub().then((h) => (marks.prune(h), (latest = h), voyages.check(courseLockables(h.courses)).then(() => sailOn(h))), () => undefined);
    // A change in the course (an activity done here or on its page) may open an island here or another course.
    scope.defer(
      store.subscribe((w) => {
        // A course that changed shape starts the page again, which tells what opened.
        if (restarting) return;
        for (const x of w.sections) {
          if (known.has(x.id)) continue;
          known.add(x.id);
          if (x.available) tellIsland(x);
        }
        marks.prune(null);
        void islands.check(islandLockables(w));
        hubData = null;
        hub().then(
          (h) => {
            out.refresh(h);
            marks.prune(h);
            latest = h;
            return voyages.check(courseLockables(h.courses)).then(() => sailOn(h));
          },
          () => undefined,
        );
      }),
    );
    view.onFrame((dt) => {
      marks.spyglass.step();
      marks.step(dt);
    });
    Object.assign(window, { mooblox: liveHandle(sea, { view, player, interaction, store, picker, rewards, sound, marks }) });
    Object.assign((window as unknown as { mooblox: object }).mooblox, { place: this.id, arrivalGate: () => gate?.probe ?? null, out: () => out.probe, port: () => dress.probe, unlocks: () => unlock.probe });
    scope.defer(() => {
      progress.flush();
      dropEKey();
      delete (window as { mooblox?: unknown }).mooblox;
      delete root.dataset['ready'];
      delete root.dataset['courseid'];
    });
  }

  /** Where the kid stands, for the course built again: on foot their spot on the island, afloat the step of the port last left. */
  private stay(): SeaStay {
    const r = this.rig;
    const i = r?.sea.current ?? 0;
    const island = r?.sea.islands[i];
    if (!r || !island) return { section: 0, dx: 0, dz: 0, yaw: 0 };
    const at = r.sea.mode === 'walk' ? r.sea.stand : r.sea.ports[i]!.step;
    const yaw = r.sea.mode === 'walk' ? r.player.avatar.root.rotation.y : r.sea.ports[i]!.yaw + Math.PI;
    return { section: i === 0 ? 0 : (island.section?.id ?? -i), dx: at.x - island.x, dz: at.z - island.z, yaw };
  }

  /** Frees the course: stops its loop, drops its GPU context, sound, listeners and nodes. */
  dispose(): void {
    this.scope?.close();
    this.scope = null;
    this.rig = null;
  }
}

/** The arrival card of `world`: the course, how far the student got, and Next only with a guide. */
export function arrivalNotice(world: WorldData, strings: Readonly<Record<string, string>>): UnlockNotice {
  const { done, total } = courseProgress(world);
  const next = nextActivity(world);
  return {
    key: `arrive:${world.courseId}`,
    kind: 'arrive',
    name: world.courseName,
    ...(total ? { progress: { text: fill(strings['arrive_progress'] ?? '{done} of {total} activities done', { done, total }), share: done / total } } : {}),
    ...(next ? { next: fill(strings['arrive_next'] ?? 'Next: {activity}', { activity: next.name }) } : {}),
  };
}

/** `gateway` with the entry's rewards served once, for the first read of them. */
function firstRewards(gateway: PlaceContext['gateway'], entry: CourseEntry): PlaceContext['gateway'] {
  let first = true;
  return Object.assign(Object.create(gateway) as PlaceContext['gateway'], {
    getRewards: (id: number) => (first && id === entry.world.courseId ? ((first = false), Promise.resolve(entry.rewards)) : gateway.getRewards(id)),
  });
}

/** Whether the Sail on card of `course` was told in this tab; `told` records it. */
function sailed(course: number, told = false): boolean {
  if (told) SAILED.add(course);
  try {
    const seen = JSON.parse(sessionStorage.getItem(SAILED_KEY) ?? '[]') as number[];
    if (told && !seen.includes(course)) sessionStorage.setItem(SAILED_KEY, JSON.stringify([...seen, course]));
    return SAILED.has(course) || seen.includes(course);
  } catch {
    return SAILED.has(course);
  }
}
