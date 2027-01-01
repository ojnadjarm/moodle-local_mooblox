import { Box3, Mesh, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AudioEngine, audioFormat } from '../audio/engine';
import { Footfall } from '../audio/cues';
import { Music } from '../audio/music';
import { encodeSound, parseSound, SOUND_PREFERENCE } from '../audio/settings';
import { MUSIC } from '../audio/sounds';
import { preloadAssets } from '../boot/asset-preload';
import { BOOT_MODELS } from '../boot/boot-assets';
import { startAvatarPicker } from '../boot/app';
import { startSea } from '../boot/sea';
import { MARK_PREFERENCE, MarkStore } from '../domain/destination';
import { HubBook } from '../book/hub-book';
import type { PointTarget } from '../interaction/pointing';
import type { Marks } from '../marks/marks';
import { courseTarget, reachable } from '../marks/mark-target';
import { hubChartLink } from '../sea/chart-link';
import { BvhCollider } from '../player/collider';
import { decodeLook, encodeLook } from '../player/look';
import type { Player } from '../player/player';
import type { SeaIsland } from '../sea/sea-life';
import { toPort } from '../sea/harbour';
import { portPoint, type Harbour, type Pose } from '../sea/ports';
import { releaseGpu } from '../shell/gpu-release';
import type { Place, PlaceContext, TravelTo } from '../shell/place';
import { PlaceLoader, type EntryGateway } from '../shell/place-loader';
import type { PlaceScope } from '../shell/place-scope';
import { Sail } from '../sea/boat-motion';
import type { Circle } from '../world/layout';
import { DEFAULT_AVATAR_PICKER_STRINGS } from '../ui/avatar-picker';
import { dropEKey, eKey } from '../ui/e-key';
import { ActivityPrompt } from '../ui/prompt';
import { DEFAULT_SOUND_STRINGS, SoundControl } from '../ui/sound-control';
import { DEFAULT_SCREEN_STRINGS } from '../ui/screen-strings';
import { CAMPUS } from '../world/look';
import { hallCapacity } from '../world/trophy-hall';
import { PLACE_DETAIL } from '../world/scenery';
import { hubTotals, type HubData, type HubGateway } from './courses';
import { CoursePick, pickable } from './course-pick';
import { boardCount, boardRows, DepartureBoard, type BoardRow } from './departure-board';
import { laneClear, plan, type Slot } from './horizon-plan';
import { hubIsland } from './hub-island';
import { groundY, TIERS } from './hub-island-plan';
import { hallWalls, type Tally } from './dragon-egg';
import { inHall } from './dragon-tower';
import { TOWER_Z } from './tower-dragon';
import { MarkBeam } from './mark-beam';
import { ringGuards, RingLight } from './ring-light';
import { pathOrder, type PathOrder } from './path-order';
import { clearGround, HALL_R, HUB_WORLD, hubSpots, REACH, type Spot } from './hub-layout';
import { BOARD_CARDS, buildHubScene, CELL } from './hub-scene';
import type { SignEntry } from './hub-signs';
import { fill, hubStrings, type HubStrings } from './hub-strings';
import { RainbowArches } from './rainbow-arch';
import { ALL_ARCHES, ARCH, archSpot, feet, LOOK_UP_TILT, LOOK_UP_TILT_TALL, lookUp } from './rainbow-arch-plan';
import { ARRIVE } from './portal-gate';
import { awayHops } from '../travel/away';
import { Showcase } from './showcase';
import { DEFAULT_UNLOCK_STRINGS, UnlockCard } from '../ui/unlock-card';
import { courseLockables, unlockWatch } from '../ui/unlocks';
import type { GateSkip, SeaRig } from '../boot/sea-rig';
import { FarBeam, farBeamSpot } from '../travel/far-beam';
import { ARCH_CLEAR, arrivalTint, tintFor } from '../travel/voyage-moments';
import type { VoyageBeats } from '../travel/voyage-beats';

