import { Box3, Fog, Group, Mesh, Vector3, type Object3D, type ShaderMaterial } from 'three';
import { AudioEngine, audioFormat } from '../audio/engine';
import { isJump } from '../audio/cues';
import { Music } from '../audio/music';
import { parseSound } from '../audio/settings';
import { MUSIC, type SfxId } from '../audio/sounds';
import { CompletionTracking, isDone, type Section, type WorldData } from '../domain/types';
import { FrameBudget } from '../perf/frame-budget';
import { pixelRatio, QUALITY } from '../perf/quality';
import { Outfitter } from '../player/attachments';
import { AvatarKit, type AvatarFactory } from '../player/avatar-kit';
import { SEAT } from '../player/clips';
import { BvhCollider } from '../player/collider';
import { CompositeCollider, type ColliderPart } from '../player/composite-collider';
import { Dust } from '../player/dust';
import { FollowCamera } from '../player/follow-camera';
import { CombinedInput, GatedInput, KeyboardInput, type InputSource } from '../player/input';
import { decodeLook } from '../player/look';
import { MouseLook } from '../player/mouse-look';
import { Player } from '../player/player';
import { nextActivity } from '../tutor/scripted-tutor';
import { eKey } from '../ui/e-key';
import { ActivityPrompt } from '../ui/prompt';
import { TouchControls } from '../ui/touch-controls';
import { sharedPrep } from '../world/build-worker';
import { designWorld, WATER_Y, type District } from '../world/dressing';
import { Fireworks } from '../world/fireworks';
import { GpuWarmup } from '../world/gpu-warmup';
import { HAZE_BAND, HallwayLog } from '../world/hallway';
import { Haze, installHaze } from '../world/haze';
import { IslandBuilder } from '../world/island-builder';
import { IslandLayout } from '../world/island-layout';
import { setWakes, withWake, type Sleeper } from '../world/island-wake';
import type { Circle, WorldLayout } from '../world/layout';
import { startLife } from '../world/life';
import { CAMPUS } from '../world/look';
import { MaterialKit } from '../world/material-kit';
import type { ModelLibrary } from '../world/model-library';
import { createPropRegistry } from '../world/props/catalog';
import { PropsLayer } from '../world/props/props-layer';
import { CanvasSignPainter } from '../world/props/sign-painter';
import { buildGlow, cullDistricts, DETAIL_DISTANCE, DistrictBuild, MINOR_DISTANCE } from '../world/scenery';
import { DistrictStreamer } from '../world/district-streamer';
import { Stage } from '../world/stage';
import type { WorldView } from './app';
import { bootTier } from './app';
import { Boat } from '../sea/boat';
import { decodeBoat, encodeBoat, type BoatLook } from '../sea/boat-look';
import { boatAt, Sail, sail, wrap, type SailEvents } from '../sea/boat-motion';
import { Boatyard } from '../sea/boatyard';
import { chartPieces, treasureSpot, TreasureRings, type Treasure } from '../sea/chart';
import { currentEdges, Currents, flowAt, routeAround, type Current } from '../sea/currents';
import { Dolphins } from '../sea/dolphins';
import { FishSchools } from '../sea/fish-schools';
import { FishingView } from '../sea/fishing-view';
import { Gulls } from '../sea/gulls';
import { jettyDistrict } from '../sea/jetty';
import { Lighthouses, type Light } from '../sea/lighthouses';
import { Pickups, type Lane } from '../sea/pickups';
import { SeaGarden } from '../sea/sea-garden';
import { SeaHud } from '../sea/sea-hud';
import { bloomLevel, SeaEvents, type SeaContext, type SeaEnv, type SeaIsland, type SeaSystem } from '../sea/sea-life';
import { docks, mooring, SeaLayout, type Dock } from '../sea/sea-layout';
import { SeaMap } from '../sea/sea-map';
import { SeaSave } from '../sea/sea-save';
import { isPop, SEA_POLICY, SeaStreamer } from '../sea/sea-streamer';
import { Sights } from '../sea/sights';
import { Turtles } from '../sea/turtles';
import { Whale } from '../sea/whale';
import { FlyingFish } from '../sea/flying-fish';
import { Squall } from '../sea/squall';
import { Surprises } from '../sea/surprises';

/** What the sea needs from its host page. */
export interface SeaDeps {
  readonly world: WorldData;
  readonly models: ModelLibrary;
  readonly assets: string;
  /** Stored `local_mooblox_avatar`, `local_mooblox_sound` and boat preferences. */
  readonly avatar: string;
  readonly sound: string;
  readonly boat: string;
  readonly savePreference: (name: string, value: string) => Promise<void>;
  /** Forget woken islands, lit lighthouses and treasures (dev). */
  readonly fresh?: boolean;
  /** Start in the boat at the plaza's jetty, heading for island `to`; `autopilot` sails it there and goes ashore (measures, shots). */
  readonly start?: { readonly to: number; readonly autopilot: boolean };
}

