import { Box3, BoxGeometry, CylinderGeometry, Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import { buildLandmark, type Landmark } from './landmarks/landmarks';
import { FOUNTAIN_LIP, FOUNTAIN_STEP, tieredFountain } from './landmarks/fountain';
import { frameArcs, planterBeds, planterBushes, planterRun, POST, runFootprint, SOIL, type FrameArc, type FrameRing } from './landmarks/plaza-frame';
import { dropUndersides, KERB, kerbArc } from './landmarks/kerb';
import { paint } from './landmarks/shapes';
import { hangLantern, kerbLine, kerbRing, lightPost, plantGrove, POST_R, swingBed } from './fittings';
import type { DragonSpot } from '../hub/dragon-rig';
import type { Harbour } from '../sea/ports';
import { crab, turtle } from './animals';
import { beast, beastFeet, type BeastKind } from './beasts';
import { bushes, GROVE_H, sheds, SPECIES, type Species } from './tree';
import type { PetalTree } from './petals';
import type { Meadow } from './planting';
import { arcBand, BRIDGE_LIGHT, bridgeParts, bridgeSolids, coast, islet, pondLife, seaRocks, streamParts } from './land';
import { BEAST_TURN, beastDiscs, beastScale, beastSpot, BRIDGE, headland, landPlan, landReach, ROW_WALK, rowPoint, seaArchFeet, streamOf, WALK_HALF, zoneFrame, type LandPlan, type Stream, type UV } from './land-plan';
import { findDen, HOME, denPoint, type Den } from './fauna/den';
import { home } from './fauna/homes';
import { join } from './loft';
import { CLIFF, cliffWall, TERRACE_CLIFF, type CliffSize, type CliffToe } from './cliff-wall';
import { outlinePrism, shelfArcs, shelfCentre, shelfOutline, shelfSamples, shelfSite, onShelf, type Shelf } from './shelf';
import { HUB_THEME, pickThemes, THEMES as DISTRICT_THEMES, type DistrictTheme, type ThemeId } from './landmarks/themes';
import { segmentDistance } from './island-layout';
import type { Circle, WorldLayout, Zone } from './layout';
import type { LookPalette } from './look';
import FOOTPRINTS from './model-footprints.json';
import { Occupancy, type GroundQuery } from './occupancy';
import { PurposeColor } from './palette';
import { PropColour } from './props/prop-shapes';
import { SegmentIndex } from './segment-index';
import { randomFrom, seededRandom } from './random';
import { quayBack, quayHalf } from './quay-edge';
import { lookoutParts, lookoutReach, lookouts, type Lookout, type Recipe } from './lookouts';
import { boxSamples, inBox, makeStair, STAIR, stairBoxes, stairFlight, stairPier, type Stair, type StairBox, type StairColours } from './stair';
import type { SmokeSource } from './smoke';
import { SWING_BED } from './swings';
import { ARCH, BEDS, GROVES, type Guard, HALL, homePoint, homeYaw, HOUSES, MARKET, PARK, QUARTERS, SHELF_NEAR, SHOPS, shopDoor, shopPoint, SIDE_WALKS, type HomeSpot } from './home-plan';
import { musicHouse, spyglassHouse } from './home-houses';
import { ARCH_BOXES, ARCH_DISCS, archParts } from './home-gateway';
import { boatHut, PAINTER_GUARD } from './trades/boat-hut';
import { spoolShop, TAILOR_GUARD } from './trades/spool-shop';
import type { ShopParts } from '../hub/hub-shops';
import type { WorksSpot } from './clockwork';
import { WORKS_GUARD } from './landmarks/timekeeper';

export const WATER_Y = -3;
/** Height of the bridge deck's walking surface. */
export const DECK_Y = 0.08;
/** The top of a section's avenue (m). */
const AVENUE_Y = DECK_Y + 0.005;
/** Half the walkable width between the bridge rails. */
export const DECK_HALF = 1.35;
const PLAZA = 7;
const SMALL_PLAZA = 6;
/** Top of the island cliff: just under the grass lip, which overhangs it. */
const RIM_TOP = -0.42;
/** The kid capsule's radius: room kept between a stair landing and the nearest solid. */
const KID_RADIUS = 0.5;
const KID_HEIGHT = 2.6;
/** Rocks rising more than this (metres) collide. */
const ANKLE = 0.3;
/** A cliff toe rock's top over its centre, per metre of its radius (cliff-wall.ts). */
const TOE_RISE = 0.65;
/** Room kept between a stair landing and an activity plot's edge. */
const PLOT_CLEAR = 1;
/** Width of the stairs up terraces and shelves. */
const STAIR_WIDE = 2.2;
const PIER_GROW = 2;
const CLIMB = 0.65;
/** How far a landing pier reaches past its flight each side. */
const PIER_SIDE = 0.2;
/** Turns (rad) from a raised level's wanted stair bearing tried in order until the flight and its landing fit. */
const STAIR_TURNS = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.3, -1.3, 1.7, -1.7, 2.2, -2.2, 2.7, -2.7, Math.PI];
/** Thickness of a raised lawn's grass lip over its cliff. */
const TERRACE_LIP = 0.16;
/** Spawn plaza frame: planter ring just outside the paving, openings (half width), runs and walk-through gaps along the rim (m). */
const FRAME: FrameRing = { r0: PLAZA + 0.1, r1: PLAZA + 1.25, h: 0.48 };
const FRAME_OPEN = 2.5;
const FRAME_RUN = 4.6;
const FRAME_GAP = 1.8;
/** A shelf's outer face over the island cliff: no toe rocks (they would hang over the water), shallow steps, block ridges under its grass lip. */
const SHELF_RIM: CliffSize = { ...TERRACE_CLIFF, toe: 0, step: [0.03, 0.08], upperOut: [-0.2, -0.16], tongues: false, level: 0.005 };
/** The island cliff's ledges sit 5 mm off the 1 cm grid the beach top (WATER_Y + 0.27) lies on. */
const ISLAND_CLIFF: CliffSize = { ...CLIFF, level: 0.005 };
/** Models standing higher than this (m) are on a raised level and must stand wholly on it. */
const LEVEL_MIN = 0.3;
/** Ground reach (m) a tree needs under it: its trunk, not its crown. */
const TRUNK = 0.4;
/** Props that touch by design: rock clusters, walls, lily pads, crops in their rows. */
export function attached(a: string, b: string): boolean {
  if ((/rock/.test(a) && /rock/.test(b)) || (/lily/.test(a) && /lily/.test(b)) || (/crop/.test(a) && /crop/.test(b))) return true;
  return a === b && /hedge|fence/.test(a);
}
/** Shelf spots nearest a stair head tried per destination kind. */
const LOOKOUT_TRIES = 80;
/** Half width (m) of the walk a shelf destination leaves from the stair head to the shelf's landmark. */
const LOOKOUT_WALK = 1.3;
/** Clearance kept between a shelf and bridge lines, path centre lines and plot rims. */
const SHELF_CLEAR = { bridge: 2.2, path: 1.7, plot: 0.8 } as const;

/** A kerb in plan: a straight run `len` long centred on (x, z) along `yaw`, or an arc of radius `r` about (x, z) from `a0` to `a1`. */
export type KerbPiece =
  | { readonly kind: 'run'; readonly x: number; readonly z: number; readonly yaw: number; readonly len: number }
  | { readonly kind: 'arc'; readonly x: number; readonly z: number; readonly r: number; readonly a0: number; readonly a1: number };

export interface Segment {
  readonly ax: number;
  readonly az: number;
  readonly bx: number;
  readonly bz: number;
}

/** A moving model for the life layer: a flag that waves, a boat or a buoy that bobs. */
export interface LifeSpot {
  readonly kind: 'flag' | 'boat' | 'buoy';
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly height: number;
}

/** One placed kit model: scaled to `height` (or `width`); solid ones collide, detail ones drop out at a distance. */
export interface Placement {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly height: number;
  readonly width?: number;
  readonly sway?: boolean;
  readonly tint?: number;
  readonly solid: boolean;
  readonly detail: boolean;
  /** Small dressing the low tier leaves out (never solid). */
  readonly minor?: boolean;
  /** Extra dressing only the xhigh tier shows (never solid). */
  readonly rich?: boolean;
  /** Repaints the model's green roof faces with this colour. */
  readonly roof?: number;
}

/** An animal of the life layer, wandering a small circle round (x, z). */
export interface Critter {
  readonly kind: 'duck' | 'cat' | 'dog' | 'butterfly';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
}

/** Where NPC kids hang out: playing on a playground piece or sitting at a bench, fountain or campfire. */
export interface Hangout {
  readonly kind: 'play' | 'sit';
  readonly x: number;
  readonly z: number;
  readonly face: number;
  /** Seat top (m) of the bench or stool pair two sitting kids share, side by side; absent = on the ground. */
  readonly seat?: number;
}

/** Painted terrain geometry (paths, terraces, rails, piers) in world space. */
export interface TerrainPart {
  readonly geometry: BufferGeometry;
  readonly solid: boolean;
  readonly detail: boolean;
  /** A face on a body that throws the same shadow: throws none of its own. */
  readonly shadeless?: boolean;
  /** A run of the cliff round a wide island, a mesh of its own: not drawn while it faces away from the eye. */
  readonly rim?: Rim;
  /** On a wide island: `near`, drawn only where the small parts are; `far`, what stands there instead farther off, and throws the shadow at any distance. */
  readonly lod?: 'near' | 'far' | undefined;
  /** On a wide island: the building it belongs to, one mesh wherever it stands. */
  readonly place?: string | undefined;
  /** The islet of the open sea this is, by its place. */
  readonly islet?: Circle;
}

/** The way a run of cliff faces over the ground, and how far its faces turn from that (rad). */
export interface Rim {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
}