const AVATAR_PREFERENCE = 'local_mooblox_avatar';
/** What the child has of the dragon's egg (server side: `classes/local/egg.php`). */
const EGG_PREFERENCE = 'local_mooblox_egg';
const SAVE_DELAY_MS = 800;
/** Metres from a placeholder within which E (or the prompt) picks it from the boat. */
const ISLET_REACH = 16;
/** How far (m) before the departure board a click walks to. */
const BOARD_FRONT = 2.8;
/** Where a hub Go there hands the helm back: this far short of the course's placeholder, its gate just ahead (m). */
const GO_STOP = 30;
/** How fast (1/s) the camera eases into and out of looking up at an arch ahead. */
const LOOK_RATE = 1.4;
/** How far (m) the boat sails from the arch it came back through before that arch may sink (over 10 courses). */
const KEEP_R = 110;
/** Metres past an arch a voyage under it heads for. */
const THROUGH = 30;
/** How many courses there are, and how many are finished. */
const tallyOf = (courses: HubData['courses']): Tally => ({ all: courses.length, done: courses.filter((c) => c.state === 'done').length });

/** The hub island: the sea's home island with its one port, the student's boat moored, and the hub's fixtures round the quay. */
export class HubPlace implements Place {
  readonly id = 'hub';
  private rig: SeaRig | null = null;
  private scope: PlaceScope | null = null;

  /** `from`: the course the student comes back from: the boat sails out of that course's arch; `foot`: a keeper's hop, landing beside the hub's keeper. */
  constructor(
    readonly from?: number,
    private readonly foot = false,
  ) {}

  get islands(): readonly SeaIsland[] {
    return this.rig?.sea.islands ?? [];
  }

  get ports(): readonly Harbour[] {
    return this.rig?.sea.ports ?? [];
  }