/** The running sea, exposed on `window.mooblox` for the headless checks. */
export interface SeaView {
  readonly stage: Stage;
  readonly hallway: HallwayLog;
  readonly islands: readonly SeaIsland[];
  readonly boat: { readonly x: number; readonly z: number; readonly yaw: number; readonly speed: number };
  readonly mode: string;
  readonly frames: number;
  readonly pops: number;
  readonly events: SeaEvents;
  readonly counts: Readonly<Record<string, number>>;
  /** Puts the boat at (x, z) heading `yaw` (dev, shots). */
  place(x: number, z: number, yaw: number): void;
  openYard(open: boolean): void;
  openMap(open: boolean): void;
  setLook(look: string): void;
  fish(): void;
  /** Where the chart's treasures lie (dev and probes). */
  readonly treasures: readonly { x: number; z: number }[];
  /** Runs the named surprise as soon as it fits (dev and probes). */
  surprise(name: string): void;
}

/** Preference the boat look is stored in. */
export const BOAT_PREFERENCE = 'local_mooblox_boat';
const SAVE_DELAY_MS = 800;
const FRAME_MS = 1000 / 60;
const SLICE_MS = { low: 4, medium: 6, high: 6, xhigh: 8 } as const;
const PROP_LOD = { low: { near: 20, far: 50 }, medium: { near: 30, far: 70 }, high: { near: 50, far: 140 }, xhigh: { near: 70, far: 200 } } as const;
const RIM_DETAIL = { low: 1.5, medium: 2.5, high: 4, xhigh: 4 } as const;
/** Sea islets the designer scatters this far past their island's rim are dropped (they would switch on with their island in view). */
const ISLET_REACH = 12;
/** Boarding and landing reach (m from the jetty tip / the mooring), the slow speed for docking, fishing and the wake wave speed. */
const REACH = { tip: 2.4, moor: 10, dock: 7, fish: 15, fishSlow: 2.2 } as const;
const HOP_S = 0.7;
/** Sail camera aim: metres behind the boat and above its waterline. */
const EYE_BACK = 4;
const EYE_UP = 1.6;
const WAKE_SPEED = 26;
/** Near a dock nothing new starts at sea (the hidden load has the stage). */
const QUIET = 45;

type Mode = 'walk' | 'board' | 'sail' | 'land';