/** Ground circle a solid thing takes up (its full reach round its axis). */
export interface Obstacle {
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

/** The dressing of one island: what one merged, LOD-switched mesh is built from. */
export interface District {
  readonly island: Circle;
  readonly placements: Placement[];
  readonly terrain: TerrainPart[];
  readonly glow: BufferGeometry[];
  /** Collision-only shapes: walls round low basins the capsule would otherwise step over (fountains), plain ones for a bridge of many stones and for trunks. */
  readonly blockers: BufferGeometry[];
  /** What the island's planting grows from: its lawn, and any ground above it. */
  meadows?: readonly Meadow[];
  /** An island so wide that a view holds only some of it: merged by place, so that the rest is not drawn, nor the fine detail of a far place. */
  readonly wide?: boolean;
  /** Its kerbs in plan, where the island keeps them here. */
  readonly kerbs?: KerbPiece[];
}

/** A floor round a line, `half` m to each side and past its ends. */
export type Deck = Segment & { readonly half: number };

/** Whether (x, z) is on one of `decks`, or within `past` metres of it. */
export function onDeck(decks: readonly Deck[] | undefined, x: number, z: number, past = 0): boolean {
  return !!decks?.some((d) => {
    const [dx, dz] = [d.bx - d.ax, d.bz - d.az];
    const t = Math.min(1, Math.max(0, ((x - d.ax) * dx + (z - d.az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - d.ax - dx * t, z - d.az - dz * t) <= d.half + past;
  });
}

/** Everything the designer decides for a course; pure data, the same for the same layout and seed. */
export interface Dressing {
  readonly districts: readonly District[];
  readonly life: readonly LifeSpot[];
  readonly paths: readonly Segment[];
  readonly obstacles: readonly Obstacle[];
  readonly critters: readonly Critter[];
  /** Where each section island's own animals live. */
  readonly dens?: readonly Den[];
  readonly hangouts: readonly Hangout[];
  /** Chimney and campfire smoke sources. */
  readonly smoke: readonly SmokeSource[];
  /** The course main island's buildings with moving parts. */
  readonly works?: readonly WorksSpot[];
  /** The Lobby's great dragon on her tower. */
  readonly dragon?: DragonSpot;
  /** The port whose town has people at work, in place of the strolling kids. */
  readonly people?: Harbour;
  /** The tree that lets go of petals, where there is one. */
  readonly petals?: PetalTree;
  /** Floors to walk on past the ground (a wharf, a stage): a middle line and half a width. */
  readonly decks?: readonly Deck[];
  /** Where a kid can fish on foot, and the yaw the line goes out. */
  readonly fishing?: readonly { readonly x: number; readonly z: number; readonly yaw: number }[];
  /** What a kid finds on foot off the walks. */
  readonly finds?: readonly LandFind[];
  /** Every tree of a grove: its trunk's foot and whether it is a fir. */
  readonly trees: readonly { readonly x: number; readonly y: number; readonly z: number; readonly pine: boolean; readonly h: number; readonly sheds: boolean }[];
  /** Every placed hero landmark: its district theme, ground spot and top height. */
  readonly landmarks: readonly { readonly theme: string; readonly x: number; readonly z: number; readonly y: number; readonly reach: number; readonly top: number }[];
  /** Every flight of steps, low walkable level to high. */
  readonly stairs: readonly Stair[];
  /** The destination at the head of every shelf stair (`kind` null: none fitted), its spot and the stair's foot. */
  readonly lookouts: readonly { readonly kind: Lookout['kind'] | null; readonly x: number; readonly z: number; readonly y: number; readonly stair: { readonly x: number; readonly z: number } }[];
  /** Every kerb laid along a walk (ground plan). */
  readonly kerbs: readonly KerbPiece[];
  /** The hub landmark the spawn camera frames, or null. */
  readonly focus: { readonly x: number; readonly z: number } | null;
  /** Where the player starts: in front of the plaza fountain, facing it and the landmark beyond (`face` = yaw). */
  readonly start: { readonly x: number; readonly z: number; readonly face: number };
  /** Ground every placed model claimed (read-only), for later placement such as collectibles. */
  readonly occupancy: GroundQuery;
  /** Calm lawn kept free on the spawn hub for the trophy hall (built only while rewards are on), or null. */
  readonly hall: HallSite | null;
  /** Spot on the spawn plaza for the class goal monument, facing the plaza centre, or null. */
  readonly monument: HallSite | null;
  /** One walkable point per island, by its port (islands are reached by boat). */
  readonly landings?: readonly { readonly x: number; readonly z: number }[];
  /** Each island's stream: its water as discs along the line, and the bridge over it, foot to foot. */
  readonly streams?: readonly { readonly water: readonly Obstacle[]; readonly bridge: Segment }[];
  /** The rocky islets scattered over the open sea. */
  readonly islets?: readonly Circle[];
  /** At sea: the course main island's name gateway and small shops (`home-plan.ts`), or none. */
  readonly home?: HomeFixtures;
  /** How many random numbers were drawn before each zone, so that `Redesign` lays a zone out as the whole design would. */
  readonly draws: readonly number[];
}

/** One of the sea's finds on land; `id` is what the sea memory keeps once it is taken, below zero so it never meets a lane's own. */
export interface LandFind {
  readonly id: number;
  readonly what: 'star' | 'chest' | 'bottle';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

/** Part of a world to design again: the zones to lay out (the other districts come back empty) and the first design's `draws`. */
export interface Redesign {
  readonly zones: ReadonlySet<number>;
  readonly draws: readonly number[];
}

/** A fixture's ground spot and the yaw its front faces. */
export interface HomeFixture {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

/** The course main island's name gateway, small Boatyard and small Tailor Shop, the shops with the spot in front of their doors. */
export interface HomeFixtures {
  readonly arch: HomeFixture;
  readonly yard: HomeFixture & { readonly door: { readonly x: number; readonly z: number } };
  readonly tailor: HomeFixture & { readonly door: { readonly x: number; readonly z: number } };
}

/** A round site and the yaw its open side faces (the hub centre). */
export interface HallSite {
  readonly x: number;
  readonly z: number;
  readonly r: number;
  readonly face: number;
}

/** What stands on a shelf's top that its planting keeps off. */
type ShelfTop = Pick<Meadow, 'walks' | 'trunks' | 'stones'>;

/** Half width (m) of the walk in from a plaza island's port, and the trees of those islands. */
const WALK_IN = 1.3;
const GREEN: Species = 'oak';

/** Monument footprint radius and its distance from the plaza centre (between the spawn pad and the plaza rim). */
const MONUMENT_R = 1.4;
const MONUMENT_D = 4.9;
/** The player's start, metres from the plaza centre, and the fountain wall's height: above a jump from its lip (0.76 + 1.67 m) plus the capsule's foot. */
const START_D = 4.3;
const FOUNTAIN_WALL = 3.4;
/** Height the fountain stands at: its step rises clear of the plaza paving. */
const FOUNTAIN_Y = 0.1;

interface Footprint {
  readonly h: number;
  readonly w: number;
  readonly r: number;
}

const FOOT = FOOTPRINTS as Readonly<Record<string, Footprint>>;

const SHORE_ROCKS = ['nature/rock_largeA', 'nature/rock_largeC', 'nature/rock_smallA', 'nature/rock_smallC'];
const ROCKS = ['nature/rock_largeA', 'nature/rock_largeB', 'nature/rock_largeC', 'nature/rock_tallA', 'nature/rock_tallB'];
/** Warm lavender over the kit's grey rocks (the bible's rock colour, never neutral grey). */
const ROCK_TINT = 0xf0e2f4;

/** Every kit model the designer may place (the loader fetches exactly these). */
export function modelIds(): string[] {
  return [
    ...new Set([
      'nature/plant_bushDetailed',
      'nature/grass_large',
      'nature/crop_pumpkin',
      'nature/crop_carrot',
      'nature/crops_cornStageC',
      ...SHORE_ROCKS,
      ...ROCKS,
      'town/stall-bench',
      'town/fountain-round-detail',
      'suburb/building-type-a',
      'suburb/building-type-h',
      'pirate/flag-pennant',
      'pirate/boat-row-small',
      'town/lantern',
      'town/stall-red',
      'town/stall-green',
      'town/stall-stool',
      'town/cart',
      'town/banner-red',
      'town/banner-green',
      'pirate/barrel',
      'pirate/crate',
      'pirate/grass-plant',
      'pirate/ship-small',
      'nature/crops_dirtRow',
      'nature/fence_simple',
      'nature/pot_large',
      'nature/log',
      'nature/tent_smallOpen',
      'nature/campfire_stones',
      'nature/sign',
      'nature/lily_large',
      'nature/lily_small',
    ]),
  ];
}

/** A port on island `island` (hubs, then zones) at its rim bearing `bearing` (rad, measured like `Zone.angle`). */
export interface PortSite {
  readonly island: number;
  readonly bearing: number;
}

/** How far past the rim a port and its approach reach: islets, shore rocks and props keep off it. */
export const PORT_REACH = 30;

/**
 * Designs the cosy-campus dressing for any layout: districts sized by their island, everything kept off plots and paths;
 * `purposeOf` (activity id to Moodle purpose) picks each district's theme, else themes go in order. Each island keeps clear
 * of its one port in `ports`, and a plaza's only avenue leads to it.
 */
export function designWorld(layout: WorldLayout, seed: number, palette: LookPalette, purposeOf: ((activityId: number) => string | undefined) | undefined, ports: readonly PortSite[], themes?: readonly (ThemeId | undefined)[], part?: Redesign): Dressing {
  return new Designer(layout, seed, palette, purposeOf, ports, themes).build(part);
}

/** Width (m) of the slab from a walk to an activity, and half its pad. */
const DOOR = 1.9;
const PAD_HALF = 1.8;
const WORLD_SEED = 0x2545f491;
/** Draws put aside for each zone that came after the first design. */
const ZONE_DRAWS = 100_000;

class Designer {
  private readonly life: LifeSpot[] = [];
  private readonly paths: Segment[] = [];
  private readonly pathIndex = new SegmentIndex();
  private readonly plotIndex = new Occupancy();
  private readonly circles: readonly Circle[];
  /** Port approaches extended by 3 m at both ends (their landings). */
  private readonly landings: Segment[] = [];
  private readonly obstacles: Obstacle[] = [];
  private readonly streams: { water: Obstacle[]; bridge: Segment }[] = [];
  private readonly spans: Segment[] = [];
  /** Plaza walks: from each hub's centre out to its port. */
  private readonly walks: Segment[] = [];
  private readonly occ = new Occupancy();
  private readonly critters: Critter[] = [];
  private readonly dens: Den[] = [];
  private readonly hangouts: Hangout[] = [];
  private readonly smoke: SmokeSource[] = [];
  private readonly works: WorksSpot[] = [];
  private readonly themes: readonly DistrictTheme[];
  private theme: DistrictTheme = HUB_THEME;
  private readonly entries = new Set<Segment>();
  private readonly kerbPieces: KerbPiece[] = [];
  private focus: { x: number; z: number } | null = null;
  private start: { x: number; z: number; face: number } | null = null;
  private hall: HallSite | null = null;
  private monument: HallSite | null = null;
  private homeFixtures: HomeFixtures | null = null;
  private frame: FrameArc[] = [];
  /** Waterline rocks of the current island's cliff, laid in `shore` once its bridges and dock are known. */
  private toes: CliffToe[] = [];
  private readonly trees: Dressing['trees'][number][] = [];
  private readonly landmarks: { theme: string; x: number; z: number; y: number; reach: number; top: number }[] = [];
  private readonly stairs: Stair[] = [];
  private readonly lookouts: { kind: Lookout['kind'] | null; x: number; z: number; y: number; stair: { x: number; z: number } }[] = [];
  /** Raised levels (shelves, terraces, raised lawns): their top height and whether a footprint circle lies wholly on them. */
  private readonly levels: { y: number; holds: (x: number, z: number, r: number) => boolean }[] = [];
  /** Upright props placed on the current island (reach circle, height span) and the stamp group that laid them out together (0: none). */
  private readonly props: { id: string; x: number; z: number; r: number; y0: number; y1: number; group: number }[] = [];
  private group = 0;
  private groups = 0;
  private readonly shelfStairs = new Map<Shelf, Stair>();
  /** Ground each stair's flight and landings keep free of later solids. */
  private readonly stairKeep: StairBox[] = [];
  /** The keep boxes' bounding circles, for a cheap first test. */
  private readonly keepIndex = new Occupancy();
  private draw: () => number;
  private drawn = 0;
  private readonly random = (): number => (this.drawn++, this.draw());
  private district!: District;

  constructor(
    private readonly layout: WorldLayout,
    private readonly seed: number,
    private readonly p: LookPalette,
    private readonly purposeOf: ((activityId: number) => string | undefined) | undefined,
    private readonly ports: readonly PortSite[],
    /** Each zone's theme where it is already set (a running sea keeps its islands' looks). */
    themes?: readonly (ThemeId | undefined)[],
  ) {
    this.draw = seededRandom(seed ^ WORLD_SEED);
    this.themes = pickThemes(layout.zones.map((z) => z.plots.map((pl) => purposeOf?.(pl.activityId) ?? ''))).map((t, i) => DISTRICT_THEMES[themes?.[i] ?? t]);
    this.circles = [...layout.hubs, ...layout.zones];
    for (const pt of ports) {
      const c = this.circles[pt.island]!;
      const ux = Math.cos(pt.bearing);
      const uz = Math.sin(pt.bearing);
      this.spans.push({ ax: c.x + ux * c.radius, az: c.z + uz * c.radius, bx: c.x + ux * (c.radius + PORT_REACH), bz: c.z + uz * (c.radius + PORT_REACH) });
      if (pt.island < layout.hubs.length) this.walks.push({ ax: c.x, az: c.z, bx: c.x + ux * c.radius, bz: c.z + uz * c.radius });
    }
    for (const z of layout.zones) for (const p of z.plots) this.plotIndex.add(p.x, p.z, p.radius);
    for (const s of this.spans) this.landings.push(extend(s, 3));
  }

  build(part?: Redesign): Dressing {
    const { hubs, zones } = this.layout;
    const districts: District[] = [];
    const draws: number[] = [];
    hubs.forEach((hub, i) => {
      districts.push(this.open(hub));
      if (part) return;
      this.theme = HUB_THEME;
      this.islandCliff(hub);
      this.hubWalks(hub, i === 0 ? PLAZA : SMALL_PLAZA);
      if (i === 0) {
        this.home(hub, this.bearingsAt(0)[0]!);
        this.shore(hub);
        return;
      }
      this.plaza(hub, i);
      this.shore(hub);
    });
    zones.forEach((z, i) => (!part || part.zones.has(i)) && this.layPaths(z));
    zones.forEach((z, i) => {
      districts.push(this.open(z));
      if (part) {
        draws.push(part.draws[i] ?? ZONE_DRAWS * (i + 1));
        if (!part.zones.has(i)) return;
        this.drawn = draws[i]!;
        this.draw = randomFrom(this.seed ^ WORLD_SEED, this.drawn);
      } else draws.push(this.drawn);
      this.theme = this.themes[i]!;
      this.paintPaths(z);
      this.district.terrain.push({ geometry: join(coast(zoneFrame(z), this.p)), solid: true, detail: false });
      const others = this.obstacles.length;
      this.zone(z);
      this.calm(z, others);
      this.shore(z);
    });
    if (!part) this.sea(districts);
    return {
      districts, life: this.life, paths: this.paths, obstacles: this.obstacles, streams: this.streams,
      critters: this.critters, dens: this.dens, hangouts: this.hangouts, smoke: this.smoke, works: this.works, focus: this.focus, trees: this.trees, landmarks: this.landmarks, stairs: this.stairs, lookouts: this.lookouts, kerbs: this.kerbPieces,
      start: this.start ?? { x: this.layout.spawn.x, z: this.layout.spawn.z, face: 0 },
      occupancy: this.occ,
      hall: this.hall,
      monument: this.monument,
      ...(this.homeFixtures ? { home: this.homeFixtures } : {}),
      draws,
    };
  }

  private open(island: Circle): District {
    this.district = { island, placements: [], terrain: [], glow: [], blockers: [] };
    this.props.length = 0;
    return this.district;
  }

  /** The avenue from the port to the last row of activities and a walk in front of every row. */
  private layPaths(z: Zone): void {
    const f = zoneFrame(z);
    const plan = this.plan(z);
    const a = f.at(z.radius - 0.4, 0);
    const b = f.at(...rowPoint(plan, plan.rows.at(-1)!.r, 0, ROW_WALK));
    const walk = { ax: a.x, az: a.z, bx: b.x, bz: b.z };
    this.addPath(walk);
    this.entries.add(walk);
    for (const { r, from, to } of plan.rows) {
      const n = Math.ceil(((to - from) * r) / 2.4);
      const at = (k: number): Vector3 => f.at(...rowPoint(plan, r, from + ((to - from) * k) / n, ROW_WALK));
      for (let i = 0; i < n; i++) {
        const [p, q] = [at(i), at(i + 1)];
        this.addPath({ ax: p.x, az: p.z, bx: q.x, bz: q.z });
      }
    }
  }

  /** Brick walks of a zone: a kerbed crescent in front of each row, and the avenue that crosses them and the stream's bridge. */
  private paintPaths(z: Zone): void {
    const f = zoneFrame(z);
    const plan = this.plan(z);
    const colour = this.p.path[0] ?? 0xc9765a;
    const c = f.at(plan.off, 0);
    const mid = z.angle + 2 * Math.PI;
    const off = WALK_HALF + KERB.w / 2 - 0.08;
    const cap = (u: number, v: number, r: number, h: number): void => {
      const e = f.at(u, v);
      this.terrain(dropUndersides(new CylinderGeometry(r, r, h, 12)), colour, e.x, h / 2, e.z, 0, false, false);
    };
    // Where the kerb line round a row at radius `rr` meets the avenue's kerbs.
    const meet = (rr: number): number => plan.off - Math.sqrt(rr * rr - off * off);
    const crossings: (readonly [number, number])[] = [[this.stream(z).bridge - BRIDGE.half, this.stream(z).bridge + BRIDGE.half]];
    plan.rows.forEach((row, k) => {
      const r = row.r - ROW_WALK;
      const last = k === plan.rows.length - 1;
      if (last) cap(plan.off - r, 0, row.to > row.from ? 1.2 : 1.9, 0.0745);
      else crossings.push([meet(r + off) - KERB.w / 2, meet(r - off) + KERB.w / 2]);
      if (row.to === row.from) return;
      const [a0, a1] = [row.from, row.to];
      this.terrain(arcBand(r - WALK_HALF, r + WALK_HALF, 0.064, mid + a0, mid + a1), colour, c.x, 0, c.z, 0, false, false);
      for (const [t, o] of [[a0, a1], [a1, a0]] as const) if (t) this.landing(f, plan, row.r, t, mid, o);
      for (const [rr, open] of [[r - off, true], [r + off, !last]] as const) {
        // Kerbs stop at the avenue's inner kerb faces.
        const gap = open ? Math.asin((WALK_HALF - 0.08) / rr) : 0;
        const end = 1.55 / rr;
        const [k0, k1] = [a0 ? a0 + end : 0, a1 ? a1 - end : 0];
        const runs: (readonly [number, number])[] = gap ? [[k0, -gap], [gap, k1]] : [[k0, k1]];
        // The kerb opens at every activity, where a slab leads from the walk to its pad.
        const doors = rr > r ? plan.spots.filter(([u, v]) => Math.abs(Math.hypot(plan.off - u, v) - row.r) < 0.5).map(([u, v]) => Math.atan2(v, plan.off - u)) : [];
        const w = (DOOR / 2 + 0.12) / rr;
        for (const d of doors) runs.splice(0, runs.length, ...runs.flatMap(([p, q]) => (d + w <= p || d - w >= q ? [[p, q] as const] : [[p, d - w] as const, [d + w, q] as const])));
        for (const [from, to] of runs) {
          if (to - from < 0.9 / rr) continue;
          this.district.terrain.push({ geometry: kerbArc(rr, mid + from, mid + to, this.p.trim, Math.round(rr * 100 + from * 10)).translate(c.x, 0, c.z), solid: false, detail: true });
          this.kerbPieces.push({ kind: 'arc', x: c.x, z: c.z, r: rr, a0: mid + from, a1: mid + to });
        }
      }
    });
    for (const [u, v] of plan.spots) {
      const t = Math.atan2(v, plan.off - u);
      const len = ROW_WALK - WALK_HALF - PAD_HALF + 0.1;
      const e = f.at(...rowPoint(plan, Math.hypot(plan.off - u, v), t, PAD_HALF + len / 2));
      // Slab and kerbs keep 5 mm off the walk's own heights, which they run into.
      this.terrain(dropUndersides(new BoxGeometry(DOOR, 0.058, len)), colour, e.x, 0.029, e.z, Math.atan2(c.x - e.x, c.z - e.z), false, false);
      this.kerbs(e.x, e.z, Math.atan2(c.x - e.x, c.z - e.z), len - 0.1, DOOR / 2 - 0.1, 0.01);
    }
    const [bridge, ...bands] = crossings;
    const strip = (from: number, to: number, cuts: readonly (readonly [number, number])[], lay: (u: number, len: number) => void): void => {
      let u = from;
      for (const [c0, c1] of [...cuts].sort((p, q) => p[0] - q[0]).concat([[to, to]])) {
        if (c0 - u > 0.3) lay((u + c0) / 2, c0 - u);
        u = c1;
      }
    };
    const back = plan.rows.at(-1)!;
    const inner = plan.off - back.r + ROW_WALK;
    const kerbed = back.to > back.from ? meet(back.r - ROW_WALK - off) + KERB.w / 2 : inner + WALK_HALF + 0.1;
    strip(inner, z.radius - 0.4, [bridge!], (u, len) => {
      const m = f.at(u, 0);
      // 5 mm over the quay's stone it runs onto (`DECK_Y`): level with it the two z-fight.
      this.terrain(dropUndersides(new BoxGeometry(WALK_HALF * 2, AVENUE_Y, len)), colour, m.x, AVENUE_Y / 2, m.z, f.yaw, false, false);
    });
    strip(kerbed, z.radius - 0.4, [bridge!, ...bands], (u, len) => {
      const m = f.at(u, 0);
      this.kerbs(m.x, m.z, f.yaw, len - 0.1, WALK_HALF, 0.02);
    });
  }

  /** The round end of a walk, kerbed all round but where the walk comes in; `other`: the walk's other end. */
  private landing(f: ReturnType<typeof zoneFrame>, plan: LandPlan, r: number, t: number, mid: number, other: number): void {
    const e = f.at(...rowPoint(plan, r, t, ROW_WALK));
    const R = 1.75;
    this.terrain(dropUndersides(new CylinderGeometry(R, R, 0.069, 28)), this.p.path[0] ?? 0xc9765a, e.x, 0.0345, e.z, 0, false, false);
    // The way back along the walk, as an angle in the world.
    const back = mid + t - (Math.sign(t) * Math.PI) / 2;
    const open = Math.asin(WALK_HALF / R);
    // On the side of the prop the ring opens to its slab.
    const prop = mid + t;
    const ring = R + KERB.w / 2 - 0.08;
    const w = (DOOR / 2 + 0.3) / ring;
    const wrapTo = (a: number, from: number): number => from + ((((a - from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
    // On a short walk the ring also stops short of the other end's ring, and of the avenue between them.
    const o = f.at(...rowPoint(plan, r, other, ROW_WALK));
    const apart = Math.hypot(o.x - e.x, o.z - e.z);
    const clear = (gap: number): number => (other && apart < 2 * (ring + gap) ? Math.acos((apart / 2 - gap) / ring) : 0);
    const [before, after] = t < 0 ? [WALK_HALF + KERB.w, KERB.w / 2] : [KERB.w / 2, WALK_HALF + KERB.w];
    const to = wrapTo(Math.atan2(o.z - e.z, o.x - e.x), back - Math.PI) - back;
    const start = back + Math.max(open, to + clear(before));
    const door = wrapTo(prop, start);
    for (const [a, b] of [[start, door - w], [door + w, back - Math.max(open, clear(after) - to) + 2 * Math.PI]] as const) {
      if ((b - a) * ring < 0.9) continue;
      this.district.terrain.push({ geometry: kerbArc(ring, a, b, this.p.trim, 1).translate(e.x, t < 0 ? 0.005 : 0.015, e.z), solid: false, detail: true });
      this.kerbPieces.push({ kind: 'arc', x: e.x, z: e.z, r: ring, a0: a, a1: b });
    }
  }

  private plan(z: Zone): LandPlan {
    return landPlan(z.plots.length, z.radius);
  }

  private get whale(): boolean {
    return BEASTS[this.theme.id as ThemeId] === 'whale';
  }

  private stream(z: Zone): Stream {
    return streamOf(this.plan(z), z.plots.length, z.radius, this.whale);
  }

  /** Paved walks from the plaza edge out to the paving of each quay on this hub. */
  private hubWalks(hub: Circle, plaza: number): void {
    const colour = this.p.path[1] ?? this.p.stone;
    for (const w of this.walks) {
      if (w.ax !== hub.x || w.az !== hub.z) continue;
      const len = Math.hypot(w.bx - w.ax, w.bz - w.az);
      this.avenue(hub, (w.bx - w.ax) / len, (w.bz - w.az) / len, plaza, len + quayBack(hub.radius, quayHalf(true)), colour, WALK_IN * 2, hub === this.layout.hub ? [SHOPS.yard.u] : []);
    }
  }

  /** A straight paved walk with cream edging along (ux, uz) from `from` to `to` metres off the hub centre, `y` m up; its kerbs open for a side path at each of `opens`. */
  private avenue(hub: Circle, ux: number, uz: number, from: number, to: number, colour: number, width: number, opens: readonly number[] = [], y = 0): void {
    const mid = (from + to) / 2;
    const yaw = Math.atan2(ux, uz);
    this.terrain(dropUndersides(new BoxGeometry(width, 0.08, to - from + 0.4)), colour, hub.x + ux * mid, y + 0.035, hub.z + uz * mid, yaw, false, false);
    const w = DOOR / 2 - 0.1 + KERB.w - 0.08;
    const cuts = [from, ...opens.flatMap((o) => [o - w, o + w]), to];
    for (let k = 0; k < cuts.length; k += 2) this.kerbs(hub.x + (ux * (cuts[k]! + cuts[k + 1]!)) / 2, hub.z + (uz * (cuts[k]! + cuts[k + 1]!)) / 2, yaw, cuts[k + 1]! - cuts[k]!, width / 2, y);
  }

  /** The round end of a walk `half` wide that comes from the hub's centre along (ux, uz) and stops `at` m out, kerbed but where the walk comes in. */
  private roundEnd(hub: Circle, ux: number, uz: number, at: number, half: number, colour: number): void {
    const [x, z, R] = [hub.x + ux * at, hub.z + uz * at, 1.75];
    this.terrain(dropUndersides(new CylinderGeometry(R, R, 0.07, 28)), colour, x, 0.035, z, 0, false, false);
    const back = Math.atan2(-uz, -ux);
    const open = Math.asin((half + KERB.w / 2) / R);
    this.kerbRing(x, z, R, back + open, back - open + 2 * Math.PI);
  }

  /** A kerb round paving of radius `R` from angle `a0` to `a1`. */
  private kerbRing(x: number, z: number, R: number, a0: number, a1: number): void {
    this.kerbPieces.push({ kind: 'arc', x, z, r: kerbRing(this.district, this.p, x, z, R, a0, a1), a0, a1 });
  }

  /** A lantern on a cut-stone post of its own, on ground at height `y`. */
  private lightPost(x: number, y: number, z: number, yaw: number): void {
    lightPost(this.district, this.p, x, y, z, yaw);
    if (y < LEVEL_MIN) this.obstacles.push({ x, z, r: POST_R });
    this.reserve(x, z, 0.5);
  }

  /**
   * Chunky cream kerb runs (detail dressing) either side of a walk `len` long centred on (x, z) along `yaw`, inner faces `half` - 0.08 m
   * off its axis, `lift` m up (runs that overlap at a joint or crossing differ in height: coplanar tops z-fight).
   */
  private kerbs(x: number, z: number, yaw: number, len: number, half: number, lift = 0): void {
    const off = half + KERB.w / 2 - 0.08;
    for (const side of [-1, 1]) {
      const kx = x + Math.cos(yaw) * side * off;
      const kz = z - Math.sin(yaw) * side * off;
      kerbLine(this.district, this.p, kx, kz, yaw, len, lift);
      this.kerbPieces.push({ kind: 'run', x: kx, z: kz, yaw, len });
    }
  }

  /**
   * The course's main island at sea, laid by hand (`home-plan.ts`): the walk from the quay between the small Boatyard and the
   * small Tailor Shop, under the name gateway to the fountain plaza, on to the stair and the Timekeeper straight across from the
   * port; side walks to the hall's lawn and the market, a playground, two houses, groves and flower beds framing it all.
   */
  private home(hub: Circle, b: number): void {
    const at = (u: number, v: number): { x: number; z: number } => homePoint(hub, b, u, v);
    const inward = (p: { x: number; z: number }): number => Math.atan2(hub.x - p.x, hub.z - p.z);
    const colour = this.p.path[1] ?? this.p.stone;
    this.homeFixtures = this.homeShops(hub, b);
    // The Timekeeper across the plaza from the port, on its shelf, and the avenue up to it.
    const back = b + Math.PI;
    const lr = hub.radius - 4.5;
    const lx = hub.x + Math.cos(back) * lr;
    const lz = hub.z + Math.sin(back) * lr;
    const face = Math.atan2(hub.x - lx, hub.z - lz);
    const lm = buildLandmark(HUB_THEME.landmark, this.p, HUB_THEME.accent, HUB_THEME.accentShade);
    const above = landmarkSolid(lm, lx, 1.6, lz, face, 1);
    const shelf = this.shelf(hub, back, SHELF_NEAR, lr - 4, 1.6, above);
    if (!shelf) this.terrace(lx, lz, 3.8, 1.6, face, above);
    this.placeLandmark(lm, lx, 1.6, lz, face, 1);
    this.worksAt({ kind: 'timekeeper', x: lx, y: 1.6, z: lz, yaw: face }, WORKS_GUARD);
    this.focus = { x: lx, z: lz };
    this.fountain(hub);
    const upper = shelf && this.shelfTop(hub, shelf, 1.6, { x: lx - hub.x, z: lz - hub.z, r: 3.8, foot: lm.reach });
    const end = shelf ? shelf.edge + 0.2 : lr - 3.6;
    this.avenue(hub, Math.cos(back), Math.sin(back), PLAZA, end, colour, 2.4);
    this.walks.push({ ax: hub.x, az: hub.z, bx: hub.x + Math.cos(back) * end, bz: hub.z + Math.sin(back) * end });
    // Side walks to the hall's lawn and the market; the plaza frame opens on all four walks.
    const entries = [b, back];
    for (const w of SIDE_WALKS) {
      const e = at(Math.cos(w.at), Math.sin(w.at));
      const ux = e.x - hub.x;
      const uz = e.z - hub.z;
      this.avenue(hub, ux, uz, PLAZA, w.to - 3, colour, w.half * 2);
      this.roundEnd(hub, ux, uz, w.to - 1.75, w.half, colour);
      this.walks.push({ ax: hub.x, az: hub.z, bx: hub.x + ux * w.to, bz: hub.z + uz * w.to });
      entries.push(Math.atan2(uz, ux));
    }
    this.plazaFrame(hub, entries);
    const hall = at(HALL.u, HALL.v);
    this.reserve(hall.x, hall.z, HALL.r + 0.4);
    this.hall = { x: hall.x, z: hall.z, r: HALL.r, face: homeYaw(b, HALL.turn) };
    const a = back - 0.8;
    const mx = hub.x + Math.cos(a) * MONUMENT_D;
    const mz = hub.z + Math.sin(a) * MONUMENT_D;
    this.reserve(mx, mz, MONUMENT_R);
    this.monument = { x: mx, z: mz, r: MONUMENT_R, face: Math.atan2(hub.x - mx, hub.z - mz) };
    this.plazaBenches(hub);
    // The market at the end of the left walk, the playground on the front-right lawn, the houses on the back diagonals.
    const market = at(MARKET.u, MARKET.v);
    this.market(market.x, market.z, inward(market));
    const park = at(PARK.u, PARK.v);
    this.playground(park, inward(park));
    for (const c of HOUSES) {
      const p = at(c.u, c.v);
      const yaw = homeYaw(b, c.turn);
      const parts = c.id === 'spyglass' ? spyglassHouse(this.p) : musicHouse(this.p);
      for (const g of parts.solid) this.district.terrain.push({ geometry: g.rotateY(yaw).translate(p.x, 0, p.z), solid: true, detail: false });
      for (const g of parts.trim) this.district.terrain.push({ geometry: g.rotateY(yaw).translate(p.x, 0, p.z), solid: false, detail: true });
      this.worksAt({ kind: c.id, x: p.x, y: 0, z: p.z, yaw }, c.guard);
      for (const [x, z, r] of c.discs) {
        const q = shopPoint(c, x, z);
        const w = at(q.u, q.v);
        this.reserve(w.x, w.z, r + 0.2);
        this.obstacles.push({ x: w.x, z: w.z, r });
      }
    }
    // A kerbed slab from the walk to each shop's door.
    const slabs: Segment[] = [];
    const line = (a: { x: number; z: number }, q: { x: number; z: number }): Segment => ({ ax: a.x, az: a.z, bx: q.x, bz: q.z });
    for (const shop of [SHOPS.yard, SHOPS.tailor]) {
      const side = Math.sign(shop.v);
      const [v0, v1] = [WALK_IN - 0.05, Math.abs(shopDoor(shop).v) + 0.3];
      const e = at(shop.u, (side * (v0 + v1)) / 2);
      const yaw = homeYaw(b, shop.turn);
      this.terrain(dropUndersides(new BoxGeometry(DOOR, 0.058, v1 - v0)), colour, e.x, 0.029, e.z, yaw, false, false);
      const k = at(shop.u, (side * (v0 + v1 + 0.35)) / 2);
      this.kerbs(k.x, k.z, yaw, v1 - v0 - 0.45, DOOR / 2 - 0.1, 0.01);
      slabs.push(line(at(shop.u, 0), at(shop.u, side * v1)));
    }
    for (const c of HOUSES) slabs.push(line(at(c.u, c.v), at(...(Object.values(shopPoint(c, 0, 4)) as [number, number]))));
    slabs.push(line(at(0, -SIDE_WALKS[1]!.to), market));
    const trunks = GROVES.flatMap((g) => {
      const p = at(g.u, g.v);
      return this.near(p.x, p.z, 1.5) ? [] : this.grove(GREEN, p.x, 0, p.z);
    });
    this.green(hub, b, {
      stones: [{ x: hub.x, z: hub.z, r: FRAME.r1 + 0.05 }, { ...hall, r: HALL.r }],
      walks: this.walks.filter((w) => w.ax === hub.x && w.az === hub.z).map((w, i) => ({ ...w, half: [WALK_IN, 1.2, SIDE_WALKS[0]!.half, SIDE_WALKS[1]!.half][i]! })),
      ends: SIDE_WALKS.map((w) => at(...([Math.cos(w.at) * (w.to - 1.75), Math.sin(w.at) * (w.to - 1.75)] as const))),
      slabs, trunks,
      beds: BEDS.map((q) => ({ ...at(q.u, q.v), r: q.r, colour: q.colour })),
    }, shelf, 1.6, upper);
    this.district.meadows = [...this.district.meadows!, this.planters(hub, b)];
    this.pets(hub);
  }

  /** A building's moving parts, and the box that keeps the kid off them. */
  private worksAt(at: WorksSpot, guard: Guard): void {
    this.works.push(at);
    this.district.blockers.push(new BoxGeometry(...guard.size).translate(...guard.at).rotateY(at.yaw).translate(at.x, at.y, at.z));
  }

  /** What grows on a plaza island: round all that stands on its lawn, and on its shelf at `h`. */
  private green(hub: Circle, b: number, lawn: Pick<Meadow, 'stones' | 'walks' | 'ends' | 'slabs' | 'trunks' | 'beds'>, shelf: Shelf | null, h: number, upper: ShelfTop | null): void {
    const base = { x: hub.x, z: hub.z, radius: hub.radius, angle: b - Math.PI, plots: [], water: [], gate: { x: hub.x + Math.cos(b) * hub.radius, z: hub.z + Math.sin(b) * hub.radius } };
    const c = shelf && shelfCentre(shelf);
    const up = (o: Obstacle): boolean => !!shelf && onShelf(shelf, o.x - hub.x, o.z - hub.z);
    const mine = this.obstacles.filter((o) => Math.hypot(o.x - hub.x, o.z - hub.z) < hub.radius && !up(o));
    const wall = c && shelf ? [{ x: hub.x + c.x, z: hub.z + c.z, r: shelf.radius + 0.1 }] : [];
    this.district.meadows = [{ ...base, ...lawn, lawn: 'plaza', stones: [...mine.filter((o) => !lawn.trunks.some((t) => t.x === o.x && t.z === o.z)), ...lawn.stones, ...wall] }];
    if (!shelf || !upper) return;
    const stones = this.props.filter((q) => Math.abs(q.y0 - h) < 0.1).map(({ x, z, r }) => ({ x, z, r }));
    this.district.meadows = [...this.district.meadows, { ...base, lawn: shelf, y: h, ends: [], slabs: [], ...upper, stones: [...stones, ...upper.stones] }];
  }

  /** The flowers in the plaza's planters, a colour to each quarter, and in the gateway's boxes, each round its bush. */
  private planters(hub: Circle, b: number): Meadow {
    const beds = this.frame.flatMap((arc) => {
      const q = Math.floor(((((arc.a0 + arc.a1) / 2 - b) / (2 * Math.PI) + 2) % 1) * 4);
      return planterBeds(arc, FRAME).map((d) => ({ x: hub.x + d.x, z: hub.z + d.z, r: d.r, colour: QUARTERS[q]! }));
    });
    const singles: { x: number; z: number; colour: number }[] = [];
    if (hub === this.layout.hub) for (const [x, z] of ARCH_BOXES) {
      const c = homePoint(hub, b, ARCH.u + z, x);
      this.district.terrain.push({ geometry: bushes([{ c: new Vector3(c.x, FRAME.h + 0.1, c.z), r: 0.25 }], Math.round(x * 100 + z)), solid: false, detail: true });
      for (const [du, dv] of [[-0.12, -0.32], [0.12, -0.22], [-0.1, 0.25], [0.12, 0.33]] as const) singles.push({ ...homePoint(hub, b, ARCH.u + z + du, x + dv), colour: QUARTERS[1]! });
    }
    return { x: hub.x, z: hub.z, radius: ARCH.u + 2, angle: b - Math.PI, lawn: null, y: FRAME.h + SOIL, plots: [], beds, singles, walks: [], slabs: [], ends: [], water: [], trunks: [], stones: [], gate: hub };
  }

  /** The name gateway, the small Boatyard and the small Tailor Shop at their spots: solid parts collide, light trim does not. */
  private homeShops(hub: Circle, b: number): HomeFixtures {
    const lay = (s: HomeSpot, parts: ShopParts, discs: readonly (readonly [number, number, number])[]): HomeFixture => {
      const p = homePoint(hub, b, s.u, s.v);
      const yaw = homeYaw(b, s.turn);
      for (const g of parts.solid) this.district.terrain.push({ geometry: g.rotateY(yaw).translate(p.x, 0, p.z), solid: true, detail: false });
      for (const g of parts.trim) this.district.terrain.push({ geometry: g.rotateY(yaw).translate(p.x, 0, p.z), solid: false, detail: true });
      for (const [x, z, r] of discs) {
        const q = shopPoint(s, x, z);
        const w = homePoint(hub, b, q.u, q.v);
        this.reserve(w.x, w.z, r + 0.2);
        this.obstacles.push({ x: w.x, z: w.z, r });
      }
      return { x: p.x, z: p.z, yaw };
    };
    const door = (s: typeof SHOPS.yard | typeof SHOPS.tailor): { x: number; z: number } => {
      const d = shopDoor(s);
      return homePoint(hub, b, d.u, d.v);
    };
    const home = {
      arch: lay(ARCH, archParts(this.p), ARCH_DISCS),
      yard: { ...lay(SHOPS.yard, boatHut(this.p), SHOPS.yard.discs), door: door(SHOPS.yard) },
      tailor: { ...lay(SHOPS.tailor, spoolShop(this.p), SHOPS.tailor.discs), door: door(SHOPS.tailor) },
    };
    this.worksAt({ kind: 'yard', x: home.yard.x, y: 0, z: home.yard.z, yaw: home.yard.yaw }, PAINTER_GUARD);
    this.worksAt({ kind: 'tailor', x: home.tailor.x, y: 0, z: home.tailor.z, yaw: home.tailor.yaw }, TAILOR_GUARD);
    return home;
  }

  /**
   * The spawn plaza's tiered fountain (hub concept) at its centre: solid stone (its moving water is not), ringed by a collision wall above any jump so nothing
   * passes into the basin; on the main island the player starts in front of it on the side away from the landmark, facing both.
   */
  private fountain(hub: Circle): void {
    const lm = tieredFountain(this.p, HUB_THEME.accent);
    for (const g of lm.parts) this.district.terrain.push({ geometry: g.translate(hub.x, FOUNTAIN_Y, hub.z), solid: !g.getAttribute('sway'), detail: false });
    this.district.blockers.push(new CylinderGeometry(FOUNTAIN_LIP, FOUNTAIN_LIP, FOUNTAIN_WALL, 24, 1, true).translate(hub.x, FOUNTAIN_WALL / 2, hub.z));
    this.reserve(hub.x, hub.z, FOUNTAIN_STEP + 0.2);
    this.obstacles.push({ x: hub.x, z: hub.z, r: FOUNTAIN_LIP });
    if (hub !== this.layout.hub) return;
    const a = this.focus ? Math.atan2(this.focus.z - hub.z, this.focus.x - hub.x) : 0;
    const x = hub.x - Math.cos(a) * START_D;
    const z = hub.z - Math.sin(a) * START_D;
    this.start = { x, z, face: Math.atan2(hub.x - x, hub.z - z) };
  }

  /** The spawn plaza's frame (art bible: hub concept): raised planters round the rim, open at every entry between two posts with lanterns. */
  private plazaFrame(hub: Circle, entries: readonly number[]): void {
    const mid = (FRAME.r0 + FRAME.r1) / 2;
    this.frame = frameArcs(entries, FRAME_OPEN / mid, FRAME_RUN / mid, FRAME_GAP / mid);
    const random = seededRandom(0x91a2a);
    for (const arc of this.frame) {
      const g = planterRun(arc, FRAME, this.p).translate(hub.x, 0, hub.z);
      this.district.terrain.push({ geometry: g, solid: true, detail: false });
      this.district.terrain.push({ geometry: bushes(planterBushes(arc, FRAME, random), Math.round(arc.a0 * 1000)).translate(hub.x, 0, hub.z), solid: false, detail: true });
      for (const f of runFootprint(arc, FRAME)) this.reserve(hub.x + f.x, hub.z + f.z, f.r);
      for (const f of runFootprint(arc, FRAME, true)) this.obstacles.push({ x: hub.x + f.x, z: hub.z + f.z, r: f.r });
    }
    for (const a of entries) for (const side of [-1, 1]) {
      const t = a + (side * FRAME_OPEN) / mid;
      hangLantern(this.district, hub.x + Math.cos(t) * mid, FRAME.h + POST, hub.z + Math.sin(t) * mid);
    }
  }

  /** Benches inside the frame, one at the middle of each long planter run, lengthwise along it (the model is long in z), facing the spawn pad. */
  private plazaBenches(hub: Circle): void {
    const r = FRAME.r0 - 0.65;
    for (const arc of this.frame) {
      if ((arc.a1 - arc.a0) * r < 2.4) continue;
      const a = (arc.a0 + arc.a1) / 2;
      const bx = hub.x + Math.cos(a) * r;
      const bz = hub.z + Math.sin(a) * r;
      if (this.model('town/stall-bench', bx, 0, bz, Math.atan2(hub.x - bx, hub.z - bz) + Math.PI / 2, 0.55, { solid: true, wall: 0.5 })) {
        this.hangouts.push({ kind: 'sit', x: bx, z: bz, face: Math.atan2(hub.x - bx, hub.z - bz), seat: 0.55 });
      }
    }
  }

  /** A further plaza: a kerbed round of paving about the fountain, two benches, a shelf over its widest gap, a grove either side, and planting. */
  private plaza(hub: Circle, index: number): void {
    const ports = this.bearingsAt(index);
    const b = ports[0]!;
    const shelf = this.shelf(hub, widestGap(ports, 0), SMALL_PLAZA + 2.5, hub.radius - 4, 1.2, null);
    const upper = shelf && this.shelfTop(hub, shelf, 1.2, { x: 0, z: 0, r: 0, foot: 0 });
    const paved = SMALL_PLAZA - 0.4;
    this.terrain(new CylinderGeometry(paved, paved, 0.1, 40), this.p.path[1] ?? this.p.stone, hub.x, 0.03, hub.z, 0, false, false);
    this.fountain(hub);
    // The kerb opens to the walk in and to the shelf's stair, which gets a slab.
    const colour = this.p.path[1] ?? this.p.stone;
    const st = shelf && this.shelfStairs.get(shelf);
    const doors = [{ a: b, half: WALK_IN + KERB.w / 2 - 0.08 }];
    const slabs: Segment[] = [];
    if (st) {
      const [fx, fz] = [st.x + Math.sin(st.face) * st.run - hub.x, st.z + Math.cos(st.face) * st.run - hub.z];
      const [a, d] = [Math.atan2(fz, fx), Math.hypot(fx, fz)];
      doors.push({ a, half: DOOR / 2 + KERB.w / 2 - 0.1 });
      if (d > paved + 0.9) this.avenue(hub, Math.cos(a), Math.sin(a), paved + 0.2, d, colour, DOOR);
      slabs.push({ ax: hub.x, az: hub.z, bx: hub.x + Math.cos(a) * (d + st.run + st.pier), bz: hub.z + Math.sin(a) * (d + st.run + st.pier) });
    }
    doors.sort((p, q) => p.a - q.a).forEach((d, i) => {
      const n = doors[(i + 1) % doors.length]!;
      this.kerbRing(hub.x, hub.z, paved, d.a + d.half / paved, n.a - n.half / paved + (i === doors.length - 1 ? 2 * Math.PI : 0));
    });
    for (const side of [-1, 1]) {
      const [t, r] = [b + (side * (WALK_IN + 0.75)) / (paved + 0.7), paved + 0.7];
      this.lightPost(hub.x + Math.cos(t) * r, 0, hub.z + Math.sin(t) * r, -t);
      const s = b + side * 1.75;
      const [x, z] = [hub.x + Math.cos(s) * (paved - 0.8), hub.z + Math.sin(s) * (paved - 0.8)];
      const face = Math.atan2(hub.x - x, hub.z - z);
      if (this.model('town/stall-bench', x, 0, z, face + Math.PI / 2, 0.55, { solid: true, wall: 0.5 })) this.hangouts.push({ kind: 'sit', x, z, face, seat: 0.55 });
    }
    const trunks: { x: number; z: number }[] = [];
    for (const side of [-1, 1]) {
      const turn = [1.5, 1.7, 1.3, 1.9, 2.1, 2.3].find((t) => {
        const [x, z] = [hub.x + Math.cos(b + side * t) * (hub.radius - 2.7), hub.z + Math.sin(b + side * t) * (hub.radius - 2.7)];
        return !this.near(x, z, 2.6);
      });
      if (turn !== undefined) trunks.push(...this.grove(GREEN, hub.x + Math.cos(b + side * turn) * (hub.radius - 2.7), 0, hub.z + Math.sin(b + side * turn) * (hub.radius - 2.7)));
    }
    this.green(hub, b, {
      stones: [{ x: hub.x, z: hub.z, r: paved + KERB.w }],
      walks: this.walks.filter((w) => w.ax === hub.x && w.az === hub.z).map((w) => ({ ...w, half: WALK_IN })),
      ends: [], slabs, trunks,
    }, shelf, 1.2, upper);
    this.pets(hub);
  }

  /** The island's hill: a stone beast asleep by the far rim with the landmark on its back. */
  private beast(z: Zone): void {
    const f = zoneFrame(z);
    const s = beastScale(z.radius);
    const g = beast(BEASTS[this.theme.id as ThemeId]);
    const m = new Matrix4().compose(f.at(...beastSpot(z.plots.length, z.radius, 0, 0, this.whale), -0.05), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), f.yaw + BEAST_TURN), new Vector3(s, s, s));
    const skin = g.stone.applyMatrix4(m);
    this.district.terrain.push({ geometry: skin, solid: true, detail: false });
    const lm = buildLandmark(this.theme.landmark, this.p, this.theme.accent, this.theme.accentShade);
    const b = new Vector3(g.back.x, g.back.y, g.back.z).applyMatrix4(m);
    const k = Math.min(1.1, (g.back.r * s) / lm.radius);
    this.placeLandmark(lm, b.x, b.y - 0.1, b.z, Math.atan2(z.x - b.x, z.z - b.z), k);
    this.terrain(new CylinderGeometry(lm.reach * k * 1.06, lm.reach * k * 1.08, 1.4, 12), this.p.stoneDark, b.x, b.y - 0.82, b.z, 0, true, false);
    for (const [u, v, r] of beastDiscs(z.plots.length, z.radius, this.whale)) {
      const p = f.at(u, v);
      this.reserve(p.x, p.z, r);
      this.obstacles.push({ ...p, r: Math.min(r, landReach(z, p.x, p.z) - Math.hypot(p.x - z.x, p.z - z.z)) });
    }
    for (const o of beastFeet(skin)) {
      if (Math.hypot(o.x - z.x, o.z - z.z) > landReach(z, o.x, o.z)) continue;
      this.reserve(o.x, o.z, o.r);
      this.obstacles.push(o);
    }
  }

  /** The stream from the beast's paws to the sea, the avenue's bridge over it, and who lives along it. */
  private brook(z: Zone): void {
    const f = zoneFrame(z);
    const st = this.stream(z);
    for (const [u, v, w] of st.line) {
      const q = f.at(u, v);
      this.reserve(q.x, q.z, w + 0.5);
    }
    this.district.terrain.push(...streamParts(f, st, this.p).map((geometry, i) => ({ geometry, solid: false, detail: i > 0 })));
    const { body, fine } = bridgeParts(f, st, this.p);
    for (const [parts, detail] of [[body, false], [fine, true]] as const) this.district.terrain.push({ geometry: join(parts), solid: false, detail });
    this.district.blockers.push(...bridgeSolids(f, st));
    for (let u = st.bridge - BRIDGE.half; u <= st.bridge + BRIDGE.half; u += 0.4) {
      for (const v of [-BRIDGE.wide, BRIDGE.wide]) {
        const q = f.at(u, v);
        this.reserve(q.x, q.z, 0.2);
        this.obstacles.push({ x: q.x, z: q.z, r: 0.2 });
      }
    }
    for (const u of [-1, 1]) for (const v of [-1, 1]) {
      const q = f.at(st.bridge + u * BRIDGE.half, v * BRIDGE.wide);
      this.district.glow.push(paintPlace(new CylinderGeometry(0.13, 0.11, 0.32, 6), PropColour.lamp, q.x, BRIDGE_LIGHT, q.z, f.yaw));
    }
    this.district.terrain.push({ geometry: pondLife(f, st), solid: false, detail: true });
    const [a, b] = [f.at(st.bridge - BRIDGE.half, 0), f.at(st.bridge + BRIDGE.half, 0)];
    this.streams.push({ water: st.line.map(([u, v, r]) => ({ x: f.at(u, v).x, z: f.at(u, v).z, r })), bridge: { ax: a.x, az: a.z, bx: b.x, bz: b.z } });
    const pond = f.at(st.pond.u, st.pond.v);
    this.critters.push({ kind: 'duck', x: pond.x, y: 0.05, z: pond.z, r: 1.15 });
    for (const [kind, u, v, r] of [['cat', st.pond.u + 3.6, st.pond.v - 0.6, 0.5], ['dog', z.radius - 3.6, 3, 0.6]] as const) {
      const q = f.at(u, v);
      this.critters.push({ kind, x: q.x, y: 0, z: q.z, r });
      this.reserve(q.x, q.z, 1.4);
    }
  }

  /** The sea round the island's land: the arch and rocks off its headlands, a crab and a turtle on its beaches. */
  private headlands(z: Zone): void {
    const f = zoneFrame(z);
    this.district.terrain.push(...seaRocks(f, this.p).map((geometry) => ({ geometry, solid: false, detail: false })));
    for (const [u, v, r] of seaArchFeet(z.radius)) {
      const q = f.at(u, v);
      this.reserve(q.x, q.z, r + 1);
    }
    for (const [g, d, o, turn] of [[crab(), 0.62, 2.6, 0.3], [turtle(), 0.98, 3.4, 2.2]] as const) {
      const r = z.radius + headland(d, z.radius) + o;
      const q = f.at(Math.cos(d) * r, Math.sin(d) * r);
      this.district.terrain.push({ geometry: g.scale(1.2, 1.2, 1.2).rotateY(f.yaw + turn).translate(q.x, WATER_Y + 0.35, q.z), solid: false, detail: true });
    }
  }

  private zone(z: Zone): void {
    this.beast(z);
    this.brook(z);
    this.headlands(z);
    if (!z.plots.length) {
      const q = zoneFrame(z).at(...rowPoint(this.plan(z), this.plan(z).rows[0]!.r, 0));
      this.model('town/fountain-round-detail', q.x, 0, q.z, 0, 1.3, { solid: true });
    }
  }

  /**
   * The island's broad upper shelf (art bible §3, district concept) towards bearing `at`: the broadest clear cap with its wall
   * `near`..`far` metres from the centre, `h` high, on cut stone with a rock stair facing the centre clear of the landmark
   * `above`; null when no site or no stair is clear.
   */
  private shelf(c: Circle, at: number, near: number, far: number, h: number, above: LandmarkSolid | null): Shelf | null {
    const main = c === this.layout.hub;
    const plaza = this.layout.hubs.includes(c) ? (main ? FRAME.r1 + 1.2 : SMALL_PLAZA + 0.8) : 0;
    const s = shelfSite(c.radius, at, near, far, (lx, lz) => {
      const x = c.x + lx;
      const z = c.z + lz;
      return (
        Math.hypot(lx, lz) < plaza || this.onPlot(x, z, SHELF_CLEAR.plot) || this.nearBridge(x, z, DECK_HALF + SHELF_CLEAR.bridge) ||
        this.pathIndex.within(x, z, SHELF_CLEAR.path) || this.near(x, z, 0.3)
      );
    });
    if (!s) return null;
    const centre = shelfCentre(s);
    const arcs = shelfArcs(s);
    const back = s.at + Math.PI;
    const half = STAIR_WIDE / 2 + PIER_SIDE;
    const out = s.radius + STAIR.pier;
    const flight = (b: number) => makeStair(c.x + centre.x + Math.cos(b) * out, c.z + centre.z + Math.sin(b) * out, Math.atan2(Math.cos(b), Math.sin(b)), 0, h, STAIR_WIDE, STAIR.pier);
    const turns = STAIR_TURNS.filter((t) => Math.abs(t) < arcs.wall - (half + 1) / s.radius);
    const turn = turns.find((t) => this.stairFits(flight(back + t), above));
    if (turn === undefined) return null;
    this.levels.push({ y: h, holds: (x, z, r) => onShelf(s, x - c.x, z - c.z, r) });
    const bearing = back + turn;
    const st = flight(bearing);
    const top = (g: BufferGeometry) => this.district.terrain.push({ geometry: g.translate(c.x, 0, c.z), solid: true, detail: false });
    top(outlinePrism(shelfOutline(s, -0.1, -0.1), -0.05, h - TERRACE_LIP, this.p.grass));
    top(outlinePrism(shelfOutline(s, 0.12, 0.06), h - TERRACE_LIP, h, this.p.grass));
    const inner = cliffWall(s.radius, -0.05, h - 0.1, 0, this.p, this.random, TERRACE_CLIFF, { at: s.at, half: Math.PI - arcs.wall + 0.6 / s.radius }, [{ at: bearing, half: (half + 0.05) / s.radius }]);
    top(inner.wall.translate(centre.x, 0, centre.z));
    for (const t of inner.toes) {
      const lx = centre.x + t.x;
      const lz = centre.z + t.z;
      if (Math.hypot(lx, lz) > c.radius - 1 || Math.abs(wrap(Math.atan2(t.z, t.x) - bearing)) < (half + t.r + 0.4) / s.radius) t.geometry.dispose();
      else this.district.terrain.push({ geometry: t.geometry.translate(c.x + centre.x, 0, c.z + centre.z), solid: false, detail: true });
    }
    const outer = cliffWall(c.radius, -0.05, h - 0.1, 0, this.p, this.random, SHELF_RIM, { at: back, half: Math.PI - arcs.rim + 0.5 / c.radius });
    top(outer.wall);
    this.layStair(st, this.stoneSteps());
    this.shelfStairs.set(s, st);
    // Obstacles tile the top edge to edge (touching, never overlapping) wherever earlier things left it free.
    const tiles = shelfSamples(s, 1.4, 0.3).filter((p) => !this.near(c.x + p.x, c.z + p.z, 0.7));
    for (const p of tiles) {
      this.reserve(c.x + p.x, c.z + p.z, 1);
      this.obstacles.push({ x: c.x + p.x, z: c.z + p.z, r: 0.7 });
    }
    return s;
  }

  /** Dressing on a shelf's top at `h`: lanterns at the stair head, a destination, a paved walk to the landmark `keep` (island-local; else to the destination) and a grove aside. */
  private shelfTop(c: Circle, s: Shelf, h: number, keep: { x: number; z: number; r: number; foot: number }): ShelfTop {
    const st = this.shelfStairs.get(s)!;
    const ux = -Math.sin(st.face);
    const uz = -Math.cos(st.face);
    const head = { x: st.x - c.x + ux * (st.pier + 1.3), z: st.z - c.z + uz * (st.pier + 1.3) };
    for (const side of [-1, 1]) this.lightPost(c.x + head.x - uz * side * 1.6 - ux * 0.6, h, c.z + head.z + ux * side * 1.6 - uz * 0.6, st.face);
    const taken = [keep, { ...head, r: 2.2 }];
    const spot = this.lookout(c, s, h, ux, uz, head, keep);
    this.lookouts.push({ kind: spot?.kind ?? null, x: c.x + (spot?.x ?? head.x), z: c.z + (spot?.z ?? head.z), y: h, stair: { x: st.x, z: st.z } });
    if (spot) taken.push(spot);
    const from = { x: st.x - c.x + ux * st.pier, z: st.z - c.z + uz * st.pier };
    const goal = keep.r ? { ...keep, r: keep.foot } : spot;
    const walks: { ax: number; az: number; bx: number; bz: number; half: number }[] = [];
    if (goal) {
      const [dx, dz] = [goal.x - from.x, goal.z - from.z];
      const far = Math.hypot(dx, dz);
      const len = far - goal.r + 0.1;
      if (len > 0.5) this.avenue({ x: c.x + from.x, z: c.z + from.z, radius: 0 }, dx / far, dz / far, 0.1, len, this.p.path[1] ?? this.p.stone, 2.2, [], h);
      walks.push({ ax: c.x + from.x, az: c.z + from.z, bx: c.x + goal.x, bz: c.z + goal.z, half: 1.1 });
    }
    const spots = shelfSamples(s, 0.8, 2.4).filter((p) => taken.every((t) => Math.hypot(t.x - p.x, t.z - p.z) > t.r + 3.2) && walks.every((w) => segmentDistance(c.x + p.x, c.z + p.z, w) > 4));
    const place = spots[Math.floor(this.random() * spots.length)];
    const trunks = place ? this.grove(GREEN, c.x + place.x, h, c.z + place.z) : [];
    return { walks, trunks, stones: keep.r ? [{ x: c.x + keep.x, z: c.z + keep.z, r: keep.foot }] : [] };
  }

  /**
   * A seeded destination (`lookouts.ts`) on shelf `s` (island-local) as near straight ahead of the stair `head` (`ux`/`uz` = up the
   * stair) as it lands (held by the shelf, clear of `keep`, the walk from the head to a landmark in `keep`, other props and the
   * landing), facing the sea: the first kind that fits; null when none does.
   */
  private lookout(c: Circle, s: Shelf, h: number, ux: number, uz: number, head: { x: number; z: number }, keep: { x: number; z: number; r: number }): { kind: Lookout['kind']; x: number; z: number; r: number } | null {
    for (const l of lookouts(this.random)) {
      const r = lookoutReach(l);
      const aim = { x: head.x + ux * (r + 0.9), z: head.z + uz * (r + 0.9) };
      const walk = { ax: head.x, az: head.z, bx: keep.x, bz: keep.z };
      const spots = shelfSamples(s, 0.4, r + 0.2)
        .filter((p) => Math.hypot(p.x - keep.x, p.z - keep.z) >= keep.r + r && (keep.r === 0 || segmentDistance(p.x, p.z, walk) >= r + LOOKOUT_WALK))
        .sort((a, b) => Math.hypot(a.x - aim.x, a.z - aim.z) - Math.hypot(b.x - aim.x, b.z - aim.z));
      for (const p of spots.slice(0, LOOKOUT_TRIES)) {
        if (this.placeLookout(l, c.x + p.x, h, c.z + p.z, Math.atan2(p.x, p.z))) return { kind: l.kind, ...p, r };
      }
    }
    return null;
  }

  /** Lays destination `l` at (x, y, z) facing `face` when all of it lands; false (nothing laid) when a part would not. */
  private placeLookout(l: Lookout, x: number, y: number, z: number, face: number): boolean {
    if ('recipe' in l) {
      const cs = Math.cos(face);
      const sn = Math.sin(face);
      for (const it of l.recipe.items) {
        if (it.sway) continue;
        const ix = x + it.dx * cs + it.dz * sn;
        const iz = z - it.dx * sn + it.dz * cs;
        if (!this.supported(it.id, ix, y, iz, it.height, it) || this.clashes(it.id, ix, y, iz, it.height, it) || (it.solid && this.blocksLanding(it.id, ix, y, iz, it.height, it))) return false;
      }
      this.stamp(l.recipe, x, y, z, face);
      return true;
    }
    const top = y + l.top;
    if (!this.levels.some((v) => Math.abs(v.y - y) < 0.05 && v.holds(x, z, l.reach)) || this.inKeep(x, y, z, l.reach)) return false;
    if (this.props.some((b) => b.y0 < top && y < b.y1 && Math.hypot(b.x - x, b.z - z) < l.reach + b.r)) return false;
    const m = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), face), new Vector3(1, 1, 1));
    for (const g of lookoutParts(l, this.p, this.theme.accent)) this.district.terrain.push({ geometry: g.applyMatrix4(m), solid: true, detail: l.kind === 'telescope' });
    this.props.push({ id: `built:${l.kind}`, x, z, r: l.reach, y0: y, y1: top, group: 0 });
    this.reserve(x, z, l.reach);
    return true;
  }

  /**
   * A raised grass terrace on the terrace cliff with a cut-stone stair facing `face` or the nearest bearing with clear landings,
   * its pier long enough to clear the landmark `above`.
   */
  private terrace(x: number, z: number, r: number, h: number, face: number, above: LandmarkSolid): void {
    const out = r + STAIR.pier;
    const st = this.stairRound(x, z, r, h, face, STAIR_WIDE, STAIR.pier, above) ?? makeStair(x + Math.sin(face) * out, z + Math.cos(face) * out, face, 0, h, STAIR_WIDE, STAIR.pier);
    this.reserve(x, z, r + 1.6);
    this.obstacles.push({ x, z, r: r + 1.1 });
    this.terraceSides(x, z, r, h, st.face, st.width / 2 + PIER_SIDE);
    this.layStair(st, this.stoneSteps());
  }

  /**
   * The stair round a raised round level at (x, z), radius r, h high: at the first bearing from `face` whose flight and landings
   * fit, its `pier` lengthened (up to PIER_GROW metres) only when no bearing clears the landmark `above`; null when none fits.
   */
  private stairRound(x: number, z: number, r: number, h: number, face: number, width: number, pier = 0, above: LandmarkSolid | null = null): Stair | null {
    for (let grow = 0; grow <= (pier ? PIER_GROW : 0); grow += 0.25) {
      for (const turn of STAIR_TURNS) {
        const out = r + pier + grow;
        const st = makeStair(x + Math.sin(face + turn) * out, z + Math.cos(face + turn) * out, face + turn, 0, h, width, pier && pier + grow);
        if (this.stairFits(st, above)) return st;
      }
    }
    return null;
  }

  /**
   * Whether a stair's flight, low landing and pier landing lie on open island ground: off plots (landings PLOT_CLEAR off),
   * earlier solids, raised levels, other stairs and the landmark `above`, the flight also off walks and their kerbs.
   */
  private stairFits(st: Stair, above: LandmarkSolid | null = null): boolean {
    const { flight, low, high } = stairBoxes(st);
    const landings = [...boxSamples(low, 0.7), ...(st.pier ? boxSamples(high, 0.7) : [])];
    if (landings.some((p) => this.onPlot(p.x, p.z, PLOT_CLEAR))) return false;
    const reach = st.run + st.width + 2 * STAIR.landing;
    const obstacles = this.obstacles.filter((o) => Math.hypot(o.x - st.x, o.z - st.z) < reach + o.r);
    const keep = this.keepIndex.hits(st.x, st.z, reach) ? this.stairKeep : [];
    if (boxSamples(flight, 0.7).some((p) => this.pathIndex.within(p.x, p.z, WALK_HALF + KERB.w + 0.1))) return false;
    return [...boxSamples(flight, 0.7), ...landings].every(
      (p) =>
        this.circles.some((c) => Math.hypot(p.x - c.x, p.z - c.z) < c.radius - 1.2) &&
        !this.onPlot(p.x, p.z, 0.2) &&
        !(above && blocks(above, p.x, p.z, KID_RADIUS)) &&
        !this.near(p.x, p.z, KID_RADIUS) &&
        !obstacles.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.r + KID_RADIUS) &&
        !keep.some((b) => inBox(b, p.x, p.z, 0.3)),
    );
  }

  /** Lays a stair (and its landing pier) as solid terrain, its sides as walls to walk round, and keeps its flight and both landings clear of later solids. */
  private layStair(st: Stair, colours: StairColours): void {
    this.stairs.push(st);
    this.district.terrain.push({ geometry: stairFlight(st, colours), solid: true, detail: false });
    if (st.pier) this.district.terrain.push({ geometry: stairPier(st, colours), solid: true, detail: false });
    const boxes = stairBoxes(st);
    for (const b of [boxes.flight, boxes.low, boxes.high]) {
      this.stairKeep.push(b);
      this.keepIndex.add(b.x, b.z, Math.hypot(b.long, b.half));
    }
    for (const b of st.pier ? [boxes.flight, boxes.low, boxes.high] : [boxes.flight, boxes.low]) for (const p of boxSamples(b, 0.7)) this.reserve(p.x, p.z, 0.45);
    const [ux, uz] = [Math.sin(st.face), Math.cos(st.face)];
    for (let d = 1.3 - st.pier; d < st.run - 2 * STAIR.tread; d += 0.4) {
      for (const v of [-st.width / 2, st.width / 2]) this.obstacles.push({ x: st.x + ux * d + uz * v, z: st.z + uz * d - ux * v, r: 0.1 });
    }
  }

  private stoneSteps(): StairColours {
    return { tread: this.p.trim, riser: this.p.cliffHigh, side: this.p.cliffHigh };
  }

  /**
   * A raised lawn's body (art bible §3): grass top with an overhanging lip over the island cliff at terrace scale, open for a
   * stair `half` metres each side facing `face`; its foot rocks stay clear of the stair.
   */
  private terraceSides(x: number, z: number, r: number, h: number, face: number, half: number): void {
    this.levels.push({ y: h, holds: (px, pz, pr) => Math.hypot(px - x, pz - z) <= r - pr });
    this.terrain(new CylinderGeometry(r - 0.1, r - 0.1, h - TERRACE_LIP, 24), this.p.grass, x, (h - TERRACE_LIP) / 2, z, 0, true, false);
    this.terrain(new CylinderGeometry(r + 0.12, r + 0.06, TERRACE_LIP, 28), this.p.grass, x, h - TERRACE_LIP / 2, z, 0, true, false);
    const at = Math.atan2(Math.cos(face), Math.sin(face));
    const { wall, toes } = cliffWall(r, -0.05, h - 0.1, 0, this.p, this.random, TERRACE_CLIFF, { at, half: (half + 0.05) / r });
    this.district.terrain.push({ geometry: wall.translate(x, 0, z), solid: true, detail: false });
    for (const t of toes) {
      if (Math.abs(wrap(Math.atan2(t.z, t.x) - at)) < (half + t.r + 0.4) / r) t.geometry.dispose();
      else this.district.terrain.push({ geometry: t.geometry.translate(x, 0, z), solid: false, detail: true });
    }
  }

  /** The island's designed cliff (`cliff-wall.ts`) under the grass lip, merged into the district; its toe rocks wait for `shore`. */
  private islandCliff(c: Circle): void {
    const { wall, toes } = cliffWall(c.radius, WATER_Y - 0.4, RIM_TOP, WATER_Y, this.p, seededRandom(Math.round(c.x * 73 + c.z * 131) ^ 0x5c1f), ISLAND_CLIFF);
    this.district.terrain.push({ geometry: wall.translate(c.x, 0, c.z), solid: false, detail: false });
    this.toes = toes;
  }

  /** A grove on ground at height `y`; returns where its trunks stand. */
  private grove(species: Species, x: number, y: number, z: number): { x: number; z: number }[] {
    this.reserve(x, z, 3);
    const trunks = plantGrove(this.district, species, x, y, z);
    this.trees.push(...trunks.map((t, i) => ({ x: t.x, y, z: t.z, pine: species === 'fir', h: GROVE_H[i]!, sheds: sheds(species) })));
    if (y < LEVEL_MIN) this.obstacles.push(...trunks.map((t) => ({ ...t, r: 0.45 })));
    return trunks;
  }

  /** A section island between its activities: open lawn, groves only round the rim and out of the view from the bridge to an activity, and what its planting grows from. */
  private calm(z: Zone, others: number): void {
    const stones = this.obstacles.slice(others);
    const trunks: { x: number; z: number }[] = [];
    const eyes = [-5, 0, 5].map((v) => zoneFrame(z).at(z.radius, v));
    // Nor does one stand between the port and the beast with what is on its back.
    const seen = [...z.plots, ...[4, -4, -12].map((k) => zoneFrame(z).at(...beastSpot(z.plots.length, z.radius, 0, k, this.whale)))];
    const open = (x: number, zz: number, r: number): boolean => eyes.every((e) => seen.every((p) => segmentDistance(x, zz, { ax: e.x, az: e.z, bx: p.x, bz: p.z }) > r));
    const outer = z.radius - 2.4;
    const inner = z.radius * 0.66;
    const count = Math.max(2, Math.round(z.radius / 6.6));
    for (let i = 0, placed = 0; i < count * 40 && placed < count; i++) {
      const a = this.random() * 2 * Math.PI;
      const r = Math.sqrt(inner * inner + this.random() * (outer * outer - inner * inner));
      const [x, zz] = [z.x + Math.cos(a) * r, z.z + Math.sin(a) * r];
      if (!this.free(x, zz, 6, 0.2) || !open(x, zz, 4)) continue;
      trunks.push(...this.grove(SPECIES[this.theme.id as ThemeId], x, 0, zz));
      placed++;
    }
    const den = this.den(z, (x, zz) => !open(x, zz, 1.3), stones);
    const f = zoneFrame(z);
    const plan = this.plan(z);
    const st = this.stream(z);
    const flat = ([u, v]: UV): { x: number; z: number } => (({ x, z: y }) => ({ x, z: y }))(f.at(u, v));
    const line = (a: UV, b: UV): Segment => (([p, q]) => ({ ax: p!.x, az: p!.z, bx: q!.x, bz: q!.z }))([a, b].map(flat));
    this.district.meadows = [{
      x: z.x, z: z.z, radius: z.radius, angle: z.angle, lawn: 'section', trunks, stones,
      plots: z.plots.map((p) => ({ x: p.x, z: p.z, colour: PurposeColor[this.purposeOf?.(p.activityId) ?? 'other'] ?? PurposeColor['other']! })),
      walks: this.paths.filter((s) => Math.hypot(s.ax - z.x, s.az - z.z) < z.radius + 4),
      slabs: plan.spots.map(([u, v]) => line([u, v], rowPoint(plan, Math.hypot(plan.off - u, v), Math.atan2(v, plan.off - u), ROW_WALK))),
      ends: plan.rows.flatMap((r) => [r.from, r.to].filter(Boolean).map((t) => flat(rowPoint(plan, r.r, t, ROW_WALK)))),
      water: st.line.map(([u, v, r]) => ({ ...flat([u, v]), r })),
      bridge: line([st.bridge - BRIDGE.half, 0], [st.bridge + BRIDGE.half, 0]),
      gate: flat([z.radius, 0]),
      ...(den ? { worn: { x: den.x, z: den.z, r: den.r } } : {}),
    }];
  }

  /** The den of the island's own animals, on lawn nothing else needs, with their home at its back. */
  private den(z: Zone, hides: (x: number, z: number) => boolean, stones: Obstacle[]): Den | null {
    const kind = BEASTS[this.theme.id as ThemeId];
    const close = (x: number, zz: number, r: number): boolean => Math.hypot(x - z.x, zz - z.z) < z.radius + r;
    const walks = this.paths.filter((s) => close(s.ax, s.az, 4));
    const discs = [...this.obstacles.filter((o) => close(o.x, o.z, 2)), ...this.critters.filter((c) => close(c.x, c.z, 0)).map((c) => ({ ...c, r: c.r + 0.7 })), ...z.plots.map((p) => ({ x: p.x, z: p.z, r: 3.1 }))];
    const room = (x: number, zz: number): number => Math.min(
      ...discs.map((o) => Math.hypot(o.x - x, o.z - zz) - o.r - 0.3),
      ...walks.map((s) => segmentDistance(x, zz, s) - WALK_HALF - 0.35),
      ...this.stream(z).line.map(([u, v, w]) => { const q = zoneFrame(z).at(u, v); return Math.hypot(q.x - x, q.z - zz) - w - 0.25; }),
    );
    const den = findDen(z, kind, this.stream(z), room, hides);
    if (!den) return null;
    this.dens.push(den);
    this.reserve(den.x, den.z, kind === 'whale' ? den.r + 2 : den.r);
    const g = home(kind);
    if (!g) return den;
    const p = denPoint(den, 0, -den.r * HOME.back);
    this.district.terrain.push({ geometry: g.rotateY(den.yaw).translate(p.x, 0, p.z), solid: true, detail: true });
    const foot = { ...p, r: HOME.r[kind] };
    this.reserve(p.x, p.z, foot.r);
    this.obstacles.push(foot);
    stones.push(foot);
    return den;
  }

  private stamp(rec: Recipe, x: number, y: number, z: number, face: number): void {
    const cs = Math.cos(face);
    const sn = Math.sin(face);
    this.group = ++this.groups;
    for (const it of rec.items) {
      const ix = x + it.dx * cs + it.dz * sn;
      const iz = z - it.dx * sn + it.dz * cs;
      if (!it.sway && this.clashes(it.id, ix, y, iz, it.height, it)) continue;
      if (it.solid && y < LEVEL_MIN) {
        const r = it.block ?? Math.min(0.5, this.reach(it.id, it.height));
        if (this.occ.hits(ix, iz, r)) continue;
        this.occ.add(ix, iz, r);
        this.obstacles.push({ x: ix, z: iz, r });
      }
      this.model(it.id, ix, y, iz, it.yaw === undefined ? this.random() * 6 : face + it.yaw, it.height, { ...it, ground: true });
      if (it.light) this.district.glow.push(paintPlace(new CylinderGeometry(0.17, 0.17, 0.27, 8), PropColour.lamp, ix, y + it.height * 0.875, iz, 0));
    }
    this.group = 0;
    this.reserve(x, z, rec.radius);
  }

  private addPath(s: Segment): void {
    this.paths.push(s);
    this.pathIndex.add(s);
  }

  /** Free ground: off plots, bridges, plazas, paths (by `clearPath`) and earlier things (by `gap`), inside its island (centre only on the `rim`). */
  private free(x: number, z: number, gap: number, clearPath: number, rim = false): boolean {
    return (
      this.circles.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius - (rim ? 1.4 : 1.5 + gap / 2)) &&
      !this.onPlot(x, z, 1.2 + gap / 2) &&
      !this.nearBridge(x, z, DECK_HALF + 1.4 + gap / 2) &&
      this.layout.hubs.every((h, i) => Math.hypot(x - h.x, z - h.z) > (i === 0 ? PLAZA : SMALL_PLAZA) + 0.6 + gap / 2) &&
      !this.pathIndex.within(x, z, clearPath + 1.1 + gap / 2) &&
      !this.near(x, z, gap / 2)
    );
  }

  private onPlot(x: number, z: number, margin: number): boolean {
    return this.plotIndex.hits(x, z, margin);
  }

  /** Whether (x, z) is within d of a bridge line, its landing included. */
  private nearBridge(x: number, z: number, d: number): boolean {
    return this.landings.some((s) => segmentDistance(x, z, s) < d) || this.walks.some((s) => segmentDistance(x, z, s) < d);
  }

  private near(x: number, z: number, r: number): boolean {
    return this.occ.hits(x, z, r);
  }

  private reserve(x: number, z: number, r: number): void {
    this.occ.add(x, z, r);
  }

  /** Bearings of island i's ports. */
  private bearingsAt(i: number): number[] {
    return this.ports.filter((p) => p.island === i).map((p) => p.bearing);
  }

  /** Scaled reach of a model round its axis. */
  private reach(id: string, height: number): number {
    const f = FOOT[id]!;
    return (f.r * height) / f.h;
  }

  private pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.random() * list.length)]!;
  }