  /** Builds the hub from `local_mooblox_get_hub`; the student starts on the quay facing the sea. */
  async enter(ctx: PlaceContext): Promise<void> {
    const { root, config, assets, scope } = ctx;
    const gateway = ctx.gateway as PlaceContext['gateway'] & HubGateway;
    this.scope = scope;
    const s = hubStrings(config.strings);
    const preloaded = preloadAssets(assets, BOOT_MODELS);
    // The course path orders the courses (path courses first, in path order); without one the site order stays.
    const sent = await gateway.getHub();
    const path = pathOrder(sent);
    const hub = { ...sent, courses: path.courses };
    await preloaded;
    const models = await ctx.models();
    let mouth: Pose = { x: 0, z: 0, yaw: 0 };
    let slots: Slot[] = [];
    let marking: Marks | null = null;
    let pickedNow = (): number | null => null;
    const rocks: Circle[] = [];
    const sound = hubSound(root, assets, config.sound, (v) => gateway.savePreference(SOUND_PREFERENCE, v), config.strings);
    scope.defer(sound.close);
    const rig = await startSea(root, {
      world: HUB_WORLD,
      models,
      assets,
      avatar: config.avatar,
      sound: config.sound,
      boat: config.boat,
      savePreference: (name, value) => gateway.savePreference(name, value),
      store: ctx.progress(HUB_WORLD.courseId),
      audio: () => sound.engine,
      strings: config.strings,
      course: true,
      quay: true,
      homeName: s.hub_port,
      controls: ctx.controls,
      clear: clearGround,
      home: hubIsland({ ...tallyOf(hub.courses), egg: hub.egg }, () => gateway.savePreference(EGG_PREFERENCE, 'hatched')),
      ...(this.foot ? { keeper: 0 } : {}),
      away: awayHops({ hub: () => Promise.resolve(hub), here: 0, hubName: s.hub_port, loader: new PlaceLoader(ctx.gateway), travel: ctx.travel }),
      rocks: (home) => {
        mouth = home.mouth;
        slots = plan(hub.courses, mouth);
        // The boat sails between an arch's feet, never through one: up to 10 courses every arch stands for good, over 10 the horizon keeps the list.
        if (slots.length <= ALL_ARCHES) rocks.push(...slots.flatMap((p) => feet(archSpot(p, mouth))));
        return rocks;
      },
      // Over 10 courses no arch stands until a pick: the horizon stays clear only round the raised one.
      farClear: () => ({ arches: slots.length > ALL_ARCHES ? slots.filter((x) => x.course === pickedNow()) : slots, home: mouth }),
      chart: hubChartLink({ hub, hubName: s.hub_port, slots: () => slots, frame: () => (this.rig ? { hub: this.rig.sea.islands[0]!, mouth } : null), marks: () => marking }),
    });
    this.rig = rig;
    const { view, player, sea } = rig;
    sea.setEarned(hub.boats);
    const words = { ...DEFAULT_SCREEN_STRINGS, ...config.strings };
    sound.control(sea.settings.sound);
    scope.defer(() => {
      view.gate.stop();
      if (document.pointerLockElement) document.exitPointerLock();
      releaseGpu(view.stage.scene, view.stage.renderer);
      view.stage.dispose();
      view.stage.renderer.forceContextLoss();
    });
    view.onFrame((dt) => sound.step(player, dt));

    // The fixtures on the lawns behind the quay, the treasury's models over their plinths.
    const port = sea.ports[0]!;
    const spots = hubSpots(port);
    const down = new Vector3(0, -1, 0);
    // The paving under a fixture, or the hill terrace it stands on.
    const ground = (p: Spot): number => {
      const hit = view.collider.cast?.(new Vector3(p.x, 8, p.z), down, 16);
      return Math.max(groundY(toPort(port, p.x, p.z)), hit ? Math.min(0.6, 8 - hit.distance) : 0);
    };
    const scene = buildHubScene(CAMPUS.palette, spots, ground, view.kit.plastic);
    view.stage.add(scene.group);
    scope.defer(scene.dispose);
    const site = { x: spots.hall.x, z: spots.hall.z, r: HALL_R, face: spots.hall.yaw };
    const showcase = new Showcase(view.kit, hub.badges, site, spots.treasury, () => view.gate.invalidate(), view.stage.renderer.shadowMap.enabled, view.quality.tier === 'high');
    view.stage.add(showcase.group);
    scope.defer(() => showcase.dispose());
    for (const m of [...scene.solids, showcase.hall]) m.updateMatrixWorld(true);
    view.collider.addStatic({ collider: BvhCollider.fromMeshes([...scene.solids, showcase.hall]), bounds: new Box3().setFromObject(scene.group).union(new Box3().setFromObject(showcase.hall)) });
    // The dragon's hall: its walls let the camera through while the child is in it.
    const lawn = { ...portPoint(port, TIERS[0]!.u + TOWER_Z, TIERS[0]!.v), y: TIERS[0]!.y };
    const walls = new Mesh(mergeGeometries(hallWalls())!);
    walls.position.set(lawn.x, lawn.y, lawn.z);
    walls.rotation.y = port.yaw;
    walls.updateMatrixWorld(true);
    view.collider.addStatic({ collider: BvhCollider.fromMeshes([walls]), bounds: new Box3().setFromObject(walls), open: () => inHall(player.body.position.x - lawn.x, player.body.position.z - lawn.z) });
    walls.geometry.dispose();
    // The light's stair and lookout have open sides: a child does not fall off, the camera passes.
    const rails = new Mesh(mergeGeometries(ringGuards())!);
    rails.position.set(port.light.x, 0, port.light.z);
    rails.rotation.y = port.yaw;
    rails.updateMatrixWorld(true);
    view.collider.addStatic({ collider: BvhCollider.fromMeshes([rails]), bounds: new Box3().setFromObject(rails), open: () => true });
    rails.geometry.dispose();
    scene.signs.paint(signs(s, hub, path));
    let clock = 0;
    view.onFrame((dt) => (scene.near(view.stage.camera.position, PLACE_DETAIL[view.quality.tier][1]), showcase.update((clock += dt))));

    // The mark: a board pick is the student's one mark (D15); the gate it raises comes with the horizon.
    const marks = new MarkStore(ctx.mark.value ?? hub.mark, (v) => ((ctx.mark.value = v), gateway.savePreference(MARK_PREFERENCE, v)));
    // Any mark in a course (the course, an island or an activity of it) is that course's pick: its arch is the way there.
    const picked = (): number | null => (marks.mark && marks.mark.kind !== 'hub' ? marks.mark.course : null);
    pickedNow = picked;
    const board = new DepartureBoard(root, s);
    const look = decodeLook(config.avatar, rig.avatars.bodies.map((b) => b.id));
    const picker = startAvatarPicker(view, player, rig.outfitter, look, (l) => gateway.savePreference(AVATAR_PREFERENCE, encodeLook(l)), { ...DEFAULT_AVATAR_PICKER_STRINGS, ...config.strings }, (done) => sea.draw(done));
    picker.setEarned(hub.kids);
    scope.defer(() => (picker.preview.dispose(), sea.closeYard()));
    const busy = (): boolean => board.isOpen || picker.isOpen || book.isOpen;
    const sailOut = (id: number): boolean => {
      const slot = slots.find((p) => p.course === id);
      return !!slot && sea.sailTo(slot.x, slot.z, GO_STOP, horizon.skip(id));
    };
    // A course that cannot be marked (its path's lock) says why on the mark chip; else it is the mark.
    const offer = (id: number): boolean => {
      const row = hub.courses.find((c) => c.id === id);
      return !!row && book.marks.offer(courseTarget(row));
    };
    const book = new HubBook({
      root,
      bag: sea.bag,
      label: words.bag_book,
      hub,
      strings: s,
      store: marks,
      world: (id) => gateway.getWorld(id),
      pause: () => view.gate.pause(),
      resume: () => view.gate.resume(),
      busy: () => board.isOpen || picker.isOpen,
      go: sailOut,
      path,
    });
    marking = book.marks;
    scope.defer(() => book.marks.dispose());
    // The mark leads to the marked course's placeholder; a mark on the hub itself is reached here, one on a course gone or locked is dropped.
    scope.defer(marks.onArrive(() => sea.arrived()));
    marks.leg({ place: 'hub' });
    marks.prune((dest) => reachable(dest, null, hub.courses));
    sea.setAim({
      mark: () => {
        const m = marks.mark;
        if (!m) return null;
        const slot = m.kind === 'hub' ? undefined : slots.find((p) => p.course === m.course);
        return { dest: m, name: book.marks.name() ?? '', ...(slot ? { at: { x: slot.x, z: slot.z, near: ISLET_REACH } } : {}) };
      },
    });
    const openBoard = (): void => {
      if (busy()) return;
      view.gate.pause();
      const go = (id: number): void => void (offer(id) && sailOut(id));
      void board.open(hub.courses, picked, (id) => marks.set({ kind: 'course', course: id }), { tags: path.tags, next: path.next, go }).then(() => view.gate.resume());
    };
    // A click walks to the front of the board, never round its back.
    const front = { x: spots.board.x + Math.sin(spots.board.yaw) * BOARD_FRONT, z: spots.board.z + Math.cos(spots.board.yaw) * BOARD_FRONT };
    const fixtures: { spot: Spot; body: Pick<PointTarget, 'x' | 'y' | 'z' | 'r' | 'up'>; walk?: { x: number; z: number }; name: string; label: string; run: () => void }[] = [
      { spot: spots.board, body: { ...spots.board, y: 1.8, r: 2.4 }, walk: front, name: s.hub_board, label: s.hub_open, run: openBoard },
      { spot: spots.tailor, body: { ...spots.shops.tailor, y: 3, r: 3.6, up: 2.5 }, name: s.hub_tailor, label: s.hub_open, run: () => !busy() && picker.open() },
      { spot: spots.boatyard, body: { ...spots.shops.boatyard, y: 2.8, r: 3.4 }, name: s.hub_boatyard, label: s.hub_open, run: () => !busy() && sea.openYard(true) },
    ];
    const near = (f: (typeof fixtures)[number]): number | null => {
      const b = player.body.position;
      const d = Math.hypot(b.x - f.spot.x, b.z - f.spot.z);
      return d <= REACH && !busy() && sea.mode === 'walk' ? d : null;
    };
    for (const f of fixtures) {
      const prompt = new ActivityPrompt(root, f.run, f.label);
      prompt.element.dataset['fixture'] = f.name;
      let shown = false;
      eKey().add({ distance: () => near(f), run: f.run, prompt });
      sea.pointing.add(() => (sea.mode === 'walk' ? [{ key: `fixture:${f.name}`, name: f.name, ...f.body, run: () => void view.goUse?.(f.walk ?? f.spot, REACH - 0.6, f.run) }] : []));
      view.onFrame(() => {
        const on = near(f) !== null;
        if (on !== shown) prompt.show((shown = on) ? { name: f.name, locked: null, openable: true } : null);
      });
    }
    const loader = new PlaceLoader(gateway as PlaceContext['gateway'] & EntryGateway);
    const horizon = startHorizon(root, rig, hub.courses, boardRows(hub.courses, s, '', path.tags), slots, mouth, marks, picked, s, { rocks, loader, travel: ctx.travel, from: this.from ?? null, engine: sound.engine, path, refuse: offer, beats: ctx.beats });
    scope.defer(horizon.dispose);
    // A voyage opened since the last look is told once: fireworks over its arch, Go there sails to it, the chart plays it.
    const unlock = new UnlockCard(root, { ...DEFAULT_UNLOCK_STRINGS, ...config.strings }, () => sound.engine.play('fanfare'));
    scope.defer(() => unlock.dispose());
    void unlockWatch(gateway, 0, (opened) => {
      for (const o of opened) {
        const slot = slots.find((p) => p.course === o.id);
        unlock.add({
          key: `course:${o.id}`,
          kind: 'course',
          name: o.name,
          shown: () => {
            if (slot) sea.celebrate(slot.x, slot.z);
            sea.chart.reveal({ kind: 'course', course: o.id });
          },
          go: () => {
            marks.set({ kind: 'course', course: o.id });
            sailOut(o.id);
          },
          map: () => {
            sea.chart.setLevel('world');
            sea.openMap(true);
          },
        });
      }
    }).check(courseLockables(hub.courses));

    Object.assign(window, {
      mooblox: Object.assign(Object.create(sea) as object, {
        view,
        player,
        place: 'hub',
        hub: {
          data: hub,
          totals: hubTotals(hub.courses),
          hall: { shown: showcase.shown, capacity: hallCapacity(HALL_R) },
          spots,
          get picked() {
            return picked();
          },
          openBoard,
          rows: (q = '') => boardRows(hub.courses, s, q, path.tags),
          path: { next: path.next, tags: Object.fromEntries(path.tags) },
          horizon: horizon.probe,
          unlocks: () => unlock.probe,
        },
        gate: horizon.gate,
        marks: {
          get mark() {
            return marks.mark;
          },
          leg: () => book.leg(),
          book,
          chip: book.marks.element,
        },
      }),
    });
    scope.defer(() => {
      dropEKey();
      delete (window as { mooblox?: unknown }).mooblox;
      delete root.dataset['ready'];
    });
  }

