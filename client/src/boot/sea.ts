import { Box3, Fog, Group, Mesh, Quaternion, Vector3, type Object3D, type ShaderMaterial } from 'three';
import { AudioEngine, audioFormat } from '../audio/engine';
import { isJump } from '../audio/cues';
import { Music } from '../audio/music';
import { parseSound } from '../audio/settings';
import { MUSIC, type SfxId } from '../audio/sounds';
import { CompletionTracking, isDone, type Section, type WorldData } from '../domain/types';
import { FrameGate } from '../perf/frame-gate';
import { GuidedWalk } from '../player/guided-walk';
import { AccessFence, closedSections } from '../world/access-fence';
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
import { Dust } from '../player/dust';
import { FollowCamera } from '../player/follow-camera';
import { CombinedInput, GatedInput, KeyboardInput, type InputSource } from '../player/input';
import { decodeLook } from '../player/look';
import type { MouseLook } from '../player/mouse-look';
import { buried, groundAt } from '../player/ground';
import { Player } from '../player/player';
import { Rescue } from '../player/rescue';
import { nextActivity, unfinished } from '../domain/next-step';
import { eKey } from '../ui/e-key';
import { ActivityPrompt, type PromptPicture } from '../ui/prompt';
import { TouchControls } from '../ui/touch-controls';
import { sharedPrep } from '../world/build-worker';
import { BEASTS, designWorld, WATER_Y, type Dressing, type HomeFixtures, type Redesign } from '../world/dressing';
import { HomeSigns, type HomeSignText } from '../world/home-sign';
import { ARCH as HOME_ARCH } from '../world/home-plan';
import { Fireworks } from '../world/fireworks';
import { GpuWarmup } from '../world/gpu-warmup';
import { HAZE_BAND, HallwayLog } from '../world/hallway';
import { Haze, installHaze, keepClear } from '../world/haze';
import { IslandBuilder, type HomeLand } from '../world/island-builder';
import { IslandLayout } from '../world/island-layout';
import { setWakes, withWake, type Sleeper } from '../world/island-wake';
import type { Circle, WorldLayout } from '../world/layout';
import { startLife } from '../world/life';
import { CAMPUS, type LookPalette } from '../world/look';
import { MaterialKit } from '../world/material-kit';
import type { ModelLibrary } from '../world/model-library';
import { createProp } from '../world/props/catalog';
import { PropsLayer } from '../world/props/props-layer';
import { CanvasSignPainter } from '../world/props/sign-painter';
import { buildGlow, cullDistricts, DETAIL_DISTANCE, DistrictBuild, MINOR_DISTANCE } from '../world/scenery';
import { DistrictStreamer } from '../world/district-streamer';
import { Stage } from '../world/stage';
import type { PlayerRig, WorldView } from './app';
import { bootTier, startMouseLook, walkGridOf, walkToPlot } from './app';
import { Boat } from '../sea/boat';
import { decodeBoat, encodeBoat, type BoatLook } from '../sea/boat-look';
import { boatAt, Sail, sail, wrap, type SailEvents } from '../sea/boat-motion';
import { Boatyard } from '../sea/boatyard';
import { chartPieces, treasureSpot, TreasureRings, type Treasure } from '../sea/chart';
import { currentEdges, type Current } from '../sea/currents';
import { Dolphins } from '../sea/dolphins';
import { FishSchools } from '../sea/fish-schools';
import { FishingView } from '../sea/fishing-view';
import { Gulls } from '../sea/gulls';
import { Lighthouses, type Light } from '../sea/lighthouses';
import { laneEnds, Pickups, type Find, type Lane } from '../sea/pickups';
import { SeaGarden } from '../sea/sea-garden';
import { SeaHud } from '../sea/sea-hud';
import { bloomLevel, SeaEvents, type SeaContext, type SeaEnv, type SeaIsland, type SeaSystem } from '../sea/sea-life';
import { SeaLayout } from '../sea/sea-layout';
import { ghostZones, keepSea, mergeDressing, sameZone } from '../sea/sea-keep';
import { pickThemes, type ThemeId } from '../world/landmarks/themes';
import { headlandDiscs, headlandSolids } from '../world/land';
import { zoneFrame, type Frame } from '../world/land-plan';
import { setWaterIslands } from '../world/water';
import { castOffGlide, dockRun, glideAt, type Glide } from '../sea/harbour';
import { BerthGuide } from '../sea/berth-guide';
import { BOARD_REACH, boardDistance, DOCK_REACH, dockDistance, Offer } from '../sea/dock-reach';
import { HarbourLife } from '../sea/harbour-life';
import { Pacer, PACE } from '../sea/pacer';
import { ARCH, portArt, type PortArt } from '../sea/port-art';
import { clearGround, inAnyHarbour, LANDING_IN, seaDressing } from '../sea/sea-dressing';
import { ashoreLead, departureRoute, onLand, quayLead, spotRoute } from '../sea/ashore';
import { Pointing, type PointTarget } from '../interaction/pointing';
import { RANK, type Step } from '../interaction/next-target';
import { harbours, keeperPoint, PORT, portPoint, portSites, seaRoute, type Harbour, type Pose } from '../sea/ports';
import { Hop } from '../travel/hop';
import { rows as keeperRows, type AwayRow, type IslandEntry } from '../travel/teleport-model';
import { NextBeam, NextMarker } from '../travel/next-marker';
import { OwnFlag, ownFlagSpot } from '../sea/own-flag';
import { MarkTrail, type TrailPoint } from '../sea/mark-trail';
import { KEEPER_REACH, Teleporter } from '../travel/teleporter';
import type { AwayHops, AwayLoad } from '../travel/away';
import { DEFAULT_TELEPORT_STRINGS, TeleportMenu } from '../ui/teleport-menu';
import { WhiteOut } from '../ui/white-out';
import { SeaMap } from '../sea/sea-map';
import type { ChartLink } from '../sea/chart-world';
import { JournalView } from '../sea/journal-view';
import { Logbook } from '../sea/logbook';
import { markGoal, ownTrip } from '../sea/next-goal';
import type { Destination } from '../domain/destination';
import { planVoyage, planVoyageTo, steerVoyage, takesHelm, type Voyage } from '../sea/voyage';
import { trackPush } from '../sea/chart-plan';
import { coursePath } from '../sea/course-path';
import { SeaSave } from '../sea/sea-save';
import { isPop, SEA_POLICY, SeaStreamer } from '../sea/sea-streamer';
import { Sights } from '../sea/sights';
import { Turtles } from '../sea/turtles';
import { Whale } from '../sea/whale';
import { FlyingFish } from '../sea/flying-fish';
import { Squall } from '../sea/squall';
import { Surprises } from '../sea/surprises';
import { Weather } from '../sea/weather';
import { Phenomena } from '../sea/phenomena';
import { DEMO_FLAG, SeaDemo, type DemoPhase } from '../sea/sea-demo';
import { FarIsles, type FarClear } from '../sea/far-isles';
import { FULL_SAIL, FullSail, paceSteps, streamLead } from '../sea/full-sail';
import type { PhenomenonKind } from '../sea/weather-plan';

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
  /** Start in the boat off the home port, heading for island `to`; `autopilot` sails it there, docks and goes ashore (measures, shots). */
  readonly start?: { readonly to: number; readonly autopilot: boolean };
  /** Where the sea memory and the logbook live (the course's sea preference); localStorage when left out. */
  readonly store?: Pick<Storage, 'getItem' | 'setItem'> | null;
  /** The page's sound engine (the course world's sound); the sea runs its own when left out (dev). */
  readonly audio?: () => AudioEngine | null;
  /** Lang strings of the screen. */
  readonly strings?: Readonly<Record<string, string>>;
  /** The course gained or lost islands (sections): the sea cannot lay them out live; gets the section of the island the kid is on. */
  readonly restructured?: (sectionId: number | null) => void;
  /** Start on this spot of the island of a section (0: the central island), the boat moored at its port (a course built again). */
  readonly stay?: SeaStay;
  /** Runs inside the course page beside its HUD (book, rewards, sound, avatar): the sea HUD moves out of their way. */
  readonly course?: boolean;
  /** Start on the home port's quay facing the sea, the boat moored below (the hub). */
  readonly quay?: boolean;
  /** The home island's name on its arch and in the toasts (the course's name from `homeSigns`, else 'Home', when left out). */
  readonly homeName?: string;
  /** The course main island's signs: the course's name over its gateway, its two small shops' names (none: no signs). */
  readonly homeSigns?: HomeSignText;
  /** The first toast ashore, if any. */
  readonly greeting?: string;
  /** Ground kept free of the designer's dressing round the home port (the hub's own fixtures stand there). */
  readonly clear?: (home: Harbour) => readonly Circle[];
  /** The arches the horizon makes way for, read every frame. */
  readonly farClear?: () => FarClear;
  /** Holding E (long press) on a port's Dock prompt marks that island (the island's index). */
  readonly markIsland?: (island: number) => void;
  /** The student's choice of controls. */
  readonly controls?: Controls;
  /** Rocks off the home port the boat sails round (the feet of the hub's course arches); read every frame, so the list may change. */
  readonly rocks?: (home: Harbour) => readonly Circle[];
  /** The chart's world level and marking (L7); the course chart alone when left out. */
  readonly chart?: ChartLink;
  /** The home island built by its own plan instead of the course designer (the hub; a world of that one island). */
  readonly home?: HomeIsland;
  /** Arrived by a keeper's hop: start beside the keeper of this section's island (0: the central island), the boat moored there. */
  readonly keeper?: number;
  /** The keeper's hops beyond this sea (the hub, other courses and their islands). */
  readonly away?: AwayHops;
}