  /**
   * Places a model. Solid ones below terrace height (unless walked on, `ground`) claim their footprint (or `wall`, the
   * half length of an abutting wall piece) in the occupancy grid and are skipped, returning false, when it is taken.
   */
  private model(id: string, x: number, y: number, z: number, yaw: number, height: number, o: ModelOptions): boolean {
    const solid = o.solid === true;
    if (y > -0.5 && o.wall === undefined && !this.supported(id, x, y, z, height, o)) return false;
    if (!o.sway && o.wall === undefined && this.clashes(id, x, y, z, height, o)) return false;
    if (solid && this.blocksLanding(id, x, y, z, height, o)) return false;
    if (solid && y < 1 && !o.ground) {
      const f = FOOT[id]!;
      const r = o.wall ?? (o.width ? (f.r * o.width) / f.w : (f.r * height) / f.h);
      if (this.occ.hits(x, z, r)) return false;
      this.occ.add(x, z, r + (o.margin ?? (o.wall ? 0 : 0.2)));
      this.obstacles.push({ x, z, r });
      if (id.includes('fountain')) {
        const wall = new CylinderGeometry(r * 0.92, r * 0.92, 1.4, 20, 1, true);
        wall.translate(x, y + 0.7, z);
        this.district.blockers.push(wall);
      }
    }
    if (!o.sway) this.props.push({ id, ...this.span(id, x, y, z, height, o), group: this.group });
    this.district.placements.push({
      id, x, y, z, yaw, height, solid, detail: o.detail === true,
      ...(o.width ? { width: o.width } : {}),
      ...(o.sway ? { sway: true } : {}),
      ...(o.tint !== undefined ? { tint: o.tint } : {}),
      ...(o.minor ? { minor: true } : {}),
      ...(o.rich ? { rich: true } : {}),
      ...(o.roof !== undefined ? { roof: o.roof } : {}),
    });
    return true;
  }