  /** Frees the hub: stops its loop, drops its GPU context, sound, listeners and nodes. */
  dispose(): void {
    this.scope?.close();
    this.scope = null;
    this.rig = null;
  }
}

/**
 * The horizon: a rainbow arch per course on `slots` (all up to 10, over 10 the picked one), and the ways to one: a tap on an
 * arch sails there, E alongside picks it, the bow held on one (up to 10 courses). Afloat, the camera looks up
 * as the boat heads for an arch, so the arch, its clouds and the name frame the boat.
 */
function startHorizon(
  root: HTMLElement,
  rig: SeaRig,
  courses: HubData['courses'],
  rows: readonly BoardRow[],
  slots: readonly Slot[],
  mouth: Pose,
  marks: MarkStore,
  picked: () => number | null,
  s: HubStrings,
  ways: { rocks: Circle[]; loader: PlaceLoader; travel: (to: TravelTo) => void; from: number | null; engine: AudioEngine; path: PathOrder; refuse: (course: number) => void; beats: VoyageBeats },
) {
  const { view, sea, player } = rig;
  const { rocks, loader, travel, engine, beats } = ways;
  const byId = new Map(courses.map((c) => [c.id, c]));
  const rowOf = new Map(rows.map((r) => [r.id, r]));
  const arches = new RainbowArches(slots, mouth, {
    name: (c) => rowOf.get(c)?.name ?? '',
    state: (c) => byId.get(c)?.state ?? 'open',
    tag: (c) => {
      const t = ways.path.tags.get(c);
      return t ? { text: t === 'next' ? s.hub_next : s.hub_later, next: t === 'next' } : null;
    },
  });
  view.stage.add(arches.group);
  // The harbour light on the lagoon's arm lights the way to the marked course's arch.
  const beam = new MarkBeam(sea.ports[0]!.light);
  const ring = new RingLight(sea.ports[0]!, tallyOf(courses), view.kit);
  view.stage.add(beam.group);
  view.stage.add(ring.group);
  // The picked course's own lighthouse, seen first through the haze past its arch once the course is ready.
  const far = new FarBeam();
  view.stage.add(far.group);
  // The names are painted at once in the fallback font and again once the page's font is in.
  void document.fonts?.ready.then(() => {
    arches.repaint();
    view.gate.invalidate();
  });
  const open = (course: number): boolean => pickable(byId.get(course)?.state ?? 'locked');
  const pick = (course: number): void => {
    if (!open(course)) return ways.refuse(course);
    marks.set({ kind: 'course', course });
    view.gate.invalidate();
  };
  // The picked course loads while the student sails to its arch; clearing the pick drops the load. A pick is a voyage: its reveal is told.
  const voyage = (quiet: boolean): void => {
    const c = picked();
    far.show(null);
    if (c === null || !open(c)) return beats.end();
    beats.begin(`course:${c}`, quiet);
    beats.request('reveal', () => beam.swing(ring.yaw));
  };
  loader.want(open(picked() ?? -1) ? picked() : null);
  // Back by boat: the sky turns as the student sails in.
  if (beats.arriving('hub')) beats.request('tint', () => tintFor(sea, arrivalTint(0)));
  else voyage(true);
  const offMark = marks.onChange(() => {
    loader.want(open(picked() ?? -1) ? picked() : null);
    voyage(false);
    view.gate.invalidate();
  });
  // Sailing out under an open course's arch crosses into that course (heading for it picked it, up to 10 courses); so does Skip.
  let crossing = false;
  const cross = (course: number): void => {
    if (crossing || !open(course)) return;
    crossing = true;
    if (picked() !== course) pick(course);
    engine.play('warp');
    beats.cross();
    travel({ kind: 'course', course, entry: loader.take(course) });
  };
  /** Skip for a voyage to `course`'s arch: offered once its beat is told, it crosses at once. */
  const skip = (course: number): GateSkip => ({ ready: () => beats.has('skip') && beats.to === `course:${course}`, run: () => cross(course) });
  arches.onCross = (course, way) => {
    if (way === 1) cross(course);
  };
  // Back from a course: the boat sails out of that course's arch, its portal still shining.
  let keep = ways.from;
  const back = keep === null ? null : arches.spot(keep);
  if (back) {
    arches.stand(back.course);
    const dir = { x: Math.sin(back.yaw), z: Math.cos(back.yaw) };
    sea.place(back.x + dir.x * ARRIVE.behind, back.z + dir.z * ARRIVE.behind, back.yaw, Sail.cruise);
    arches.portal.set(back, ARRIVE.glow);
  }

  // A click or tap on an arch (its clouds, its name or its pin) marks its course and sails there, the boat boarded first from the shore.
  const sailUnder = (course: number): void => {
    const a = arches.spot(course);
    if (!open(course)) return ways.refuse(course);
    if (picked() !== course) pick(course);
    if (a) sea.sailTo(a.x - Math.sin(a.yaw) * THROUGH, a.z - Math.cos(a.yaw) * THROUGH, 0, skip(course));
  };
  // On several paths the student chooses: no Next course leads before a pick.
  const only = ways.path.next.length === 1 ? ways.path.next[0] : null;
  const offTaps = sea.pointing.add(() =>
    arches.standing.map((a) => ({
      key: `course:${a.course}`,
      name: fill(s.hub_sail_to, { course: rowOf.get(a.course)?.name ?? '' }),
      x: a.x, y: ARCH.r, z: a.z, r: ARCH.r, pinY: ARCH.r * 0.7, sign: arches.sign(a),
      ...(a.course === (picked() ?? only) && open(a.course) ? { lead: { own: picked() !== null, sail: { name: rowOf.get(a.course)?.name ?? '', run: () => sailUnder(a.course) } } } : {}),
      hit: (ray) => {
        const h = arches.hit(ray);
        return h?.course === a.course ? h.distance : null;
      },
      run: () => sailUnder(a.course),
    })),
  );

  // From the boat: E or the prompt picks the arch alongside.
  const alongside = (): { course: number; d: number } | null => {
    if (sea.mode !== 'sail') return null;
    let best: { course: number; d: number } | null = null;
    for (const a of arches.standing) {
      const d = Math.hypot(sea.boat.x - a.x, sea.boat.z - a.z);
      if (d <= ISLET_REACH && open(a.course) && a.course !== picked() && (!best || d < best.d)) best = { course: a.course, d };
    }
    return best;
  };
  const pickAlongside = (): void => {
    const a = alongside();
    if (a) pick(a.course);
  };
  const islet = new ActivityPrompt(root, pickAlongside, s.hub_pick);
  islet.element.dataset['fixture'] = 'placeholder';
  const offE = eKey().add({ distance: () => alongside()?.d ?? null, run: pickAlongside, prompt: islet });

  // The look-up: an eased share of the way from the student's own tilt down to near level; their own drags keep counting.
  const camera = player.camera;
  let look = 0;
  let lifted = 0;
  const rules = new CoursePick(mouth, open);
  let isletShown: number | null = null;
  view.onFrame((dt) => {
    const afloat = sea.mode === 'sail';
    const boat = { x: sea.boat.x, z: sea.boat.z, yaw: sea.boat.yaw, afloat };
    const heading = rules.step(dt, boat, slots, marks.mark !== null);
    if (heading) pick(heading.course);
    const a = alongside()?.course ?? null;
    if (a !== isletShown) {
      isletShown = a;
      islet.show(a === null ? null : { name: rowOf.get(a)!.name, locked: null, openable: true });
    }
    if (keep !== null && back && Math.hypot(boat.x - back.x, boat.z - back.z) > KEEP_R) keep = null;
    if (arches.update(dt, picked(), ways.path.next, afloat ? boat : null, keep)) view.gate.invalidate();
    if (slots.length > ALL_ARCHES) {
      rocks.length = 0;
      for (const a of arches.standing) if ((arches.state(a.course)?.rise ?? 0) > 0.5) rocks.push(...feet(a));
    }
    const own = camera.tilt + lifted;
    const want = afloat ? lookUp(view.stage.camera.position, sea.boat.yaw, arches.standing) : 0;
    look += (want - look) * (1 - Math.exp(-LOOK_RATE * dt));
    lifted = look * Math.max(0, own - (view.stage.camera.aspect < 1 ? LOOK_UP_TILT_TALL : LOOK_UP_TILT));
    camera.tilt = own - lifted;
    const mark = picked() === null ? null : arches.spot(picked()!);
    beam.aim(mark ? { x: mark.x, y: ARCH.r * 0.55, z: mark.z } : null);
    // The voyage's beats: the course's lighthouse once it is ready, Skip on an autopilot to its arch; none at the arch itself.
    const c = picked();
    if (mark && c !== null && beats.leg === 'out' && loader.ready(c)) {
      beats.request('beam', () => far.show(farBeamSpot(mark)));
      if (sea.autopilot) beats.request('skip', () => undefined);
    }
    beats.step(dt, !mark || Math.hypot(boat.x - mark.x, boat.z - mark.z) > ARCH_CLEAR);
    beam.update(dt);
    ring.update(dt, mark ? beam.yaw : null);
    far.update(dt);
  });

  return {
    skip,
    /** The far lighthouse's light (probes). */
    far,
    gate: {
      /** Arches standing for the marked course (0 or 1), and that course. */
      get raised() {
        const c = picked();
        return c !== null && arches.courses.includes(c) ? 1 : 0;
      },
      get course() {
        return picked();
      },
      /** The course loading for the crossing, the lit portal and how lit, whether the boat has crossed. */
      get loading() {
        return loader.course;
      },
      get portal() {
        return { course: arches.portal.course, glow: arches.portal.glow };
      },
      get crossed() {
        return crossing;
      },
      /** Sails the boat out under the marked course's arch (probes). */
      autopilot: (): boolean => {
        const a = picked() === null ? null : arches.spot(picked()!);
        if (!a) return false;
        return sea.sailTo(a.x - Math.sin(a.yaw) * THROUGH, a.z - Math.cos(a.yaw) * THROUGH, 0);
      },
    },
    probe: {
      slots,
      mouth,
      arches,
      name: (course: number) => rowOf.get(course)?.name ?? '',
      trophies: (course: number) => rowOf.get(course)?.trophies ?? 0,
      get courses() {
        return arches.courses;
      },
      get look() {
        return look;
      },
      get beam() {
        return beam.group.visible;
      },
      pick,
      lane: (course: number) => laneClear(slots, course, mouth),
    },
    dispose: (): void => {
      offMark();
      offE();
      offTaps();
      islet.element.remove();
      arches.dispose();
      beam.dispose();
      ring.dispose();
      far.dispose();
    },
  };
}