/** Builds the course as an archipelago on the Mooblox sea in `root`: walk to a jetty, sail, fish, find, wake islands. */
export async function startSea(root: HTMLElement, deps: SeaDeps): Promise<SeaView> {
  Object.assign(root.style, { position: 'fixed', inset: '0', overflow: 'hidden', touchAction: 'none' });
  const world = deps.world;
  const models = deps.models;
  const tier = bootTier();
  const settings = QUALITY[tier];
  installHaze();
  const kit = new MaterialKit(settings.materials);
  for (const m of [kit.plastic, kit.studs, kit.scenery, kit.sceneryInstanced]) withWake(m);
  const look = CAMPUS;
  const stage = new Stage(root, kit, { antialias: settings.antialias, shadowMapSize: settings.shadowMapSize, post: settings.post, ao: settings.ao }, look);
  stage.renderer.shadowMap.enabled = settings.shadows;
  const policy = SEA_POLICY[tier]!;
  const save = new SeaSave(world.courseId, storage(), deps.fresh);

  // Islands: the course world's own builders over the sea layout; the bridges stay unbuilt, a jetty stands at each lane end.
  const layout: WorldLayout = new SeaLayout(new IslandLayout(look.size)).layout(world);
  const circles: Circle[] = [...layout.hubs, ...layout.zones];
  const lanesDocks = docks(layout);
  const islandGroup = new IslandBuilder(kit, look, tier === 'low', RIM_DETAIL[tier]).build(world, layout);
  const purposes = new Map(world.sections.flatMap((s) => s.activities).map((a) => [a.id, a.purpose]));
  const designed = designWorld(layout, world.courseId, look.palette, (id) => purposes.get(id));
  const districts: District[] = designed.districts.map((d, i) => {
    const jetties = lanesDocks.filter((k) => k.island === i).map((k) => jettyDistrict(k, look.palette));
    const c = circles[i]!;
    const near = d.placements.filter((p) => Math.hypot(p.x - c.x, p.z - c.z) < c.radius + ISLET_REACH);
    return { ...d, placements: [...near, ...jetties.flatMap((j) => j.placements)], terrain: [...d.terrain, ...jetties.flatMap((j) => j.terrain)] };
  });
  const dressing = { ...designed, districts, sails: [], spans: [] };
  sharedPrep()?.share(models.ids, models);
  const level = { minor: tier !== 'low', rich: tier === 'xhigh', detailShadows: tier === 'high' || tier === 'xhigh', minorDistance: MINOR_DISTANCE[tier] };
  const builds = districts.map((d) => new DistrictBuild(d, models, kit.scenery, DETAIL_DISTANCE[tier], level, (g) => new BvhCollider(g)));
  const scenery = new Group();
  for (const b of builds) scenery.add(b.group);
  const glow = buildGlow(dressing, kit.glow);
  scenery.add(glow);
  islandGroup.add(scenery);
  stage.add(islandGroup);
  const water = ((islandGroup.getObjectByName('water') as Mesh).material as ShaderMaterial).isShaderMaterial ? ((islandGroup.getObjectByName('water') as Mesh).material as ShaderMaterial) : null;
  const landMeshes = islandGroup.children.filter((o) => o.name === 'land' || o.name === 'tops');
  for (const m of landMeshes) m.visible = false;
  const landParts = islandGroup.getObjectByName('island-land')!.children;
  const collider = new CompositeCollider();
  const islandsPart: ColliderPart = { collider: BvhCollider.fromMeshes(landMeshes), bounds: landMeshes.reduce((b, m) => b.expandByObject(m), new Box3()) };
  const solids = (): void => collider.set([islandsPart, ...builds.filter((b) => b.isBuilt && b.collider).map((b) => ({ collider: b.collider!, bounds: b.bounds }))]);

  // Hidden load: the bridge hallway's pieces with an open-sea policy (build near the boat, switch on deep in the haze).
  const budget = new FrameBudget({ target: FRAME_MS, min: 1, max: SLICE_MS[tier], fill: 0.7 });
  const warmup = new GpuWarmup(stage.renderer);
  const hallway = new HallwayLog();
  const sea = new SeaStreamer(circles, policy);
  let pops = 0;
  let booted = false;
  const units = builds.map((b, i) => ({
    x: circles[i]!.x,
    z: circles[i]!.z,
    radius: circles[i]!.radius,
    get isBuilt() {
      return b.isBuilt;
    },
    get busy() {
      return b.busy;
    },
    step: () => {
      hallway.step(i, performance.now());
      const done = b.step();
      if (done) {
        warmup.add(b.group);
        hallway.ready(i, performance.now());
      }
      return done;
    },
    finish: () => {
      const t0 = performance.now();
      b.finish();
      warmup.add(b.group);
      if (booted) hallway.inline(i, performance.now(), performance.now() - t0);
    },
    unload: () => b.unload(),
  }));
  const streamer = new DistrictStreamer(units, { sliceMs: SLICE_MS[tier], keep: policy.keep, drop: policy.drop }, undefined, sea.metric, budget);
  const haze = new Haze(stage.scene.fog as Fog, HAZE_BAND);
  const signs = new CanvasSignPainter(() => undefined, true);
  const props = new PropsLayer(createPropRegistry(), { kit, signs }).build(world, layout);
  stage.add(props.group);
  const propIsland = new Map<number, number>();
  layout.zones.forEach((z, i) => z.plots.forEach((p) => propIsland.set(p.activityId, layout.hubs.length + i)));

  // The kid: the course world's avatar, controls and camera.
  const avatars = await AvatarKit.load(deps.assets);
  const avatar = await new Outfitter(avatars).create(decodeLook(deps.avatar, avatars.bodies.map((b) => b.id)));
  stage.add(avatar.root);
  const camera = new FollowCamera(stage.camera, stage.renderer.domElement, collider);
  const coarse = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  const touch = new TouchControls(stage.canvasHost, coarse || new URLSearchParams(location.search).has('touch'));
  // Paused while a full-screen editor is open, under the sail gate too.
  const paused = new GatedInput(new CombinedInput([new KeyboardInput(), touch]));
  const input: InputSource = paused;
  const gated = new GatedInput(input);
  const spawn = new Vector3(designed.start.x, 2, designed.start.z);
  sea.update(spawn.x, spawn.z, false);
  streamer.finishWanted(spawn.x, spawn.z);
  solids();
  const player = new Player(avatar, collider, spawn, gated, camera);
  player.teleport(designed.start.x, designed.start.z, designed.start.face);
  let mouse: MouseLook | null = null;
  if (window.matchMedia('(any-pointer: fine)').matches) {
    mouse = new MouseLook(stage.renderer.domElement, camera);
    camera.mouseDrags = false;
    mouse.onChange((m) => (camera.manual = m === 'locked'));
  }

  // Sound: the world's mix, the lullaby, splashes, gulls and finds.
  const sound = parseSound(deps.sound);
  const mix = { on: sound.on, volume: sound.volume, video: false, panel: false, hidden: document.hidden };
  const engine = new AudioEngine(deps.assets, audioFormat(document.createElement('audio')), mix);
  const music = new Music(engine);
  const unlock = (): void => {
    if (!engine.unlock()) return;
    for (const type of ['pointerdown', 'keydown', 'touchend'] as const) window.removeEventListener(type, unlock, true);
    music.setPaused(!engine.audible);
    music.play(MUSIC.hub);
  };
  for (const type of ['pointerdown', 'keydown', 'touchend'] as const) window.addEventListener(type, unlock, true);
  player.onFeet = (_x, _y, _z, n) => isJump(n) && engine.play('jump');

  // Effects shared by the systems.
  const splashes = new Dust(0xf4fbff, 1.4, 0.15);
  const sparkles = new Dust(0xffd65a, 2.4, 0.6);
  stage.add(splashes.mesh);
  stage.add(sparkles.mesh);
  const shows: Fireworks[] = [];
  const fireworks = (x: number, z: number): void => {
    const f = new Fireworks(tier === 'low' ? 300 : 700, [-1, 0, 1, 0.4, -0.4].map((s, i) => ({ x: x + s * 8, y: 14 + (i % 3) * 2.5, z: z + s * 4 })));
    stage.add(f.points);
    shows.push(f);
  };

  // The boat.
  let boatLook: BoatLook = decodeBoat(deps.boat);
  const boat = new Boat(kit, boatLook);
  stage.add(boat.group);
  const lanes: Lane[] = lanesDocks
    .filter((d) => d.island < layout.hubs.length)
    .map((d) => {
      const back = lanesDocks.find((e) => e.island === d.to && e.to === d.island)!;
      const a = mooring(d);
      const b = mooring(back);
      const sec = sectionOf(d.to);
      const todo = sec?.activities.find((x) => x.available && x.completion.tracking !== CompletionTracking.None && !isDone(x.completion));
      return { ax: a.x, az: a.z, bx: b.x, bz: b.z, sectionId: sec?.id ?? 0, cmid: todo?.id ?? null };
    });
  const homeDock = lanesDocks.find((d) => d.island === 0)!;
  const state = boatAt(mooring(homeDock).x, mooring(homeDock).z, homeDock.yaw);
  let moored: Dock | null = homeDock;

  function sectionOf(i: number): Section | null {
    if (i < layout.hubs.length) return i === 0 ? (world.sections.find((s) => s.number === 0) ?? null) : null;
    return world.sections.find((s) => s.id === layout.zones[i - layout.hubs.length]!.sectionId) ?? null;
  }
  const finished = (s: Section | null): boolean => !!s && s.activities.every((a) => a.completion.tracking === CompletionTracking.None || isDone(a.completion));
  const tracked = (s: Section | null): number => s?.activities.filter((a) => a.completion.tracking !== CompletionTracking.None).length ?? 0;

  // Course progress seen from the sea: bloom, next step, currents, lighthouses, treasure.
  const seaIslands: SeaIsland[] = circles.map((c, i) => {
    const s = sectionOf(i);
    const t = tracked(s);
    const done = s?.activities.filter((a) => a.completion.tracking !== CompletionTracking.None && isDone(a.completion)).length ?? 0;
    return { index: i, x: c.x, z: c.z, radius: c.radius, section: s, bloom: bloomLevel(done, t), awake: i === 0 || (s ? save.has('awake', s.id) : true) };
  });
  const islandOfSection = (id: number): number => seaIslands.findIndex((s) => s.section?.id === id);
  const nextAct = nextActivity({ world });
  const next = nextAct ? Math.max(0, islandOfSection(nextAct.sectionId)) : null;
  const steps = [...world.sections].sort((a, b) => a.number - b.number).map((s) => ({ island: islandOfSection(s.id), finished: finished(s), open: s.available })).filter((s) => s.island >= 0);
  const currents: Current[] = currentEdges(steps).map(([from, to]) => {
    const a = lanesDocks.find((d) => d.island === from)!;
    const b = lanesDocks.find((d) => d.island === to)!;
    return { from, to, points: routeAround(mooring(a), mooring(b), circles, [from, to]) };
  });
  const lights: Light[] = circles.map((_, i) => {
    const d = lanesDocks.find((k) => k.island === i)!;
    const m = mooring(d);
    const side = 6.5;
    return { island: i, x: m.tipX + Math.cos(d.yaw) * side, z: m.tipZ - Math.sin(d.yaw) * side, sectionId: sectionOf(i)?.id ?? null };
  });
  const lightReady = (l: Light): boolean => l.sectionId !== null && tracked(sectionOf(l.island)) > 0 && finished(sectionOf(l.island)) && !save.has('lit', l.sectionId);
  const treasures: Treasure[] = seaIslands
    .filter((s) => s.section && tracked(s.section) > 0 && finished(s.section))
    .map((s) => ({ sectionId: s.section!.id, island: s.index, ...treasureSpot(world.courseId, s.section!.id, circles[s.index]!, circles, currents) }));

  // The plug-in systems.
  const events = new SeaEvents();
  const env: SeaEnv = {
    kit,
    tier,
    events,
    add: (o: Object3D) => stage.add(o),
    splash: (x, y, z, n, s) => splashes.kick(x, y, z, n, s),
    sparkle: (x, y, z) => sparkles.kick(x, y, z, 18, 1),
    play: (id: SfxId, at) => (at ? engine.playAt(id, { x: at.x, y: WATER_Y, z: at.z }, 60) : engine.play(id)),
  };
  const hud = new SeaHud(root, [
    { label: 'Map', key: 'M', run: () => chart.toggle() },
    { label: 'Boat', key: 'B', run: () => yard.toggle() },
    { label: 'Journal', key: 'J', run: () => hud.toggleJournal() },
  ]);
  const chart = new SeaMap(root);
  const yard = new Boatyard(root, boatLook, (l) => {
    boatLook = l;
    boat.setLook(l);
    window.clearTimeout(saving);
    saving = window.setTimeout(() => void deps.savePreference(BOAT_PREFERENCE, encodeBoat(l)).catch(() => undefined), SAVE_DELAY_MS);
  }, (open) => {
    paused.frozen = open;
    mouse?.panel(open);
  });
  let saving = 0;
  const pickups = new Pickups(env, lanes, world.courseId);
  const schools = new FishSchools(env);
  const sights = new Sights(env, lanes, models);
  const lighthouses = new Lighthouses(env, lights, (l) => l.sectionId !== null && save.has('lit', l.sectionId), lightReady);
  const treasureRings = new TreasureRings(env, treasures, (t) => save.has('hauled', t.sectionId));
  const surprises = new Surprises([new Whale(env), new FlyingFish(env), new Squall(env)], world.courseId * 7919 + Math.floor(Date.now() / 86_400_000), 'Whale');
  const systems: SeaSystem[] = [
    schools,
    new Dolphins(env),
    new Gulls(env, (x, z) => pickups.nearest(x, z)),
    surprises,
    new Turtles(env),
    pickups,
    sights,
    new Currents(env, currents),
    lighthouses,
    treasureRings,
    new SeaGarden(env, seaIslands, (x, z) => lanesDocks.every((d) => Math.hypot(mooring(d).x - x, mooring(d).z - z) > 12)),
  ];
  const fishing = new FishingView(root, kit, (o) => stage.add(o), (name, size) => events.emit({ kind: 'catch', fish: name, size }), () => undefined);
  const counts: Record<string, number> = { star: 0, gem: 0, chest: 0, fish: 0, spot: 0 };
  const bump = (id: keyof typeof counts): void => {
    counts[id] = (counts[id] ?? 0) + 1;
    hud.count(id as 'star', counts[id]!);
  };
  const spotted = new Set<string>();
  let crossing = 0;
  events.on((e) => {
    if (e.kind === 'pickup') {
      if (e.what === 'star') bump('star');
      else if (e.what === 'chest' && e.payload.key?.startsWith('gem:')) {
        bump('gem');
        const act = world.sections.flatMap((s) => s.activities).find((a) => a.id === e.payload.cmid);
        hud.toast(act ? `A gem! It belongs to “${act.name}”.` : 'A gem!');
      } else if (e.what === 'chest') {
        bump('chest');
        save.add('hauled', e.payload.sectionId!);
        hud.toast('Treasure! A new boat part for your collection.');
        hud.note('Treasure chest');
        fireworks(e.x, e.z);
      } else if (e.what === 'bottle') hud.toast('A message in a bottle!');
    } else if (e.kind === 'spot') {
      if (spotted.has(`${crossing}:${e.what}`)) return;
      spotted.add(`${crossing}:${e.what}`);
      bump('spot');
      hud.toast(`You spotted: ${e.what}!`);
      hud.note(e.what);
    } else if (e.kind === 'catch') {
      bump('fish');
      hud.note(e.fish);
      engine.play('gem');
    } else if (e.kind === 'toast') hud.toast(e.text);
  });

  // Prompts: one per action, the nearest on offer shows and E runs it.
  type Action = { prompt: ActivityPrompt; name: string; run: () => void };
  const prompts = new Map<string, ActivityPrompt>();
  const promptFor = (label: string): ActivityPrompt => {
    let p = prompts.get(label);
    if (!p) {
      p = new ActivityPrompt(root, () => action?.run(), label);
      prompts.set(label, p);
    }
    return p;
  };
  let action: Action | null = null;
  let shownPrompt: ActivityPrompt | null = null;
  const offer = (next: Action | null): void => {
    action = next;
    if (shownPrompt && shownPrompt !== next?.prompt) shownPrompt.show(null);
    if (next && (shownPrompt !== next.prompt || next.prompt.element.dataset['name'] !== next.name)) {
      next.prompt.show({ name: next.name, locked: null, openable: true });
      next.prompt.element.dataset['name'] = next.name;
    }
    shownPrompt = next?.prompt ?? null;
  };
  eKey().add({ distance: () => (action && !yard.open ? 0 : null), run: () => action?.run() });
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.target instanceof HTMLInputElement) return;
    if (yard.open) {
      if (e.code === 'Escape' || e.code === 'KeyB') yard.toggle(false);
      return;
    }
    if (e.code === 'KeyM') chart.toggle();
    else if (e.code === 'KeyB') yard.toggle();
    else if (e.code === 'KeyJ') hud.toggleJournal();
  });

  // Boarding, sailing, landing.
  let mode: Mode = 'walk';
  let tween = 0;
  let tweenFrom = { x: 0, y: 0, z: 0 };
  let landing: Dock | null = null;
  let boarding: Dock | null = null;
  // At a jetty the camera looks from the side, off the deck that stands 3 m over the boat; sailing swings it behind.
  const dockView = (d: Dock): number => wrap(d.yaw + Math.PI / 2);
  const ev: SailEvents = { hopped: false, landed: 0, bumped: false };
  const flow = { x: 0, z: 0 };
  const boatSolids: Circle[] = [
    ...circles.map((c) => ({ x: c.x, z: c.z, radius: c.radius + Sail.shore })),
    ...lanesDocks.flatMap((d) => [2, 5].map((t) => ({ x: d.x + Math.sin(d.yaw) * t, z: d.z + Math.cos(d.yaw) * t, radius: 3 }))),
    ...lighthouses.solids.map((c) => ({ ...c, radius: c.radius + 1.6 })),
    ...sights.solids.map((c) => ({ ...c, radius: c.radius + 1.6 })),
  ];
  const nameOf = (i: number): string => (i === 0 ? 'Home' : (sectionOf(i)?.name ?? `Island ${i}`));
  const board = (d: Dock): void => {
    const m = mooring(d);
    if (moored !== d) {
      Object.assign(state, boatAt(m.x, m.z, d.yaw));
      splashes.kick(m.x, WATER_Y, m.z, 12, 0.8);
    }
    moored = null;
    boarding = d;
    crossing++;
    mode = 'board';
    tween = 0;
    tweenFrom = { x: player.body.position.x, y: player.body.position.y, z: player.body.position.z };
    gated.frozen = true;
    engine.play('jump');
    hud.toast(`Sail to ${nameOf(d.to)}! Steer with the stick or WASD, Shift for speed, Space to hop.`);
  };
  const goAshore = (d: Dock): void => {
    const m = mooring(d);
    Object.assign(state, { x: m.x, z: m.z, yaw: wrap(d.yaw + Math.PI), speed: 0 });
    landing = d;
    mode = 'land';
    tween = 0;
    fishing.close();
    engine.play('jump');
  };
  const seat = new Vector3();
  const seatWorld = (): Vector3 => {
    boat.group.updateMatrixWorld();
    return boat.seat.getWorldPosition(seat);
  };
  const behind = camera.behind;
  // Afloat the camera aims above and behind the boat: further back and higher than on foot, so the sail and sea show.
  const eyeAt = new Vector3();
  const sailEye = (): Vector3 => eyeAt.set(state.x - Math.sin(state.yaw) * EYE_BACK, boat.group.position.y + EYE_UP, state.z - Math.cos(state.yaw) * EYE_BACK);
  const sit = (): void => {
    camera.behind = true;
    boat.seat.add(avatar.root);
    avatar.root.position.set(0, -SEAT, 0);
    avatar.root.rotation.set(0, 0, 0);
    avatar.root.scale.setScalar(1);
    avatar.play('sit');
  };
  const stand = (): void => {
    camera.behind = behind;
    stage.add(avatar.root);
  };
  const wakeIsland = (i: number, d: Dock): void => {
    const s = seaIslands[i]!;
    if (s.awake) return;
    waking.push({ i, d, front: 0 });
    engine.play('fanfare');
    events.emit({ kind: 'arrive', island: i, first: true });
  };
  const waking: { i: number; d: Dock; front: number }[] = [];
  const lightUp = (l: Light): void => {
    save.add('lit', l.sectionId!);
    lighthouses.light(l);
    engine.play('complete');
    fireworks(l.x, l.z);
    hud.toast(`${nameOf(l.island)}'s lighthouse is shining! Everyone at sea can see it.`);
    hud.note(`Lit: ${nameOf(l.island)} lighthouse`);
    events.emit({ kind: 'light', island: l.island, payload: { sectionId: l.sectionId! } });
  };

  // Dev and measuring: start in the boat, optionally on autopilot.
  let auto = deps.start?.autopilot ?? false;
  let autoDock: Dock | null = null;
  if (deps.start) {
    const target = Math.min(circles.length - 1, Math.max(layout.hubs.length, deps.start.to));
    const d = lanesDocks.find((k) => k.island === 0 && k.to === target) ?? homeDock;
    autoDock = lanesDocks.find((k) => k.island === d.to && k.to === 0) ?? null;
    const m = mooring(d);
    Object.assign(state, boatAt(m.x, m.z, d.yaw));
    moored = null;
    mode = 'sail';
    gated.frozen = true;
    sit();
    camera.yaw = dockView(d);
    camera.follow(sailEye(), 0, true);
  }
  booted = true;

  const resize = (): void => stage.resize(pixelRatio(tier, window.devicePixelRatio, 1));
  window.addEventListener('resize', resize);
  resize();

  // Island life (flags, ducks, kids, smoke) from the course world, through a view of the sea.
  const frameSteps = new Set<(dt: number) => void>();
  const lifeView = {
    world,
    layout,
    stage,
    kit,
    dressing,
    collider,
    quality: { tier },
    get island() {
      return sea.current;
    },
    sees: (x: number, z: number) => see(x, z),
    onFrame: (f: (dt: number) => void) => {
      frameSteps.add(f);
      return () => frameSteps.delete(f);
    },
    onRebuild: () => () => undefined,
  };
  await startLife(lifeView as unknown as WorldView, models, tier === 'low' ? null : (avatars as AvatarFactory));
  function see(x: number, z: number): boolean {
    const r = haze.hidden + 2;
    return (x - haze.x) ** 2 + (z - haze.z) ** 2 < r * r;
  }

  const ctx: SeaContext & { afloat: boolean; time: number; quiet: boolean } = {
    boat: state,
    afloat: false,
    time: 0,
    camera: stage.camera,
    world,
    islands: seaIslands,
    next,
    quiet: false,
    sees: see,
  };
  let last = performance.now();
  let frames = 0;
  let first = true;
  const lod = PROP_LOD[tier];
  const frame = (now: number): void => {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    budget.begin();
    ctx.time += dt;
    kit.time.value = ctx.time;
    if (water) water.uniforms['uTime']!.value = ctx.time;
    const afloat = mode !== 'walk';
    ctx.afloat = afloat;
    const raw = gated.frozen && mode === 'sail' ? input.read() : null;
    if (mode === 'walk') {
      player.update(dt);
    } else if (mode === 'board') {
      tween += dt / HOP_S;
      const to = seatWorld();
      const u = Math.min(1, tween);
      avatar.root.position.set(tweenFrom.x + (to.x - tweenFrom.x) * u, tweenFrom.y + (to.y - SEAT - tweenFrom.y) * u + Math.sin(u * Math.PI) * 1.6, tweenFrom.z + (to.z - tweenFrom.z) * u);
      avatar.play('jump');
      avatar.update(dt);
      camera.follow(avatar.root.position, dt);
      if (u >= 1) {
        sit();
        if (boarding) camera.yaw = dockView(boarding);
        mode = 'sail';
        splashes.kick(state.x, WATER_Y, state.z, 6, 0.4);
      }
    } else if (mode === 'land' && landing) {
      tween += dt / HOP_S;
      const m = mooring(landing);
      const from = seatWorld();
      const u = Math.min(1, tween);
      if (avatar.root.parent !== stage.scene) stand();
      avatar.root.position.set(from.x + (m.tipX - from.x) * u, from.y - SEAT + (0.08 - from.y + SEAT) * u + Math.sin(u * Math.PI) * 1.6, from.z + (m.tipZ - from.z) * u);
      avatar.play('jump');
      avatar.update(dt);
      camera.follow(avatar.root.position, dt);
      if (u >= 1) {
        player.teleport(m.tipX, m.tipZ, wrap(landing.yaw + Math.PI));
        sea.current = landing.island;
        // A fall into the sea brings the kid back to this jetty, not home.
        spawn.set(m.tipX, spawn.y, m.tipZ);
        moored = landing;
        mode = 'walk';
        gated.frozen = false;
        wakeIsland(landing.island, landing);
        if (auto) root.dataset['arrived'] = '1';
        auto = false;
        landing = null;
      }
    }
    if (mode === 'sail') {
      let wx = 0;
      let wz = 0;
      let boost = false;
      let jump = false;
      if (auto && autoDock) {
        const m = mooring(autoDock);
        const dx = m.x - state.x;
        const dz = m.z - state.z;
        const d = Math.hypot(dx, dz);
        wx = dx / d;
        wz = dz / d;
        boost = d > 40;
        if (d < REACH.dock) goAshore(autoDock);
      } else if (raw && !fishing.open) {
        const dir = camera.toWorld(raw.x, raw.z);
        wx = dir.x;
        wz = dir.z;
        boost = raw.run;
        jump = raw.jump;
      } else if (raw && fishing.open && Math.hypot(raw.x, raw.z) > 0.6) fishing.close();
      flowAt(currents, state.x, state.z, flow);
      sail(state, wx, wz, boost, jump, dt, boatSolids, ev);
      state.x += flow.x * dt;
      state.z += flow.z * dt;
      if (ev.hopped) engine.play('jump');
      if (ev.landed > 2) {
        splashes.kick(state.x, WATER_Y, state.z, 10, Math.min(1, ev.landed / 8));
        engine.play('land');
      }
      if (ev.bumped) engine.play('bump');
      if (state.speed > 6 && Math.random() < dt * 6) {
        const side = Math.random() < 0.5 ? -1.4 : 1.4;
        splashes.kick(state.x + Math.sin(state.yaw) * 2.4 + Math.cos(state.yaw) * side, WATER_Y, state.z + Math.cos(state.yaw) * 2.4 - Math.sin(state.yaw) * side, 1, 0.3);
      }
    }
    boat.update(state, ctx.time, dt);
    if (mode === 'sail') {
      avatar.update(dt);
      camera.follow(sailEye(), dt, false, { x: Math.sin(state.yaw) * state.speed, z: Math.cos(state.yaw) * state.speed });
    }
    const focus = mode === 'walk' ? player.body.position : state;
    const dockNear = lanesDocks.reduce((best, d) => Math.min(best, Math.hypot(mooring(d).x - state.x, mooring(d).z - state.z)), Infinity);
    ctx.quiet = dockNear < QUIET;

    // Streaming and the haze.
    sea.update(focus.x, focus.z, afloat);
    let solid = streamer.pump(focus.x, focus.z);
    if (!afloat && !builds[sea.current]!.isBuilt) {
      units[sea.current]!.finish();
      solid = true;
    }
    if (solid) solids();
    const h = sea.hazeTarget(focus.x, focus.z);
    haze.target(h.x, h.z, h.r, first);
    haze.update(dt);
    warmup.step(budget);
    signs.step(budget);
    const eye = stage.camera.position;
    cullDistricts(builds.map((b) => b.group), eye.x, eye.z, settings.districtDistance, false, settings.sceneryTris);
    for (let i = 0; i < builds.length; i++) {
      const c = circles[i]!;
      const fog = haze.fogAt(c.x, c.z, c.radius);
      const s = sea.shows(i, builds[i]!.isBuilt, fog, first);
      builds[i]!.group.visible = s.on && builds[i]!.group.visible;
      landParts[i]!.visible = s.on;
      if (glow.children[i]) glow.children[i]!.visible = s.on;
      if (s.reveal) {
        hallway.show(i, performance.now(), s.reveal.fog);
        if (isPop(s.reveal)) pops++;
      }
    }
    props.cull(eye.x, eye.z, lod.near, lod.far, 0);
    for (const p of props.all) {
      const i = propIsland.get(p.activityId);
      if (i !== undefined && !landParts[i]!.visible) p.root.visible = false;
    }
    first = false;

    // Waking islands: the colour wave runs out from the dock.
    const sleepers: Sleeper[] = [];
    for (const s of seaIslands) {
      if (s.awake) continue;
      const w = waking.find((k) => k.i === s.index);
      if (w) {
        w.front += WAKE_SPEED * dt;
        if (Math.random() < dt * 8) sparkles.kick(w.d.x + (Math.random() - 0.5) * 10, 1, w.d.z + (Math.random() - 0.5) * 10, 4, 0.6);
        if (w.front > s.radius * 2 + 10) {
          (s as { awake: boolean }).awake = true;
          if (s.section) save.add('awake', s.section.id);
          waking.splice(waking.indexOf(w), 1);
          fireworks(s.x, s.z);
          engine.play('complete');
          hud.toast(`${nameOf(s.index)} woke up! Look at all the colours.`);
          continue;
        }
      }
      const d = lanesDocks.find((k) => k.island === s.index)!;
      sleepers.push({ x: s.x, z: s.z, radius: s.radius + 1.5, fromX: (w?.d ?? d).x, fromZ: (w?.d ?? d).z, front: w ? w.front : -10 });
    }
    setWakes(sleepers);

    // Sea systems, effects, prompts, HUD.
    for (const s of systems) s.update(ctx, dt);
    for (const f of frameSteps) f(dt);
    fishing.update(state, ctx.time, dt);
    splashes.update(dt);
    sparkles.update(dt);
    for (let k = shows.length - 1; k >= 0; k--) {
      if (!shows[k]!.step(dt)) {
        shows[k]!.points.removeFromParent();
        shows[k]!.dispose();
        shows.splice(k, 1);
      }
    }
    offer(auto ? null : actionNow());
    hud.heading(mode === 'walk' ? camera.yaw + Math.PI : state.yaw, next === null ? null : Math.atan2(seaIslands[next]!.x - focus.x, seaIslands[next]!.z - focus.z));
    chart.draw(
      {
        islands: seaIslands.map((s) => ({ x: s.x, z: s.z, radius: s.radius, name: nameOf(s.index), awake: s.awake, lit: lights[s.index]!.sectionId !== null && save.has('lit', lights[s.index]!.sectionId!), ...(s.section ? (({ found, total }) => ({ found, total }))(chartPieces(s.section)) : { found: 0, total: 0 }) })),
        boat: mode === 'walk' ? { x: focus.x, z: focus.z, yaw: camera.yaw + Math.PI } : state,
        next,
        currents: currents.map((c) => c.points),
        treasures: treasures.map((t) => ({ x: t.x, z: t.z, claimed: save.has('hauled', t.sectionId) })),
        sights: sights.list,
      },
      ctx.time,
    );
    stage.focusShadow(focus.x, focus.z, 30);
    stage.render();
    budget.end();
    frames++;
    requestAnimationFrame(frame);
  };
  /** What E does right now, if anything. */
  const actionNow = (): Action | null => {
    if (mode === 'walk') {
      const p = player.body.position;
      for (const d of lanesDocks) {
        const m = mooring(d);
        if (Math.hypot(p.x - m.tipX, p.z - m.tipZ) > REACH.tip) continue;
        const l = lights[d.island]!;
        if (lightReady(l)) return { prompt: promptFor('Light it'), name: `${nameOf(d.island)} is all done: light the lighthouse!`, run: () => lightUp(l) };
        return { prompt: promptFor('Sail'), name: `Sail to ${nameOf(d.to)}`, run: () => board(d) };
      }
      return null;
    }
    if (mode !== 'sail') return null;
    for (const d of lanesDocks) {
      if (Math.hypot(mooring(d).x - state.x, mooring(d).z - state.z) < REACH.moor && state.speed < 7) return { prompt: promptFor('Go ashore'), name: `${nameOf(d.island)} jetty`, run: () => goAshore(d) };
    }
    const t = treasureRings.here(ctx);
    if (t) return { prompt: promptFor('Haul'), name: 'Treasure below! Haul it up', run: () => treasureRings.haul(t) };
    if (!fishing.open && state.speed < REACH.fishSlow && schools.near(state.x, state.z, REACH.fish)) return { prompt: promptFor('Fish'), name: 'Fish are jumping here', run: () => fishing.start() };
    return null;
  };
  requestAnimationFrame(frame);
  requestAnimationFrame(() => requestAnimationFrame(() => (root.dataset['ready'] = '1')));
  hud.toast(deps.start ? `Off to ${nameOf(deps.start.to)}!` : 'Walk to a jetty and press E to sail!');

  return {
    stage,
    hallway,
    islands: seaIslands,
    boat: state,
    get mode() {
      return mode;
    },
    get frames() {
      return frames;
    },
    get pops() {
      return pops;
    },
    events,
    counts,
    place: (x, z, yaw) => {
      Object.assign(state, { x, z, yaw, speed: 0 });
      if (mode === 'walk') {
        moored = null;
        mode = 'sail';
        gated.frozen = true;
        sit();
      }
      camera.yaw = yaw + Math.PI;
      camera.follow(sailEye(), 0, true);
      first = true;
    },
    openYard: (o) => yard.toggle(o),
    openMap: (o) => chart.toggle(o),
    setLook: (l) => {
      boatLook = decodeBoat(l);
      boat.setLook(boatLook);
    },
    fish: () => fishing.start(),
    treasures,
    surprise: (name: string) => surprises.force(name),
  };
}

/** localStorage, or null where it is blocked. */
function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