  /** Whether a solid model here would stand in a stair's flight or landing (grown by the kid's radius). */
  private blocksLanding(id: string, x: number, y: number, z: number, height: number, o: ModelOptions): boolean {
    if (!this.stairKeep.length) return false;
    const f = FOOT[id]!;
    return this.inKeep(x, y, z, o.wall ?? (o.width ? (f.r * o.width) / f.w : (f.r * height) / f.h));
  }

  /** Whether a footprint of radius r at height y reaches into a stair's flight or landing (grown by the kid's radius). */
  private inKeep(x: number, y: number, z: number, r: number): boolean {
    return this.keepIndex.hits(x, z, r + KID_RADIUS) && this.stairKeep.some((b) => y < b.y + 0.6 && inBox(b, x, z, r + KID_RADIUS));
  }

  /**
   * Whether a model stands wholly on ground of its height: a raised level (shelf, terrace, raised lawn) above LEVEL_MIN, else an
   * island's lawn; trees by their trunk, the rest by their reach.
   */
  private supported(id: string, x: number, y: number, z: number, height: number, o: ModelOptions): boolean {
    const reach = this.span(id, x, y, z, height, o).r;
    const r = /tree/.test(id) ? Math.min(reach, TRUNK) : reach;
    if (y > LEVEL_MIN) return this.levels.some((l) => Math.abs(l.y - y) < 0.05 && l.holds(x, z, r));
    return this.circles.some((c) => Math.hypot(x - c.x, z - c.z) <= c.radius - r);
  }