/** The atlas: the board's first course cards and title, the treasury's four plaques, the tailor's and boatyard's names. */
function signs(s: HubStrings, hub: HubData, path: PathOrder): SignEntry[] {
  const out: SignEntry[] = Array.from({ length: CELL.boatyard + 1 }, () => ({ kind: 'blank' }) as const);
  const rows = [...boardRows(hub.courses, s, '', path.tags)];
  // On several paths the few cards start with each path's Next.
  if (path.next.length > 1) rows.sort((a, b) => Number(b.tag === 'next') - Number(a.tag === 'next'));
  rows.slice(0, BOARD_CARDS).forEach((r, i) => {
    const tag = r.tag === 'next' ? s.hub_next : r.isNew ? s.hub_new : '';
    out[CELL.cards + i] = { kind: 'pad', name: r.name, status: r.status, progress: r.progress, completed: r.state === 'done', isNew: tag, gems: r.gems, trophies: r.trophies };
  });
  out[CELL.title] = { kind: 'display', title: s.hub_board_title, value: boardCount(s, hub.courses.length), sub: '' };
  const t = hubTotals(hub.courses);
  out[CELL.treasury] = { kind: 'display', title: s.hub_gems, value: String(t.gems), sub: '' };
  out[CELL.treasury + 1] = { kind: 'display', title: s.hub_crystals, value: String(t.crystals), sub: '' };
  out[CELL.treasury + 2] = { kind: 'display', title: s.hub_stars, value: String(t.stars), sub: '' };
  out[CELL.treasury + 3] = { kind: 'display', title: fill(s.hub_level, { level: t.level }), value: fill(s.hub_xp, { xp: t.xp }), sub: `${s.hub_trophies}: ${hub.badges.length}` };
  out[CELL.tailor] = { kind: 'display', title: s.hub_tailor, value: s.hub_tailor_sub, sub: '' };
  out[CELL.boatyard] = { kind: 'display', title: s.hub_boatyard, value: s.hub_boatyard_sub, sub: '' };
  return out;
}