/** A spot on an island, kept across a rebuild of the course: the island's section (0: the central island), the offset from its centre and the facing. */
export interface SeaStay {
  readonly section: number;
  readonly dx: number;
  readonly dz: number;
  readonly yaw: number;
}

/** A home island of its own: its reach (the sea's circle round it), its ground and its dressing round its port. */
export interface HomeIsland {
  readonly radius: number;
  land(port: Harbour): HomeLand;
  design(layout: WorldLayout, port: Harbour, palette: LookPalette): Dressing;
}

/** The sea as the course world: the `WorldView` and player the course modules wire onto, plus the sea's own handle. */
export interface SeaRig {
  readonly view: WorldView;
  readonly player: PlayerRig;
  readonly sea: SeaView;
  readonly avatars: AvatarKit;
  readonly outfitter: Outfitter;
}

/** The student's mark as the sea reads it each frame. */
export interface OwnAim {
  mark(): { readonly dest: Destination; readonly name: string; readonly at?: { readonly x: number; readonly z: number; readonly near: number; readonly flag?: { readonly x: number; readonly z: number } } } | null;
}

/** The running sea, exposed on `window.mooblox` for the headless checks. */
export interface SeaView {
  readonly stage: Stage;
  readonly hallway: HallwayLog;
  readonly islands: readonly SeaIsland[];
  readonly boat: { readonly x: number; readonly z: number; readonly yaw: number; readonly speed: number };
  readonly mode: string;
  /** A Go there autopilot holds the helm. */
  readonly autopilot: boolean;
  /** The island the kid is on or last left (its port is where Go there boards). */
  readonly current: number;
  readonly frames: number;
  readonly pops: number;
  readonly events: SeaEvents;
  readonly counts: Readonly<Record<string, number>>;
  /** One port per island (shots and probes). */
  readonly ports: readonly Harbour[];
  /** What the running sea was built with: bridge spans, bridges and bridge-kit or dock parts (all 0), ports and hub ports (1). */
  readonly built: { readonly spans: number; readonly bridges: number; readonly bridgeParts: number; readonly ports: number; readonly hubPorts: number };
  /** Whether island `index` is drawn now: false while it is still hidden in the sea haze. */
  drawn(index: number): boolean;
  /** Puts the boat at (x, z) heading `yaw`, under way at `speed` m/s (a portal crossing; dev, shots). */
  place(x: number, z: number, yaw: number, speed?: number): void;
  /** The student's own mark: its destination, name and, beyond this sea, the spot standing for it. */
  setAim(aim: OwnAim | null): void;
  /** Go there to open water: on foot the kid walks to the port and boards, then the autopilot sails to `stop` m short of (x, z); `skip` replaces Skip (offered once ready). */
  sailTo(x: number, z: number, stop: number, name: string, skip?: GateSkip): boolean;
  /** Go there to island `index`: the voyage docks at its port and lands the kid (false when already there or not free to sail). */
  sailToIsland(index: number): boolean;
  /** Fireworks over (x, z) (an unlock). */
  celebrate(x: number, z: number): void;
  /** The student got to their mark: sparkles round them and "You made it!". */
  arrived(): void;
  /** Runs the student's own flag up its pole (a pick's reveal). */
  hoist(): void;
  /** Holds sky tint `index`, or lets go of it with null. */
  tint(index: number | null): void;
  /** The student's own flag and trail in the world (probes). */
  readonly own: { readonly flag: { readonly x: number; readonly z: number; readonly pad: boolean; readonly up: number } | null; readonly trail: boolean };
  openYard(open: boolean): void;
  /** The student's bag. */
  readonly bag: Bag;
  readonly settings: Settings;
  openMap(open: boolean): void;
  openJournal(open: boolean): void;
  /** Clicks and taps on the world (probes). */
  readonly pointing: Pointing;
  /** The course's rewards are on or off: the HUD counter row, or only the finds so far. */
  setRewards(on: boolean): void;
  setLook(look: string): void;
  fish(): void;
  /** Where the chart's treasures lie (dev and probes). */
  readonly treasures: readonly { x: number; z: number }[];
  /** The floating finds (stars, chests, bottles) and whether each is taken (probes). */
  readonly finds: readonly Find[];
  /** Runs the named surprise as soon as it fits (dev and probes). */
  surprise(name: string): void;
  /** Starts a weather feature off the bow now, or holds a sky tint ('tint-0'..'tint-2') (dev and shots). */
  weather(kind: string): void;
  /** Starts a sea phenomenon ahead of the bow now (dev and shots). */
  phenomenon(kind: PhenomenonKind): boolean;
  /** The rainbow keepers (one per island), the hop running and a hop started from the kid's spot (probes). */
  readonly keepers: { readonly count: number; readonly running: { readonly to: number; readonly phase: string } | null; open(): void; hop(island: number): boolean; away(row: AwayRow): boolean; built(island: number): boolean };
  /** The keeper's Next marker: the marked activity, whether its beam stands in the world, and marking by hand (probes). */
  readonly marker: { readonly activity: number | null; readonly shown: boolean; mark(id: number): boolean };
  /** What the sky and the sea show now, and where the Demo is (`?seademo=1`) (probes). */
  readonly show: { readonly sky: string | null; readonly sea: string | null; readonly swell: number; readonly demo: { readonly phase: DemoPhase; readonly index: number } | null };
  /** The course main island's name gateway and small shops (their door spots open the customisers), or null. */
  readonly home: HomeFixtures | null;
  /** The chart (probes). */
  readonly chart: SeaMap;
  /** The far isles, null under `?farisles=0` (probes). */
  readonly far: FarIsles | null;
}

/** How much bigger the flag beside an arch stands than one on a quay: it reads at the arch's own scale from the harbour. */
const ARCH_FLAG_SCALE = 2.6;

/** A Go there to an arch: Skip is offered once `ready`, and runs `run` (the crossing) instead of setting the boat down. */
export interface GateSkip {
  ready(): boolean;
  run(): void;
}

/** localStorage key of the kid's weather choice (`lots` or `calm`). */
const WEATHER_PREFERENCE = 'mooblox-sea-weather';
/** Preference the boat look is stored in. */
export const BOAT_PREFERENCE = 'local_mooblox_boat';
/** Closes the boatyard, as Escape does. */
const YARD_KEY = 'KeyY';
const SAVE_DELAY_MS = 800;
const FRAME_MS = 1000 / 60;
const SLICE_MS = { low: 4, medium: 6, high: 6, xhigh: 8 } as const;
const PROP_LOD = { low: { near: 20, far: 50 }, medium: { near: 30, far: 70 }, high: { near: 50, far: 140 }, xhigh: { near: 70, far: 200 } } as const;
const RIM_DETAIL = { low: 1.5, medium: 2.5, high: 4, xhigh: 4 } as const;
/** Reach (m) to be offered fishing and the slowest boat it waits for (m/s); docking and boarding reach: `dock-reach.ts`. */
const REACH = { fish: 15, fishSlow: 2.2 } as const;
const HOP_S = 0.7;
/** Metres past an island's rim its port, lighthouse and reefs reach (dressing laid there belongs to the island). */
const PORT_ROOM = 40;
/** Metres from the home plaza's centre the kid starts at, toward its port. */
const START_OUT = 11;
/** Where a quay start stands in the home port's frame (`ports.ts`): on the quay's inland edge beside the keeper, the arch and the sea ahead. */
const QUAY_START = { u: -0.6, v: -2.4 } as const;
/** Mouse travel (px) a quay start tilts the camera up by: over the keeper's umbrella, low enough that the course arches on the horizon show whole. */
const QUAY_TILT = 0.07;
/** Sail camera aim: metres behind the boat and above its waterline. */
const EYE_BACK = 4;
const EYE_UP = 1.6;
const WAKE_SPEED = 26;
/** Near a dock nothing new starts at sea (the hidden load has the stage). */
const QUIET = 45;
/** Seconds between the on-foot trap checks, and the kid's chest height (m) a buried check looks up from. */
const RESCUE_EVERY = 0.25;
const CHEST = 0.9;