  /** A model's reach circle and height span: together they enclose it, so two disjoint spans cannot cut into each other. */
  private span(id: string, x: number, y: number, z: number, height: number, o: ModelOptions): { x: number; z: number; r: number; y0: number; y1: number } {
    const f = FOOT[id]!;
    const s = o.width ? o.width / f.w : height / f.h;
    return { x, z, r: f.r * s, y0: y, y1: y + f.h * s };
  }

  /** Whether an upright model here would cut into a prop placed earlier outside the current stamp group. */
  private clashes(id: string, x: number, y: number, z: number, height: number, o: ModelOptions): boolean {
    const a = this.span(id, x, y, z, height, o);
    return this.props.some((b) => (b.group === 0 || b.group !== this.group) && !attached(id, b.id) && b.y0 < a.y1 && a.y0 < b.y1 && Math.hypot(b.x - x, b.z - z) < a.r + b.r);
  }

  private placeLandmark(lm: Landmark, x: number, y: number, z: number, face: number, scale: number): void {
    this.landmarks.push({ theme: this.theme.id, x, z, y, reach: lm.reach * scale, top: y + lm.height * scale });
    const m = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), face), new Vector3(scale, scale, scale));
    for (const g of lm.parts) this.district.terrain.push({ geometry: g.applyMatrix4(m), solid: true, detail: false });
    for (const g of lm.glow) this.district.glow.push(g.applyMatrix4(m));
    if (lm.flag) {
      const f = new Vector3(lm.flag.x, lm.flag.y, lm.flag.z).applyMatrix4(m);
      this.life.push({ kind: 'flag', id: 'pirate/flag-pennant', x: f.x, y: f.y, z: f.z, yaw: face, height: lm.flag.h * scale });
    }
  }

  /** A model on open ground: kept off plots, paths, bridges and the shore, and off everything already placed. */
  private item(id: string, x: number, z: number, yaw: number, height: number, o: ModelOptions): boolean {
    const r = o.width ? (FOOT[id]!.r * o.width) / FOOT[id]!.w : this.reach(id, height);
    if (!this.free(x, z, 2 * r, 0.1)) return false;
    if (!o.solid) {
      this.model(id, x, 0, z, yaw, height, o);
      this.reserve(x, z, r);
      return true;
    }
    return this.model(id, x, 0, z, yaw, height, o);
  }

  /** The swings on their kerbed sand, a bench to watch from beside them; `face` looks to the plaza. */
  private playground(c: { x: number; z: number }, face: number): void {
    const r = SWING_BED + KERB.w;
    const at = (u: number, v: number): [number, number] => [c.x + u * Math.sin(face) + v * Math.cos(face), c.z + u * Math.cos(face) - v * Math.sin(face)];
    this.occ.add(c.x, c.z, r + 0.2);
    this.obstacles.push({ x: c.x, z: c.z, r });
    swingBed(this.district, this.p, c.x, c.z, face);
    this.kerbRing(c.x, c.z, SWING_BED, 0, 2 * Math.PI);
    const [px, pz] = at(r + 0.6, 0);
    this.hangouts.push({ kind: 'play', x: px, z: pz, face: face + Math.PI });
    const [bx, bz] = at(-0.4, r + 1.5);
    this.item('town/stall-bench', bx, bz, Math.atan2(c.x - bx, c.z - bz) + Math.PI / 2, 0.55, { solid: true });
  }

  /** The market stall with its goods, two stools before the counter. */
  private market(x: number, z: number, face: number): void {
    const at = (dx: number, dz: number): [number, number] => [x + dx * Math.cos(face) + dz * Math.sin(face), z - dx * Math.sin(face) + dz * Math.cos(face)];
    if (!this.item(this.random() < 0.5 ? 'town/stall-red' : 'town/stall-green', x, z, face + Math.PI, 2.6, { solid: true })) return;
    const goods: [string, number, number, number][] = [['pirate/barrel', -2.1, 0.4, 0.8], ['pirate/crate', 2.1, 0.5, 0.65], ['town/cart', 2.6, -2, 1.1], ['town/banner-red', -2.4, -1.4, 2.4]];
    for (const [id, dx, dz, h] of goods) {
      const [gx, gz] = at(dx, dz);
      this.item(id === 'town/banner-red' && this.random() < 0.5 ? 'town/banner-green' : id, gx, gz, face + this.random() * 0.6, h, { solid: true, detail: true });
    }
    let stools = 0;
    for (const dx of [-0.7, 0.7]) {
      const [sx, sz] = at(dx, -1.9);
      if (this.item('town/stall-stool', sx, sz, this.random() * 6, 0.45, { detail: true, minor: true })) stools++;
    }
    const [hx, hz] = at(0, stools === 2 ? -1.9 : -2.4);
    this.hangouts.push(stools === 2 ? { kind: 'sit', x: hx, z: hz, face: face + Math.PI, seat: 0.45 } : { kind: 'sit', x: hx, z: hz, face: face + Math.PI });
  }

  /** Shore dressing in groups (art bible section 6): rock groups and one sheltered reed-and-lily cove on a sand crescent; a duck and a buoy offshore. */
  private shore(c: Circle): void {
    for (const t of this.toes) {
      const x = c.x + t.x;
      const z = c.z + t.z;
      if (this.nearBridge(x, z, DECK_HALF + t.r + 0.6)) continue;
      this.district.terrain.push({ geometry: t.geometry.translate(c.x, 0, c.z), solid: t.r * TOE_RISE - 0.1 > ANKLE, detail: false });
    }
    this.toes = [];
    const groups = 2 + Math.floor(this.random() * 3);
    const start = this.random() * 2 * Math.PI;
    const zone = this.layout.zones.find((z) => z === c);
    const land = (a: number): number => (zone ? headland(wrap(a - zone.angle - Math.PI), c.radius) : 0);
    for (let g = 0; g <= groups && !zone; g++) {
      const a = start + (g / (groups + 1)) * 2 * Math.PI + (this.random() - 0.5) * 0.4;
      const x = c.x + Math.cos(a) * (c.radius + 1);
      const z = c.z + Math.sin(a) * (c.radius + 1);
      if (this.nearBridge(x, z, DECK_HALF + (g === groups ? 6 : 3)) || this.occ.hits(x, z, 0.8)) continue;
      if (g === groups) this.cove(c, a);
      else this.shoreRocks(c, a);
    }
    for (let tries = 0; tries < 12; tries++) {
      const a = this.random() * 2 * Math.PI;
      const x = c.x + Math.cos(a) * (c.radius + land(a) + 5);
      const z = c.z + Math.sin(a) * (c.radius + land(a) + 5);
      if (this.nearBridge(x, z, 6) || this.occ.hits(x, z, 2.5) || this.otherIsland(c, x, z, 4)) continue;
      this.critters.push({ kind: 'duck', x, y: WATER_Y, z, r: 2.2 });
      this.reserve(x, z, 2.5);
      break;
    }
    for (let tries = 0; tries < 12; tries++) {
      const a = this.random() * 2 * Math.PI;
      const x = c.x + Math.cos(a) * (c.radius + land(a) + 8);
      const z = c.z + Math.sin(a) * (c.radius + land(a) + 8);
      if (this.nearBridge(x, z, 5) || this.occ.hits(x, z, 1) || this.otherIsland(c, x, z, 3)) continue;
      this.life.push({ kind: 'buoy', id: 'buoy', x, y: WATER_Y, z, yaw: 0, height: 1 });
      this.reserve(x, z, 1);
      break;
    }
  }

  /** Three or four rocks in a short arc at the waterline, the biggest in the middle. */
  private shoreRocks(c: Circle, a: number): void {
    const n = 3 + Math.floor(this.random() * 2);
    for (let k = 0; k < n; k++) {
      const t = k - (n - 1) / 2;
      const aa = a + (t * 1.5) / c.radius;
      const out = c.radius + 0.5 + this.random() * 0.8;
      const big = Math.abs(t) < 0.6;
      this.model(this.pick(big ? ROCKS : SHORE_ROCKS), c.x + Math.cos(aa) * out, WATER_Y - 0.25, c.z + Math.sin(aa) * out, this.random() * 6, big ? 1.4 + this.random() * 0.4 : 0.6 + this.random() * 0.4, { solid: true, ground: true, detail: true, tint: ROCK_TINT });
    }
  }

  /** A sand crescent at the waterline with reeds along it and lily pads off it. */
  private cove(c: Circle, a: number): void {
    const half = 4 / c.radius;
    // CylinderGeometry measures theta from +z towards +x, so the arc round angle `a` (from +x) starts at pi/2 - a - half.
    // Open: its top would share the island beach's plane under the cliff (z-fight).
    const sand = new CylinderGeometry(c.radius + 0.9, c.radius + 3, 0.3, 14, 1, true, Math.PI / 2 - a - half, 2 * half);
    this.terrain(sand, this.p.sand, c.x, WATER_Y + 0.12, c.z, 0, false, false);
    for (let k = 0; k < 6; k++) {
      const aa = a + (k / 5 - 0.5) * half * 1.6;
      const out = c.radius + 1.6 + this.random() * 1.2;
      this.model('nature/grass_large', c.x + Math.cos(aa) * out, WATER_Y + 0.2, c.z + Math.sin(aa) * out, this.random() * 6, 0.7 + this.random() * 0.3, { sway: true, detail: true, minor: true, tint: 0x9bc46c });
    }
    for (let k = 0; k < 4; k++) {
      const aa = a + (this.random() - 0.5) * half * 1.4;
      const out = c.radius + 4.2 + this.random() * 1.2;
      this.model(k % 2 ? 'nature/lily_large' : 'nature/lily_small', c.x + Math.cos(aa) * out, WATER_Y + 0.03, c.z + Math.sin(aa) * out, this.random() * 6, 0, { width: 0.9, detail: true, minor: true });
    }
  }

  private otherIsland(c: Circle, x: number, z: number, gap: number): boolean {
    return [...this.layout.hubs, ...this.layout.zones].some((o) => o !== c && Math.hypot(x - o.x, z - o.z) < o.radius + gap);
  }

  /** A cat or dog idling on each island. */
  private pets(c: Circle): void {
    for (let tries = 0; tries < 20; tries++) {
      const a = this.random() * 2 * Math.PI;
      const r = Math.sqrt(this.random()) * (c.radius - 3);
      const x = c.x + Math.cos(a) * r;
      const z = c.z + Math.sin(a) * r;
      if (!this.free(x, z, 3, 0)) continue;
      this.reserve(x, z, 1.5);
      this.critters.push({ kind: this.random() < 0.5 ? 'cat' : 'dog', x, y: 0, z, r: 1.2 });
      return;
    }
  }

  /** Rocky islets with grass between the islands. */
  private sea(districts: readonly District[]): void {
    const islands = [...this.layout.hubs, ...this.layout.zones];
    const reach = Math.max(...islands.map((c) => Math.hypot(c.x, c.z) + c.radius));
    const want = 2 + Math.round((reach * reach) / 4000);
    const placed: { x: number; z: number }[] = [];
    for (let tries = 0; tries < want * 40 && placed.length < want; tries++) {
      const a = this.random() * 2 * Math.PI;
      const r = 20 + this.random() * (reach + 6);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (islands.some((c) => Math.hypot(x - c.x, z - c.z) < c.radius + 9) || this.spans.some((s) => segmentDistance(x, z, s) < 9)) continue;
      if (placed.some((p) => Math.hypot(x - p.x, z - p.z) < 16) || this.occ.hits(x, z, 4)) continue;
      placed.push({ x, z });
      this.reserve(x, z, 4);
      const home = islands.reduce((best, c, i) => (Math.hypot(x - c.x, z - c.z) < Math.hypot(x - islands[best]!.x, z - islands[best]!.z) ? i : best), 0);
      this.district = districts[home]!;
      this.district.terrain.push({ geometry: islet(this.p, this.random).translate(x, WATER_Y, z), solid: false, detail: false, islet: { x, z, radius: 3 } });
      this.model('pirate/grass-plant', x + 0.4, WATER_Y + 1.2, z - 0.3, this.random() * 6, 0.8, { sway: true, detail: true, minor: true });
      if (placed.length === 1) this.life.push({ kind: 'flag', id: 'pirate/flag-pennant', x, y: WATER_Y + 1.4, z, yaw: 0, height: 2.2 });
    }
  }

  private terrain(g: BufferGeometry, color: number, x: number, y: number, z: number, yaw: number, solid: boolean, detail: boolean): void {
    this.district.terrain.push({ geometry: paintPlace(g, color, x, y, z, yaw), solid, detail });
  }
}