/** The hub's sound: its own engine, the hub lullaby, steps and jumps, the mute and volume control; `close` stops it all. */
function hubSound(root: HTMLElement, assets: string, stored: string, save: (v: string) => Promise<void>, strings: Readonly<Record<string, string>>) {
  let sound = parseSound(stored);
  const mix = { on: sound.on, volume: sound.volume, video: false, panel: false, hidden: document.hidden };
  const engine = new AudioEngine(assets, audioFormat(document.createElement('audio')), mix);
  const music = new Music(engine);
  const unlock = (): void => {
    if (!engine.unlock()) return;
    for (const type of ['pointerdown', 'keydown', 'touchend'] as const) window.removeEventListener(type, unlock, true);
    music.setPaused(!engine.audible);
    music.play(MUSIC.hub);
  };
  for (const type of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(type, unlock, true);
  const remix = (change: Partial<typeof mix>): void => {
    Object.assign(mix, change);
    engine.setMix(mix);
    music.setPaused(!engine.audible);
  };
  document.addEventListener('visibilitychange', () => remix({ hidden: document.hidden }));
  let saving = 0;
  const control = (host: HTMLElement): void => void new SoundControl(host, sound, { ...DEFAULT_SOUND_STRINGS, ...strings }, (next) => {
    sound = next;
    remix({ on: next.on, volume: next.volume });
    window.clearTimeout(saving);
    saving = window.setTimeout(() => void save(encodeSound(next)).catch((e: unknown) => console.warn('mooblox: saving the sound choice failed', e)), SAVE_DELAY_MS);
  });
  root.addEventListener('click', (e) => e.target instanceof Element && e.target.closest('button') && engine.play('click'), true);
  const footfall = new Footfall();
  return {
    engine,
    /** Puts the mute and volume control in `host` (the bag). */
    control,
    /** Steps and landings of `player` over `dt` seconds. */
    step: (player: Player, dt: number): void => {
      const b = player.body.position;
      const step = footfall.update(b.x, b.z, player.body.onGround, dt);
      if (step === 'step') engine.play('step-stone');
      else if (step === 'land') engine.play('land');
    },
    close: (): void => {
      window.clearTimeout(saving);
      music.stop();
      engine.close();
    },
  };
}