/** Pointing: a walk longer than this (m) swings the camera behind the kid; clicks this near (m) a port mean its island; the boat stops this short (m) of a clicked spot and hurries past `boost` m. */
const POINT = { swing: 9, port: 16, stop: 4, boost: 45 } as const;
/** Metres within which the boat, the keeper and the islands (afloat) show their dot. */
const TAG = { boat: 60, keeper: 22, island: 420 } as const;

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
  for (const m of [kit.plastic, kit.studs, kit.scenery, kit.sceneryInstanced]) withWake(m);
  const look = CAMPUS;
  const stage = new Stage(root, kit, { antialias: settings.antialias, shadowMapSize: settings.shadowMapSize, post: settings.post, ao: settings.ao }, look);
  stage.renderer.shadowMap.enabled = settings.shadows;
  const policy = SEA_POLICY[tier]!;
  const progress = deps.store === undefined ? storage() : deps.store;
  const save = new SeaSave(world.courseId, progress, deps.fresh);

  // Islands: the course world's own builders over the sea layout, no bridges (designWorld's port mode), one port each.
  const layoutOf = (w: WorldData): WorldLayout => new SeaLayout(new IslandLayout(deps.home ? { ...look.size, hubRadius: deps.home.radius } : look.size)).layout(w);
  let layout: WorldLayout = layoutOf(world);
  const circles: Circle[] = [...layout.hubs, ...layout.zones];
  const sites = portSites(layout);
  const ports = harbours(layout, sites);
  const islandBuilder = new IslandBuilder(kit, look, tier === 'low', RIM_DETAIL[tier]);
  const islandGroup = islandBuilder.build(world, layout, deps.home?.land(ports[0]!));
  // The course main island's one name sign is its gateway's (T2812): its port's arch carries no board.
  const gateway = !deps.home && deps.homeSigns !== undefined;
  const arts: PortArt[] = [];
  // Each island keeps the theme it was first given (a course that changes shape restyles none of the others).
  const themeOf = new Map<number, ThemeId>();
  const dress = (w: WorldData, l: WorldLayout, part?: Redesign): Dressing => {
    const purposes = new Map(w.sections.flatMap((s) => s.activities).map((a) => [a.id, a.purpose]));
    const themes = pickThemes(l.zones.map((z) => z.plots.map((p) => purposes.get(p.activityId) ?? ''))).map((t, i) => themeOf.get(l.zones[i]!.sectionId) ?? t);
    l.zones.forEach((z, i) => themeOf.set(z.sectionId, themes[i]!));
    ports.forEach((h, i) => (arts[i] ??= portArt(h, look.palette, !(gateway && i === 0), BEASTS[themes[i - l.hubs.length]!])));
    const designed = deps.home ? deps.home.design(l, ports[0]!, look.palette) : designWorld(l, w.courseId, look.palette, (id) => purposes.get(id), sites, themes, part);
    return clearGround(seaDressing(designed, arts, circles, ports), deps.clear?.(ports[0]!) ?? []);
  };
  let dressing = dress(world, layout);
  sharedPrep()?.share(models.ids, models);
  const level = { minor: tier !== 'low', rich: tier === 'xhigh', detailShadows: tier === 'high' || tier === 'xhigh', minorDistance: MINOR_DISTANCE[tier] };
  const districtBuild = (d: Dressing['districts'][number]): DistrictBuild<BvhCollider> => new DistrictBuild(d, models, kit.scenery, DETAIL_DISTANCE[tier], level, (g) => new BvhCollider(g));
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
  const water = ((islandGroup.getObjectByName('water') as Mesh).material as ShaderMaterial).isShaderMaterial ? ((islandGroup.getObjectByName('water') as Mesh).material as ShaderMaterial) : null;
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
  const stayed = landed >= 0 || !deps.stay ? -1 : deps.stay.section ? circles.findIndex((_, i) => sectionOf(i)?.id === deps.stay!.section) : 0;
  const resumed = landed >= 0 ? landed : stayed;
  const startUnit = units[Math.max(0, resumed)]!;
  if (sharedPrep()) while (!startUnit.step() && !startUnit.busy);
  // A keeper's hop builds its destination island while the umbrella twirls, and keeps it until the kid lands.
  let hop: Hop | null = null;
  const metric = (u: unknown, i: number, x: number, z: number): number => (sunk.has(i) ? Infinity : hop?.pinning && hop.to === i ? 0 : sea.metric(u, i, x, z));
  const streamer = new DistrictStreamer(units, { sliceMs: SLICE_MS[tier], keep: policy.keep, drop: policy.drop }, undefined, metric, budget);
  const haze = new Haze(stage.scene.fog as Fog, HAZE_BAND);
  // Its port fixtures stand past the rim; the water round it stays hazed (a course sea keeps nothing clear).
  keepClear(circles[0]!.x, circles[0]!.z, sea.landmark === null ? 0 : circles[0]!.radius + 25, WATER_Y + 0.3);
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
  const camera = new FollowCamera(stage.camera, stage.renderer.domElement, collider);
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
  const startFace = keeperLand ? keeperLand.yaw : stayAt ? deps.stay!.yaw : resumed > 0 ? wrap(ports[resumed]!.yaw + Math.PI) : deps.quay ? ports[0]!.yaw : out;
  const spawn = new Vector3(startAt.x, resumed > 0 || keeperLand || stayAt ? PORT.stageY + 0.3 : 2, startAt.z);
  sea.update(spawn.x, spawn.z, false);
  if (resumed > 0) sea.current = resumed;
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
  // Sea lanes: from a plaza's port round to each island it serves (and plaza to plaza): finds and sights lie along them.
  const laneTo = (from: number, to: number): Lane => {
    const sec = sectionOf(to);
    const todo = sec?.activities.find((x) => x.available && x.completion.tracking !== CompletionTracking.None && !isDone(x.completion));
    return { points: seaRoute(ports[from]!.mouth, ports[to]!.mouth, circles), sectionId: sec?.id ?? 0, cmid: todo?.id ?? null };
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
  const offTo = (name: string): string => words.do_offto.replace('{name}', name);
  const boardOf = (i: number): string => (gateway && i === 0 ? '' : nameOf(i));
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
  let nextAct = nextActivity(world);
  let next = nextAct ? Math.max(0, islandOfSection(nextAct.sectionId)) : null;
  const steps = [...world.sections].sort((a, b) => a.number - b.number).map((s) => ({ island: islandOfSection(s.id), finished: finished(s), open: s.available })).filter((s) => s.island >= 0);
  const currents: Current[] = currentEdges(steps).map(([from, to]) => ({ from, to, points: seaRoute(ports[from]!.mouth, ports[to]!.mouth, circles) }));
  const lights: Light[] = circles.map((_, i) => ({ island: i, x: ports[i]!.light.x, z: ports[i]!.light.z, sectionId: sectionOf(i)?.id ?? null }));
  const lightReady = (l: Light): boolean => l.sectionId !== null && tracked(sectionOf(l.island)) > 0 && finished(sectionOf(l.island)) && !save.has('lit', l.sectionId);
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
  const hud = new SeaHud(root, bag.status, words.fullsail, deps.course ? null : true);
  // Full sail: the boat runs faster at the kid's tap (F).
  const fullSail = new FullSail();
  hud.onFullSail = () => fullSail.toggle();
  // Like the boatyard, the chart and the logbook free the cursor while open.
  const chart = new SeaMap(root, (open) => mouse?.panel(open), deps.chart ?? null, deps.strings);
  const logbook = new Logbook(world.courseId, progress, deps.fresh);
  const store = storage();
  // Reduce effects: the kid's logbook choice, else the device's reduced-motion setting.
  const savedLevel = store?.getItem(WEATHER_PREFERENCE);
  const calm = savedLevel ? savedLevel === 'calm' : window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const weatherWorld = {
    islands: circles,
    ports: ports.map((h) => h.mouth) as { x: number; z: number }[],
    target: () => (next !== null ? ports[next]!.mouth : null),
    // The sky may change while a sea moment runs (the storm brings its own sky).
    busy: () => false,
  };
  const weather = new Weather(env, weatherWorld, calm ? 'calm' : 'lots', world.courseId, { sun: stage.sun, hemi: stage.hemi });
  const phenomena = new Phenomena(env, weather.plan, weatherWorld, weather, { boat: state, spin: (s) => boat.spin(s) }, water, { deep: look.water.deep, foam: look.water.foam, sun: look.sun.dir });
  const demo = new URLSearchParams(location.search).get(DEMO_FLAG) === '1' ? new SeaDemo(root, phenomena, weather, pacer) : null;
  const journal = new JournalView(root, logbook, (open) => mouse?.panel(open), {
    level: () => weather.level,
    set: (l) => {
      weather.level = l;
      store?.setItem(WEATHER_PREFERENCE, l);
    },
  });
  let aim: OwnAim | null = null;
  const plotOf = (id: number | undefined): Plot | null => layout.zones.flatMap((z) => z.plots).find((p) => p.activityId === id) ?? null;
  let nextPlot = plotOf(nextAct?.id);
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
  /** The finds and the sights: a first set of each, then one per batch of islands that came into the course. */
  const isTaken = (id: number): boolean => save.has('taken', id);
  const pickupSets = [new Pickups(env, lanes, world.courseId, isTaken)];
  const schools = new FishSchools(env);
  const sightSets = [new Sights(env, lanes, models)];
  const isLit = (l: Light): boolean => l.sectionId !== null && save.has('lit', l.sectionId);
  const lighthouses = new Lighthouses(env, [...lights], isLit, lightReady);
  /** The lighthouses: the first set, then one per batch of islands that came into the course. */
  const lighthouseSets = [lighthouses];
  const treasureRings = new TreasureRings(env, treasures, (t) => save.has('hauled', t.sectionId));
  const surprises = new Surprises([new Whale(env), new FlyingFish(env), new Squall(env)], world.courseId * 7919 + Math.floor(Date.now() / 86_400_000), 'Whale', pacer);
  const berthGuide = new BerthGuide(env);
  const landShows = (i: number): boolean => landParts[i]!.visible;
  const harbourLife = new HarbourLife(env, [...ports], circles.map((_, i) => boardOf(i)), (t) => kit.textured(t), landShows);
  /** Ties the boat up at `h`, its sails folded, or lets it go with null. */
  const moor = (h: Harbour | null): void => {
    harbourLife.moor(h);
    boat.folded = h !== null;
  };
  moor(startPort);
  // The rainbow keepers: one on every quay, hopping the kid to any island of the course, the boat along.
  const teleporter = await Teleporter.create(avatars, ports, kit.plastic, (k) => {
    k.avatar.root.traverse((o) => (o.castShadow = settings.shadows && tier !== 'low'));
    stage.add(k.avatar.root);
  });
  const keeperStrings = { ...DEFAULT_TELEPORT_STRINGS, ...deps.strings };
  const keeperMenu = new TeleportMenu(root, keeperStrings);
  const whiteOut = new WhiteOut(root);
  // The keeper's Next marker: set from the keeper's Next activity row or a book pick of the next activity, gone on arrival.
  const nextMarker = new NextMarker();
  const beam = new NextBeam();
  stage.add(beam.group);
  // The student's own mark in the world: their flag on the island or activity, and a sparkle trail along the way to it.
  const ownFlag = new OwnFlag(boat.flagTexture);
  stage.add(ownFlag.group);
  const trail = new MarkTrail();
  stage.add(trail.mesh);
  const markNext = (id: number): boolean => nextMarker.set(id, world.guide);
  const keeperIslands = (): IslandEntry[] =>
    circles.flatMap((_, i) => (ghosts.has(i) || sunk.has(i) ? [] : [i])).map((i) => {
      const s = sectionOf(i);
      const done = s?.activities.filter((a) => a.completion.tracking !== CompletionTracking.None && isDone(a.completion)).length ?? 0;
      return { island: i, name: nameOf(i), done, total: tracked(s), locked: s && !s.available ? s.availableInfo || s.lock : null };
    });
  // The far isles: scenery on the far horizon, the same 16 in every place (`?farisles=0` leaves them out).
  const far = new URLSearchParams(location.search).get('farisles') === '0' ? null : new FarIsles((o) => stage.add(o), deps.farClear ?? (() => ({ arches: [], home: null })));
  const reefClear = (x: number, z: number): boolean => !inAnyHarbour(ports, x, z) && isles().every((f) => headlandSolids(f, 1).every((c) => Math.hypot(x - c.x, z - c.z) > c.radius));
  const systems: SeaSystem[] = [
    schools,
    new Dolphins(env),
    new Gulls(env, (x, z) => pickupSets.map((p) => p.nearest(x, z)).find((f) => f) ?? null),
    surprises,
    new Turtles(env),
    ...pickupSets,
    ...sightSets,
    lighthouses,
    treasureRings,
    new SeaGarden(env, seaIslands, reefClear),
    harbourLife,
    berthGuide,
    ...(demo ? [demo] : []),
    phenomena,
    weather,
    ...(far ? [far] : []),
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
  let crossing = 0;
  events.on((e) => {
    if (e.kind === 'pickup') {
      if (e.find !== undefined) save.add('taken', e.find);
      if (e.what === 'star') bump('star');
      else if (e.what === 'chest' && e.payload.key?.startsWith('gem:')) {
        bump('gem');
        logbook.note('find', 'Gem');
        const act = world.sections.flatMap((s) => s.activities).find((a) => a.id === e.payload.cmid);
        hud.toast(act ? `A gem! It belongs to “${act.name}”.` : 'A gem!');
      } else if (e.what === 'chest') {
        bump('chest');
        save.add('hauled', e.payload.sectionId!);
        hud.toast(logbook.note('find', 'Treasure chest') ? 'New sticker: Treasure chest! And a new boat part.' : 'Treasure! A new boat part for your collection.');
        fireworks(e.x, e.z);
      } else if (e.what === 'bottle') hud.toast(logbook.note('find', 'Message in a bottle') ? 'New sticker: Message in a bottle!' : 'A message in a bottle!');
    } else if (e.kind === 'spot') {
      if (spotted.has(`${crossing}:${e.what}`)) return;
      spotted.add(`${crossing}:${e.what}`);
      const first = logbook.note('spot', e.what);
      hud.count('spot', logbook.spotted);
      hud.toast(first ? `New sticker: ${e.what}!` : `You spotted: ${e.what}!`);
    } else if (e.kind === 'catch') {
      bump('fish');
      if (logbook.note('catch', e.fish, e.size)) hud.toast(`New sticker: ${e.fish}!`);
      engine.play('gem');
    } else if (e.kind === 'toast') hud.toast(e.text);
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
  /** What the boat sails round: every island still on the sea, its port, lighthouse, and the sights. */
  const fixSolids = (): void => {
    boatSolids.length = 0;
    boatSolids.push(
      ...circles.filter((_, i) => !sunk.has(i)).map((c) => ({ x: c.x, z: c.z, radius: c.radius + Sail.shore })),
      ...isles().flatMap((f) => headlandSolids(f, Sail.shore)),
      ...ports.filter((h) => !sunk.has(h.island)).flatMap((h) => h.solids),
      ...lighthouseSets.flatMap((l) => l.solids.filter((_, k) => !sunk.has(l.lights[k]!.island))).map((c) => ({ ...c, radius: c.radius + 1.6 })),
      ...sightSets.flatMap((s) => s.solids).map((c) => ({ ...c, radius: c.radius + 1.6 })),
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
    hud.toast(`Coming in to ${nameOf(h.island)}…`);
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
  // Afloat the camera aims above and behind the boat: further back and higher than on foot, so the sail and sea show.
  const eyeAt = new Vector3();
  // Full sail eases the eye back (0..1), so the boat pulls away from the camera.
  let rush = 0;
  const sailEye = (): Vector3 => {
    const back = EYE_BACK + rush * 2.5;
    return eyeAt.set(state.x - Math.sin(state.yaw) * back, boat.group.position.y + EYE_UP, state.z - Math.cos(state.yaw) * back);
  };
  // Afloat the kid stays in the scene and takes the seat's world pose each frame (pets, pick-ups and sound read world positions).
  let riding = false;
  const seatTurn = new Quaternion();
  const ride = (): void => {
    const root = player.avatar.root;
    root.quaternion.copy(boat.seat.getWorldQuaternion(seatTurn));
    root.position.set(0, -SEAT, 0).applyQuaternion(seatTurn).add(seatWorld());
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
  const lightUp = (l: Light): void => {
    save.add('lit', l.sectionId!);
    for (const set of lighthouseSets) set.light(l);
    logbook.note('light', `${nameOf(l.island)}'s lighthouse`);
    engine.play('complete');
    fireworks(l.x, l.z);
    hud.toast(`${nameOf(l.island)}'s lighthouse is shining! Everyone at sea can see it.`);
    events.emit({ kind: 'light', island: l.island, payload: { sectionId: l.sectionId! } });
  };

  // Go there (and the dev start): the autopilot sails the route to a port, docks and goes ashore, then walks to `goPlot`.
  let voyage: Voyage | null = null;
  /** What a voyage to open water heads for (its toasts). */
  let voyageName = '';
  /** The Skip of a voyage to an arch. */
  const gateSkips = new WeakMap<Voyage, GateSkip>();
  let goPlot: Plot | null = null;
  if (deps.start) {
    const target = Math.min(circles.length - 1, Math.max(layout.hubs.length, deps.start.to));
    if (deps.start.autopilot) voyage = planVoyage(home.mouth, ports[target]!, circles);
    Object.assign(state, boatAt(home.mouth.x, home.mouth.z, home.mouth.yaw));
    moored = null;
    moor(null);
    mode = 'sail';
    gated.frozen = true;
    sit();
    camera.yaw = wrap(state.yaw + Math.PI);
    camera.follow(sailEye(), 0, true);
  }
  booted = true;

  const resize = (): void => {
    stage.resize(pixelRatio(tier, window.devicePixelRatio, 1));
    boat.reach = stage.camera.aspect < 1 ? 0.55 : 1;
  };
  window.addEventListener('resize', resize);
  resize();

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
      const boards = ports.filter((h) => boardOf(h.island)).map((h) => ({ x: h.x, y: PORT.stageY + ARCH.board.y, z: h.z, w: ARCH.board.w, h: ARCH.board.h }));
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
      if (mode === 'walk') {
        hud.toast(boatHint);
        return false;
      }
      if (h) return sailIn(h.island);
      helm = { x: p.x, z: p.z };
      return true;
    },
  });
  stage.add(pointing.marker);
  const boatHint = deps.strings?.['point_boat_hint'] ?? 'Pick your boat to set sail!';
  const boatName = deps.strings?.['point_boat'] ?? 'Your boat';
  const walkTo = (p: { x: number; z: number }): boolean => {
    const from = player.body.position;
    const route = spotRoute(walkGridOf(view), ports[sea.current]!, from, p);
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
    const shut = sectionOf(i);
    if (shut && !shut.available) {
      hud.toast(`${nameOf(i)}: ${shut.lock || shut.availableInfo}`);
      return false;
    }
    departing = null;
    intent = null;
    helm = null;
    return sailToIsland(i, null);
  };
  /** Everything still open to do, for a course that names no next. */
  let todo = world.guide ? null : unfinished(world);
  /** The island of the student's own mark in this sea, or null. */
  const markedIsland = (): number | null => ownTrip(aim?.mark()?.dest ?? null, world.courseId, islandOfSection, () => null, () => null)?.island ?? null;
  const hasWork = (i: number): boolean => todo !== null && !!sectionOf(i)?.activities.some((a) => todo!.has(a.id));
  /** The nearest other open island with something left to do, for a course that names no next. */
  const workIsland = (h: Harbour): number | null => {
    let best: Harbour | null = null;
    const far = (q: Harbour): number => Math.hypot(q.mouth.x - h.mouth.x, q.mouth.z - h.mouth.z);
    for (const q of ports) if (q !== h && !sunk.has(q.island) && sectionOf(q.island)?.available && hasWork(q.island) && (!best || far(q) < far(best))) best = q;
    return best?.island ?? null;
  };
  /** The boat's step ashore: to the own mark's island, to the guide's next, to the nearest one with something to do, else simply out to sea. */
  const boatStep = (h: Harbour): Step => {
    const own = markedIsland();
    const ahead = own !== null && own !== h.island ? own : next !== null && next !== h.island ? next : null;
    const to = ahead ?? workIsland(h);
    if (to === null) return { rank: deps.home ? RANK.last : RANK.idle, verb: words.do_setsail, name: '', picture: 'sail' };
    return { rank: ahead === null ? RANK.idle : to === own ? RANK.mark : RANK.guide, verb: words.do_sail, name: nameOf(to), picture: 'sail', run: () => void sailIn(to) };
  };
  /** An island's step from the boat; the one just left comes after the others. */
  const islandStep = (i: number): Step | null => {
    const rank = i === markedIsland() ? RANK.mark : i === next ? RANK.guide : !hasWork(i) ? null : i === port.island ? RANK.idle : RANK.todo;
    return rank === null ? null : { rank, verb: words.do_sail, name: nameOf(i), picture: 'sail' };
  };
  pointing.add(() => {
    const out: PointTarget[] = [];
    if (mode === 'walk') {
      const h = ports[sea.current]!;
      const k = teleporter.at(sea.current);
      if (moored === h) {
        out.push({ key: 'boat', name: boatName, x: state.x, y: WATER_Y + 1.6, z: state.z, r: 2.6, tagY: WATER_Y + 4.6, range: TAG.boat, step: boatStep(h), run: () => goUse(h.step, 1.2, () => board(h)) });
        const l = lights[h.island]!;
        if (lightReady(l)) out.push({ key: 'light', name: words.do_light, x: l.x, y: 4, z: l.z, r: 3, tagY: 10, range: TAG.boat, run: () => goUse(h.step, 1.2, () => lightReady(l) && lightUp(l)) });
      }
      if (k) {
        const p = k.avatar.root.position;
        out.push({ key: 'keeper', name: keeperStrings.teleport_title, x: p.x, y: p.y + 1.4, z: p.z, r: 1.3, tagY: p.y + 4.6, range: TAG.keeper, run: () => goUse(keeperPoint(h).land, KEEPER_REACH.talk - 1.2, openKeeper) });
      }
    } else if (mode === 'sail') {
      for (const h of ports) {
        if (sunk.has(h.island) || (deps.home && h.island === 0 && ports.length === 1 && Math.hypot(h.mouth.x - state.x, h.mouth.z - state.z) < 60)) continue;
        const shut = sectionOf(h.island);
        const closed = !!shut && !shut.available;
        const step = closed ? null : islandStep(h.island);
        out.push({ key: `island:${h.island}`, name: nameOf(h.island), x: h.x, y: 3, z: h.z, r: 6, tagY: 9, range: closed ? 0 : TAG.island, named: true, ...(step ? { step } : {}), run: () => sailIn(h.island) });
      }
    }
    return out;
  });

  // The sea as the course world's view: activities, book, rewards and sound wire onto it like onto the bridge world.
  const frameSteps = new Set<(dt: number) => void>();
  const gate = new FrameGate((dt) => frame(dt));
  const fence = new AccessFence(layout);
  fence.setClosed(closedSections(world));
  const rebuilt = new Set<(before: WorldLayout, after: WorldLayout) => void>();
  const start = { x: startAt.x, z: startAt.z, face: startFace };
  let viewDressing = { ...dressing, start };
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
    fence,
    kit,
    quality: { tier },
    get dressing() {
      return viewDressing;
    },
    collider,
    streaming: streamer,
    far: 'fog',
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
    stopOverview: () => undefined,
    follow: () => undefined,
    sparkle: (x: number, y: number, z: number) => {
      sparkles.kick(x, y, z, 18, 1);
      gate.invalidate();
    },
    apply: (w: WorldData) => {
      const before = world;
      world = w;
      (ctx as { world: WorldData }).world = w;
      fence.setClosed(closedSections(w));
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
        const done = sec?.activities.filter((a) => a.completion.tracking !== CompletionTracking.None && isDone(a.completion)).length ?? 0;
        Object.assign(s, { section: sec, bloom: bloomLevel(done, tracked(sec)) });
      }
      nextAct = nextActivity(w);
      next = nextAct ? Math.max(0, islandOfSection(nextAct.sectionId)) : null;
      nextPlot = plotOf(nextAct?.id);
      todo = w.guide ? null : unfinished(w);
      nextMarker.sync(w.guide);
      (ctx as { next: number | null }).next = next;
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
   * lighthouse, harbour and reefs, streamed in like any island the boat nears. An island whose section left stays while the kid
   * is on it or sees it, then sinks. The kid, boat, camera and sound carry on.
   */
  const relayout = (next: WorldData): void => {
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
    const nextSites = portSites(l);
    const nextPorts = harbours(l, nextSites);
    for (const i of fresh) {
      ghosts.delete(i);
      sunk.delete(i);
      circles[i] = l.zones[i - hubs]!;
      sites[i] = nextSites[i]!;
      const [was, now] = [ports[i], nextPorts[i]!];
      if (was && was.x === now.x && was.z === now.z && was.yaw === now.yaw && was.radius === now.radius) continue;
      if (was) Object.assign(was, now);
      else ports[i] = now;
      delete arts[i];
    }
    layout = l;
    const d = dress(next, l, { zones: new Set(fresh.map((i) => i - hubs)), draws: dressing.draws });
    const near = (x: number, z: number): boolean => fresh.some((i) => Math.hypot(x - circles[i]!.x, z - circles[i]!.z) <= circles[i]!.radius + PORT_ROOM);
    const was = dressing;
    const kept = was.districts;
    dressing = { ...mergeDressing(dressing, d, near), districts: d.districts.map((x, i) => (fresh.includes(i) ? x : (kept[i] ?? x))), draws: d.draws, occupancy: { hits: (x, z, r) => (near(x, z) ? d : was).occupancy.hits(x, z, r) } };
    viewDressing = { ...dressing, start };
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
      const lamps = buildGlow({ ...dressing, districts: [dressing.districts[i]!] }, kit.glow);
      swapChild(glow, i, lamps.children[0]!);
    }
    for (const i of seen) units[i]!.finish();
    if (water) setWaterIslands(water, shores());
    props.sync(next, l);
    propIsland = propIslands(l);
    fence.setLayout(l);
    goPlot = goPlot && plotOf(goPlot.activityId);
    // The new islands' port life: keepers, lighthouses, name boards and buoys, reefs; their sea-chart entries come with them.
    if (added.length) {
      const newPorts = added.map((i) => ports[i]!);
      for (const i of added) {
        const c = circles[i]!;
        const s = sectionOf(i);
        seaIslands.push({ index: i, x: c.x, z: c.z, radius: c.radius, section: s, bloom: 0, awake: s ? save.has('awake', s.id) : true });
        lights.push({ island: i, x: ports[i]!.light.x, z: ports[i]!.light.z, sectionId: s?.id ?? null });
        weatherWorld.ports.push(ports[i]!.mouth);
      }
      const more = new Lighthouses(env, lights.slice(-added.length), isLit, lightReady);
      lighthouseSets.push(more);
      systems.push(more, new HarbourLife(env, newPorts, circles.map((_, i) => boardOf(i)), (t) => kit.textured(t), landShows), new SeaGarden(env, seaIslands.slice(-added.length), reefClear));
      const newLanes = added.map((i) => laneTo(Math.max(0, l.hubs.indexOf(l.zones[i - hubs]!.anchor)), i));
      const finds = new Pickups(env, newLanes, world.courseId, isTaken, lanes.length);
      const sights = new Sights(env, newLanes, models, lanes.length);
      lanes.push(...newLanes);
      pickupSets.push(finds);
      sightSets.push(sights);
      systems.push(finds, sights);
      void teleporter.more(avatars, newPorts, kit.plastic, (k) => {
        k.avatar.root.traverse((o) => (o.castShadow = settings.shadows && tier !== 'low'));
        stage.add(k.avatar.root);
      });
    }
    for (const i of fresh) Object.assign(seaIslands[i]!, { x: circles[i]!.x, z: circles[i]!.z, radius: circles[i]!.radius });
    fixSolids();
    const at = mode === 'walk' ? player.body.position : state;
    streamer.finishWanted(at.x, at.z);
    solids();
    if (fresh.length) for (const listener of rebuilt) listener(before, l);
    gate.invalidate();
  };
  /** Sinks ghost island `i` for good once the kid is off it and it is out of sight: its land, district, lighthouse and shore go. */
  const sink = (i: number): void => {
    ghosts.delete(i);
    sunk.add(i);
    builds[i]!.unload();
    builds[i]!.group.visible = false;
    for (const set of lighthouseSets) set.drop(i);
    Object.assign(seaIslands[i]!, { awake: true });
    if (water) setWaterIslands(water, shores());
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
  let frames = 0;
  let first = true;
  const lod = PROP_LOD[tier];
  const frame = (dt: number): void => {
    budget.begin();
    ctx.time += dt;
    kit.time.value = ctx.time;
    if (water) water.uniforms['uTime']!.value = ctx.time;
    const afloat = mode !== 'walk';
    ctx.afloat = afloat;
    const raw = gated.frozen && mode === 'sail' ? input.read() : null;
    const was = { x: state.x, z: state.z };
    if (mode === 'walk') {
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
      if (glideT >= glide.duration) {
        glide = null;
        if (mode === 'cast') {
          mode = 'sail';
          state.speed = 4;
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
      }
    }
    fullSail.offer(mode);
    if (mode === 'sail' && voyage && takesHelm(raw)) {
      // The kid steers: the autopilot lets go where the boat is; the button and chart fall back to the own mark or the Next.
      const trip = voyage.to ? nameOf(voyage.to.island) : voyageName;
      hud.untoast(offTo(trip));
      voyage = null;
      goPlot = null;
      hud.toast('Autopilot off: the helm is yours!');
    }
    if (mode !== 'sail' || voyage) helm = null;
    if (mode === 'sail') {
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
        const step = paceSteps(dt, voyage?.warp ?? 1, fullSail.pace);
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
        if (state.speed > 6 && Math.random() < dt * (fullSail.on ? 24 : 6)) {
          const side = Math.random() < 0.5 ? -1.4 : 1.4;
          splashes.kick(state.x + Math.sin(state.yaw) * 2.4 + Math.cos(state.yaw) * side, WATER_Y, state.z + Math.cos(state.yaw) * 2.4 - Math.sin(state.yaw) * side, fullSail.on ? 2 : 1, fullSail.on ? 0.7 : 0.3);
        }
        rush += ((fullSail.on ? 1 : 0) - rush) * (1 - Math.exp(-2 * dt));
      }
    }
    boat.update(state, ctx.time, dt, phenomena.swell, fullSail.pace);
    if (riding) ride();
    if (mode === 'sail' || mode === 'cast' || mode === 'dock') {
      player.avatar.update(dt);
      camera.follow(sailEye(), dt, false, { x: Math.sin(state.yaw) * state.speed, z: Math.cos(state.yaw) * state.speed });
    }
    const focus = mode === 'walk' ? player.body.position : state;
    pacer.step(dt, Math.hypot(state.x - was.x, state.z - was.z), afloat);
    const portNear = ports.reduce((best, h) => Math.min(best, Math.hypot(h.mouth.x - state.x, h.mouth.z - state.z)), Infinity);
    ctx.quiet = portNear < QUIET;

    // Streaming and the haze.
    sea.ahead(state.x, state.z, state.yaw, afloat ? streamLead(policy.keep, policy.view, fullSail.pace) : 0);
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
    if (sea.landmark !== null) builds[sea.landmark]!.group.visible = true;
    for (let i = 0; i < builds.length; i++) {
      const c = circles[i]!;
      const fog = i === sea.landmark ? 0 : haze.fogAt(c.x, c.z, c.radius);
      const s = sea.shows(i, builds[i]!.isBuilt, fog, first);
      builds[i]!.group.visible = s.on && builds[i]!.group.visible;
      landParts[i]!.visible = s.on;
      if (glow.children[i]) glow.children[i]!.visible = s.on;
      if (s.reveal) {
        hallway.show(i, performance.now(), s.reveal.fog);
        if (isPop(s.reveal)) pops++;
      }
    }
    if (homeSigns) homeSigns.mesh.visible = builds[0]!.isBuilt && builds[0]!.group.visible;
    for (const i of ghosts) if (!landParts[i]!.visible && !(mode === 'walk' && sea.current === i)) sink(i);
    props.cull(eye.x, eye.z, lod.near, lod.far, 0);
    for (const p of props.all) {
      const i = propIsland.get(p.activityId);
      if (i !== undefined && !landParts[i]!.visible) p.root.visible = false;
    }
    first = false;

    // Waking islands: the colour wave runs out from the port.
    const sleepers: Sleeper[] = [];
    for (const s of seaIslands) {
      if (s.awake) continue;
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
          hud.toast(`${nameOf(s.index)} woke up! Look at all the colours.`);
          logbook.note('wake', nameOf(s.index));
          continue;
        }
      }
      const h = ports[s.index]!;
      sleepers.push({ x: s.x, z: s.z, radius: s.radius + 1.5, fromX: h.x, fromZ: h.z, front: w ? w.front : -10 });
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
    stepHop(dt);
    if (greeting && mode === 'sail') {
      hud.untoast(greeting);
      greeting = null;
    }
    teleporter.update(dt, focus.x, focus.z, (i) => landParts[i]!.visible);
    const gateSkip = voyage ? gateSkips.get(voyage) : undefined;
    offer(voyage && !gateSkip ? skipOffer(voyage) : voyage && gateSkip?.ready() ? skipping(voyageName, () => gateSkip.run()) : actionNow());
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
            name: nameOf(s.index),
            awake: s.awake,
            lit: lights[s.index]!.sectionId !== null && save.has('lit', lights[s.index]!.sectionId!),
            ...(s.section ? (({ found, total }) => ({ found, total }))(chartPieces(s.section)) : { found: 0, total: 0 }),
            port: ports[s.index]!,
            light: ports[s.index]!.light,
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
    stage.focusShadow(focus.x, focus.z, 30);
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
    const spot = rescue.step(rescueAt, { x: b.x, y: b.y, z: b.z, onGround: player.body.onGround, buried: buried(collider, b.x, b.y + CHEST, b.z), inBounds: onLand(circles, ports, b.x, b.z) });
    rescueAt = 0;
    if (!spot) return;
    const to = spot === 'lost' ? portPoint(ports[sea.current]!, -LANDING_IN, 0) : spot;
    guided.cancel();
    player.teleport(to.x, to.z, camera.yaw - Math.PI);
  };
  const activityName = (id: number | undefined): string | null => world.sections.flatMap((x) => x.activities).find((a) => a.id === id)?.name ?? null;
  /** Where the trail to the student's own mark leads: the activity once on its island, else the boat; afloat the port, or the mark's stand-in beyond this sea. */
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
      if (!h) return null;
      const metres = boardDistance(h, p.x, p.z);
      const l = lights[h.island]!;
      if (lightReady(l)) return { metres, verb: '', name: words.do_light, run: () => lightUp(l) };
      if (fresh) return null;
      // The next step sails somewhere already: its own button stays.
      const step = pointing.step?.step;
      if (step?.picture === 'sail' && step.name) return null;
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
      // The port just left is offered again once out of its reach, or when the boat all but stops by it with nowhere else to go.
      (h) => slow < DOCK_REACH.slow && (h !== leaving || (slow < DOCK_REACH.stop && !pointing.step)) && dockDistance(h, state.x, state.z) <= 0,
      (h) => slow < DOCK_REACH.slow + DOCK_REACH.keepSlow && dockDistance(h, state.x, state.z) <= DOCK_REACH.keepM,
    );
    const h = docking;
    // A closed section's island keeps its port shut, like the course world's gate on its bridge.
    const shut = h ? sectionOf(h.island) : null;
    const markHere = h && deps.markIsland ? { hold: () => deps.markIsland!(h.island) } : {};
    if (h && shut && !shut.available) return { metres: 0, verb: words.do_dock, name: nameOf(h.island), locked: shut.lock || shut.availableInfo, run: () => undefined, ...markHere };
    if (h) return { metres: 0, verb: words.do_dock, name: nameOf(h.island), run: () => dock(h), ...markHere };
    const t = treasureRings.here(ctx);
    if (t) return { metres: 0, verb: '', name: words.do_haul, run: () => treasureRings.haul(t) };
    if (!fishing.open && state.speed < REACH.fishSlow && schools.near(state.x, state.z, REACH.fish)) return { metres: 0, verb: '', name: words.do_fish, run: () => fishing.start() };
    return null;
  };
  /** Where the trail leads to the student's own mark this frame (null: no mark, or nowhere to point). */
  let ownGoal: { x: number; z: number } | null = null;
  let ownSpot: ReturnType<typeof ownFlagSpot> = null;
  let ownY = { key: '', y: 0 };
  const trailEvery = 0.4;
  let trailSince = trailEvery;
  const groundOr = (x: number, z: number, or: number): number => groundAt(collider, x, z) ?? or;
  /** The way the trail follows: on foot along the walk grid (to the activity, else to the boat), afloat straight over the water. */
  const trailRoute = (): TrailPoint[] | null => {
    if (!ownGoal) return null;
    if (mode === 'sail') return [{ x: state.x, y: WATER_Y + 0.3, z: state.z }, { x: ownGoal.x, y: WATER_Y + 0.3, z: ownGoal.z }];
    if (mode !== 'walk') return null;
    const p = player.body.position;
    const plot = ownSpot?.pad && aimed?.kind === 'activity' ? plotOf(aimed.activity) : null;
    let legs: readonly { x: number; z: number }[] | null = null;
    if (plot) legs = plotRoute(walkGridOf(view), p, plot, quayLead(ports[sea.current]!, p));
    else if (moored && (!ownSpot || ownSpot.island !== sea.current)) legs = departureRoute(walkGridOf(view), moored, p);
    else return null;
    const way = legs ?? [ownGoal];
    return [{ x: p.x, y: p.y, z: p.z }, ...way.map((w) => ({ x: w.x, y: groundOr(w.x, w.z, p.y), z: w.z }))];
  };
  let aimed: Destination | null = null;
  /** The own flag stands where the mark is in this sea; the trail is laid again a few times a second. */
  const stepOwn = (dt: number): void => {
    aimed = aim?.mark()?.dest ?? null;
    ownSpot = ownFlagSpot(aimed, world.courseId, { walking: mode === 'walk', current: sea.current }, islandOfSection, plotOf, ports);
    if (ownSpot) {
      const key = `${ownSpot.x.toFixed(2)},${ownSpot.z.toFixed(2)}`;
      if (ownY.key !== key) ownY = { key, y: groundOr(ownSpot.x, ownSpot.z, WATER_Y + 1) };
      ownFlag.place({ x: ownSpot.x, y: ownY.y, z: ownSpot.z });
    } else {
      // A mark beyond this sea: the flag stands in the water beside the arch that leads there.
      const beside = aimed ? aim?.mark()?.at?.flag : undefined;
      ownFlag.place(beside ? { x: beside.x, y: WATER_Y - 0.2, z: beside.z } : null, ARCH_FLAG_SCALE, true);
    }
    ownFlag.update(dt, stage.camera.position.x, stage.camera.position.z);
    trailSince += dt;
    if (!aimed || !ownGoal) {
      trail.set(null);
      trailSince = trailEvery;
    } else if (trailSince >= trailEvery) {
      trailSince = 0;
      trail.set(trailRoute());
    }
    trail.update(dt, stage.camera.position);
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
        hud.toast(keeperStrings.teleport_arrived);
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
  /** Book: a plot on another island (or any plot while afloat) is a voyage there, walking to this island's port first; same island walks as before. Going to the next activity marks it. */
  const travel = (plot: Plot): boolean | undefined => {
    departing = null;
    if (plot.activityId === nextAct?.id) markNext(plot.activityId);
    const island = layout.hubs.length + layout.zones.findIndex((z) => z.sectionId === plot.sectionId);
    if (island < layout.hubs.length) return false;
    if (mode === 'walk' && island === sea.current) {
      // From a quay wing (the keeper's counter) the walk crosses to the slip axis first, clear of the stand.
      const p = player.body.position;
      const lead = quayLead(ports[island]!, p);
      const route = lead.length ? plotRoute(walkGridOf(view), p, plot, lead) : null;
      if (!route) return undefined;
      guided.start(route);
      return true;
    }
    return sailToIsland(island, plot);
  };
  /** A voyage to island `island`'s port, walking to this island's port first; `plot`: the activity to walk to on landing. */
  const sailToIsland = (island: number, plot: Plot | null): boolean => {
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
      // The kid runs to this island's port and hops into the boat there (straight in when no walk gets there).
      const h = ports[sea.current]!;
      if (moored !== h) {
        moored = h;
        moor(h);
        Object.assign(state, boatAt(h.berth.x, h.berth.z, h.berth.yaw));
      }
      const route = departureRoute(walkGridOf(view), h, player.body.position);
      if (route) {
        departing = { h, to: island, plan: (from) => planVoyage(from, ports[island]!, circles) };
        guided.start(route);
        hud.toast(offTo(nameOf(island)));
        return true;
      }
      player.teleport(h.step.x, h.step.z, wrap(h.yaw + Math.PI));
      board(h);
    }
    voyage = planVoyage(mode === 'sail' ? { x: state.x, z: state.z, yaw: state.yaw } : port.mouth, ports[island]!, circles);
    hud.toast(offTo(nameOf(island)));
    return true;
  };
  /** Go there to open water `stop` m short of (x, z): on foot the walk to this island's port and the boarding first, as `travel` does. */
  const sailTo = (x: number, z: number, stop: number, name: string, skip?: GateSkip): boolean => {
    if (mode !== 'walk' && mode !== 'sail') return false;
    departing = null;
    fishing.close();
    guided.cancel();
    hop?.cancel();
    goPlot = null;
    voyageName = name;
    const plan = (from: Pose): Voyage => {
      const v = planVoyageTo(from, { x, z }, stop, circles);
      if (skip) gateSkips.set(v, skip);
      return v;
    };
    if (mode === 'sail') {
      voyage = plan({ x: state.x, z: state.z, yaw: state.yaw });
      hud.toast(offTo(name));
      return true;
    }
    const h = ports[sea.current]!;
    if (moored !== h) {
      moored = h;
      moor(h);
      Object.assign(state, boatAt(h.berth.x, h.berth.z, h.berth.yaw));
    }
    const route = departureRoute(walkGridOf(view), h, player.body.position);
    if (route) {
      departing = { h, to: null, plan };
      guided.start(route);
    } else {
      player.teleport(h.step.x, h.step.z, wrap(h.yaw + Math.PI));
      board(h);
      voyage = plan(h.mouth);
    }
    hud.toast(offTo(name));
    return true;
  };
  /** During a voyage E (or the tap) skips it: the kid lands by the activity at once. */
  const skipOffer = (v: Voyage): Action => skipping(v.to ? nameOf(v.to.island) : voyageName, () => {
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
  });
  const skipping = (to: string, run: () => void): Action => ({ metres: 0, verb: words.do_sailing.replace('{name}', to), name: words.do_skip, run });
  /** Lands the kid on `island` at once, by `plot` or else on the landing stage, the boat moored at its port. */
  const arrive = (island: number, plot: Plot | null): void => {
    if (riding) stand();
    glide = null;
    voyage = null;
    goPlot = null;
    mode = 'walk';
    gated.frozen = false;
    fishing.close();
    guided.cancel();
    const h = ports[island]!;
    moored = h;
    port = h;
    moor(h);
    Object.assign(state, boatAt(h.berth.x, h.berth.z, h.berth.yaw));
    leaving = null;
    docks.clear();
    const { x, z } = plot ? { x: plot.x + Math.sin(plot.facing) * STAND_OFF, z: plot.z + Math.cos(plot.facing) * STAND_OFF } : h.step;
    streamer.finishWanted(x, z);
    solids();
    spawn.set(x, plot ? 2 : PORT.stageY + 0.3, z);
    player.teleport(x, z, wrap((plot ? plot.facing : h.yaw) + Math.PI));
    fresh = true;
    ashore = null;
    rescue.reset();
    sea.current = island;
    first = true;
    wakeIsland(island);
    root.dataset['arrived'] = '1';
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
        else hud.toast(keeperStrings.teleport_marked.replace('{activity}', pick.row.activity?.name ?? ''));
      });
  };
  /** A hop beyond this sea: the keeper twirls while the place loads, and the shell crosses there under the white-out. */
  let awayLoad: AwayLoad | null = null;
  const startAway = (row: AwayRow): boolean => {
    const p = player.body.position;
    const k = teleporter.near(p.x, p.z)?.keeper ?? teleporter.at(sea.current) ?? null;
    if (!deps.away || mode !== 'walk' || (hop && !hop.over) || row.locked !== null) return false;
    guided.cancel();
    awayLoad = deps.away.start(row);
    hop = new Hop(-1, { x: p.x, z: p.z });
    teleporter.casting = k;
    engine.play('prompt');
    hud.toast(keeperStrings.teleport_casting.replace('{island}', row.name));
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
    hop = new Hop(to, { x: p.x, z: p.z });
    teleporter.casting = k;
    engine.play('prompt');
    hud.toast(keeperStrings.teleport_casting.replace('{island}', nameOf(to)));
    return true;
  };
  /** One frame of the hop: cancel on walking away, white out once built, land the kid by the far keeper, clear. */
  const stepHop = (dt: number): void => {
    if (!hop) return;
    const p = player.body.position;
    if (hop.phase === 'cast' && (mode !== 'walk' || awayLoad?.failed)) hop.cancel();
    const was = hop.phase;
    if (hop.phase === 'cast' && Math.random() < dt * 20) sparkles.kick(p.x + (Math.random() - 0.5) * 2, p.y + 1 + Math.random() * 2, p.z + (Math.random() - 0.5) * 2, 3, 0.5);
    const built = awayLoad ? awayLoad.ready : builds[hop.to]!.isBuilt;
    if (hop.step(dt, built, p.x, p.z) === 'land') {
      if (awayLoad) {
        // The white stays full: the shell's own white takes over and the place is swapped under it.
        awayLoad.go();
        awayLoad = null;
        hop = null;
        teleporter.casting = null;
        return;
      }
      landHop(hop.to);
    }
    if (was === 'cast' && hop.phase === 'white') engine.play('warp');
    whiteOut.set(hop.white);
    if (hop.phase === 'cancelled') {
      hud.toast(keeperStrings.teleport_cancelled);
      awayLoad?.abort();
      awayLoad = null;
    }
    if (hop.over) {
      teleporter.casting = null;
      hop = null;
    }
  };
  /** Lands the kid beside island `to`'s keeper, facing inland, the boat moored at its port. */
  const landHop = (to: number): void => {
    const h = ports[to]!;
    const spot = keeperPoint(h).land;
    if (riding) stand();
    fishing.close();
    guided.cancel();
    moored = h;
    port = h;
    moor(h);
    Object.assign(state, boatAt(h.berth.x, h.berth.z, h.berth.yaw));
    leaving = null;
    docks.clear();
    sea.current = to;
    streamer.finishWanted(spot.x, spot.z);
    solids();
    spawn.set(spot.x, PORT.stageY + 0.3, spot.z);
    player.teleport(spot.x, spot.z, spot.yaw);
    fresh = true;
    ashore = null;
    rescue.reset();
    first = true;
    teleporter.casting = teleporter.at(to) ?? null;
    logbook.arrive(nameOf(to));
    wakeIsland(to);
    root.dataset['arrived'] = '1';
  };
  gate.start();
  requestAnimationFrame(() => requestAnimationFrame(() => (root.dataset['ready'] = '1')));
  // The greeting is a walking hint: it goes once the kid is afloat.
  let greeting: string | null = deps.start ? offTo(nameOf(deps.start.to)) : (deps.greeting ?? null);
  if (greeting) hud.toast(greeting);
  if (deps.start) greeting = null;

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
    get current() {
      return sea.current;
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
      spans: dressing.spans.length,
      bridges: dressing.bridges.length,
      bridgeParts: dressing.districts.flatMap((d) => d.placements).filter((p) => p.id.includes('bridge') || p.id === 'pirate/structure-platform-dock').length,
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
      camera.follow(sailEye(), 0, true);
      first = true;
    },
    setAim: (a) => {
      aim = a;
      gate.invalidate();
    },
    sailTo: (x, z, stop, name, skip) => sailTo(x, z, stop, name, skip),
    sailToIsland: (island) => !!ports[island] && (mode !== 'walk' || island !== sea.current) && (departing = null, sailToIsland(island, null)),
    celebrate: (x, z) => {
      fireworks(x, z);
      gate.invalidate();
    },
    arrived: () => {
      const p = mode === 'walk' ? player.body.position : { x: state.x, y: WATER_Y + 1, z: state.z };
      sparkles.kick(p.x, p.y + 1.2, p.z, 30, 1.2);
      hud.toast(keeperStrings.teleport_arrived, true);
      gate.invalidate();
    },
    hoist: () => ownFlag.hoist(),
    tint: (index) => weather.hold(index),
    get own() {
      return { flag: ownFlag.group.visible ? { x: ownFlag.group.position.x, z: ownFlag.group.position.z, pad: ownSpot?.pad ?? false, up: ownFlag.up } : null, trail: trail.shown };
    },
    openYard: (o) => yard.toggle(o),
    bag,
    settings: gear,
    openMap: (o) => openMap(o),
    openJournal: (o) => openJournal(o),
    pointing,
    setRewards: (on) => hud.setRewards(on),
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

/** localStorage, or null where it is blocked. */
function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
