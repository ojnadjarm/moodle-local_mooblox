import { Box3, Fog, Group, MathUtils, Mesh, Quaternion, Vector3, type Object3D, type Raycaster } from 'three';
import { AudioEngine, audioFormat } from '../audio/engine';
import { isJump } from '../audio/cues';
import { Music } from '../audio/music';
import { parseSound } from '../audio/settings';
import { MUSIC, type SfxId } from '../audio/sounds';
import { CompletionTracking, isDone, type Section, type WorldData } from '../domain/types';
import { FrameGate } from '../perf/frame-gate';
import { GuidedWalk } from '../player/guided-walk';
import { structureKey } from '../world/rebuild';
import type { Plot } from '../world/layout';
import { Bag } from '../ui/bag';
import { screenKeys } from '../ui/screen-keys';
import { Settings } from '../ui/settings';
import { DEFAULT_SCREEN_STRINGS } from '../ui/screen-strings';
import { Controls } from '../player/controls';
import { plotRoute, STAND_OFF } from '../world/plot-route';
import { FrameBudget } from '../perf/frame-budget';
import { pixelRatio, QUALITY } from '../perf/quality';
import { Outfitter } from '../player/attachments';
import { AvatarKit, type AvatarFactory } from '../player/avatar-kit';
import { SEAT } from '../player/clips';
import { BvhCollider } from '../player/collider';
import { CompositeCollider, type ColliderPart } from '../player/composite-collider';
import { FollowCamera } from '../player/follow-camera';
import { CombinedInput, GatedInput, KeyboardInput, type InputSource } from '../player/input';
import { decodeLook } from '../player/look';
import type { MouseLook } from '../player/mouse-look';
import { buried, groundAt } from '../player/ground';
import { Player } from '../player/player';
import { Rescue } from '../player/rescue';
import { nextActivity } from '../domain/next-step';
import { eKey } from '../ui/e-key';
import { ActivityPrompt, type PromptPicture } from '../ui/prompt';
import { TouchControls } from '../ui/touch-controls';
import { sharedPrep } from '../world/build-worker';
import { unpackGeometry } from '../world/geometry-pack';
import { BEASTS, PLAZA_BEAST, WATER_Y, type Dressing, type Redesign } from '../world/dressing';
import { HomeSigns } from '../world/home-sign';
import { ARCH as HOME_ARCH } from '../world/home-plan';
import { climate } from '../world/climate';
import { GROUND_UNIFORMS, NIGHT_NOW, showClimate } from '../world/climate-look';
import { Falling } from '../world/falling';
import { GpuWarmup } from '../world/gpu-warmup';
import { HAZE_BAND, HallwayLog } from '../world/hallway';
import { Haze, installHaze, keepClear } from '../world/haze';
import { SKY_UNIFORMS } from '../world/sky';
import { pickIslands, type Due, type Part } from '../sea/finish/memory';
import { FinishShow } from '../sea/finish/show';
import { IslandBuilder } from '../world/island-builder';
import { IslandLayout } from '../world/island-layout';
import { setWakes, withWake, type Sleeper } from '../world/island-wake';
import { inFrom, withHome, type Island } from '../world/coast';
import type { Circle, WorldLayout } from '../world/layout';
import { HomeWorks } from '../world/clockwork';
import { denPoint } from '../world/fauna/den';
import { Geese } from '../world/geese';
import { LandPacer } from '../world/land-pacer';
import { startLife } from '../world/life';
import { CAMPUS } from '../world/look';
import { MaterialKit } from '../world/material-kit';
import { createProp } from '../world/props/catalog';
import { PropsLayer } from '../world/props/props-layer';
import { CanvasSignPainter } from '../world/props/sign-painter';
import { buildGlow, cullDistricts, DETAIL_DISTANCE, DistrictBuild, MINOR_DISTANCE, PLACE_DETAIL } from '../world/scenery';
import { DistrictStreamer } from '../world/district-streamer';
import { Stage } from '../world/stage';
import type { PlayerRig, WorldView } from './app';
import { bootTier, startMouseLook, steady, storage, walkGridOf, walkToPlot } from './app';
import type { GateSkip, OwnAim, SeaDeps, SeaFinish, SeaRig, SeaView } from './sea-rig';
import { PortPlan } from '../sea/port-plan';
import { SailCamera } from '../sea/sail-camera';
import { SeaEffects } from '../sea/sea-effects';
import { SeaSky } from '../sea/sea-sky';
import type { SeaMesh } from '../sea/swell';
import { Boat } from '../sea/boat';
import { decodeBoat, encodeBoat, type BoatLook } from '../sea/boat-look';
import { boatAt, Sail, sail, wrap, type SailEvents } from '../sea/boat-motion';
import { Boatyard } from '../sea/boatyard';
import { DEFAULT_YARD_STRINGS } from '../sea/boatyard-tiles';
import { chartPieces, treasureSpot, TreasureRings, type Treasure } from '../sea/chart';
import { currentEdges, type Current } from '../sea/currents';
import { Dolphins } from '../sea/dolphins';
import { FishSchools } from '../sea/fish-schools';
import { FishingView } from '../sea/fishing-view';
import { Gulls } from '../sea/gulls';
import { flagsOf, Guardians, plazaFlags, type Guard } from '../sea/guardians';
import { LandFinds } from '../sea/land-finds';
import { laneEnds, Pickups, type Lane } from '../sea/pickups';
import { CLUMP, SeaGarden } from '../sea/sea-garden';
import { PADLOCK, SeaHud } from '../sea/sea-hud';
import { bloomLevel, SeaEvents, type SeaContext, type SeaEnv, type SeaIsland, type SeaSystem } from '../sea/sea-life';
import { SeaLayout } from '../sea/sea-layout';
import { ghostZones, keepSea, mergeDressing, sameZone } from '../sea/sea-keep';
import type { ThemeId } from '../world/landmarks/themes';
import { headlandDiscs, headlandSolids } from '../world/land';
import { beastSpot, sandReach, zoneFrame, type Frame } from '../world/land-plan';
import { setWaterIslands } from '../world/water';
import { castOffGlide, dockRun, glideAt, type Glide } from '../sea/harbour';
import { BerthGuide } from '../sea/berth-guide';
import { BOARD_REACH, boardDistance, DOCK_REACH, dockDistance, Offer } from '../sea/dock-reach';
import { buoyLamps, HarbourLife } from '../sea/harbour-life';
import { Pacer, PACE } from '../sea/pacer';
import { ARCH, gateLift } from '../sea/port-art';
import { courseDressing, courseThemes } from '../sea/course-dressing';
import { clearGround, inAnyHarbour, LANDING_IN, seaDressing } from '../sea/sea-dressing';
import type { GroundPoint } from '../world/walk-tour';
import { ashoreLead, departureRoute, onLand, quayLead, spotRoute, type Leg } from '../sea/ashore';
import { ballHit, Pointing, type Lead, type PointTarget } from '../interaction/pointing';
import { HARBOUR_DISC, keeperPoint, landingOf, PORT, portPoint, seaRoute, WALL, type Harbour, type Pose } from '../sea/ports';
import { Hop } from '../travel/hop';
import { HopRainbow } from '../sea/hop-rainbow';
import { H, HALL } from '../hub/dragon-tower';
import { reducedMotion } from '../hub/portal';
import { TOWER_Z } from '../hub/tower-dragon';
import { dragonLamps } from '../hub/dragon-rig';
import { boatLamp, farLights, landingLamp, lampsIn, lanternLamp, NightLamps, northernLights, plotLamp, starField, withNight, type Lamp } from '../world/night';
import { rows as keeperRows, type AwayRow, type IslandEntry } from '../travel/teleport-model';
import { NextBeam, NextMarker } from '../travel/next-marker';
import { MarkLight, markSpot, type LightAt } from '../sea/mark-light';
import { Way, type WayGoal } from '../sea/way';
import { Teleporter } from '../travel/teleporter';
import type { AwayLoad } from '../travel/away';
import { htmlToText } from '../ui/style';
import { DEFAULT_TELEPORT_STRINGS, TeleportMenu } from '../ui/teleport-menu';
import { SkyFade } from '../ui/sky-fade';
import { SeaMap } from '../sea/sea-map';
import { DEFAULT_SEA_STRINGS, findName } from '../sea/find-words';
import { findArt, JournalView } from '../sea/journal-view';
import { Logbook } from '../sea/logbook';
import { markGoal, ownTrip } from '../sea/next-goal';
import type { Destination } from '../domain/destination';
import { planVoyage, planVoyageTo, seaWay, steerVoyage, takesHelm, type Voyage } from '../sea/voyage';
import { trackPush } from '../sea/chart-plan';
import { coursePath } from '../sea/course-path';
import { WAVE } from '../player/idle-acts';
import { LostPage } from '../sea/rare/lost-page';
import { countVisit, RareMoments } from '../sea/rare/rare';
import { Reader } from '../sea/rare/reader';
import { wadePast } from '../sea/rare/reader-plan';
import { planTide, type TidePlace } from '../sea/rare/tide-plan';
import { PEARL, TideOut, TURN } from '../sea/rare/tide';
import { FallenStar, inSight, TAKE } from '../sea/rare/fallen-star';
import { StarLamp } from '../sea/rare/star-lamp';
import { StillSea } from '../sea/rare/still-sea';
import { PUSH, TimeStops } from '../sea/rare/time-stops';
import { LEAST } from '../sea/rare/still-plan';
import { SeaSave } from '../sea/sea-save';
import { isPop, SEA_POLICY, SeaStreamer } from '../sea/sea-streamer';
import { HULL_OFF, Sights } from '../sea/sights';
import { Turtles } from '../sea/turtles';
import { Whale } from '../sea/whale';
import { FlyingFish } from '../sea/flying-fish';
import { Squall } from '../sea/squall';
import { Surprises } from '../sea/surprises';
import { FarIsles } from '../sea/far-isles';
import { IsleShadows, type Isle } from '../sea/isle-shadows';
import { isleShape, treesOf } from '../sea/isle-shapes';
import { HeldSail } from '../sea/held-sail';
import { FULL_SAIL, FullSail, paceSteps, streamLead } from '../sea/full-sail';
import type { PhenomenonKind } from '../sea/weather-plan';

/** Preference the boat look is stored in. */
export const BOAT_PREFERENCE = 'local_mooblox_boat';
/** Closes the boatyard, as Escape does. */
const YARD_KEY = 'KeyY';
const SAVE_DELAY_MS = 800;
const FRAME_MS = 1000 / 60;
const SLICE_MS = { low: 4, medium: 6, high: 6, xhigh: 8 } as const;
/** How far off (m) a finish show still sees the activities: across the whole island from before its dock. */
const SHOW_PROPS = 130;
const PROP_LOD = { low: { near: 20, sign: 40, far: 50 }, medium: { near: 30, sign: 40, far: 70 }, high: { near: 50, sign: 50, far: 140 }, xhigh: { near: 70, sign: 70, far: 200 } } as const;
const RIM_DETAIL = { low: 1.5, medium: 2.5, high: 4, xhigh: 4 } as const;
/** Reach (m) to be offered fishing and the slowest boat it waits for (m/s); docking and boarding reach: `dock-reach.ts`. */
const REACH = { fish: 15, fishSlow: 2.2 } as const;
const HOP_S = 0.7;
/** Seconds the child is free and in view of the world before a finish show begins. */
const CALM = 2.5;
/** The way down a rainbow: the share of it spent sitting, and how far (rad) the view starts to its side. */
const RIDE_SIT = 0.84;
const RIDE_SIDE = 1;
/** Metres from a fishing place on foot the button shows. */
const FISH_STAND = 2.2;
/** Metres past an island's rim its port and reefs reach (dressing laid there belongs to the island). */
const PORT_ROOM = 40;
/** Nothing happens on land this near (m) to the boat's port. */
const PORT_QUIET = 9;
/** A star comes down at least and at most this far (m) from the child. */
const STAR_OFF = [5, 30] as const;
/** Where on the animals' lawn it may lie, the best first: to the side and out from their home, in the lawn's own reach. */
const STAR_LAWN = [[0, 0.5], [0.3, 0.55], [-0.3, 0.55], [0.5, 0.35], [-0.5, 0.35], [0, 0.72]] as const;
/** What an island reaches past its rim (m) with its headlands and its port. */
const ISLE_ROOM = 9;
/** Metres past the clear water an island is drawn while afloat: a little further than it takes over from its shadow. */
const DRAWN = 120;
/** Metres from the home plaza's centre the kid starts at, toward its port. */
const START_OUT = 11;
/** Where a quay start stands in the home port's frame (`ports.ts`): just through the gate, the town and the dragon's ground ahead, the gate round the picture. */
const QUAY_START = { u: -3, v: 0 } as const;
/** Mouse travel (px) a quay start tilts the camera up by: over the keeper's umbrella, low enough that the course arches on the horizon show whole. */
const QUAY_TILT = 0.07;
const WAKE_SPEED = 26;
/** Metres ahead of the eye the night's lamps are chosen round. */
const LAMPS = { land: 18, sea: 42 } as const;
/** Near a dock nothing new starts at sea (the hidden load has the stage). */
const QUIET = 45;
/** Seconds between the on-foot trap checks, and the kid's chest height (m) a buried check looks up from. */
const RESCUE_EVERY = 0.25;
const CHEST = 0.9;

/** Pointing: a walk longer than this (m) swings the camera behind the kid; clicks this near (m) a port mean its island; the boat stops this short (m) of a clicked spot and hurries past `boost` m. */
const POINT = { swing: 9, port: 16, stop: 4, boost: 45 } as const;

/** Metres the kid has walked, and out of reach, before the boat and the keeper they came ashore by are offered. */
const FRESH = 1.5;
/** Metres within which a port's sign keeps names off itself. */
const SIGN_NEAR = 90;

type Mode = 'walk' | 'board' | 'cast' | 'sail' | 'dock' | 'land';