/** Each theme's beast. */
export const BEASTS: Readonly<Record<ThemeId, BeastKind>> = { library: 'owl', science: 'dragon', sports: 'bear', arts: 'fox', harbour: 'whale' };
/** The beast on the towers of a plaza's port. */
export const PLAZA_BEAST: BeastKind = 'dragon';

interface ModelOptions {
  width?: number;
  sway?: boolean;
  tint?: number;
  solid?: boolean;
  detail?: boolean;
  ground?: boolean;
  minor?: boolean;
  rich?: boolean;
  roof?: number;
  /** Footprint radius of an abutting wall piece (hedges, fences) instead of its full reach. */
  wall?: number;
  /** Extra clearance claimed round the footprint (default 0.2 m). */
  margin?: number;
}

function extend(s: Segment, by: number): Segment {
  const len = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1;
  const ux = ((s.bx - s.ax) / len) * by;
  const uz = ((s.bz - s.az) / len) * by;
  return { ax: s.ax - ux, az: s.az - uz, bx: s.bx + ux, bz: s.bz + uz };
}

function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/** Middle bearing and width of each gap between sorted bearings (one full turn when there are none). */
function gaps(bearings: readonly number[]): [number, number][] {
  if (bearings.length === 0) return [[0, 2 * Math.PI]];
  const sorted = bearings.map((b) => ((b % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)).sort((a, b) => a - b);
  return sorted.map((a, i) => {
    const b = i === sorted.length - 1 ? sorted[0]! + 2 * Math.PI : sorted[i + 1]!;
    return [(a + b) / 2, b - a];
  });
}

function widestGap(bearings: readonly number[], fallback: number): number {
  if (bearings.length === 0) return fallback;
  return gaps(bearings).reduce((best, g) => (g[1] > best[1] ? g : best))[0];
}

/** Moves a geometry into place and paints it one colour (non-indexed, fresh normals). */
export function paintPlace(g: BufferGeometry, color: number, x: number, y: number, z: number, yaw: number): BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw), new Vector3(1, 1, 1)));
  paint(flat, color);
  flat.computeVertexNormals();
  return flat;
}