/** Builds the course as an archipelago on the Mooblox sea in `root`: walk to the harbour, sail, dock, fish, find, wake islands. */
export async function startSea(root: HTMLElement, deps: SeaDeps): Promise<SeaRig> {
  Object.assign(root.style, { position: 'fixed', inset: '0', overflow: 'hidden', touchAction: 'none' });
  if (deps.course) root.classList.add('mooblox-at-sea');
  let world = deps.world;
  const models = deps.models;
  const tier = bootTier();
  const settings = QUALITY[tier];
  installHaze();
  const kit = new MaterialKit(settings.materials);
  for (const m of [kit.plastic, kit.bare, kit.studs, kit.scenery, kit.sceneryBare, kit.sceneryInstanced, kit.jointed, kit.plants]) {
    withWake(m);
    withNight(m);
  }
  const lamps = new NightLamps(tier === 'low');
  // The light over the student's own mark, and the way to it, which the ground and the sea themselves show.
  const markLight = new MarkLight();
  const way = new Way(markLight);
  for (const m of [kit.plastic, kit.bare, kit.studs, kit.scenery, kit.sceneryBare, kit.sceneryInstanced, kit.plants]) way.onGround(m);
  const look = CAMPUS;
  const stage = new Stage(root, { antialias: settings.antialias, shadowMapSize: settings.shadowMapSize, post: settings.post }, look);
  stage.renderer.shadowMap.enabled = settings.shadows;
  const policy = SEA_POLICY[tier]!;
  const progress = deps.store === undefined ? storage() : deps.store;
  const save = new SeaSave(world.courseId, progress, deps.fresh);

  // Islands: the course world's own builders over the sea layout, no bridges (designWorld's port mode), one port each.
  const layoutOf = (w: WorldData): WorldLayout => new SeaLayout(new IslandLayout(deps.home ? { ...look.size, hubRadius: deps.home.radius } : look.size)).layout(w);
  let layout: WorldLayout = layoutOf(world);
  const portPlan = new PortPlan(layout);
  const { ports } = portPlan;
  if (deps.home) layout = withHome(layout, deps.home.shape(ports[0]!));
  const circles: Island[] = [...layout.hubs, ...layout.zones];
  const islandBuilder = new IslandBuilder(kit, look, tier === 'low', RIM_DETAIL[tier]);
  const islandGroup = islandBuilder.build(world, layout, deps.home?.land(ports[0]!));
  // The course main island's one name sign is its gateway's (T2812): its port's arch carries no board.
  const gateway = !deps.home && deps.homeSigns !== undefined;
  // Each island keeps the theme it was first given (a course that changes shape restyles none of the others).
  const themeOf = new Map<number, ThemeId>();
  const themesOf = (w: WorldData, l: WorldLayout): ThemeId[] => {
    const themes = courseThemes(w, l).map((t, i) => themeOf.get(l.zones[i]!.sectionId) ?? t);
    l.zones.forEach((z, i) => themeOf.set(z.sectionId, themes[i]!));
    return themes;
  };
  const dress = (w: WorldData, l: WorldLayout, part?: Redesign): Dressing => {
    const themes = themesOf(w, l);
    if (!deps.home) return courseDressing(w, l, circles, portPlan, themes, !gateway, part);
    const arts = portPlan.arts(look.palette, () => true, () => undefined);
    return clearGround(seaDressing(deps.home.design(l, ports[0]!, look.palette), arts, circles, ports), deps.clear?.(ports[0]!) ?? []);
  };
  const laid = await deps.laid;
  if (laid) {
    themesOf(world, layout);
    portPlan.drawn.push(...laid.arts);
  }
  let dressing = laid?.dressing ?? dress(world, layout);
  sharedPrep()?.share(models.ids, models);
  const level = { minor: tier !== 'low', rich: tier === 'xhigh', detailShadows: tier === 'high' || tier === 'xhigh', minorDistance: MINOR_DISTANCE[tier], placeDetail: PLACE_DETAIL[tier], plants: { material: kit.plants, low: tier === 'low' } };
  const districtBuild = (d: Dressing['districts'][number]): DistrictBuild<BvhCollider> => new DistrictBuild(d, models, kit.scenery, DETAIL_DISTANCE[tier], level, (g) => new BvhCollider(g));
  const districtLamps = (d: Dressing['districts'][number], i: number): void => lamps.set(`district-${i}`, [
    ...lampsIn([...d.glow, ...d.terrain.map((t) => t.geometry)]),
    ...d.placements.filter((p) => p.id === 'town/lantern').map((p) => lanternLamp(p.x, p.y, p.z, p.height)),
  ]);
  const glimmers = farLights();
  /** Every activity's light; from afar only those of open sections show. */
  const plotLamps = (w: WorldData, l: WorldLayout): void => {
    const lit = (plots: readonly Plot[]): Lamp[] => plots.map((p) => plotLamp(p.x, 0, p.z, p.facing));
    lamps.set('plots', lit(l.zones.flatMap((z) => z.plots)));
    glimmers.show(lit(l.zones.flatMap((z) => (w.sections.find((s) => s.id === z.sectionId)?.available ? z.plots : []))));
  };
  dressing.districts.forEach(districtLamps);
  plotLamps(world, layout);
  const landingLamps = (): void => lamps.set('landings', [...ports.map(keeperPoint).map((k) => landingLamp(k.land.x, k.y, k.land.z)), ...ports.flatMap(buoyLamps)]);
  landingLamps();
  let builds: DistrictBuild<BvhCollider>[] = dressing.districts.map(districtBuild);
  const scenery = new Group();
  for (const b of builds) scenery.add(b.group);
  let glow = buildGlow(dressing, kit.glow);
  scenery.add(glow);
  // The course main island's name over its gateway and its shops' names: shown while its district is.
  const homeSigns = dressing.home && deps.homeSigns ? new HomeSigns(dressing.home, () => 0, deps.homeSigns) : null;
  if (homeSigns) scenery.add(homeSigns.mesh);
  islandGroup.add(scenery);
  stage.add(islandGroup);
  const seaMesh = islandGroup.getObjectByName('water') as SeaMesh;
  const water = seaMesh.material;
  way.onSea(water);
  const seaDrawn = setWaterIslands(water, islandBuilder.shore, tier === 'low');
  // The kid walks on each island's own land (a course that changes shape swaps one island's); the merged land is not drawn at sea.
  for (const m of islandGroup.children.filter((o) => o.name === 'land' || o.name === 'tops')) {
    m.removeFromParent();
    (m as Mesh).geometry.dispose();
  }
  const landGroup = islandGroup.getObjectByName('island-land')!;
  const landParts = landGroup.children;
  const collider = new CompositeCollider();
  const landPart = (g: Object3D): ColliderPart => ({ collider: BvhCollider.fromMeshes(g.children), bounds: new Box3().setFromObject(g) });
  const islandParts = landParts.map(landPart);
  /** Islands whose section left the course: shown while the kid is on one or sees it, then sunk for good (T2807). */
  const ghosts = new Set<number>();
  const sunk = new Set<number>();
  /** The section islands still on the sea, each in its own frame, and the discs the water's shore follows. */
  const isles = (): Frame[] => layout.zones.filter((_, k) => !sunk.has(layout.hubs.length + k)).map(zoneFrame);
  const shores = (): Circle[] => [...circles.filter((_, i) => !sunk.has(i)), ...isles().flatMap(headlandDiscs)];
  const solids = (): void => collider.set([...islandParts.filter((_, i) => !sunk.has(i)), ...builds.filter((b) => b.isBuilt && b.collider).map((b) => ({ collider: b.collider!, bounds: b.bounds }))]);

  // Hidden load: the bridge hallway's pieces with an open-sea policy (build near the boat, switch on deep in the haze).
  const budget = new FrameBudget({ target: FRAME_MS, min: 1, max: SLICE_MS[tier], fill: 0.7 });
  const warmup = new GpuWarmup(stage.renderer);
  const hallway = new HallwayLog();
  // The hub island is the World's landmark: always built, drawn and clear of the haze, wherever the boat is.
  const sea = new SeaStreamer(circles, policy, deps.home ? 0 : null);
  let pops = 0;
  let booted = false;
  // Each unit reads its island's build now: a relayout swaps the builds under the streamer.
  const unitFor = (i: number) => ({
    x: circles[i]!.x,
    z: circles[i]!.z,
    radius: circles[i]!.radius,
    get isBuilt() {
      return builds[i]!.isBuilt;
    },
    get busy() {
      return builds[i]!.busy;
    },
    step: () => {
      const b = builds[i]!;
      hallway.step(i, performance.now());
      const done = b.step();
      if (done) {
        warmup.add(b.group);
        hallway.ready(i, performance.now());
      }
      return done;
    },
    finish: () => {
      const b = builds[i]!;
      const t0 = performance.now();
      b.finish();
      warmup.add(b.group);
      if (booted) hallway.inline(i, performance.now(), performance.now() - t0);
    },
    unload: () => builds[i]!.unload(),
  });
  const units = builds.map((_, i) => unitFor(i));
  // The island the kid starts on is built in the worker while the page sets up the rest.
  const landed = deps.keeper === undefined ? -1 : Math.max(0, deps.keeper ? circles.findIndex((_, i) => sectionOf(i)?.id === deps.keeper) : 0);
  const stayed = landed >= 0 || !deps.stay ? -1 : deps.stay.section > 0 ? circles.findIndex((_, i) => sectionOf(i)?.id === deps.stay!.section) : -deps.stay.section < layout.hubs.length ? -deps.stay.section : -1;
  const resumed = landed >= 0 ? landed : stayed;
  const startUnit = units[Math.max(0, resumed)]!;
  if (sharedPrep()) while (!startUnit.step() && !startUnit.busy);
  // A keeper's hop builds its destination island while the umbrella twirls, and keeps it until the kid lands.
  let hop: Hop | null = null;
  /** The islands a finish show goes between, built ahead and kept for it. */
  let showing: { readonly from: number; readonly to: number } | null = null;
  const metric = (u: unknown, i: number, x: number, z: number): number => (sunk.has(i) ? Infinity : (hop?.pinning && hop.to === i) || showing?.from === i || showing?.to === i ? 0 : sea.metric(u, i, x, z));
  const streamer = new DistrictStreamer(units, { sliceMs: SLICE_MS[tier], keep: policy.keep, drop: policy.drop }, undefined, metric, budget);
  const haze = new Haze(stage.scene.fog as Fog, HAZE_BAND);
  // Its port fixtures stand past the rim; the water round it stays hazed (a course sea keeps nothing clear).
  keepClear(circles[0]!.x, circles[0]!.z, sea.landmark === null ? 0 : circles[0]!.radius + 25, WATER_Y + 0.3);
  /** Keeps the haze off the harbour the kid is in: its wall and guardians stay clear from the dock. Let go at sea, inside the boat's own clear water. */
  const clearHarbour = (x: number, z: number, afloat: boolean): void => {
    if (sea.landmark !== null) return;
    if (tide.bed) return keepClear(tide.clear.x, tide.clear.z, tide.clear.r, tide.clear.y);
    const far = finale.afield && showing ? finale.plan!.harbour(finale.t) : null;
    const h = ports[far?.there ? showing!.to : afloat ? port.island : sea.current]!;
    const c = portPoint(h, HARBOUR_DISC.u, HARBOUR_DISC.v);
    keepClear(c.x, c.z, h.kind === 'walled' && (far?.there || !afloat || Math.hypot(c.x - x, c.z - z) < HARBOUR_DISC.r) ? HARBOUR_DISC.r * (far?.k ?? 1) : 0, WATER_Y - 2);
  };
  const signs = new CanvasSignPainter(() => undefined, true);
  let props = new PropsLayer(createProp, { kit, signs }).build(world, layout);
  stage.add(props.group);
  const propIslands = (l: WorldLayout): Map<number, number> => new Map(l.zones.flatMap((z, i) => z.plots.map((p) => [p.activityId, l.hubs.length + i] as const)));
  let propIsland = propIslands(layout);

  // The kid: the course world's avatar, controls and camera.
  const avatars = await AvatarKit.load(deps.assets);
  const outfitter = new Outfitter(avatars);
  const avatar = await outfitter.create(decodeLook(deps.avatar, avatars.bodies.map((b) => b.id)));
  stage.add(avatar.root);
  const controls = deps.controls ?? new Controls();
  const words = { ...DEFAULT_SCREEN_STRINGS, ...deps.strings };
  const finger = window.matchMedia('(pointer: coarse)').matches;
  const camera = new FollowCamera(stage.camera, stage.renderer.domElement, collider.eye);
  const coarse = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  const touch = new TouchControls(stage.canvasHost, coarse || new URLSearchParams(location.search).has('touch'), controls);
  // Paused while a full-screen editor is open, under the sail gate too; the book's walks steer under the sail gate.
  const paused = new GatedInput(new CombinedInput([new KeyboardInput(), touch]));
  const input: InputSource = paused;
  let at: { x: number; z: number } = { x: 0, z: 0 };
  const guided = new GuidedWalk(input, () => at, camera);
  const gated = new GatedInput(guided);
  // The kid starts out past the fountain on the way to the harbour (the camera behind clears the fountain wall).
  const hub0 = layout.hubs[0]!;
  const out = Math.atan2(ports[0]!.x - hub0.x, ports[0]!.z - hub0.z);
  const keeperLand = landed >= 0 ? keeperPoint(ports[landed]!).land : null;
  const stayAt = stayed >= 0 ? { x: circles[stayed]!.x + deps.stay!.dx, z: circles[stayed]!.z + deps.stay!.dz } : null;
  const startAt = keeperLand ? { x: keeperLand.x, z: keeperLand.z } : stayAt ? stayAt : resumed > 0 ? { ...ports[resumed]!.step } : deps.quay ? portPoint(ports[0]!, QUAY_START.u, QUAY_START.v) : { x: hub0.x + Math.sin(out) * START_OUT, z: hub0.z + Math.cos(out) * START_OUT };
  const startFace = keeperLand ? keeperLand.yaw : stayAt ? deps.stay!.yaw : resumed > 0 ? wrap(ports[resumed]!.yaw + Math.PI) : deps.quay ? wrap(ports[0]!.yaw + Math.PI) : out;
  const spawn = new Vector3(startAt.x, resumed > 0 || keeperLand || stayAt ? PORT.stageY + 0.3 : 2, startAt.z);
  sea.update(spawn.x, spawn.z, false);
  if (resumed > 0) sea.current = resumed;
  await seaDrawn;
  while (startUnit.busy) await new Promise((done) => setTimeout(done));
  streamer.finishWanted(spawn.x, spawn.z);
  solids();
  const player = new Player(avatar, collider, spawn, gated, camera);
  at = player.body.position;
  // The kid starts on the plaza facing the harbour: the avenue, the arch with the island's name and the sea beyond.
  player.teleport(startAt.x, startAt.z, startFace);
  if (deps.quay && resumed <= 0 && !keeperLand) camera.tilt += QUAY_TILT;
  let mouse: MouseLook | null = null;

  // Sound: the page's engine in the course world; on the dev page the world's mix, the lullaby, splashes, gulls and finds.
  const own = deps.audio ? null : ownSound(deps, player);
  const engine = { play: (id: SfxId): void => void (deps.audio ? deps.audio() : own)?.play(id), playAt: (id: SfxId, at: { x: number; y: number; z: number }, r: number): void => void (deps.audio ? deps.audio() : own)?.playAt(id, at, r) };

  // Effects shared by the systems.
  const effects = new SeaEffects((o) => stage.add(o), tier);
  const { splashes, sparkles } = effects;
  const fireworks = (x: number, z: number): void => effects.fireworks(x, z);
  const falling = new Falling(tier === 'low', (x, z) => groundAt(collider, x, z, stage.camera.position.y + 1) ?? WATER_Y);
  stage.add(falling.group);
  falling.grow(dressing.trees.filter((t) => t.sheds));

  // The boat.
  let boatLook: BoatLook = decodeBoat(deps.boat);
  const boat = new Boat(kit, boatLook);
  avatars.draw(boatLook.flag);
  stage.add(boat.group);
  // Sea lanes: from a plaza's port round to each island it serves (and plaza to plaza): finds and sights lie along them.
  const laneTo = (from: number, to: number): Lane => {
    const sec = sectionOf(to);
    const todo = sec?.activities.find((x) => x.available && x.completion.tracking !== CompletionTracking.None && !isDone(x.completion));
    return { points: seaRoute(ports[from]!.mouth, ports[to]!.mouth, circles, ports), sectionId: sec?.id ?? 0, cmid: todo?.id ?? null };
  };
  const lanes: Lane[] = laneEnds(layout).map(([from, to]) => laneTo(from, to));
  const home = ports[0]!;
  const startPort = ports[Math.max(0, resumed)]!;
  const state = boatAt(startPort.berth.x, startPort.berth.z, startPort.berth.yaw);
  let moored: Harbour | null = startPort;
  const track: { x: number; z: number }[] = [];

  function sectionOf(i: number): Section | null {
    if (i < layout.hubs.length) return i === 0 ? (world.sections.find((s) => s.number === 0 && !layout.zones.some((z) => z.sectionId === s.id)) ?? null) : null;
    return world.sections.find((s) => s.id === layout.zones[i - layout.hubs.length]!.sectionId) ?? null;
  }
  const nameOf = (i: number): string => (i === 0 ? (deps.homeName ?? deps.homeSigns?.name ?? 'Home') : (sectionOf(i)?.name ?? `Island ${i}`));
  /** Why island `i` is closed, as plain text; null when it is open. */
  const shutOf = (i: number): string | null => {
    const s = sectionOf(i);
    return s && !s.available ? s.lock || htmlToText(s.availableInfo) : null;
  };
  const boardOf = (i: number): string => (gateway && i === 0 ? '' : nameOf(i));
  const finished = (s: Section | null): boolean => !!s && s.activities.every((a) => a.completion.tracking === CompletionTracking.None || isDone(a.completion));
  const doneOf = (s: Section | null): number => s?.activities.filter((a) => a.completion.tracking !== CompletionTracking.None && isDone(a.completion)).length ?? 0;
  const tracked = (s: Section | null): number => s?.activities.filter((a) => a.completion.tracking !== CompletionTracking.None).length ?? 0;

  // Course progress seen from the sea: bloom, next step, currents, guardians, treasure.
  const seaIslands: SeaIsland[] = circles.map((c, i) => {
    const s = sectionOf(i);
    return { ...c, index: i, section: s, bloom: bloomLevel(doneOf(s), tracked(s)), awake: i === 0 || (s ? save.has('awake', s.id) : true) };
  });
  const islandOfSection = (id: number): number => seaIslands.findIndex((s) => s.section?.id === id);
  let nextAct = nextActivity(world);
  let next = nextAct ? Math.max(0, islandOfSection(nextAct.sectionId)) : null;
  const steps = [...world.sections].sort((a, b) => a.number - b.number).map((s) => ({ island: islandOfSection(s.id), finished: finished(s), open: s.available })).filter((s) => s.island >= 0);
  const currents: Current[] = currentEdges(steps).map(([from, to]) => ({ from, to, points: seaRoute(ports[from]!.mouth, ports[to]!.mouth, circles, ports) }));
  /** Island `i`'s guard: a section's own beast; a plaza's port stands for its sections, the main island's for the whole course. */
  const guardOf = (i: number): Guard => {
    const zone = layout.zones[i - layout.hubs.length];
    const port = ports[i]!;
    if (zone) return { port, id: zone.sectionId, beast: BEASTS[themeOf.get(zone.sectionId)!], flags: flagsOf(sectionOf(i)) };
    const own = layout.zones.filter((z) => z.anchor === layout.hubs[i]).map((z) => z.sectionId);
    // Remembered under the plaza's first section, below zero so it never meets a section's own light.
    return { port, id: i && -(own[0] ?? 0), beast: port.kind === 'walled' ? PLAZA_BEAST : null, flags: plazaFlags(i ? world.sections.filter((s) => own.includes(s.id)) : world.sections) };
  };
  const guards = circles.map((_, i) => guardOf(i));
  const lightReady = ({ id, flags }: Guard): boolean => flags.length > 0 && flags.every(Boolean) && !save.has('lit', id);
  const treasures: Treasure[] = seaIslands
    .filter((s) => s.section && tracked(s.section) > 0 && finished(s.section))
    .map((s) => ({ sectionId: s.section!.id, island: s.index, ...treasureSpot(world.courseId, s.section!.id, circles[s.index]!, circles, currents) }));

  // The plug-in systems.
  const events = new SeaEvents();
  const pacer = new Pacer(PACE[tier]);
  const env: SeaEnv = {
    kit,
    tier,
    events,
    pacer,
    add: (o: Object3D) => stage.add(o),
    splash: (x, y, z, n, s) => splashes.kick(x, y, z, n, s),
    sparkle: (x, y, z) => sparkles.kick(x, y, z, 18, 1),
    play: (id: SfxId, at) => (at ? engine.playAt(id, { x: at.x, y: WATER_Y, z: at.z }, 60) : engine.play(id)),
  };
  const openMap = (o = !chart.open): void => {
    bag.toggle(false);
    journal.toggle(false);
    chart.toggle(o);
  };
  const openJournal = (o = !journal.open): void => {
    bag.toggle(false);
    chart.toggle(false);
    journal.toggle(o);
  };
  const corner = {
    ...(deps.strings ? { strings: deps.strings } : {}),
    controls,
    touch: finger,
    busy: () => paused.frozen || chart.open || journal.open || yard.open || keeperMenu.isOpen || fishing.open || gate.isPaused || (hop !== null && !hop.over),
    opened: (open: boolean) => {
      paused.frozen = open;
      mouse?.panel(open);
    },
  };
  const bag = new Bag(root, corner);
  const gear = new Settings(root, corner);
  screenKeys(root, bag, gear, corner.busy);
  bag.add('map', words.bag_map, () => openMap(true));
  bag.add('logbook', words.bag_logbook, () => openJournal(true));
  const hud = new SeaHud(root, bag.status, { full: words.fullsail, skip: words.do_skip }, deps.course ? null : true);
  // Full sail: the boat runs faster at the kid's tap (F).
  const fullSail = new FullSail();
  hud.onFullSail = () => fullSail.toggle();
  // Like the boatyard, the chart and the logbook free the cursor while open.
  const chart = new SeaMap(root, (open) => mouse?.panel(open), deps.chart ?? null, deps.strings);
  const logbook = new Logbook(world.courseId, progress, deps.fresh);
  const sky = new SeaSky(env, stage, root, {
    islands: circles,
    ports: ports.map((h) => h.mouth),
    target: () => (next !== null ? ports[next]!.mouth : null),
  }, { boat: state, spin: (r) => boat.spin(r) }, seaMesh, { seed: deps.home ? Math.floor(Math.random() * 1e5) : world.courseId, store: storage() });
  const { weather, phenomena, demo } = sky;
  // Compiled now: the first storm costs no long frame.
  const bigWaves = phenomena.swell.drawnWith();
  if (bigWaves) warmup.compile(bigWaves, stage.camera, stage.scene, settings.post);
  // The one roof a kid walks under: the dragon's hall.
  const hall = dressing.dragon;
  if (hall) GROUND_UNIFORMS.uDry.value.set(hall.x + TOWER_Z * Math.sin(hall.yaw), hall.z + TOWER_Z * Math.cos(hall.yaw), HALL.r, hall.y + H.eaves);
  else GROUND_UNIFORMS.uDry.value.set(0, 0, 0, 0);
  if (hall) lamps.set('dragon', dragonLamps(hall));
  showClimate(climate);
  const stars = starField(tier === 'low');
  const aurora = northernLights();
  stars.visible = aurora.visible = glimmers.visible = false;
  stage.scene.add(stars, aurora, glimmers);
  const finale = new FinishShow(root, tier === 'low', { skip: words.show_skip });
  stage.add(finale.group);
  const hopLight = new HopRainbow();
  stage.add(hopLight.mesh);
  const journal = new JournalView(root, logbook, (open) => mouse?.panel(open), sky.choice);
  let aim: OwnAim | null = null;
  const plotOf = (id: number | undefined): Plot | null => layout.zones.flatMap((z) => z.plots).find((p) => p.activityId === id) ?? null;
  let nextPlot = plotOf(nextAct?.id);
  const yard = new Boatyard(root, boatLook, { ...DEFAULT_YARD_STRINGS, ...deps.strings }, () => new Boat(kit, boatLook), (l) => {
    boatLook = l;
    boat.setLook(l);
    window.clearTimeout(saving);
    saving = window.setTimeout(() => void deps.savePreference(BOAT_PREFERENCE, encodeBoat(l)).catch(() => undefined), SAVE_DELAY_MS);
  }, (open) => {
    paused.frozen = open;
    mouse?.panel(open || gate.isPaused);
    if (open) return;
    avatars.draw(boatLook.flag);
    drawn?.();
    drawn = null;
  });
  let drawn: (() => void) | null = null;
  let saving = 0;
  /** The finds and the sights: a first set of each, then one per batch of islands that came into the course. */
  const isTaken = (id: number): boolean => save.has('taken', id);
  const pickupSets = [new Pickups(env, lanes, world.courseId, isTaken)];
  const schools = new FishSchools(env);
  const islets = dressing.islets ?? [];
  /** What lies at sea where no sight may come to stand. */
  const afloat = (): Circle[] => [...islets, ...pickupSets.flatMap((p) => p.finds.map(({ x, z }) => ({ x, z, radius: 3 }))), ...treasures.map(({ x, z }) => ({ x, z, radius: 3 }))];
  const sightSets = [new Sights(env, lanes, models, { islands: circles, ports, taken: afloat() })];
  /** What a boat under way goes round out at sea. */
  const atSea = (): Circle[] => [...sightSets.flatMap((s) => s.rounds), ...islets];
  const treasureRings = new TreasureRings(env, treasures, (t) => save.has('hauled', t.sectionId));
  const surprises = new Surprises([new Whale(env), new FlyingFish(env), new Squall(env)], world.courseId * 7919 + Math.floor(Date.now() / 86_400_000), 'Whale', pacer);
  const berthGuide = new BerthGuide(env);
  const landShows = (i: number): boolean => landParts[i]!.visible;
  const isLit = (g: Guard): boolean => !sunk.has(g.port.island) && save.has('lit', g.id);
  /** The harbour mouths' guardians: the first set, then one per batch of islands that came into the course. */
  const guardianSets = [new Guardians(env, [...guards], landShows, isLit, lightReady)];
  const harbourLife = new HarbourLife(env, [...ports], circles.map((_, i) => boardOf(i)), (t) => kit.textured(t), landShows);
  /** Ties the boat up at `h`, its sails folded, or lets it go with null. */
  const moor = (h: Harbour | null): void => {
    harbourLife.moor(h);
    boat.folded = h !== null;
  };
  moor(startPort);
  /** Ties the boat up at `h`'s berth. */
  const berth = (h: Harbour): void => {
    moored = h;
    moor(h);
    Object.assign(state, boatAt(h.berth.x, h.berth.z, h.berth.yaw));
  };
  // The rainbow keepers: one on every quay, hopping the kid to any island of the course, the boat along.
  const teleporter = await Teleporter.create(avatars, ports, kit.bare, (k) => {
    k.avatar.root.traverse((o) => (o.castShadow = settings.shadows && tier !== 'low'));
    stage.add(k.avatar.root);
  });
  const keeperStrings = { ...DEFAULT_TELEPORT_STRINGS, ...deps.strings };
  const keeperMenu = new TeleportMenu(root, keeperStrings);
  const skyFade = new SkyFade(root);
  // The keeper's Next marker: set from the keeper's Next activity row or a book pick of the next activity, gone on arrival.
  const nextMarker = new NextMarker();
  const beam = new NextBeam();
  stage.add(beam.group);
  stage.add(markLight.mesh);
  const markNext = (id: number): boolean => nextMarker.set(id, world.guide);
  const keeperIslands = (): IslandEntry[] =>
    circles.flatMap((_, i) => (ghosts.has(i) || sunk.has(i) ? [] : [i])).map((i) => {
      const s = sectionOf(i);
      return { island: i, name: nameOf(i), done: doneOf(s), total: tracked(s), locked: s && !s.available ? s.availableInfo || s.lock : null };
    });
  // The far isles: scenery on the far horizon, the same 16 in every place (`?farisles=0` leaves them out).
  const far = new URLSearchParams(location.search).get('farisles') === '0' ? null : new FarIsles((o) => stage.add(o), deps.farClear ?? (() => ({ arches: [], home: null })), !deps.home);
  // The islands of a course as shadows of themselves beyond the haze.
  const shadows = deps.home ? null : new IsleShadows((o) => stage.add(o), haze, policy.view, {
    real: (i) => builds[i]!.isBuilt && builds[i]!.group.visible,
    shut: (i) => sectionOf(i)?.available === false,
  }, async (shapes) => {
    const made = await sharedPrep()?.isles(shapes).catch(() => null);
    return made ? made.map(unpackGeometry) : shapes.map(isleShape);
  });
  const isleOf = (i: number): Isle => {
    const c = circles[i]!;
    const zone = layout.zones[i - layout.hubs.length];
    const theme = zone ? themeOf.get(zone.sectionId)! : null;
    return { x: c.x, z: c.z, port: ports[i]!, shape: { radius: c.radius, count: zone ? zone.plots.length : null, theme, main: i === 0, guard: theme ? BEASTS[theme] : PLAZA_BEAST, trees: treesOf(c, ports[i]!, dressing.trees) } };
  };
  shadows?.lay(new Map(circles.map((_, i) => [i, isleOf(i)])));
  const gardens: SeaGarden[] = [];
  const reefClear = (x: number, z: number): boolean =>
    !inAnyHarbour(ports, x, z) && [...islets, ...gardens.flatMap((g) => g.spots.map((s) => ({ ...s, radius: CLUMP })))].every((c) => Math.hypot(x - c.x, z - c.z) > c.radius + CLUMP) && circles.every((c, i) => (c.coast ? -inFrom(c, x, z) : Math.hypot(x - c.x, z - c.z) - sandReach(layout.zones[i - layout.hubs.length] ?? c, x, z)) > CLUMP) && isles().every((f) => headlandSolids(f, 1).every((c) => Math.hypot(x - c.x, z - c.z) > c.radius)) && !dressing.dens?.some((d) => d.kind === 'whale' && Math.hypot(x - d.x, z - d.z) < d.r + 2.5);
  gardens.push(new SeaGarden(env, seaIslands, reefClear));
  const systems: SeaSystem[] = [
    schools,
    new Dolphins(env),
    new Gulls(env, (x, z) => pickupSets.map((p) => p.nearest(x, z)).find((f) => f) ?? null, () => boat),
    surprises,
    new Turtles(env),
    ...pickupSets,
    ...(dressing.finds ? [new LandFinds(env, dressing.finds, player.body.position, isTaken)] : []),
    ...sightSets,
    ...guardianSets,
    treasureRings,
    ...gardens,
    harbourLife,
    berthGuide,
    ...(demo ? [demo] : []),
    phenomena,
    weather,
    ...(far ? [far] : []),
    ...(shadows ? [shadows] : []),
  ];
  const fishing = new FishingView(root, kit, (o) => stage.add(o), (name, size) => events.emit({ kind: 'catch', fish: name, size }), () => undefined);
  // The HUD counts and the taken finds are kept in the sea memory: a reload shows the same catch.
  const counts: Record<string, number> = { star: 0, gem: 0, chest: 0, fish: 0, ...save.data.counts };
  const bump = (id: keyof typeof counts): void => {
    counts[id] = save.count(id);
    hud.count(id as 'star', counts[id]!);
  };
  for (const id of ['star', 'gem', 'chest', 'fish'] as const) hud.count(id, counts[id]!);
  const spotted = new Set<string>();
  // The spot counter is the logbook's: different things ever spotted.
  hud.count('spot', logbook.spotted);
  const seaWords = { ...DEFAULT_SEA_STRINGS, ...deps.strings };
  const tellFind = (sticker: boolean, name: string, line: string): void => hud.note({ picture: findArt(name), line: sticker ? seaWords.sea_sticker : line, text: findName(name, deps.strings) });
  let crossing = 0;
  events.on((e) => {
    if (e.kind === 'pickup') {
      if (e.find !== undefined) save.add('taken', e.find);
      if (e.what === 'star') bump('star');
      else if (e.what === 'chest' && e.payload.key?.startsWith('gem:')) {
        bump('gem');
        logbook.note('find', 'Gem');
        const act = world.sections.flatMap((s) => s.activities).find((a) => a.id === e.payload.cmid);
        if (act) hud.note({ picture: findArt('Gem'), line: seaWords.sea_gem, text: seaWords.sea_gem_of.replace('{activity}', () => act.name) });
        else tellFind(false, 'Gem', seaWords.sea_found);
      } else if (e.what === 'chest') {
        bump('chest');
        if (e.payload.sectionId !== undefined) save.add('hauled', e.payload.sectionId);
        tellFind(logbook.note('find', 'Treasure chest'), 'Treasure chest', seaWords.sea_found);
        fireworks(e.x, e.z);
      } else if (e.what === 'bottle') tellFind(logbook.note('find', 'Message in a bottle'), 'Message in a bottle', seaWords.sea_found);
      else if (e.what === 'page') tellFind(logbook.note('find', 'Lost page'), 'Lost page', seaWords.sea_found);
    } else if (e.kind === 'spot') {
      if (spotted.has(`${crossing}:${e.what}`)) return;
      spotted.add(`${crossing}:${e.what}`);
      const first = logbook.note('spot', e.what);
      hud.count('spot', logbook.spotted);
      tellFind(first, e.what, seaWords.sea_spotted);
    } else if (e.kind === 'catch') {
      bump('fish');
      if (logbook.note('catch', e.fish, e.size)) tellFind(true, e.fish, '');
      engine.play('gem');
    }
    journal.refresh();
  });

  // The sea's own button (boat, keeper, dock, fish): the nearest action on offer shows and E runs it.
  interface Action {
    readonly metres: number;
    /** The small line over the name; '' for none. */
    readonly verb: string;
    readonly name: string;
    readonly picture?: PromptPicture;
    readonly locked?: string;
    readonly run: () => void;
    readonly hold?: () => void;
  }
  let action: Action | null = null;
  let said = '';
  const prompt = new ActivityPrompt(root, () => action?.run(), '', words.do_locked);
  prompt.element.dataset['kind'] = 'sea';
  prompt.onLocked = () => action?.run();
  const offer = (next: Action | null): void => {
    action = next;
    prompt.hold = next?.hold ?? null;
    const text = next ? `${next.verb}|${next.name}|${next.locked ?? ''}` : '';
    if (text === said) return;
    said = text;
    prompt.show(next && { verb: next.verb, name: next.name, picture: next.picture ?? 'none', locked: next.locked ?? null, openable: next.locked === undefined });
  };
  eKey().add({
    distance: () => (action && !paused.frozen ? action.metres : null),
    run: () => action?.run(),
    prompt,
    get hold() {
      return action?.hold ?? null;
    },
  });
  /** Whether there is a voyage to skip now: the white button by the helm, or E. */
  let skippable = false;
  hud.onSkip = () => skippable && skipVoyage();
  eKey().add({ distance: () => (skippable && !paused.frozen ? 0 : null), run: () => skipVoyage() });
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && !e.repeat) {
      if (chart.open) openMap(false);
      else if (journal.open) openJournal(false);
      else if (fishing.open) fishing.close();
    }
    if (e.repeat || e.target instanceof HTMLInputElement) return;
    if (yard.open) {
      if (e.code === 'Escape' || e.code === YARD_KEY) yard.toggle(false);
      return;
    }
    if (e.code === 'KeyM') openMap();
    else if (e.code === 'KeyJ') openJournal();
    else if (e.code === FULL_SAIL.key) fullSail.toggle();
  });

  // Boarding, casting off, sailing, docking, landing.
  let mode: Mode = 'walk';
  let tween = 0;
  let tweenFrom = { x: 0, y: 0, z: 0 };
  /** The scripted run on the water (casting off, docking) and its port. */
  let glide: Glide | null = null;
  let glideT = 0;
  let port: Harbour = startPort;
  const ev: SailEvents = { hopped: false, landed: 0, bumped: false };
  const boatSolids: Circle[] = [];
  let fixedSolids = 0;
  /** What the boat sails round: every island still on the sea, its port, and the sights. */
  const fixSolids = (): void => {
    boatSolids.length = 0;
    boatSolids.push(
      ...(deps.home ? islandBuilder.shore : circles.filter((_, i) => !sunk.has(i))).map((c) => ({ x: c.x, z: c.z, radius: c.radius + Sail.shore })),
      ...isles().flatMap((f) => headlandSolids(f, Sail.shore)),
      ...ports.filter((h) => !sunk.has(h.island)).flatMap((h) => h.solids),
      ...sightSets.flatMap((s) => s.solids).map((c) => ({ ...c, radius: c.radius + HULL_OFF })),
    );
    fixedSolids = boatSolids.length;
  };
  fixSolids();
  const rocks = deps.rocks?.(ports[0]!) ?? [];
  const board = (h: Harbour): void => {
    port = h;
    mode = 'board';
    tween = 0;
    tweenFrom = { x: player.body.position.x, y: player.body.position.y, z: player.body.position.z };
    gated.frozen = true;
    engine.play('jump');
  };
  const castOff = (): void => {
    sit();
    camera.yaw = wrap(state.yaw + Math.PI);
    moored = null;
    moor(null);
    crossing++;
    glide = castOffGlide(port);
    leaving = port;
    docks.clear();
    glideT = 0;
    mode = 'cast';
    engine.play('prompt');
  };
  const dock = (h: Harbour): void => {
    port = h;
    glide = dockRun(state, state.speed, h);
    glideT = 0;
    mode = 'dock';
    fishing.close();
  };
  const goAshore = (): void => {
    moored = port;
    moor(port);
    engine.play('land');
    mode = 'land';
    tween = 0;
  };
  const seat = new Vector3();
  const seatWorld = (): Vector3 => {
    boat.group.updateMatrixWorld();
    return boat.seat.getWorldPosition(seat);
  };
  const behind = camera.behind;
  const sailCamera = new SailCamera(camera, state, boat);
  // Afloat the kid stays in the scene and takes the seat's world pose each frame (pets, pick-ups and sound read world positions).
  let riding = false;
  const seatTurn = new Quaternion();
  const ride = (): void => {
    const root = player.avatar.root;
    root.quaternion.copy(boat.seat.getWorldQuaternion(seatTurn));
    root.position.set(0, -SEAT, 0).applyQuaternion(seatTurn).add(seatWorld());
    player.avatar.setMotion(state.speed, 0);
  };
  const sit = (): void => {
    riding = true;
    camera.behind = true;
    ride();
    player.avatar.root.scale.setScalar(1);
    player.avatar.play('sit');
  };
  const stand = (): void => {
    riding = false;
    camera.behind = behind;
    const r = player.avatar.root.rotation;
    r.set(0, r.y, 0);
  };
  const wakeIsland = (i: number): void => {
    const s = seaIslands[i]!;
    if (s.awake) return;
    waking.push({ i, front: 0 });
    engine.play('fanfare');
    events.emit({ kind: 'arrive', island: i, first: true });
  };
  const waking: { i: number; front: number }[] = [];
  const lightUp = (g: Guard): void => {
    const { island } = g.port;
    save.add('lit', g.id);
    for (const set of guardianSets) set.light(g);
    logbook.note('light', `${nameOf(island)}'s guardians`);
    engine.play('complete');
    const over = portPoint(g.port, WALL.u, 0);
    fireworks(over.x, over.z);
    events.emit({ kind: 'light', island, payload: g.id > 0 ? { sectionId: g.id } : {} });
  };

  // Go there (and the dev start): the autopilot sails the route to a port, docks and goes ashore, then walks to `goPlot`.
  let voyage: Voyage | null = null;
  /** The Skip of a voyage to an arch. */
  const gateSkips = new WeakMap<Voyage, GateSkip>();
  let goPlot: Plot | null = null;
  if (deps.start) {
    const target = Math.min(circles.length - 1, Math.max(layout.hubs.length, deps.start.to));
    if (deps.start.autopilot) voyage = planVoyage(home.mouth, ports[target]!, circles, ports, atSea());
    Object.assign(state, boatAt(home.mouth.x, home.mouth.z, home.mouth.yaw));
    moored = null;
    moor(null);
    mode = 'sail';
    gated.frozen = true;
    sit();
    camera.yaw = wrap(state.yaw + Math.PI);
    sailCamera.cut();
  }
  booted = true;

  const resize = (): void => {
    stage.resize(pixelRatio(tier, window.devicePixelRatio) * steady.ease.sharp);
    gate.gap = steady.ease.gap;
    boat.reach = stage.camera.aspect < 1 ? 0.55 : 1;
  };
  window.addEventListener('resize', resize);

  // Pointing: a click or tap walks there, uses what it lands on, or steers the boat.
  /** What a click walks to and does there, once within `reach` m; any other way of moving lets go of it. */
  let intent: { readonly x: number; readonly z: number; readonly reach: number; readonly use: () => void } | null = null;
  /** The water the boat steers for after a click. */
  let helm: { readonly x: number; readonly z: number } | null = null;
  const pointing = new Pointing(stage.renderer.domElement, stage.canvasHost, stage.camera, collider, {
    free: () => !paused.frozen && !keeperMenu.isOpen && !fishing.open && !chart.open && !journal.open && (mode === 'walk' ? !hop || hop.over : mode === 'sail' && !voyage),
    at: () => (mode === 'walk' ? player.body.position : state),
    points: (byTouch) => controls.points(byTouch),
    touch: finger,
    held: () => mouse?.held ?? false,
    busy: () => guided.active || departing !== null,
    signs: () => {
      const eye = stage.camera.position;
      const boards = ports.filter((h) => boardOf(h.island)).map((h) => ({ x: h.x, y: PORT.stageY + gateLift(h) + ARCH.board.y, z: h.z, w: ARCH.board.w, h: ARCH.board.h }));
      const name = homeSigns && dressing.home ? [{ x: dressing.home.arch.x, y: HOME_ARCH.board.y, z: dressing.home.arch.z, w: HOME_ARCH.board.w, h: HOME_ARCH.board.h }] : [];
      return [...name, ...boards].filter((s) => Math.hypot(s.x - eye.x, s.z - eye.z) < SIGN_NEAR);
    },
    land: (p) => {
      const near = ports.find((h) => !sunk.has(h.island) && Math.hypot(h.berth.x - p.x, h.berth.z - p.z) < POINT.port);
      const on = circles.findIndex((c, i) => !sunk.has(i) && Math.hypot(c.x - p.x, c.z - p.z) < c.radius + 10);
      const island = on >= 0 ? on : (near?.island ?? -1);
      if (mode === 'walk' && (island < 0 || island === sea.current)) return walkTo(p);
      return island >= 0 && sailIn(island);
    },
    water: (p) => {
      const h = ports.find((q) => !sunk.has(q.island) && q.island !== leaving?.island && Math.hypot(q.berth.x - p.x, q.berth.z - p.z) < POINT.port);
      if (mode === 'walk') return !!h && shutOf(h.island) !== null && sailIn(h.island);
      if (h) return sailIn(h.island);
      helm = { x: p.x, z: p.z };
      return true;
    },
    dry: (p) => tide.bed?.dry(p.x, p.z) ?? false,
  });
  stage.add(pointing.marker);
  const boatName = deps.strings?.['point_boat'] ?? 'Your boat';
  const walkTo = (p: { x: number; z: number }): boolean => {
    const from = player.body.position;
    const lawn = (a: GroundPoint, b: GroundPoint): Leg[] | null => spotRoute(walkGridOf(view), ports[sea.current]!, a, b);
    const route = tide.bed?.route(from, p, lawn) ?? lawn(from, p);
    if (!route) return false;
    departing = null;
    intent = null;
    goPlot = null;
    guided.start(route, Math.hypot(p.x - from.x, p.z - from.z) > POINT.swing);
    return true;
  };
  const goUse = (to: { x: number; z: number }, reach: number, use: () => void): boolean => {
    if (mode !== 'walk' || !walkTo(to)) return false;
    intent = { x: to.x, z: to.z, reach, use };
    return true;
  };
  /** The click's walk got there: use it; the walk ended short of it: let go. */
  const stepIntent = (): void => {
    if (!intent) return;
    const { x, z, reach, use } = intent;
    const p = player.body.position;
    if (Math.hypot(p.x - x, p.z - z) <= reach) {
      intent = null;
      guided.cancel();
      use();
    } else if (!guided.active) intent = null;
  };
  /** Sails to island `i` and docks; a closed one says why it is. */
  const sailIn = (i: number): boolean => {
    const shut = shutOf(i);
    if (shut !== null) {
      hud.note({ picture: PADLOCK, line: seaWords.sea_closed.replace('{name}', () => nameOf(i)), text: shut }, true);
      return false;
    }
    departing = null;
    intent = null;
    helm = null;
    return sailToIsland(i, null);
  };
  /** The island of the student's own mark in this sea, or null. */
  const markedIsland = (): number | null => ownTrip(aim?.mark()?.dest ?? null, world.courseId, islandOfSection, () => null, () => null)?.island ?? null;
  /** Whether island `i` is where the own mark, else the guide's next, leads. */
  const leadTo = (i: number): { lead: Lead } | null => (i === markedIsland() ? { lead: { own: true } } : i === next ? { lead: { own: false } } : null);
  /** The boat's lead ashore: to the own mark's island, else to the guide's next. */
  const boatLead = (h: Harbour): { lead: Lead } | null => {
    const own = markedIsland();
    const to = own !== null && own !== h.island ? own : next;
    return to === null || to === h.island ? null : { lead: { own: to === own, sail: { name: nameOf(to), run: () => void sailIn(to) } } };
  };
  const isleAt = new Vector3();
  pointing.add(() => {
    const out: PointTarget[] = [];
    if (mode === 'walk') {
      const h = ports[sea.current]!;
      const k = teleporter.at(sea.current);
      if (moored === h) {
        const hull = { x: state.x, y: WATER_Y + 1.6, z: state.z, r: 2.6 };
        // The view passes low over the hull to the island behind it: only the boat's own body counts.
        const body = [-2.2, 0, 2.2].map((k) => ({ x: state.x + Math.sin(state.yaw) * k, y: WATER_Y + 0.6, z: state.z + Math.cos(state.yaw) * k, r: 1.3 }));
        // From the island only the mast stands over the quay; from the dock it is close and thin.
        const p = player.body.position;
        const mast = { ...hull, r: Math.hypot(p.x - state.x, p.z - state.z) < 12 ? 0.3 : 0.8, up: boat.masthead.y - 2 };
        const hit = ({ ray: { origin, direction } }: Raycaster, slack: number): number | null => [...body, mast].reduce<number | null>((d, b) => d ?? ballHit(origin, direction, b, slack), null);
        out.push({ key: 'boat', name: boatName, ...hull, hit, pinY: WATER_Y + 4.6, ...boatLead(h), run: () => goUse(h.step, 1.2, () => board(h)) });
        const g = guards[h.island]!;
        if (lightReady(g)) out.push({ key: 'light', name: words.do_light, x: h.light.x, y: h.light.y - 1, z: h.light.z, r: 2.4, up: 4, run: () => goUse(h.step, 1.2, () => lightReady(g) && lightUp(g)) });
      }
      if (k) {
        const p = k.avatar.root.position;
        out.push({ key: 'keeper', name: keeperStrings.teleport_title, x: p.x, y: p.y + 1.4, z: p.z, r: 1.3, run: () => goUse(keeperPoint(h).talk, 0.8, openKeeper) });
      }
    } else if (mode === 'sail') {
      for (const h of ports) {
        if (sunk.has(h.island) || (deps.home && h.island === 0 && ports.length === 1 && Math.hypot(h.mouth.x - state.x, h.mouth.z - state.z) < 60)) continue;
        // Its body is its ground and its port, and nothing while the haze hides it.
        const isle = circles[h.island]!;
        const hidden = Math.hypot(h.x - state.x, h.z - state.z) > (stage.scene.fog as Fog).far;
        const port = { x: h.x, y: 3, z: h.z, r: 6 };
        const hit = ({ ray }: Raycaster, slack: number, solid: number): number | null => {
          if (hidden) return null;
          const p = solid < Infinity ? ray.at(solid, isleAt) : null;
          return p && p.y > WATER_Y && inFrom(isle, p.x, p.z) > 0 ? solid : ballHit(ray.origin, ray.direction, port, slack);
        };
        out.push({ key: `island:${h.island}`, name: nameOf(h.island), ...port, pinY: 9, ...(shutOf(h.island) === null ? leadTo(h.island) : null), hit, run: () => sailIn(h.island) });
      }
    }
    return out;
  });

  // The sea as the course world's view: activities, book, rewards and sound wire onto it like onto the bridge world.
  const frameSteps = new Set<(dt: number) => void>();
  const gate = new FrameGate((dt) => frame(dt));
  resize();
  const rebuilt = new Set<(before: WorldLayout, after: WorldLayout) => void>();
  const start = { x: startAt.x, z: startAt.z, face: startFace };
  let viewDressing = { ...dressing, start };
  const works = new HomeWorks();
  works.forecast = () => climate.forecast;
  /** The sections as the finish show asks after them. */
  const stages = (): Part[] => world.sections.map((s) => ({ id: s.id, finished: tracked(s) > 0 && finished(s), open: s.available }));
  /** The finish show waiting for its moment, and how long that has been there. */
  let due: Due | null = null;
  let calm = 0;
  /** A section finished since the last look, here or on Moodle's own pages, has its show, which the Timekeeper's bell opens; without one it rings at once. */
  const ringFor = (): void => {
    if (deps.home) return;
    const now = stages();
    due = save.show(now);
    if (save.ring(now.filter((s) => s.finished).map((s) => s.id)) && !due) works.call();
  };
  ringFor();
  const landPacer = new LandPacer();
  // The rare moments: at most one a visit, whatever the course.
  const lostPage = new LostPage(env, player.body.position, (x, z) => groundAt(collider, x, z, player.body.position.y + 2));
  systems.push(lostPage);
  const visitKey = 'mooblox-rare';
  let hadRare = false;
  save.keepRare(countVisit(save.data.rare, climate.visit));
  climate.dwell = false;
  climate.veil.mist = climate.veil.lull = climate.veil.hang = 0;
  const reader = new Reader({
    climate,
    camera,
    far,
    shadows,
    haze,
    page: lostPage,
    still: reducedMotion(),
    kid: () => (mode === 'walk' ? player.body.position : null),
    wade: () => {
      const p = player.body.position;
      const w = wadePast(p, sea.current, circles, ports.map((h) => h.mouth));
      // Nothing stands between its face and the child.
      const to = w && new Vector3(w.at.x - p.x, 86, w.at.z - p.z);
      return to && !collider.cast(new Vector3(p.x, p.y + 2, p.z), to.normalize(), 60) ? w : null;
    },
    finished: () => stages().filter((s) => s.finished).length,
    get read() {
      return save.data.rare?.read ?? 0;
    },
  });
  const still = new StillSea({
    climate,
    camera,
    stage,
    boat: state,
    shadows,
    water: [seaMesh, phenomena.swell.mesh],
    seen: () => [boat.group, player.avatar.root, stars, glimmers, aurora, ...(shadows?.meshes.flatMap((m) => m ?? []) ?? [])],
    dots: (ratio) => (stars.material.uniforms['uDot']!.value = glimmers.material.uniforms['uDot']!.value = ratio),
    afloat: () => mode === 'sail' && !fishing.open,
    pace: () => fullSail.pace * (voyage?.warp ?? 1),
    full: () => fullSail.on,
    way: () => {
      const off = (i: number): number => Math.hypot(ports[i]!.mouth.x - state.x, ports[i]!.mouth.z - state.z);
      const ahead = (i: number): number => off(i) * (1.5 - Math.cos(Math.atan2(ports[i]!.mouth.x - state.x, ports[i]!.mouth.z - state.z) - state.yaw));
      // Where the child said to go, else the next place, else a port that lies ahead.
      const said = voyage?.to?.island ?? markedIsland();
      const to = said ?? [...(next === null ? [] : [next]), ...ports.map((_, i) => i).sort((a, b) => ahead(a) - ahead(b))].find((i) => !sunk.has(i) && off(i) > LEAST);
      return to === undefined ? null : seaRoute(state, ports[to]!.mouth, circles, ports);
    },
    lands: () => circles.filter((_, i) => !sunk.has(i)),
    rocks: () => [...sightSets.flatMap((s) => s.solids), ...rocks],
    ports: ports.map((h) => h.mouth),
    quiet: QUIET,
    post: settings.post,
    samples: settings.antialias ? 4 : 0,
    still: reducedMotion(),
  });
  /** The size (px) of something 1 m wide, 1 m from the eye. */
  const metre = (): number => (stage.renderer.domElement.height / 2) * stage.camera.projectionMatrix.elements[5]!;
  const stopped = new TimeStops({
    climate,
    camera,
    works,
    low: tier === 'low',
    still: reducedMotion(),
    kid: () => (mode === 'walk' && sea.current === 0 ? player.body.position : null),
    clock: () => dressing.works?.find((w) => w.kind === 'timekeeper') ?? null,
    ground: (x, z, y) => groundAt(collider, x, z, y + 1.6),
    px: metre,
    splash: (p, n, s) => splashes.kick(p.x, p.y, p.z, n, s),
    play: (id, at, hear) => engine.playAt(id, at, hear),
  });
  const aboard = boatLamp();
  lamps.set('boat', [aboard]);
  // A star the child took lights the boat until the visit ends, in every sea.
  const starKey = 'mooblox-star';
  const starLamp = new StarLamp(false);
  if (storage()?.getItem(starKey) === String(climate.visit)) starLamp.light(aboard);
  stage.add(starLamp.group);
  const ground: NonNullable<WorldView['ground']> = { water: WATER_Y, puff: (x, y, z, n, s) => splashes.kick(x, y, z, n, s), way: (x, z, at) => way.near(x, z, at) };
  const star = new FallenStar({
    climate,
    camera,
    low: tier === 'low',
    still: reducedMotion(),
    kid: () => (mode === 'walk' ? player.body.position : null),
    lawn: () => {
      const p = player.body.position;
      const c = circles[sea.current]!;
      const den = dressing.dens?.find((d) => d.kind !== 'whale' && Math.hypot(d.x - c.x, d.z - c.z) < c.radius);
      if (!den) return null;
      for (const [u, v] of STAR_LAWN) {
        const spot = denPoint(den, u * den.r, v * den.r);
        const d = Math.hypot(spot.x - p.x, spot.z - p.z);
        const at = { ...spot, y: groundAt(collider, spot.x, spot.z, 3) ?? 0 };
        if (d > STAR_OFF[0] && d < STAR_OFF[1] && inSight(p, at, dressing.trees, collider)) return at;
      }
      return null;
    },
    px: metre,
    splash: (p, n, s) => splashes.kick(p.x, p.y, p.z, n, s),
    play: (id, at, hear) => engine.playAt(id, at, hear),
    wonder: (at) => void (ground.wonder = at),
    taken: (p) => {
      storage()?.setItem(starKey, String(climate.visit));
      starLamp.light(aboard);
      sparkles.kick(p.x, p.y, p.z, 18, 1);
      logbook.note('find', 'Fallen star');
      hud.note({ picture: findArt('Fallen star'), line: findName('Fallen star', deps.strings), text: seaWords.sea_star });
      journal.refresh();
    },
  });
  const takeStar = (): void => {
    if (!star.spot) return;
    const p = player.body.position;
    player.turn(Math.atan2(star.spot.x - p.x, star.spot.z - p.z));
    star.take();
  };
  /** Where the sea can draw back behind each island, worked out once for the islands there are. */
  const tides = new Map<Island, TidePlace | null>();
  const tidePlaceOf = (i: number): TidePlace | null => {
    const c = circles[i]!;
    const zone = layout.zones[i - layout.hubs.length];
    if (!zone) return null;
    if (!tides.has(c)) {
      const others = circles.filter((_, k) => k !== i && !sunk.has(k)).map((o) => ({ ...o, radius: o.radius + ISLE_ROOM }));
      tides.set(c, planTide(c, zone.angle + Math.PI, { solids: [...others, ...sightSets.flatMap((s) => s.solids), ...islets, ...rocks], taken: (x, z, r) => dressing.occupancy.hits(x, z, r) }));
    }
    return tides.get(c)!;
  };
  const tide = new TideOut({
    climate,
    camera,
    eye: stage.camera,
    low: tier === 'low',
    still: reducedMotion(),
    sea: seaMesh,
    material: kit.bare,
    kid: () => (mode === 'walk' ? player.body.position : null),
    place: () => tidePlaceOf(sea.current),
    sees: (at) => inSight(player.body.position, at, dressing.trees, collider),
    ground: (x, z) => groundAt(collider, x, z, 3) ?? 0,
    solid: (parts) => {
      const off = parts.map((p) => collider.addStatic(p));
      return () => off.forEach((f) => f());
    },
    home: () => {
      if (!guided.active && tide.bed) guided.start(tide.bed.up(player.body.position), false);
    },
    call: () => works.call(),
    px: metre,
    splash: (p, n, s) => splashes.kick(p.x, p.y, p.z, n, s),
    play: (id, at, hear) => engine.playAt(id, at, hear),
    taken: (p) => {
      sparkles.kick(p.x, p.y, p.z, 18, 1);
      logbook.note('find', 'Moon pearl');
      hud.note({ picture: findArt('Moon pearl'), line: findName('Moon pearl', deps.strings), text: seaWords.sea_pearl });
      journal.refresh();
    },
  });
  /** Turns the child to what they use, and uses it. */
  const atTide = (at: { readonly x: number; readonly z: number } | null, use: () => void): void => {
    if (!at) return;
    player.turn(Math.atan2(at.x - player.body.position.x, at.z - player.body.position.z));
    use();
  };
  const turnRing = (): void => atTide(tide.ring, () => tide.turn());
  const takePearl = (): void => atTide(tide.spot, () => tide.take());
  const geese = new Geese();
  if (!deps.home) {
    lamps.set('star', [star.lamp]);
    for (const o of [reader.group, still.mirror.mesh, still.whale.group, stopped.group, star.group, tide.group, geese.mesh]) stage.add(o);
  }
  /** The island whose port the way on leads to from here, when geese may show it: none at night, in snow or under a shower. */
  const geeseTo = (): Harbour | null => {
    const own = markedIsland();
    if (next === null || next === sea.current || (own !== null && own !== next) || sunk.has(next) || shutOf(next) !== null) return null;
    return climate.now.dark > 0.3 || climate.cold || climate.falling ? null : ports[next]!;
  };
  let geeseSeen = false;
  /** Once a stay on an island, when the child looks roughly that way, geese fly over on their way to the next island. */
  const stepGeese = (dt: number): void => {
    if (mode !== 'walk') geeseSeen = false;
    const to = geeseSeen || !landPacer.may ? null : geeseTo();
    if (to) {
      const p = player.body.position;
      const view = stage.camera.getWorldDirection(new Vector3());
      const [dx, dz] = [to.x - p.x, to.z - p.z];
      if ((view.x * dx + view.z * dz) / (Math.hypot(view.x, view.z) * Math.hypot(dx, dz)) > 0.6) {
        geeseSeen = true;
        landPacer.begin('geese');
        geese.fly(p.x, p.y, p.z, to.x, to.z);
        engine.playAt('quack', geese.head, 60);
      }
    }
    const flew = geese.flying;
    geese.step(dt);
    if (flew && !geese.flying) landPacer.end('geese');
  };
  pointing.add(() => (reader.spot && mode === 'walk' ? [{ key: 'reader', name: '', ...reader.spot, y: WATER_Y + 12, r: 22, up: 90, run: () => player.emote(WAVE) }] : []));
  const pushWheel = (): void => {
    const at = stopped.wheel?.at;
    if (at) player.turn(Math.atan2(at.x - player.body.position.x, at.z - player.body.position.z));
    stopped.push();
  };
  pointing.add(() => (stopped.wheel && mode === 'walk' ? [{ key: 'wheel', name: words.do_push, x: stopped.wheel.at.x, y: stopped.wheel.at.y, z: stopped.wheel.at.z, r: 0.9, up: 1, run: () => goUse(stopped.wheel!.stand, PUSH, pushWheel) }] : []));
  pointing.add(() => (star.spot && mode === 'walk' ? [{ key: 'star', name: words.do_star, x: star.spot.x, y: star.spot.y, z: star.spot.z, r: 1.1, up: 1, run: () => goUse(star.spot!, TAKE, takeStar) }] : []));
  pointing.add(() => (tide.ring && mode === 'walk' ? [{ key: 'ring', name: words.do_ring, ...tide.ring, r: 2.2, up: 6, run: () => goUse(tide.ring!, TURN, turnRing) }] : []));
  pointing.add(() => (tide.spot && mode === 'walk' ? [{ key: 'pearl', name: words.do_pearl, ...tide.spot, r: 1, run: () => goUse(tide.spot!, PEARL, takePearl) }] : []));
  const rare = new RareMoments(deps.home ? [] : [reader, still, stopped, star, tide], {
    get: () => save.data.rare!,
    set: (m) => save.keepRare(m.last === 'reader' ? { ...m, read: stages().filter((s) => s.finished).length } : m),
  }, {
    had: () => hadRare || storage()?.getItem(visitKey) === String(climate.visit),
    take: () => {
      hadRare = true;
      storage()?.setItem(visitKey, String(climate.visit));
    },
  }, landPacer, pacer);
  let pausedAt = 0;
  gate.onPause((p) => (p ? (pausedAt = Date.now()) : rare.back((Date.now() - pausedAt) / 1000)));
  const finish: SeaFinish = {
    get pending() {
      return due !== null || finale.on;
    },
    get show() {
      return finale.plan && { t: finale.t, at: finale.plan.at, on: finale.on, ...showing };
    },
    ready: () => true,
    island: null,
  };
  /** Starts the show that is due once the child has been free and in view of the world for a moment, and both its islands stand. */
  const stepFinish = (dt: number): void => {
    if (!due) {
      if (!finale.on) landPacer.end('finish');
      return;
    }
    const to = pickIslands(due, mode === 'walk' ? sea.current : -1, next, islandOfSection);
    if (!to) {
      due = null;
      save.told(stages());
      return;
    }
    showing = to;
    const free = mode === 'walk' ? !guided.active && !departing && !hop && player.body.onGround : mode === 'sail';
    const clear = free && !finale.plan && !corner.busy() && (navigator.userActivation?.hasBeenActive ?? true) && !phenomena.running && finish.ready();
    calm = clear ? calm + dt : 0;
    if (landPacer.running === null) landPacer.begin('finish');
    if (calm < CALM || landPacer.running !== 'finish' || !builds[to.from]!.isBuilt || !builds[to.to]!.isBuilt) return;
    startFinish(to);
  };
  const startFinish = ({ from, to }: { readonly from: number; readonly to: number }): void => {
    due = null;
    calm = 0;
    save.told(stages());
    const zone = layout.zones[from - layout.hubs.length];
    const kind = guards[from]!.beast ?? PLAZA_BEAST;
    const hill = zone ? zoneFrame(zone).at(...beastSpot(zone.plots.length, zone.radius, 0, 0, kind === 'whale')) : circles[from]!;
    const { x, z, yaw } = ports[to]!;
    finish.island = to === from ? null : to;
    // Finished without ever landing there: it has its colours all the same.
    wakeNow(from);
    paused.frozen = true;
    if (mouse) mouse.still = true;
    works.call();
    const look = stage.camera.getWorldDirection(new Vector3()).add(stage.camera.position);
    finale.start({ from: circles[from]!, hill, to: circles[to]!, dock: { x, z, yaw }, eye: stage.camera.position.clone(), look, clear: { x: 0, z: 0, r: 0 }, aspect: stage.camera.aspect, still: reducedMotion() }, kind, {
      landed: () => {
        if (!seaIslands[to]!.awake) engine.play('complete');
      },
      done: () => {
        wakeNow(to);
        paused.frozen = false;
        if (mouse) mouse.still = false;
        landPacer.end('finish');
      },
    });
    // Hung ahead of the camera as it comes to the dock, unless the night has its own up already.
    const disc = SKY_UNIFORMS.skySun.value;
    if (climate.now.aurora < 0.01) aurora.material.uniforms['uTurn']!.value = finale.plan!.facing - Math.atan2(-disc.x, -disc.z);
  };
  /** Island `i` has its colours from now on. */
  const wakeNow = (i: number): void => {
    const s = seaIslands[i]!;
    if (s.awake) return;
    (s as { awake: boolean }).awake = true;
    if (s.section) save.add('awake', s.section.id);
    logbook.note('wake', nameOf(i));
  };
  const view = {
    get world() {
      return world;
    },
    get layout() {
      return layout;
    },
    stage,
    gate,
    islands: islandGroup,
    get props() {
      return props;
    },
    kit,
    works,
    get pace() {
      return stopped.pace;
    },
    pacer: landPacer,
    ground,
    quality: { tier },
    get dressing() {
      return viewDressing;
    },
    collider,
    streaming: streamer,
    hallway,
    get island() {
      return sea.current;
    },
    sees: (x: number, z: number) => see(x, z),
    onFrame: (f: (dt: number) => void) => {
      frameSteps.add(f);
      return () => frameSteps.delete(f);
    },
    onRebuild: (listener: (before: WorldLayout, after: WorldLayout) => void) => {
      rebuilt.add(listener);
      return () => rebuilt.delete(listener);
    },
    sparkle: (x: number, y: number, z: number) => {
      sparkles.kick(x, y, z, 18, 1);
      gate.invalidate();
    },
    apply: (w: WorldData) => {
      const before = world;
      world = w;
      (ctx as { world: WorldData }).world = w;
      // Islands, activities or sections that come or go are built in place (T2807); only a failure there rebuilds the course.
      if (structureKey(w) !== structureKey(before)) {
        try {
          relayout(w);
        } catch (e) {
          console.error('mooblox: live relayout failed', e);
          deps.restructured?.(sectionOf(mode === 'walk' ? sea.current : port.island)?.id ?? null);
          return;
        }
      }
      for (const p of props.update(w)) sparkles.kick(p.root.position.x, p.root.position.y + 1.2, p.root.position.z, 18, 1);
      for (const s of seaIslands) {
        const sec = sectionOf(s.index);
        Object.assign(s, { section: sec, bloom: bloomLevel(doneOf(sec), tracked(sec)) });
        Object.assign(guards[s.index]!, { flags: guardOf(s.index).flags });
      }
      nextAct = nextActivity(w);
      next = nextAct ? Math.max(0, islandOfSection(nextAct.sectionId)) : null;
      nextPlot = plotOf(nextAct?.id);
      nextMarker.sync(w.guide);
      (ctx as { next: number | null }).next = next;
      ringFor();
      gate.invalidate();
    },
    travel: (plot: Plot) => travel(plot),
    pointing,
    bag,
    settings: gear,
    get marked() {
      const dest = aim?.mark()?.dest;
      return dest?.kind === 'activity' && dest.course === world.courseId ? dest.activity : null;
    },
    get afloat() {
      return mode !== 'walk';
    },
    goUse: (to: { x: number; z: number }, reach: number, use: () => void) => goUse(to, reach, use),
  } as unknown as WorldView;
  const { mouse: turning, tip } = startMouseLook(view, camera, words, controls);
  mouse = turning;
  if (mouse) mouse.onHeld = (held) => bag.hint(held);
  pointing.onUsed = () => tip.used();
  touch.onUsed = () => tip.used();
  controls.changed = () => {
    touch.refresh();
    camera.speed = controls.turnSpeed(finger);
  };
  controls.changed();
  const rig: PlayerRig = Object.assign(player, { guided, mouseLook: mouse, freeze: gated });
  /** Puts `o` at child index `i` of `group` in place of what stood there (freed), or appends it. */
  const swapChild = (group: Object3D, i: number, o: Object3D): void => {
    const old = group.children[i];
    if (old) {
      old.removeFromParent();
      old.traverse((m) => (m as Mesh).geometry?.dispose());
    }
    group.add(o);
    group.children.pop();
    group.children.splice(i, 0, o);
  };
  /**
   * The course as `next` in the running scene (T2807): every island keeps its place and index (`keepSea`); only a new island and
   * one whose activities came or went are built again (land, district, glow, props), the new ones with their port, keeper,
   * guardians, harbour and reefs, streamed in like any island the boat nears. An island whose section left stays while the kid
   * is on it or sees it, then sinks. The kid, boat, camera and sound carry on.
   */
  const relayout = (next: WorldData): void => {
    tides.clear();
    const before = layout;
    const l = keepSea(before, layoutOf(next));
    const hubs = l.hubs.length;
    const n0 = circles.length;
    const gone = ghostZones(l, next.sections);
    const fresh: number[] = [];
    l.zones.forEach((z, k) => {
      const i = hubs + k;
      if (gone.has(z.sectionId)) {
        if (i < n0 && !sunk.has(i)) ghosts.add(i);
      } else if (i >= n0 || sunk.has(i) || ghosts.has(i) || !sameZone(z, before.zones[k]!)) fresh.push(i);
    });
    const added = fresh.filter((i) => i >= n0);
    // An island seen now is finished at once (no gap while it builds); the rest stream in.
    const seen = fresh.filter((i) => i < n0 && landParts[i]!.visible);
    for (const i of fresh) {
      ghosts.delete(i);
      sunk.delete(i);
      circles[i] = l.zones[i - hubs]!;
    }
    portPlan.relay(l, fresh);
    layout = l;
    const d = dress(next, l, { zones: new Set(fresh.map((i) => i - hubs)), draws: dressing.draws });
    const near = (x: number, z: number): boolean => fresh.some((i) => Math.hypot(x - circles[i]!.x, z - circles[i]!.z) <= circles[i]!.radius + PORT_ROOM);
    const was = dressing;
    const kept = was.districts;
    dressing = { ...mergeDressing(dressing, d, near), districts: d.districts.map((x, i) => (fresh.includes(i) ? x : (kept[i] ?? x))), draws: d.draws, occupancy: { hits: (x, z, r) => (near(x, z) ? d : was).occupancy.hits(x, z, r) } };
    viewDressing = { ...dressing, start };
    falling.grow(dressing.trees.filter((t) => t.sheds));
    const parts = islandBuilder.zoneParts(next, l, fresh);
    for (const i of fresh) {
      const b = builds[i];
      if (b) {
        b.unload();
        b.group.removeFromParent();
      }
      builds[i] = districtBuild(dressing.districts[i]!);
      scenery.add(builds[i]!.group);
      if (!units[i]) units.push(unitFor(i));
      const part = parts.get(i)!;
      part.visible = landParts[i]?.visible ?? false;
      swapChild(landGroup, i, part);
      islandParts[i] = landPart(part);
      const lights = buildGlow({ ...dressing, districts: [dressing.districts[i]!] }, kit.glow);
      swapChild(glow, i, lights.children[0]!);
      districtLamps(dressing.districts[i]!, i);
    }
    for (const i of seen) units[i]!.finish();
    void setWaterIslands(water, shores(), tier === 'low');
    props.sync(next, l);
    plotLamps(next, l);
    landingLamps();
    propIsland = propIslands(l);
    goPlot = goPlot && plotOf(goPlot.activityId);
    // The new islands' port life: keepers, guardians, name boards and buoys, reefs; their sea-chart entries come with them.
    if (added.length) {
      const newPorts = added.map((i) => ports[i]!);
      for (const i of added) {
        const c = circles[i]!;
        const s = sectionOf(i);
        seaIslands.push({ index: i, x: c.x, z: c.z, radius: c.radius, section: s, bloom: 0, awake: s ? save.has('awake', s.id) : true });
        guards.push(guardOf(i));
        sky.addPort(ports[i]!.mouth);
      }
      const garden = new SeaGarden(env, seaIslands.slice(-added.length), reefClear);
      gardens.push(garden);
      const more = new Guardians(env, guards.slice(-added.length), landShows, isLit, lightReady);
      guardianSets.push(more);
      systems.push(more, new HarbourLife(env, newPorts, circles.map((_, i) => boardOf(i)), (t) => kit.textured(t), landShows), garden);
      const newLanes = added.map((i) => laneTo(Math.max(0, l.hubs.indexOf(l.zones[i - hubs]!.anchor)), i));
      const finds = new Pickups(env, newLanes, world.courseId, isTaken, lanes.length);
      pickupSets.push(finds);
      const sights = new Sights(env, newLanes, models, { islands: circles, ports, taken: [...afloat(), ...sightSets.flatMap((s) => s.rounds)] }, lanes.length);
      lanes.push(...newLanes);
      sightSets.push(sights);
      systems.push(finds, sights);
      void teleporter.more(avatars, newPorts, kit.bare, (k) => {
        k.avatar.root.traverse((o) => (o.castShadow = settings.shadows && tier !== 'low'));
        stage.add(k.avatar.root);
      });
    }
    if (fresh.length) shadows?.lay(new Map(fresh.map((i) => [i, isleOf(i)])));
    for (const i of fresh) Object.assign(seaIslands[i]!, { x: circles[i]!.x, z: circles[i]!.z, radius: circles[i]!.radius });
    fixSolids();
    const at = mode === 'walk' ? player.body.position : state;
    streamer.finishWanted(at.x, at.z);
    solids();
    wayLaid = '';
    if (fresh.length) for (const listener of rebuilt) listener(before, l);
    gate.invalidate();
  };
  /** Sinks ghost island `i` for good once the kid is off it and it is out of sight: its land, district and shore go. */
  const sink = (i: number): void => {
    ghosts.delete(i);
    sunk.add(i);
    builds[i]!.unload();
    builds[i]!.group.visible = false;
    shadows?.drop(i);
    Object.assign(seaIslands[i]!, { awake: true });
    void setWaterIslands(water, shores(), tier === 'low');
    fixSolids();
    solids();
  };
  await startLife(view, models, tier === 'low' ? null : (avatars as AvatarFactory));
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
  const ahead = new Vector3();
  /** The lamps round what the camera looks at, and what only a night sky shows. */
  const nightSky = (afloat: boolean): void => {
    Object.assign(aboard, { x: state.x - Math.sin(state.yaw) * 1.5, z: state.z - Math.cos(state.yaw) * 1.5 });
    const eye = stage.camera.position;
    const far = (afloat ? LAMPS.sea : LAMPS.land) / Math.max(0.4, Math.hypot(stage.camera.getWorldDirection(ahead).x, ahead.z));
    lamps.update(eye.x + ahead.x * far, eye.z + ahead.z * far);
    stars.visible = NIGHT_NOW.value.z > 0.01;
    stars.material.uniforms['uTime']!.value = ctx.time;
    glimmers.visible = NIGHT_NOW.value.y > 0;
    stars.material.uniforms['uDot']!.value = glimmers.material.uniforms['uDot']!.value = stage.renderer.getPixelRatio();
    aurora.visible = climate.seen.aurora > 0.01;
    aurora.material.uniforms['uTime']!.value = ctx.time;
    aurora.material.uniforms['uShow']!.value = climate.seen.aurora;
    if (!aurora.visible && !finale.plan) aurora.material.uniforms['uTurn']!.value = 0;
  };
  let frames = 0;
  /** Builds every shader the place has, of hidden things too, and from now on of what is added: nothing costs a long frame when it first shows. */
  const warmAll = (): void => {
    const warm = (o: Object3D): void => warmup.compile(o, stage.camera, stage.scene, settings.post);
    warm(stage.scene);
    stage.added = warm;
  };
  let first = true;
  const lod = PROP_LOD[tier];
  const frame = (dt: number): void => {
    budget.begin();
    if (frames === 0) warmAll();
    if (steady.frame(gate.interval, streamer.pending === 0 && warmup.pending === 0)) resize();
    // The world's own time: it stands still while time stops, the child's goes on.
    const wdt = dt * stopped.pace;
    ctx.time += wdt;
    kit.time.value = ctx.time;
    climate.step(wdt, corner.busy() || rare.running !== null);
    finale.giveBack(stage.camera);
    stepFinish(dt);
    finale.step(dt);
    if (!finale.plan && !due) showing = null;
    climate.veil.dark = finale.sky.dark;
    climate.veil.aurora = finale.sky.glow;
    const loose = showClimate(climate);
    water.uniforms['uTime']!.value = ctx.time;
    const afloat = mode !== 'walk';
    ctx.afloat = afloat;
    // The boat lies still while the child looks on.
    const looking = finale.on && mode === 'sail';
    if (looking) state.speed *= Math.exp(-2 * dt);
    const raw = gated.frozen && (mode === 'sail' || mode === 'cast') ? input.read() : null;
    const was = { x: state.x, z: state.z };
    if (mode === 'walk' && hop?.down != null) rideDown(hop.down, dt);
    else if (mode === 'walk') {
      player.update(dt);
      rescueIfTrapped(dt);
      if (departing && !guided.active) depart(departing);
      stepIntent();
    } else if (mode === 'board') {
      // A hop from the landing stage into the stern seat.
      tween += dt / HOP_S;
      const to = seatWorld();
      const u = Math.min(1, tween);
      player.avatar.root.position.set(tweenFrom.x + (to.x - tweenFrom.x) * u, tweenFrom.y + (to.y - SEAT - tweenFrom.y) * u + Math.sin(u * Math.PI) * 1.2, tweenFrom.z + (to.z - tweenFrom.z) * u);
      player.avatar.play('jump');
      player.avatar.update(dt);
      camera.follow(player.avatar.root.position, dt);
      if (u >= 1) {
        splashes.kick(state.x, WATER_Y, state.z, 6, 0.4);
        castOff();
      }
    } else if ((mode === 'cast' || mode === 'dock') && glide) {
      glideT += dt;
      const p = glideAt(glide, glideT);
      const moved = Math.hypot(p.x - state.x, p.z - state.z);
      // Speed signed by direction of travel: casting off starts astern.
      const ahead = (p.x - state.x) * Math.sin(p.yaw) + (p.z - state.z) * Math.cos(p.yaw) >= 0;
      state.speed = dt > 0 ? (ahead ? 1 : -1) * Math.min(12, moved / dt) : 0;
      state.turn = dt > 0 ? wrap(p.yaw - state.yaw) / dt : 0;
      Object.assign(state, { x: p.x, z: p.z, yaw: p.yaw });
      const helmed = mode === 'cast' && !voyage && glideT >= (glide.free ?? Infinity) && takesHelm(raw);
      if (glideT >= glide.duration || helmed) {
        glide = null;
        if (mode === 'cast') {
          mode = 'sail';
          state.speed = Math.max(4, state.speed);
        } else {
          state.speed = 0;
          splashes.kick(state.x, WATER_Y, state.z, 8, 0.3);
          goAshore();
        }
      }
    } else if (mode === 'land') {
      // A hop from the seat up onto the landing stage, by the bow.
      tween += dt / HOP_S;
      const from = seatWorld();
      const u = Math.min(1, tween);
      if (riding) stand();
      const toY = PORT.stageY;
      player.avatar.root.position.set(from.x + (port.step.x - from.x) * u, from.y - SEAT + (toY - from.y + SEAT) * u + Math.sin(u * Math.PI) * 1.2, from.z + (port.step.z - from.z) * u);
      player.avatar.play('jump');
      player.avatar.update(dt);
      camera.follow(player.avatar.root.position, dt);
      if (u >= 1) {
        // A fall into the sea brings the kid back to this landing stage, not home.
        spawn.set(port.step.x, PORT.stageY + 0.3, port.step.z);
        player.teleport(port.step.x, port.step.z, wrap(port.yaw + Math.PI));
        rescue.reset();
        sea.current = port.island;
        guided.cancel();
        logbook.arrive(nameOf(port.island));
        mode = 'walk';
        gated.frozen = false;
        wakeIsland(port.island);
        if (voyage) {
          voyage = null;
          root.dataset['arrived'] = '1';
          const plot = goPlot;
          goPlot = null;
          if (plot) walkToPlot(view, rig, plot.activityId, ashoreLead(port));
        }
        if (!guided.active) camera.sight = keeperPoint(port);
      }
    }
    held.step(mode);
    fullSail.offer(mode);
    if (mode === 'sail' && voyage && takesHelm(raw)) {
      // The kid steers: the autopilot lets go where the boat is; the pin and chart fall back to the own mark or the Next.
      voyage = null;
      goPlot = null;
    }
    if (mode !== 'sail' || voyage) helm = null;
    if (mode === 'sail' && !looking) {
      let wx = 0;
      let wz = 0;
      let boost = false;
      let jump = false;
      if (voyage) {
        // Along the route round the islands, then dock like a kid pressing E.
        const steer = steerVoyage(voyage, state.x, state.z);
        if (steer.dock && voyage.to) dock(voyage.to);
        else if (steer.dock) {
          // Open water reached: the helm is the kid's again.
          voyage = null;
          gated.frozen = true;
          root.dataset['arrived'] = '1';
        }
        wx = steer.x;
        wz = steer.z;
        boost = steer.boost;
      } else if (raw && !fishing.open) {
        const dir = camera.toWorld(raw.x, raw.z);
        wx = dir.x;
        wz = dir.z;
        boost = raw.run;
        jump = raw.jump;
        if (takesHelm(raw)) helm = null;
        const left = helm ? Math.hypot(helm.x - state.x, helm.z - state.z) : 0;
        if (helm && left > POINT.stop) {
          wx = (helm.x - state.x) / left;
          wz = (helm.z - state.z) / left;
          boost ||= left > POINT.boost;
        } else helm = null;
      } else if (raw && fishing.open && Math.hypot(raw.x, raw.z) > 0.6) fishing.close();
      if (mode === 'sail') {
        boatSolids.length = fixedSolids;
        for (const r of rocks) boatSolids.push(r);
        const step = paceSteps(dt, voyage?.warp ?? 1, fullSail.pace * still.pace);
        let hopped = false;
        let landed = 0;
        let bumped = false;
        for (let k = 0; k < step.n; k++) {
          sail(state, wx, wz, boost, jump && k === 0, step.dt, boatSolids, ev);
          hopped ||= ev.hopped;
          landed = Math.max(landed, ev.landed);
          bumped ||= ev.bumped;
        }
        Object.assign(ev, { hopped, landed, bumped });
        if (ev.hopped) engine.play('jump');
        if (ev.landed > 2) {
          splashes.kick(state.x, WATER_Y, state.z, 10, Math.min(1, ev.landed / 8));
          engine.play('land');
        }
        if (ev.bumped) engine.play('bump');
        if (state.speed * still.pace > 6 && Math.random() < dt * (fullSail.on ? 24 : 6)) {
          const side = Math.random() < 0.5 ? -1.4 : 1.4;
          splashes.kick(state.x + Math.sin(state.yaw) * 2.4 + Math.cos(state.yaw) * side, WATER_Y, state.z + Math.cos(state.yaw) * 2.4 - Math.sin(state.yaw) * side, fullSail.on ? 2 : 1, fullSail.on ? 0.7 : 0.3);
        }
        sailCamera.rush(fullSail.on, dt);
      }
    }
    boat.update(state, ctx.time, wdt, phenomena.swell, fullSail.pace * still.pace);
    if (riding) ride();
    if (mode === 'sail' || mode === 'cast' || mode === 'dock') {
      player.avatar.update(dt);
      sailCamera.follow(dt);
    }
    const focus = mode === 'walk' ? player.body.position : state;
    pacer.step(dt, Math.hypot(state.x - was.x, state.z - was.z), afloat);
    landPacer.step(dt, mode === 'walk', corner.busy(), Math.hypot(focus.x - ports[sea.current]!.x, focus.z - ports[sea.current]!.z) < PORT_QUIET, climate.calm);
    const portNear = ports.reduce((best, h) => Math.min(best, Math.hypot(h.mouth.x - state.x, h.mouth.z - state.z)), Infinity);
    ctx.quiet = portNear < QUIET;

    rare.step(dt, {
      busy: corner.busy(),
      port: mode === 'walk' ? Math.hypot(focus.x - ports[sea.current]!.x, focus.z - ports[sea.current]!.z) < PORT_QUIET : ctx.quiet,
      taken: due !== null || finale.on || hop !== null || (mode !== 'walk' && mode !== 'sail') || phenomena.running !== null,
    });

    // Streaming and the haze.
    sea.ahead(state.x, state.z, state.yaw, afloat ? streamLead(policy.keep, policy.view, fullSail.pace) : 0);
    sea.update(focus.x, focus.z, afloat);
    let solid = streamer.pump(focus.x, focus.z);
    if (!afloat && !builds[sea.current]!.isBuilt) {
      units[sea.current]!.finish();
      solid = true;
    }
    if (solid) solids();
    finale.film(stage.camera, dt, (stage.renderer.domElement.height / 2) * stage.camera.projectionMatrix.elements[5]!, sea.hazeTarget(focus.x, focus.z));
    const h = finale.clear;
    const afield = finale.afield;
    haze.target(h.x, h.z, h.r, first || afield);
    haze.update(dt);
    clearHarbour(focus.x, focus.z, afloat);
    warmup.step(budget);
    signs.step(budget);
    const eye = stage.camera.position;
    cullDistricts(builds.map((b) => b.group), eye.x, eye.z, shadows && afloat ? Math.max(settings.districtDistance, policy.view + DRAWN) : settings.districtDistance, settings.sceneryTris, still.casts);
    if (sea.landmark !== null) builds[sea.landmark]!.group.visible = true;
    for (let i = 0; i < builds.length; i++) {
      const c = circles[i]!;
      const fog = i === sea.landmark ? 0 : (shadows?.fog(i) ?? haze.fogAt(c.x, c.z, c.radius));
      const s = sea.shows(i, builds[i]!.isBuilt, fog, first);
      // Left behind in the haze by a show, the child's own island is not drawn either.
      const on = s.on && !(afield && fog >= 1);
      builds[i]!.group.visible = on && builds[i]!.group.visible;
      landParts[i]!.visible = on;
      if (glow.children[i]) glow.children[i]!.visible = on;
      if (s.reveal) {
        hallway.show(i, performance.now(), s.reveal.fog);
        if (isPop(s.reveal)) pops++;
      }
    }
    if (homeSigns) homeSigns.mesh.visible = builds[0]!.isBuilt && builds[0]!.group.visible;
    for (const i of ghosts) if (!landParts[i]!.visible && !(mode === 'walk' && sea.current === i)) sink(i);
    props.cull(eye.x, eye.z, lod.near, lod.sign, afield ? Math.max(lod.far, SHOW_PROPS) : lod.far, 0);
    for (const p of props.all) {
      const i = propIsland.get(p.activityId);
      if (i !== undefined && !landParts[i]!.visible) p.root.visible = false;
    }
    if (first) shadows?.cut();
    first = false;

    // Waking islands: the colour wave runs out from the port.
    const sleepers: Sleeper[] = [];
    const front = finale.front;
    if (front !== null && showing) {
      const [s, h] = [seaIslands[showing.to]!, ports[showing.to]!];
      // Seen from above, its headlands are part of it.
      if (!s.awake || front > 0) sleepers.push({ x: s.x, z: s.z, radius: s.radius * 1.35, fromX: h.x, fromZ: h.z, front, awake: s.awake });
    } else if (finale.plan && showing) wakeNow(showing.to);
    for (const s of seaIslands) {
      if (s.awake || (front !== null && s.index === showing?.to)) continue;
      const w = waking.find((k) => k.i === s.index);
      if (w) {
        w.front += WAKE_SPEED * dt;
        if (Math.random() < dt * 8) sparkles.kick(ports[s.index]!.x + (Math.random() - 0.5) * 10, 1, ports[s.index]!.z + (Math.random() - 0.5) * 10, 4, 0.6);
        if (w.front > s.radius * 2 + 10) {
          (s as { awake: boolean }).awake = true;
          if (s.section) save.add('awake', s.section.id);
          waking.splice(waking.indexOf(w), 1);
          fireworks(s.x, s.z);
          engine.play('complete');
          logbook.note('wake', nameOf(s.index));
          continue;
        }
      }
      const h = ports[s.index]!;
      sleepers.push({ x: s.x, z: s.z, radius: s.radius + 1.5, fromX: h.x, fromZ: h.z, front: w ? w.front : -10 });
    }
    setWakes(sleepers);

    // Sea systems, effects, prompts, HUD.
    stepGeese(wdt);
    for (const s of systems) s.update(ctx, wdt);
    for (const f of frameSteps) f(dt);
    if (mode === 'walk' && fishing.open && !fishing.near(player.body.position)) fishing.close();
    fishing.update(state, ctx.time, dt);
    effects.update(dt);
    stepHop(dt);
    teleporter.update(hop ? dt : wdt, focus.x, focus.z, (i) => landParts[i]!.visible);
    skippable = voyage !== null && (gateSkips.get(voyage)?.ready() ?? true);
    hud.setSkip(skippable);
    offer(skippable ? null : actionNow());
    berthGuide.show(mode === 'dock' ? port : mode === 'sail' ? docking : null);
    hud.setFullSail(fullSail.offered, fullSail.on);
    aimOwn();
    stepMarker(dt);
    stepOwn(dt);
    pointing.update(dt);
    eKey().settle();
    if (afloat) trackPush(track, state.x, state.z);
    if (chart.open) {
      // The way goes to the student's own mark on an island of this sea, else to the guide's Next.
      const own = deps.chart?.mark() ?? null;
      const ownIsland = own && (own.kind === 'island' || own.kind === 'activity') && own.course === world.courseId ? islandOfSection(own.section) : -1;
      const routeTo = ownIsland >= 0 ? { island: ownIsland, own: true } : next === null ? null : { island: next, own: false };
      const to = routeTo ? ports[routeTo.island]! : null;
      const from = afloat ? state : moored && to && moored !== to ? moored.berth : null;
      chart.draw(
        {
          title: world.courseName,
          islands: seaIslands.filter((s) => !ghosts.has(s.index) && !sunk.has(s.index)).map((s) => ({
            x: s.x,
            z: s.z,
            radius: s.radius,
            outline: s.outline,
            name: nameOf(s.index),
            awake: s.awake,
            lit: guards[s.index]!.beast ? isLit(guards[s.index]!) : null,
            ...(s.section ? (({ found, total }) => ({ found, total }))(chartPieces(s.section)) : { found: 0, total: 0 }),
            port: ports[s.index]!,
            section: s.section?.id ?? null,
            activities: s.section?.activities.map((a) => ({ id: a.id, name: a.name, done: isDone(a.completion), open: a.available })) ?? [],
          })),
          boat: mode === 'walk' ? { x: focus.x, z: focus.z, yaw: camera.yaw + Math.PI } : state,
          afloat,
          colours: boatLook,
          next,
          routeFrom: to ? from : null,
          routeTo,
          track,
          currents: [],
          treasures: treasures.map((t) => ({ x: t.x, z: t.z, claimed: save.has('hauled', t.sectionId) })),
          sights: sightSets.flatMap((s) => s.list),
          path: coursePath(world, islandOfSection),
        },
        ctx.time,
      );
    }
    stage.focusShadow(afield ? h.x : focus.x, afield ? h.z : focus.z, Math.min(still.shadow, star.shadow, tide.shadow));
    starLamp.step(dt, boat.group, boat.masthead, metre(), NIGHT_NOW.value.y);
    nightSky(afloat);
    falling.update(climate, loose, stage.camera, stage.renderer.domElement.height, focus, wdt);
    stage.render();
    budget.end();
    frames++;
  };
  /** On foot, a kid inside solid ground, stood off every island and port, or wedged is set back on the last safe spot. */
  const rescue = new Rescue();
  let rescueAt = 0;
  const rescueIfTrapped = (dt: number): void => {
    rescueAt += dt;
    if (rescueAt < RESCUE_EVERY) return;
    const b = player.body.position;
    const spot = rescue.step(rescueAt, { x: b.x, y: b.y, z: b.z, onGround: player.body.onGround, buried: buried(collider, b.x, b.y + CHEST, b.z), inBounds: !!tide.bed?.out(b.x, b.z) || onLand(circles, ports, b.x, b.z, dressing.decks) });
    rescueAt = 0;
    if (!spot) return;
    const to = spot === 'lost' ? portPoint(ports[sea.current]!, -LANDING_IN, 0) : spot;
    guided.cancel();
    player.teleport(to.x, to.z, camera.yaw - Math.PI);
  };
  const activityName = (id: number | undefined): string | null => world.sections.flatMap((x) => x.activities).find((a) => a.id === id)?.name ?? null;
  /** Where the way to the student's own mark leads: the activity once on its island, else the boat; afloat the port, or the mark's stand-in beyond this sea. */
  const aimOwn = (): void => {
    const own = aim?.mark() ?? null;
    ownGoal = null;
    if (!own) return;
    const tripTo = voyage?.to?.island ?? departing?.to ?? null;
    const trip = tripTo !== null
      ? { island: tripTo, plot: goPlot, activity: activityName(goPlot?.activityId) }
      : ownTrip(own.dest, world.courseId, islandOfSection, (id) => plotOf(id), () => own.name);
    const goal = trip ? markGoal({ walking: mode === 'walk', current: sea.current, next, plot: nextPlot, activity: nextAct?.name ?? null, moored, ports, name: nameOf, trip }) : own.at;
    ownGoal = goal ? { x: goal.x, z: goal.z } : null;
  };
  /** Just come ashore: the boat and the keeper there are offered once the kid has been out of their reach. */
  let fresh = true;
  let ashore: { readonly x: number; readonly z: number } | null = null;
  /** The port a dock and a boarding are on offer at (kept a little past the reach, so prompts never flicker). */
  const docks = new Offer<Harbour>();
  const boarding = new Offer<Harbour>();
  let docking: Harbour | null = null;
  let leaving: Harbour | null = null;
  /** Fishes on foot where the kid stands, turned the way the line goes out. */
  const fishFrom = (s: { readonly yaw: number }): void => {
    const { x, y, z } = player.body.position;
    player.turn(s.yaw);
    // Seen from the side, along the wharf: the kid, the rod and the float.
    camera.yaw = wrap(s.yaw + Math.PI - 1.35);
    fishing.start({ x, y, z, yaw: s.yaw });
  };
  /** What E does right now, if anything. */
  const actionNow = (): Action | null => {
    if (mode === 'walk') {
      const p = player.body.position;
      if ((hop && !hop.over) || guided.active) return null;
      if (fresh) ashore ??= { x: p.x, z: p.z };
      const near = (h: Harbour): boolean => boardDistance(h, p.x, p.z) <= BOARD_REACH.near;
      const h = moored ? boarding.pick([moored], near, (x) => boardDistance(x, p.x, p.z) <= BOARD_REACH.near + BOARD_REACH.keepM) : null;
      const keeper = teleporter.near(p.x, p.z);
      if (!h && !keeper && ashore && Math.hypot(p.x - ashore.x, p.z - ashore.z) > FRESH) fresh = false;
      if (!fresh && keeper && (!h || keeper.metres < boardDistance(h, p.x, p.z))) return { metres: keeper.metres, verb: keeperStrings.teleport_hop, name: keeperStrings.teleport_title, run: () => openKeeper() };
      const place = h || fishing.open ? undefined : dressing.fishing?.find((s) => Math.hypot(s.x - p.x, s.z - p.z) < FISH_STAND);
      if (place) return { metres: 0, verb: '', name: words.do_fish, run: () => fishFrom(place) };
      const wheel = stopped.wheel?.stand;
      if (wheel && Math.hypot(wheel.x - p.x, wheel.z - p.z) < PUSH) return { metres: 0, verb: '', name: words.do_push, run: pushWheel };
      if (star.spot && Math.hypot(star.spot.x - p.x, star.spot.z - p.z) < TAKE) return { metres: 0, verb: '', name: words.do_star, run: takeStar };
      if (tide.ring && Math.hypot(tide.ring.x - p.x, tide.ring.z - p.z) < TURN) return { metres: 0, verb: '', name: words.do_ring, run: turnRing };
      if (tide.spot && Math.hypot(tide.spot.x - p.x, tide.spot.z - p.z) < PEARL) return { metres: 0, verb: '', name: words.do_pearl, run: takePearl };
      if (!h) return null;
      const metres = boardDistance(h, p.x, p.z);
      const g = guards[h.island]!;
      if (lightReady(g)) return { metres, verb: '', name: words.do_light, run: () => lightUp(g) };
      if (fresh) return null;
      // With a mark or a guide elsewhere the boat takes the kid there.
      const to = pointing.lead?.lead?.sail;
      if (to) return { metres, verb: words.do_sail, name: to.name, picture: 'sail', run: () => to.run() };
      return { metres, verb: '', name: words.do_setsail, picture: 'sail', run: () => board(h) };
    }
    fresh = true;
    ashore = null;
    docking = null;
    if (mode !== 'sail') return null;
    const slow = Math.abs(state.speed);
    if (leaving && dockDistance(leaving, state.x, state.z) > DOCK_REACH.keepM) leaving = null;
    docking = docks.pick(
      sunk.size ? ports.filter((h) => !sunk.has(h.island)) : ports,
      // The port just left is offered again once the boat has been out of its reach.
      (h) => slow < DOCK_REACH.slow && h !== leaving && dockDistance(h, state.x, state.z) <= 0,
      (h) => slow < DOCK_REACH.slow + DOCK_REACH.keepSlow && dockDistance(h, state.x, state.z) <= DOCK_REACH.keepM,
    );
    const h = docking;
    // A closed section's island keeps its port shut, like the course world's gate on its bridge.
    const shut = h ? shutOf(h.island) : null;
    const markHere = h && deps.markIsland ? { hold: () => deps.markIsland!(h.island) } : {};
    if (h && shut !== null) return { metres: 0, verb: words.do_dock, name: nameOf(h.island), locked: shut, run: () => void sailIn(h.island), ...markHere };
    if (h) return { metres: 0, verb: words.do_dock, name: nameOf(h.island), run: () => dock(h), ...markHere };
    const t = treasureRings.here(ctx);
    if (t) return { metres: 0, verb: '', name: words.do_haul, run: () => treasureRings.haul(t) };
    if (!fishing.open && state.speed < REACH.fishSlow && schools.near(state.x, state.z, REACH.fish)) return { metres: 0, verb: '', name: words.do_fish, run: () => fishing.start() };
    return null;
  };
  /** Where the way leads to the student's own mark this frame (null: no mark, or nowhere to point). */
  let ownGoal: { x: number; z: number } | null = null;
  let ownSpot: ReturnType<typeof markSpot> = null;
  let lightAt: LightAt | null = null;
  /** Seconds between two looks at whether the way has to be planned again. */
  const wayEvery = 0.4;
  let waySince: number = wayEvery;
  /** What the way that lies there was planned on; '' has it planned again. */
  let wayLaid = '';
  const wayGround = (x: number, z: number, near: number): number | null => groundAt(collider, x, z, near + 1.6);
  /** The ring of stones before the marked activity (m): its radius, and how far out its middle is. */
  const GOAL_RING = { r: 0.86, out: STAND_OFF + 0.9 } as const;
  /** The port whose berth the way leads to: the own mark's, else the one a dock is on offer at or under way. */
  const berthOf = (): Harbour | null => {
    if (mode === 'dock') return port;
    if (mode !== 'sail') return null;
    return !ownGoal ? docking : ownSpot ? ports[ownSpot.island]! : null;
  };
  /** Where the way ends right now: the berth or the arch afloat, the activity or the boat's boarding spot on foot; null for none. */
  const wayGoal = (): WayGoal | null => {
    const h = berthOf();
    if (h) return { x: h.berth.x, z: h.berth.z, ring: 0 };
    if (!ownGoal) return null;
    if (mode === 'sail') return { ...ownGoal, ring: 0 };
    // Nothing is painted on the bared seabed: its old road is broken.
    if (mode !== 'walk' || tide.bed?.out(player.body.position.x, player.body.position.z)) return null;
    const plot = ownSpot?.plot;
    if (plot) return { x: plot.x + Math.sin(plot.facing) * GOAL_RING.out, z: plot.z + Math.cos(plot.facing) * GOAL_RING.out, ring: GOAL_RING.r };
    return moored && (!ownSpot || ownSpot.island !== sea.current) ? { ...portPoint(moored, PORT.step, 0), ring: 0 } : null;
  };
  /** The way to `goal`: on foot along the walk grid, afloat round the islands as the autopilot sails. */
  const wayTo = (goal: WayGoal): { x: number; z: number }[] => {
    if (mode !== 'walk') return seaWay(state, berthOf() ?? goal, circles, ports, atSea());
    const p = player.body.position;
    const plot = ownSpot?.plot;
    const legs = plot ? plotRoute(walkGridOf(view), p, plot, quayLead(ports[sea.current]!, p))?.slice(0, -2) : departureRoute(walkGridOf(view), moored!, p)?.slice(0, -1);
    return [p, ...(legs ?? []), goal].map(({ x, z }) => ({ x, z }));
  };
  const kerbsHere = (): typeof dressing.kerbs => {
    const c = circles[sea.current]!;
    return dressing.kerbs.filter((k) => Math.hypot(k.x - c.x, k.z - c.z) < c.radius + 5);
  };
  let aimed: Destination | null = null;
  /** The light over `plot`'s whole activity, or over the landing of port `h`. */
  const lightOver = (plot: Plot | null, h: Harbour): LightAt => {
    const prop = plot && props.get(plot.activityId);
    if (!prop) return { ...portPoint(h, 8, 0), y: PORT.stageY, r: 7, h: 60 };
    const box = new Box3().setFromObject(prop.root, true);
    const mid = box.getCenter(new Vector3());
    return { x: mid.x, y: prop.root.position.y, z: mid.z, r: Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) / 2 + 0.6, h: 26 };
  };
  /** The light stands where the mark is in this sea; the way is planned again once its goal changed or the kid left it. */
  const stepOwn = (dt: number): void => {
    aimed = aim?.mark()?.dest ?? null;
    const was = ownSpot;
    ownSpot = markSpot(aimed, world.courseId, { walking: mode === 'walk', current: sea.current }, islandOfSection, plotOf, ports.length);
    if (ownSpot?.island !== was?.island || ownSpot?.plot !== was?.plot) lightAt = ownSpot && lightOver(ownSpot.plot, ports[ownSpot.island]!);
    markLight.update(dt, finale.afield ? null : lightAt);
    const p = mode === 'walk' ? player.body.position : state;
    waySince += dt;
    if (waySince >= wayEvery) {
      waySince = 0;
      const goal = wayGoal();
      const on = `${mode === 'walk'},${sea.current}`;
      if (!goal) way.lay(null, null);
      else if (on !== wayLaid || way.wants(p, goal, mode !== 'walk')) {
        wayLaid = on;
        way.lay(wayTo(goal), goal, mode !== 'walk', mode === 'walk' ? kerbsHere() : []);
      }
    }
    way.update(dt, p, wayGround);
  };
  /** The beam over the marked activity; arriving clears it with a burst of sparkles. */
  const stepMarker = (dt: number): void => {
    const id = nextMarker.activity;
    const plot = id === null ? null : plotOf(id);
    const y = id === null ? 0 : (props.get(id)?.root.position.y ?? 0);
    if (id !== null && plot && mode === 'walk') {
      const p = player.body.position;
      if (nextMarker.reach(id, Math.hypot(p.x - plot.x, p.z - plot.z))) {
        sparkles.kick(plot.x, y + 1.2, plot.z, 24, 1);
      }
    }
    beam.place(nextMarker.activity !== null && plot ? { x: plot.x, y, z: plot.z } : null);
    beam.update(dt);
  };
  /** A walk to this island's port for a voyage to island `to` (null: to open water), under way; `plan` lays the voyage from the mouth. */
  let departing: { readonly h: Harbour; readonly to: number | null; readonly plan: (from: Pose) => Voyage } | null = null;
  /** The walk to the port is over: on the step the kid boards and sails; a movement key or a keeper's hop took over; stuck or rescued, the old hop onto the deck. */
  const depart = (d: NonNullable<typeof departing>): void => {
    departing = null;
    const p = player.body.position;
    const own = input.read();
    if (Math.hypot(p.x - d.h.step.x, p.z - d.h.step.z) > 1) {
      if (own.x * own.x + own.z * own.z > 0.01 || hop) {
        goPlot = null;
        return;
      }
      player.teleport(d.h.step.x, d.h.step.z, wrap(d.h.yaw + Math.PI));
    }
    board(d.h);
    voyage = d.plan(d.h.mouth);
  };
  /** The walk up from the sea's bed at `p` onto the grass; null anywhere else. */
  const tideLead = (p: GroundPoint): Leg[] | null => (tide.bed?.out(p.x, p.z) ? tide.bed.up(p) : null);
  /** Book: a plot on another island (or any plot while afloat) is a voyage there, walking to this island's port first; same island walks as before. Going to the next activity marks it. */
  const travel = (plot: Plot): boolean | undefined => {
    departing = null;
    if (plot.activityId === nextAct?.id) markNext(plot.activityId);
    const island = layout.hubs.length + layout.zones.findIndex((z) => z.sectionId === plot.sectionId);
    if (island < layout.hubs.length) return false;
    if (mode === 'walk' && island === sea.current) {
      // From the port's walks the way leads back over the quay first, off the island's walk grid.
      const p = player.body.position;
      const lead = tideLead(p) ?? quayLead(ports[island]!, p);
      const route = lead.length ? plotRoute(walkGridOf(view), p, plot, lead) : null;
      if (!route) return undefined;
      guided.start(route);
      return true;
    }
    return sailToIsland(island, plot);
  };
  /** The kid runs to this island's port and hops into the boat there (straight in when no walk gets there), then sails what `plan` lays from the mouth. */
  const setOut = (to: number | null, plan: (from: Pose) => Voyage): void => {
    const h = ports[sea.current]!;
    if (moored !== h) berth(h);
    const lead = tideLead(player.body.position);
    const walk = departureRoute(walkGridOf(view), h, lead?.at(-1) ?? player.body.position);
    const route = walk && lead ? [...lead, ...walk] : walk;
    if (route) {
      departing = { h, to, plan };
      guided.start(route);
      return;
    }
    player.teleport(h.step.x, h.step.z, wrap(h.yaw + Math.PI));
    board(h);
    voyage = plan(h.mouth);
  };
  /** A voyage to island `island`'s port, walking to this island's port first; `plot`: the activity to walk to on landing. */
  const sailToIsland = (island: number, plot: Plot | null): boolean => {
    held.drop();
    // Coming in to a port already: straight there.
    if (mode === 'dock' || mode === 'land') {
      if (!plot) return false;
      arrive(island, plot);
      return true;
    }
    fishing.close();
    guided.cancel();
    hop?.cancel();
    goPlot = plot;
    if (mode === 'walk') {
      setOut(island, (from) => planVoyage(from, ports[island]!, circles, ports, atSea()));
      return true;
    }
    voyage = planVoyage(mode === 'sail' ? { x: state.x, z: state.z, yaw: state.yaw } : port.mouth, ports[island]!, circles, ports, atSea());
    return true;
  };
  const held = new HeldSail();
  /** Go there to open water `stop` m short of (x, z): on foot the walk to this island's port and the boarding first, as `travel` does; while the boat docks, once it has. */
  const sailTo = (x: number, z: number, stop: number, skip?: GateSkip): boolean => {
    if (held.hold(mode, () => sailTo(x, z, stop, skip))) return true;
    departing = null;
    fishing.close();
    guided.cancel();
    hop?.cancel();
    goPlot = null;
    const plan = (from: Pose): Voyage => {
      const v = planVoyageTo(from, { x, z }, stop, circles, ports, atSea());
      if (skip) gateSkips.set(v, skip);
      return v;
    };
    if (mode === 'sail') voyage = plan({ x: state.x, z: state.z, yaw: state.yaw });
    else setOut(null, plan);
    return true;
  };
  /** Skips the voyage: across the arch it heads for, or the kid lands by the activity at once. */
  const skipVoyage = (): void => {
    const v = voyage;
    if (!v) return;
    const gate = gateSkips.get(v);
    if (gate) return gate.run();
    const plot = goPlot;
    if (v.to) arrive(v.to.island, plot);
    else if (v.end) {
      // Open water: the boat is set down where the autopilot would stop, facing the spot.
      const r = v.route[v.route.length - 2] ?? { x: state.x, z: state.z };
      const yaw = Math.atan2(v.end.x - r.x, v.end.z - r.z);
      Object.assign(state, { x: v.end.x - Math.sin(yaw) * v.end.stop, z: v.end.z - Math.cos(yaw) * v.end.stop, yaw, speed: 0 });
      voyage = null;
      first = true;
      root.dataset['arrived'] = '1';
    }
  };
  /** Sets the kid down at (x, y, z) on port `h`'s island, the boat moored there. */
  const setAshore = (h: Harbour, x: number, y: number, z: number, yaw: number): void => {
    if (riding) stand();
    fishing.close();
    guided.cancel();
    port = h;
    berth(h);
    leaving = null;
    docks.clear();
    sea.current = h.island;
    streamer.finishWanted(x, z);
    solids();
    spawn.set(x, y, z);
    player.teleport(x, z, yaw);
    fresh = true;
    ashore = null;
    rescue.reset();
    first = true;
    wakeIsland(h.island);
    root.dataset['arrived'] = '1';
  };
  /** Lands the kid on `island` at once, by `plot` or else on the landing stage. */
  const arrive = (island: number, plot: Plot | null): void => {
    glide = null;
    voyage = null;
    goPlot = null;
    mode = 'walk';
    gated.frozen = false;
    const h = ports[island]!;
    const { x, z } = plot ? { x: plot.x + Math.sin(plot.facing) * STAND_OFF, z: plot.z + Math.cos(plot.facing) * STAND_OFF } : h.step;
    setAshore(h, x, plot ? 2 : PORT.stageY + 0.3, z, wrap((plot ? plot.facing : h.yaw) + Math.PI));
  };
  /** The keeper's menu: the world holds still behind it; a hop row starts the cast. */
  let keeperOpening = false;
  const openKeeper = (): void => {
    if (mode !== 'walk' || keeperMenu.isOpen || keeperOpening) return;
    const guide = world.guide ?? null;
    const nextActivity = nextAct ? { id: nextAct.id, name: nextAct.name } : null;
    paused.frozen = true;
    mouse?.panel(true);
    engine.play('open');
    // A sea of one island (the hub) lists no islands of its own: only the hops beyond it.
    const local = ports.length > 1 ? keeperRows({ islands: keeperIslands(), here: sea.current, mark: null, next, nextActivity, guide }) : [];
    const away = deps.away;
    keeperOpening = true;
    void (away ? away.rows().catch((): AwayRow[] => []) : Promise.resolve<AwayRow[]>([]))
      .then((rows) => {
        keeperOpening = false;
        return keeperMenu.open(local, rows);
      })
      .then((pick) => {
        paused.frozen = false;
        mouse?.panel(false);
        if (!pick) return;
        if ('away' in pick) {
          startAway(pick.away);
          return;
        }
        if (pick.row.activity) markNext(pick.row.activity.id);
        if (pick.act === 'hop') startHop(pick.row.island);
      });
  };
  /** A hop beyond this sea: the keeper twirls while the place loads, and the shell crosses there under the sky. */
  let awayLoad: AwayLoad | null = null;
  const rideLook = new Vector3();
  const startAway = (row: AwayRow): boolean => {
    const p = player.body.position;
    const k = teleporter.near(p.x, p.z)?.keeper ?? teleporter.at(sea.current) ?? null;
    if (!deps.away || mode !== 'walk' || (hop && !hop.over) || row.locked !== null) return false;
    guided.cancel();
    awayLoad = deps.away.start(row);
    hop = new Hop(-1, { x: p.x, z: p.z });
    hopLight.at(ports[sea.current]!, false);
    teleporter.casting = k;
    engine.play('prompt');
    return true;
  };
  /** The keeper by the kid twirls the umbrella; the destination island builds meanwhile. */
  const startHop = (to: number): boolean => {
    const p = player.body.position;
    const k = teleporter.near(p.x, p.z)?.keeper ?? teleporter.at(sea.current) ?? null;
    if (mode !== 'walk' || to === sea.current || to < 0 || to >= ports.length || (hop && !hop.over)) return false;
    const shut = sectionOf(to);
    if (shut && !shut.available) return false;
    guided.cancel();
    hop = new Hop(to, { x: p.x, z: p.z }, !reducedMotion());
    hopLight.at(ports[sea.current]!, false);
    teleporter.casting = k;
    engine.play('prompt');
    return true;
  };
  /** One frame of the hop: cancel on walking away, close the sky once built, land the kid by the far keeper, clear. */
  const stepHop = (dt: number): void => {
    hopLight.update(dt, hop !== null && !hop.over);
    if (!hop) return;
    const p = player.body.position;
    if (hop.phase === 'cast' && (mode !== 'walk' || awayLoad?.failed)) hop.cancel();
    const was = hop.phase;
    const built = awayLoad ? awayLoad.ready : builds[hop.to]!.isBuilt;
    if (hop.step(dt, built, p.x, p.z) === 'land') {
      if (awayLoad) {
        // The sky stays full: the shell's own takes over and the place is swapped under it.
        awayLoad.go();
        awayLoad = null;
        hop = null;
        teleporter.casting = null;
        return;
      }
      landHop(hop.to);
    }
    if (was === 'cast' && hop.phase === 'veil') engine.play('warp');
    skyFade.set(hop.veil);
    if (hop.phase === 'cancelled') {
      awayLoad?.abort();
      awayLoad = null;
    }
    if (hop.over) {
      teleporter.casting = null;
      hop = null;
    }
  };
  /** One frame of the way down the rainbow, `k` of it done: the kid sits on the red band's back; the view swings from its side round behind them. */
  const rideDown = (k: number, dt: number): void => {
    const { land } = keeperPoint(port);
    const { out } = landingOf(port);
    const from = port.yaw + Math.atan2(-out.v, -out.u);
    const turn = MathUtils.smoothstep(k, 0.55, 1);
    const kid = player.avatar.root;
    hopLight.ride(k, kid.position);
    kid.rotation.y = from + wrap(land.yaw - from) * turn;
    player.avatar.play(k < RIDE_SIT ? 'sit' : 'jump');
    player.avatar.update(dt);
    camera.yaw = land.yaw + Math.PI + RIDE_SIDE * (1 - turn);
    rideLook.copy(player.body.position).lerp(kid.position, 0.65);
    camera.follow(rideLook, dt, k < 0.05);
  };
  /** Lands the kid beside island `to`'s keeper, facing inland. */
  const landHop = (to: number): void => {
    const spot = keeperPoint(ports[to]!).land;
    teleporter.casting = teleporter.at(to) ?? null;
    logbook.arrive(nameOf(to));
    setAshore(ports[to]!, spot.x, PORT.stageY + 0.3, spot.z, spot.yaw);
    hopLight.at(ports[to]!, true);
  };
  if (landed >= 0 && !reducedMotion()) {
    hop = Hop.landing(landed);
    hopLight.at(ports[landed]!, true);
  }
  gate.start();
  requestAnimationFrame(() => requestAnimationFrame(() => (root.dataset['ready'] = '1')));

  const seaView: SeaView = {
    stage,
    hallway,
    islands: seaIslands,
    boat: state,
    get mode() {
      return mode;
    },
    get autopilot() {
      return voyage !== null;
    },
    get stand() {
      const p = player.body.position;
      return tide.bed?.out(p.x, p.z) ? tide.bed.top : p;
    },
    get current() {
      return mode === 'dock' || mode === 'land' ? port.island : sea.current;
    },
    get frames() {
      return frames;
    },
    get pops() {
      return pops;
    },
    events,
    counts,
    ports,
    built: {
      ports: ports.length,
      hubPorts: ports.filter((h) => h.island === 0).length,
    },
    drawn: (index) => landParts[index]?.visible ?? false,
    place: (x, z, yaw, speed = 0) => {
      Object.assign(state, { x, z, yaw, speed });
      if (mode === 'walk') {
        moored = null;
        moor(null);
        mode = 'sail';
        gated.frozen = true;
        sit();
      }
      camera.yaw = yaw + Math.PI;
      sailCamera.cut();
      first = true;
    },
    setAim: (a) => {
      aim = a;
      gate.invalidate();
    },
    sailTo: (x, z, stop, skip) => sailTo(x, z, stop, skip),
    sailToIsland: (island) => !!ports[island] && (mode !== 'walk' || island !== sea.current) && (departing = null, sailToIsland(island, null)),
    celebrate: (x, z) => {
      fireworks(x, z);
      gate.invalidate();
    },
    arrived: () => {
      const p = mode === 'walk' ? player.body.position : { x: state.x, y: WATER_Y + 1, z: state.z };
      sparkles.kick(p.x, p.y + 1.2, p.z, 30, 1.2);
      gate.invalidate();
    },
    tint: (index) => weather.hold(index),
    get own() {
      return { light: markLight.spot && { ...markLight.spot, on: markLight.on.value, activity: ownSpot?.plot?.activityId ?? null }, way };
    },
    openYard: (o) => yard.toggle(o),
    draw: (done) => {
      yard.draw();
      drawn = done;
    },
    closeYard: () => {
      yard.dispose();
      rare.drop();
    },
    petPerch: () => (riding ? boat.pet : null),
    bag,
    settings: gear,
    openMap: (o) => openMap(o),
    openJournal: (o) => openJournal(o),
    pointing,
    setRewards: (on) => hud.setRewards(on),
    setEarned: (parts) => yard.setEarned(parts),
    setLook: (l) => {
      boatLook = decodeBoat(l);
      boat.setLook(boatLook);
    },
    fish: () => fishing.start(),
    treasures,
    get finds() {
      return pickupSets.flatMap((p) => p.finds);
    },
    surprise: (name: string) => surprises.force(name),
    weather: (kind: string) => weather.force(kind, ctx),
    phenomenon: (kind: PhenomenonKind) => phenomena.force(kind, ctx),
    rareMoment: (id) => rare.force(id),
    get rare() {
      return rare.running?.id ?? null;
    },
    keepers: {
      count: teleporter.keepers.length,
      get running() {
        return hop ? { to: hop.to, phase: hop.phase } : null;
      },
      open: () => openKeeper(),
      hop: (island: number) => startHop(island),
      away: (row: AwayRow) => startAway(row),
      built: (island: number) => builds[island]?.isBuilt ?? false,
    },
    marker: {
      get activity() {
        return nextMarker.activity;
      },
      get shown() {
        return beam.group.visible;
      },
      mark: (id: number) => markNext(id),
    },
    home: dressing.home ?? null,
    get show() {
      return { sky: weather.running, sea: phenomena.running, swell: phenomena.swell.amp, demo: demo ? { phase: demo.phase, index: demo.index } : null };
    },
    chart,
    far,
    finish,
  };
  return { view, player: rig, sea: seaView, avatars, outfitter };
}

/** The dev page's own sound: the world's mix and the lullaby, silent until the first gesture; jumps thump. */
function ownSound(deps: SeaDeps, player: Player): AudioEngine {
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
  return engine;
}