/** A placed landmark's parts the kid cannot step onto (over CLIMB high, below head height), as boxes in its own frame. */
interface LandmarkSolid {
  readonly toLocal: Matrix4;
  readonly scale: number;
  readonly boxes: readonly Box3[];
}

/** The solid parts of landmark `lm` placed at (x, y, z) facing `face`, scaled by `scale`. */
function landmarkSolid(lm: Landmark, x: number, y: number, z: number, face: number, scale: number): LandmarkSolid {
  const m = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), face), new Vector3(scale, scale, scale));
  const boxes = lm.parts.map((g) => {
    g.computeBoundingBox();
    return g.boundingBox!.clone();
  });
  return { toLocal: m.invert(), scale, boxes: boxes.filter((b) => b.max.y * scale > CLIMB && b.min.y * scale < KID_HEIGHT) };
}

/** Whether a kid `r` wide standing at (x, z) on the landmark's level touches its solid parts. */
function blocks(f: LandmarkSolid, x: number, z: number, r: number): boolean {
  const p = new Vector3(x, 0, z).applyMatrix4(f.toLocal);
  const pad = r / f.scale;
  return f.boxes.some((b) => p.x > b.min.x - pad && p.x < b.max.x + pad && p.z > b.min.z - pad && p.z < b.max.z + pad);
}
