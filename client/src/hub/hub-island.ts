import { BoxGeometry, PlaneGeometry, type BufferGeometry } from 'three';
import type { HomeIsland } from '../boot/sea-rig';
import { toPort } from '../sea/harbour';
import { LIGHT, portPoint, WHARF, type Harbour } from '../sea/ports';
import { hangLantern, kerbLine, kerbRing, lightPost, plantGrove, plantTrees, POST_R, swingBed } from '../world/fittings';
import { WATER_Y, type Critter, type Deck, type District, type Dressing, type Hangout, type LandFind, type LifeSpot, type Obstacle, type Placement, type Segment, type TerrainPart } from '../world/dressing';
import type { WorksSpot } from '../world/clockwork';
import type { WorldLayout } from '../world/layout';
import type { LookPalette } from '../world/look';
import FOOTPRINTS from '../world/model-footprints.json';
import { KERB } from '../world/landmarks/kerb';
import { Occupancy } from '../world/occupancy';
import type { Meadow } from '../world/planting';
import { QUARTERS } from '../world/home-plan';
import { seededRandom } from '../world/random';
import { seaStone, type StoneLook } from '../world/stones';
import type { SmokeSource } from '../world/smoke';
import { inBox, stairBoxes, type StairBox } from '../world/stair';
import { SWING_BED } from '../world/swings';
import { machineFar, sewingMachine } from '../world/trades/sewing-machine';
import { shipFar, shipYard } from '../world/trades/ship-yard';
import { BLOSSOMS, blossomTree, BLOSSOM_TREE, GROVE_H, sheds } from '../world/tree';
import { eggGuard, type Tally } from './dragon-egg';
import { dragonTower, dragonWay, PAVED } from './dragon-tower';
import { kettle, kettleFar, SPOUT, storyFar, storyHouse, weatherFar, weatherHouse, WHEEL_GUARD } from './hub-houses';
import { buildHill } from './hub-island-hill';
import { hubLand } from './hub-island-land';
import { RING_DISCS, ringTower } from './ring-light';
import { APRON, BEACH, BLOSSOM, BOTTLE, CAMP, CASTLE, CENTRE, coastIn, DOOR_HALF, DOOR_WALKS, fromPolar, frontRadius, GARDEN, GROVES, groundY, HEADS, hubShape, MAZE, PARK, PLAZA, PROMENADE, STAGE, STUMP, STAIRS, stairTop, STREETS, STREET_HALF, TIERS, WALK, WALKS, lawnGrid, lawnIn, type UV } from './hub-island-plan';
import { dragonGuards, DRAGON_DISCS, TOWER_Z } from './tower-dragon';
import { rowR, THEATRE, theatreFar, theatreParts } from './hub-theatre';
import { anglerFar, anglerHut, MOUTH_GUARD, wharfFar, wharfParts } from './hub-wharf';
import { campTent } from './camp-tent';
import { castleParts, stumpDiscs, stumpParts, STUMP_SIZE } from './hub-finds';
import { HEART, mazeDiscs, mazeParts, WAYS } from './hub-maze';
import { DOORSTEP, FIXTURES, HALL_R, HOUSES, HUB_ISLAND_R, SHOPS, shopDiscs, shopDoor, shopPoint, WORKS_AT } from './hub-layout';

const FOOT = FOOTPRINTS as Readonly<Record<string, { readonly h: number; readonly r: number }>>;
const DEG = Math.PI / 180;
/** The walks' lamps: the walk and the corner of it each stands by. */
const LAMPS = [[0, 4], [0, 14], [0, 27], [1, 4], [1, 14], [1, 24], [1, 34], [1, 45]] as const;
/** Benches beyond the town, and what each looks at: the lagoon from before its light, the sea from the back and from the wood, the maze across the walk. */
const VIEWS: readonly (readonly [UV, UV])[] = [
  [{ u: 40.6, v: 28.5 }, { u: 0, v: 0 }],
  [{ u: -38.5, v: 36 }, { u: -45, v: 80 }],
  [{ u: -72.6, v: -1 }, { u: -120, v: -1 }],
  [{ u: -46.4, v: -23.6 }, { u: -45.4, v: -37.4 }],
];
const ROCKS: readonly UV[] = [{ u: 49.5, v: 31 }, { u: 47.3, v: 19.3 }, { u: 49.7, v: 19.6 }, { u: 51.5, v: 20.9 }, { u: 36.5, v: 42.2 }, { u: 3, v: 49.4 }, { u: -40, v: 38 }, { u: -75, v: 11 }, { u: -76, v: -1.5 }, { u: -63.5, v: -34 }, { u: -53, v: -42 }, { u: -31, v: -45 }];
/** What the sea memory keeps of the finds, and the way the maze's chest faces: to who comes in between the dragon's head and tail. */
const FIND = { chest: -1, star: -2, bottle: -3 } as const;
const MAZE_FACE = WAYS.dragon * DEG;
/** What is hollow in the town's buildings, under their roofs too: x, z and y from..to in the building's frame. */
const ROOMS = [
  [SHOPS.boatyard, -3.6, 3.4, -2.6, 0.9, 0.6, 4.6], [SHOPS.tailor, -3.3, 1.2, -2.1, 1.5, 0.1, 4.7],
  [HOUSES.story, -2.3, 2.3, -1.9, 1.9, 0, 4.2], [HOUSES.story, -2.2, 2.3, -2.9, 2.9, 2.9, 5], [HOUSES.story, 2.3, 3.4, -2.9, 2.9, 2.9, 4], [HOUSES.story, -3.4, -2.3, -2.9, 2.9, 2.9, 4],
  [HOUSES.weather, -1.8, 1.8, -1.7, 1.7, 0, 8], [HOUSES.kettle, -2.4, 2.4, -2.4, 2.4, 0, 4.2],
] as const;
/** Seats (m) of a bench and of a stool. */
const SEAT = 0.55;
const STOOL = 0.45;

/** The hub's own island: a harbour town at the root of a lagoon, with its own coast and the dragon's ground behind it, built by plan instead of the course designer; `tally`: what her egg shows; `onHatch`: the child saw it hatch. */
export function hubIsland(tally: Tally = { all: 0, done: 0 }, onHatch?: () => void): HomeIsland {
  return {
    radius: HUB_ISLAND_R,
    shape: hubShape,
    land: (port) => hubLand(port),
    design: (layout, port, p) => new Town(port, p, tally, onHatch).build(layout),
  };
}

/** The town's dressing: houses round the plaza, lamps, benches, the beach camp, the park, trees and flowers, life and walks. */
class Town {
  private readonly placements: Placement[] = [];
  private readonly terrain: TerrainPart[] = [];
  private readonly obstacles: Obstacle[] = [];
  private readonly occ = new Occupancy();
  private readonly critters: Critter[] = [];
  private readonly hangouts: Hangout[] = [];
  private readonly smoke: SmokeSource[] = [];
  private readonly works: WorksSpot[] = [];
  private readonly life: LifeSpot[] = [];
  private readonly decks: Deck[] = [];
  private readonly finds: LandFind[] = [];
  private readonly stands: { x: number; z: number; yaw: number }[] = [];
  private readonly paths: Segment[] = [];
  private readonly random = seededRandom(0x40b15e);
  private readonly world: (q: UV) => { x: number; z: number };
  private readonly trunks: (UV & { x: number; z: number })[] = [];
  /** The groves' trees, whose leaves come down. */
  private readonly leafy: Dressing['trees'][number][] = [];
  private readonly beds: (UV & { r: number; colour: number })[] = [];
  private district!: District;
  private keep: StairBox[] = [];

  constructor(
    private readonly port: Harbour,
    private readonly p: LookPalette,
    private readonly tally: Tally,
    private readonly onHatch?: () => void,
  ) {
    this.world = (q) => portPoint(port, q.u, q.v);
  }

  build(layout: WorldLayout): Dressing {
    const hill = buildHill(this.port, this.p);
    this.terrain.push(...hill.terrain);
    this.keep = hill.stairs.flatMap((s) => Object.values(stairBoxes(s)));
    this.district = { island: layout.hubs[0]!, placements: this.placements, terrain: this.terrain, glow: [], blockers: [], wide: true, kerbs: [] };
    this.fixtures();
    this.dragon();
    this.light();
    this.houses();
    this.shops();
    this.wharf();
    this.theatre();
    this.maze();
    this.stump();
    this.trees();
    this.kerbs();
    this.lamps();
    this.benches();
    this.camp();
    this.castle();
    this.park();
    this.garden();
    this.rocks();
    this.flowers();
    this.flags();
    this.creatures();
    this.walks();
    this.district.meadows = [this.green(), ...TIERS.map((_, k) => this.terrace(k))];
    const tree = this.world(BLOSSOM);
    const start = portPoint(this.port, -3, 0);
    return {
      districts: [this.district],
      life: this.life,
      paths: this.paths,
      obstacles: this.obstacles,
      critters: this.critters,
      hangouts: this.hangouts,
      smoke: this.smoke,
      works: this.works,
      decks: this.decks,
      fishing: this.stands,
      finds: this.finds,
      dragon: { ...this.world(TIERS[0]!), y: TIERS[0]!.y, yaw: this.port.yaw, tally: this.tally, onHatch: this.onHatch },
      people: this.port,
      trees: this.leafy,
      petals: { ...tree, y: groundY(BLOSSOM), reach: BLOSSOM_TREE.reach, hang: BLOSSOM_TREE.hang, colours: BLOSSOMS },
      landmarks: [],
      stairs: hill.stairs,
      lookouts: [],
      kerbs: this.district.kerbs ?? [],
      focus: this.world(TIERS[0]!),
      start: { ...start, face: this.port.yaw + Math.PI },
      occupancy: this.occ,
      hall: null,
      monument: null,
      draws: [],
    };
  }

  /** The fixtures' ground (board, plinths, hall, globe, the shops and their doorsteps) and the harbour light: taken, and walked round. */
  private fixtures(): void {
    const { treasury, hall, ...one } = FIXTURES;
    for (const s of [...Object.values(one), ...treasury]) this.take(s, s.clear, true);
    this.take(hall, HALL_R + 0.4, true);
    for (const [a, d, r] of RING_DISCS) this.take(at(LIGHT, a * DEG, d), r, true);
    for (const shop of [...Object.values(SHOPS), ...Object.values(HOUSES)]) {
      for (const d of shopDiscs(shop)) this.take(d, d.r, true);
      this.take(shopDoor(shop), DOORSTEP, false);
    }
  }

  /** The great dragon's tower with the egg's hall, the paved way to its door, and what of her and the egg is bumped into (the hall's walls: `hub-place.ts`). */
  private dragon(): void {
    const ground = { ...TIERS[0]!, turn: 0 };
    const put = (parts: readonly BufferGeometry[]): BufferGeometry[] => this.stand(ground, parts, ground.y);
    const inTower = (g: BufferGeometry): BufferGeometry => g.translate(0, 0, TOWER_Z);
    this.raise('dragon', put([inTower(dragonTower()), ...dragonWay(TOWER_Z + PAVED - 0.3, ground.r - 0.3)]), []);
    this.district.blockers.push(...put([inTower(eggGuard()), ...dragonGuards()]));
    for (const [x, z, r] of DRAGON_DISCS) this.take({ u: ground.u + z, v: ground.v + x }, r, true);
  }

  /** The ring light's tower at the end of the lagoon walk (its ring turns: `hub-place.ts`). */
  private light(): void {
    const { solid, trim, far } = ringTower();
    const put = (g: BufferGeometry): BufferGeometry[] => this.stand({ ...LIGHT, turn: 0 }, [g]);
    this.raise('light', put(solid), put(trim), put(far));
  }

  /** The Story House, the Weather House and the Kettle: built where they stand, the moving parts of all three in one rig. */
  private houses(): void {
    const kitchen = kettle(this.p);
    for (const [name, { solid, trim }, far] of [['story', storyHouse(this.p), storyFar(this.p)], ['weather', weatherHouse(this.p), weatherFar(this.p)], ['kettle', kitchen, kettleFar(this.p)]] as const) this.raise(name, this.stand(HOUSES[name], solid), this.stand(HOUSES[name], trim), this.stand(HOUSES[name], far));
    this.district.glow.push(...this.stand(HOUSES.kettle, kitchen.glow));
    // The sky wheel is moved by the rig: the camera and a jump stop at this.
    this.district.blockers.push(...this.stand(HOUSES.weather, [new BoxGeometry(...WHEEL_GUARD.size).translate(...WHEEL_GUARD.at)]));
    // Sheets so close that the camera finds no room between them to stand in.
    for (const [spot, x0, x1, z0, z1, y0, y1] of ROOMS) for (let x = x0; x <= x1; x += 0.5) this.district.blockers.push(...this.stand(spot, [new PlaneGeometry(z1 - z0, y1 - y0).rotateY(Math.PI / 2).translate(x, (y0 + y1) / 2, (z0 + z1) / 2)]));
    this.works.push({ kind: 'harbour', ...this.world(WORKS_AT), y: 0, yaw: this.port.yaw });
    this.smoke.push({ ...this.world(shopPoint(HOUSES.kettle, SPOUT.x, 0)), y: SPOUT.y, kind: 'chimney' });
    // A bench to read on by the shelves, two stools at the counter.
    this.bench(shopPoint(HOUSES.story, 4, -3), shopPoint(HOUSES.story, 9, -3));
    for (const x of [-0.8, 0.8]) {
      const q = shopPoint(HOUSES.kettle, x, 4.85);
      if (!this.model('town/stall-stool', q, STOOL, 0, { detail: true })) continue;
      this.hangouts.push({ kind: 'sit', ...this.world(q), face: this.port.yaw + HOUSES.kettle.turn + Math.PI, seat: STOOL });
    }
  }

  /** The Boatyard and the Tailor Shop, a master at work in each. */
  private shops(): void {
    for (const [name, kind, { solid, trim, small }, far] of [['boatyard', 'ship', shipYard(this.p), shipFar(this.p)], ['tailor', 'machine', sewingMachine(this.p), machineFar(this.p)]] as const) {
      const spot = SHOPS[name];
      this.raise(name, this.stand(spot, solid), this.stand(spot, trim), this.stand(spot, far));
      for (const geometry of this.stand(spot, small)) this.terrain.push({ geometry, solid: false, detail: true, place: name });
      this.works.push({ kind, ...this.world(spot), y: 0, yaw: this.port.yaw + spot.turn });
    }
  }

  /** Pieces built in a frame of their own, stood at `spot` on height `y` with their front to its `turn`. */
  private stand(spot: UV & { readonly turn: number }, parts: readonly BufferGeometry[], y = 0): BufferGeometry[] {
    const w = this.world(spot);
    return parts.map((g) => g.rotateY(this.port.yaw + spot.turn).translate(w.x, y, w.z));
  }

  /** Adds a building's pieces as one mesh; with `far`, what stands there in few triangles from farther off. */
  private raise(place: string, solid: readonly BufferGeometry[], trim: readonly BufferGeometry[], far?: readonly BufferGeometry[]): void {
    const lod = far && 'near' as const;
    for (const geometry of solid) this.terrain.push({ geometry, solid: true, detail: false, place, lod });
    for (const geometry of trim) this.terrain.push({ geometry, solid: false, detail: false, place, lod });
    for (const geometry of far ?? []) this.terrain.push({ geometry, solid: false, detail: false, place, lod: 'far' });
  }

  /** A floor between two points of the port's frame, half its width. */
  private deck(a: UV, b: UV, half: number): void {
    const [p, q] = [this.world(a), this.world(b)];
    this.decks.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, half });
  }

  /** The fishing wharf and its angler hut over the lagoon's left side, and the two places to fish from: under the lure and at the end. */
  private wharf(): void {
    const { v, half, from, to, end, hut, y } = WHARF;
    const here = { u: 0, v: 0, turn: 0 };
    const pier = wharfParts(this.p);
    this.raise('wharf', this.stand(here, pier.solid), this.stand(here, pier.trim), this.stand(here, wharfFar(this.p)));
    this.district.blockers.push(...this.stand(here, pier.guards));
    const spot = { u: hut.u, v: hut.v, turn: Math.PI / 2 };
    const [fish, far] = [anglerHut(this.p), anglerFar(this.p)];
    this.raise('wharf', this.stand(spot, fish.solid, y), [...this.stand(spot, fish.trim, y), ...this.stand(spot, fish.lure, y)], this.stand(spot, [...far.body, ...far.lure], y));
    this.district.blockers.push(...this.stand(spot, [new BoxGeometry(...MOUTH_GUARD.size).translate(...MOUTH_GUARD.at)], y));
    const lamp = this.world({ u: to - 0.2, v: v + end.half - 0.14 });
    const before = this.terrain.length;
    hangLantern(this.district, lamp.x, y + 1.24, lamp.z);
    this.terrain.push(...this.terrain.splice(before).map((t) => ({ ...t, place: 'wharf' })));
    this.deck({ u: from + 0.6, v }, { u: end.from, v }, half - 0.15);
    this.deck({ u: end.from + end.half - 0.3, v }, { u: to - end.half, v }, end.half - 0.1);
    this.deck({ u: hut.u - 2.4, v: v - 2.1 }, { u: hut.u + 2.8, v: v - 2.1 }, 2);
    this.deck({ u: hut.u + 4, v: v - 2.6 }, { u: hut.u + 4, v: v - 6.6 }, 0.95);
    for (const [q, r] of [[{ u: hut.u, v: hut.v + 0.3 }, 2.9], [{ u: hut.u, v: hut.v - 2.8 }, 2.6], [{ u: 25.4, v: v - 2.2 }, 0.7], [{ u: 27.3, v: v - 1.8 }, 0.5], [{ u: 24.1, v: v + 1.8 }, 0.45]] as const) this.obstacles.push({ ...this.world(q), r });
    for (const [q, turn] of [[{ u: hut.u, v: v + 0.6 }, Math.PI / 2], [{ u: to - 1.1, v: v + 0.4 }, 0]] as const) this.stands.push({ ...this.world(q), yaw: this.port.yaw + turn });
  }

  /** The sea theatre: its ground taken, the seats and the shell walked round, the stage walked on. */
  private theatre(): void {
    const { solid, trim, banners, shell, lining } = theatreParts(this.p);
    this.raise('theatre', this.stand(STAGE, solid), this.stand(STAGE, trim), this.stand(STAGE, theatreFar(this.p)));
    for (const geometry of this.stand(STAGE, [...banners, lining])) this.terrain.push({ geometry, solid: false, detail: false, place: 'theatre' });
    this.terrain.push({ geometry: this.stand(STAGE, [shell])[0]!, solid: true, detail: false, shadeless: true, place: 'theatre' });
    const round = (a: number, d: number, r: number): void => {
      const w = this.world(at(STAGE, STAGE.turn + a, d));
      this.occ.add(w.x, w.z, r);
      this.obstacles.push({ ...w, r });
    };
    this.deck(STAGE, STAGE, THEATRE.r);
    for (const s of [-1, 1]) {
      for (let k = 0; k < THEATRE.rows; k++) {
        const [r, a0] = [rowR(k), Math.asin((THEATRE.aisle + 0.6) / rowR(k))];
        const n = Math.ceil(((THEATRE.end - a0) * r) / 0.9);
        for (let i = 0; i <= n; i++) round(s * (a0 + ((THEATRE.end - 0.06 - a0) * i) / n), r, 0.6);
      }
      // The stage's rim but for its steps, and the shell.
      for (let a = 0.44; a < 2.1; a += 0.2) round(s * a, THEATRE.r + 0.35, 0.2);
      for (const [x, z] of [[1.4, -2.2], [2.9, -1.7], [4.2, -0.7]] as const) round(Math.atan2(s * x, z), Math.hypot(x, z), 0.8);
      round(s * 0.145, rowR(2) + 1.1, 0.15);
    }
    for (const d of [2, 3.6]) round(Math.PI, d, 1);
    // Nothing else is put on the stage and before it.
    this.take(STAGE, THEATRE.r + 1.6, false);
  }

  /** The hedge maze by the walk: its hedges near and far, the gravel between them, and the treasure at its heart. */
  private maze(): void {
    const spot = { ...MAZE, turn: 0 };
    const m = mazeParts(this.p);
    const put = (parts: readonly BufferGeometry[], o: Omit<TerrainPart, 'geometry' | 'place'>): void => this.stand(spot, parts).forEach((geometry) => this.terrain.push({ geometry, place: 'maze', ...o }));
    put(m.near, { solid: false, detail: false, lod: 'near' });
    put(m.loose, { solid: false, detail: true });
    put(m.far, { solid: false, detail: false, lod: 'far' });
    put(m.floor, { solid: false, detail: false });
    put(m.solid, { solid: true, detail: false });
    this.district.blockers.push(...this.stand(spot, [...m.stops, new BoxGeometry(1.1, 0.9, 0.8).rotateY(MAZE_FACE).translate(0, HEART + 0.45, 0)]));
    for (const d of mazeDiscs()) this.obstacles.push({ ...this.world({ u: MAZE.u + d.u, v: MAZE.v + d.v }), r: d.r });
    this.occ.add(this.world(MAZE).x, this.world(MAZE).z, MAZE.r);
    this.finds.push({ id: FIND.chest, what: 'chest', ...this.world(MAZE), y: HEART, yaw: this.port.yaw + MAZE_FACE });
  }

  /** The hollow stump in the wood, a star on the peg in its room. */
  private stump(): void {
    const s = stumpParts();
    this.raise('stump', this.stand(STUMP, s.solid), this.stand(STUMP, s.trim), this.stand(STUMP, s.far));
    this.district.glow.push(...this.stand(STUMP, s.glow));
    for (const d of stumpDiscs()) this.take(shopPoint(STUMP, d.v, d.u), d.r, true);
    this.finds.push({ id: FIND.star, what: 'star', ...this.world(STUMP), y: STUMP_SIZE.peg, yaw: 0 });
  }

  /** The sand castle by the way down to the beach, two spots to play at it; past the camp a bottle the lagoon brought in. */
  private castle(): void {
    const c = castleParts();
    this.raise('castle', this.stand(CASTLE, c.solid), this.stand(CASTLE, c.trim));
    this.take(CASTLE, 1.9, true);
    for (const x of [-1, 1]) {
      const [q, face] = [shopPoint(CASTLE, x * 2.5, 0.5), CASTLE.turn - (x * Math.PI) / 2];
      this.hangouts.push({ kind: 'play', ...this.world(q), face: this.port.yaw + face });
    }
    this.finds.push({ id: FIND.bottle, what: 'bottle', ...this.world(BOTTLE), y: -0.1, yaw: this.port.yaw + 0.9 });
  }

  /** A pair of lanterns where a walk begins: the plaza's way in from the quay, the beach street and the garden street; one at each turn of the walks beyond the town. */
  private lamps(): void {
    const post = (q: UV): void => {
      const w = this.world(q);
      this.take(q, 0.5, false);
      this.obstacles.push({ ...w, r: POST_R });
      lightPost(this.district, this.p, w.x, groundY(q), w.z, this.port.yaw);
    };
    const pair = (q: UV, along: number, side: number): void => [-1, 1].forEach((k) => post(at(q, along + Math.PI / 2, k * side)));
    for (const k of [-1, 1]) post(at(PLAZA, k * 0.68, PLAZA.r + 0.8));
    for (const [a, b] of STREETS.slice(0, 2)) pair(at(a, bearing(a, b), 1.4), bearing(a, b), STREET_HALF + 0.8);
    for (const [line, at] of LAMPS) {
      const [a, b] = [WALKS[line]![at]!, WALKS[line]![at + 1]!];
      post(beside(a, bearing(a, b), WALK.half + WALK.trim + 0.5));
    }
  }

  /** Cut-stone kerbs along the streets and the ways to the shops, and round the plaza between the openings to them. */
  private kerbs(): void {
    const off = KERB.w / 2 - 0.08;
    const round = PLAZA.r + KERB.w;
    const ways = [...STREETS.map(([a, b]) => [a, b, STREET_HALF] as const), ...DOOR_WALKS.map(([a, b]) => [a, b, DOOR_HALF] as const)];
    for (const [a, b, half] of ways) for (const side of [-1, 1]) {
      const along = bearing(a, b);
      const edge = (t: number): UV => at(at(a, along, t), along + Math.PI / 2, side * (half + off));
      // From where it is clear of the plaza and of the street it forks from.
      const taken = (q: UV): boolean => distance(q, PLAZA) < round || ways.some(([c, d, wide]) => c !== a && segment(q, c, d) < wide + KERB.w + 0.1);
      let t0 = 0;
      while (taken(edge(t0))) t0 += 0.05;
      const len = distance(a, b) - t0;
      const w = this.world(edge(t0 + len / 2));
      kerbLine(this.district, this.p, w.x, w.z, this.port.yaw + along, len, 0.01);
    }
    // Openings of the ring, as world angles round the plaza.
    const c = this.world(PLAZA);
    const open = [{ at: { u: 0, v: 0 }, half: 0.5 }, ...ways.map(([a, , half]) => ({ at: a, half: (half + KERB.w) / PLAZA.r }))].map((o) => {
      const w = this.world(o.at);
      return { a: Math.atan2(w.z - c.z, w.x - c.x), half: o.half };
    }).sort((p, q) => p.a - q.a);
    open.forEach((o, i) => {
      const n = open[(i + 1) % open.length]!;
      const [a0, a1] = [o.a + o.half, n.a - n.half + (i === open.length - 1 ? 2 * Math.PI : 0)];
      if (a1 - a0 > 0.08) kerbRing(this.district, this.p, c.x, c.z, PLAZA.r, a0, a1);
    });
  }

  /** Benches facing the globe on the plaza's sides, and facing the sea on the promenade and along the walks; kids sit on them. */
  private benches(): void {
    for (const a of [83, -83, 180 - 25, -(180 - 25)]) this.bench(at(PLAZA, a * DEG, PLAZA.r - 1.4), PLAZA);
    for (const [q, to] of VIEWS) this.bench(q, to);
    for (const t of [-30, -20, 24, 34]) {
      const q = fromPolar(t * DEG, frontRadius(t * DEG) - 2.2);
      this.bench(q, fromPolar(t * DEG, 60));
    }
    // One to watch the swings from, one under the blossom.
    this.bench(at(PARK, 110 * DEG, SWING_BED + 2), PARK);
    this.bench(at(BLOSSOM, 0.5, 1.7), at(BLOSSOM, 0.5, 9));
  }

  private bench(q: UV, facing: UV): void {
    const face = Math.atan2(facing.v - q.v, facing.u - q.u);
    if (!this.model('town/stall-bench', q, SEAT, face + Math.PI / 2, { solid: true, pad: 0.3 })) return;
    const w = this.world(q);
    this.hangouts.push({ kind: 'sit', x: w.x, z: w.z, face: this.port.yaw + face, seat: SEAT });
  }

  /** The beach camp by the lagoon: a campfire with its logs and smoke, a tent, a rowboat drawn up on the sand, another out on the water. */
  private camp(): void {
    const { fire, tent, beached, boat } = CAMP;
    const toFire = Math.atan2(fire.v - tent.v, fire.u - tent.u);
    const canvas = campTent();
    this.raise('camp', this.stand({ ...tent, turn: toFire }, canvas.solid), this.stand({ ...tent, turn: toFire }, canvas.trim));
    this.take(tent, 1.3, true);
    this.model('nature/campfire_stones', fire, 0.22, 0, { detail: true, reach: 0.8 });
    const f = this.world(fire);
    this.smoke.push({ x: f.x, y: 0, z: f.z, kind: 'campfire' });
    for (const [a, sit] of [[20, true], [150, false], [260, true]] as const) {
      const q = at(fire, a * DEG, 1.5);
      this.model('nature/log', q, 0.35, a * DEG + Math.PI / 2, { solid: true, detail: true });
      if (sit) {
        const w = this.world(at(fire, a * DEG, 1.9));
        this.hangouts.push({ kind: 'sit', x: w.x, z: w.z, face: this.port.yaw + a * DEG + Math.PI });
      }
    }
    this.model('pirate/boat-row-small', beached, 0.9, 0.4, { solid: true, detail: true, y: 0 });
    const b = this.world(boat);
    this.life.push({ kind: 'boat', id: 'pirate/boat-row-small', x: b.x, y: WATER_Y - 0.15, z: b.z, yaw: this.port.yaw + 1.9, height: 1.1 });
  }

  /** The swings on their kerbed sand, their front to the plaza. */
  private park(): void {
    const face = bearing(PARK, PLAZA);
    const [c, r] = [this.world(PARK), SWING_BED + KERB.w];
    this.take(PARK, r, true);
    swingBed(this.district, this.p, c.x, c.z, this.port.yaw + face);
    kerbRing(this.district, this.p, c.x, c.z, SWING_BED, 0, 2 * Math.PI);
    for (const k of [0, Math.PI]) {
      const w = this.world(at(PARK, face + k, r + 0.6));
      this.hangouts.push({ kind: 'play', x: w.x, z: w.z, face: this.port.yaw + face + k + Math.PI });
    }
  }

  /** The vegetable garden: three rows of crops on dirt, a fence on the hill side, a big pot, a spot where kids play. */
  private garden(): void {
    const face = Math.atan2(PLAZA.v - GARDEN.v, PLAZA.u - GARDEN.u);
    const local = (dx: number, dz: number): UV => ({ u: GARDEN.u + Math.cos(face) * dz - Math.sin(face) * dx, v: GARDEN.v + Math.sin(face) * dz + Math.cos(face) * dx });
    const crops = ['nature/crop_pumpkin', 'nature/crops_cornStageC', 'nature/crop_carrot'];
    const plot = this.world(GARDEN);
    if (this.occ.hits(plot.x, plot.z, GARDEN.r)) return;
    // Rows and crops share the plot (no reach of their own); the plot is claimed whole once they stand.
    [-1.1, 0, 1.1].forEach((dz, k) => {
      this.model('nature/crops_dirtRow', local(0, dz), 0.05, face + Math.PI / 2, { detail: true, reach: 0, y: 0.01 });
      const crop = crops[k]!;
      for (const dx of [-1, 0, 1]) this.model(crop, local(dx, dz), crop.includes('corn') ? 1.3 : 0.55, this.random() * 6, { detail: true, minor: true, sway: true, reach: 0, y: 0.05 });
    });
    for (const dx of [-1, 0, 1]) this.model('nature/fence_simple', local(dx * 1.4, -2.1), 0.68, face + Math.PI / 2, { solid: true, detail: true, reach: 0.7 });
    this.model('nature/pot_large', local(-2.4, 1.6), 0.5, 0, { detail: true, minor: true });
    this.occ.add(plot.x, plot.z, GARDEN.r);
    const w = this.world(local(2.7, 0));
    this.hangouts.push({ kind: 'play', x: w.x, z: w.z, face: this.port.yaw + face - Math.PI / 2 });
  }

  /** Rock groups on the bare coast: the arm's head and back, the back lawn, behind the hill, the left side. */
  private rocks(): void {
    const put = (q: UV, y: number, r: number, h: number, look: StoneLook, detail = true): void => {
      const w = this.world(q);
      this.terrain.push({ geometry: seaStone(this.p, r, h, Math.round(this.random() * 6000), look).translate(w.x, y, w.z), solid: true, detail });
    };
    // Boulders where the cliff ends in the beach's sand.
    for (const [end, sea] of [[BEACH.from, 1], [BEACH.to, -2.4]] as const) for (const [turn, d, h] of [[0.5, 0.7, 2.9], [-0.4, 1.4, 1.7], [0.1, 2.4, 0.7]] as const) put(at(end, sea + turn, d), WATER_Y, h * 0.5, h, { wet: 0.35, plain: h < 1 }, false);
    // On the grass one with a green head, two small ones at its foot.
    for (const q of ROCKS) {
      const w = this.world(q);
      if (this.occ.hits(w.x, w.z, 0.9)) continue;
      this.take(q, 0.9, true);
      put(q, groundY(q), 0.85, 1.3 + this.random() * 0.6, { turf: true, lean: 0.15 });
      const turn = this.random() * 6;
      for (const k of [0, 2.2]) put(at(q, turn + k, 1.15 + this.random() * 0.3), groundY(q), 0.36 + this.random() * 0.14, 0.34 + this.random() * 0.2, { sides: 5, plain: true });
    }
  }

  /** The old blossom tree on the green by the hall, and the groves. */
  private trees(): void {
    const plant = (q: UV, stand: (x: number, y: number, z: number) => { x: number; z: number }[]): void => {
      const w = this.world(q);
      for (const t of stand(w.x, groundY(q), w.z)) {
        this.trunks.push({ ...q, ...t });
        this.occ.add(t.x, t.z, 0.6);
        this.obstacles.push({ ...t, r: 0.45 });
      }
    };
    plant(BLOSSOM, (x, y, z) => plantTrees(this.district, blossomTree(7), x, y, z));
    for (const g of GROVES) plant(g, (x, y, z) => {
      const [kind, stand] = [g.kind ?? 'oak', plantGrove(this.district, g.kind ?? 'oak', x, y, z)] as const;
      this.leafy.push(...stand.map((t, i) => ({ ...t, y, pine: kind === 'fir', h: GROVE_H[i]!, sheds: sheds(kind) })));
      return stand;
    });
  }

  /** Flower beds either side of every house's door, and the shops' ways, a colour to each. */
  private flowers(): void {
    const either = (q: UV, face: number, out: number, side: number, r: number, colour: number): void => {
      for (const s of [-1, 1]) {
        const bed = at(at(q, face, out), face + Math.PI / 2, s * side);
        if (this.free(bed, r)) this.beds.push({ ...bed, r, colour });
      }
    };
    [HOUSES.story, HOUSES.weather].forEach((h, k) => either(h, h.turn, h.door - 0.6, 1.9, 0.7, QUARTERS[k]!));
    DOOR_WALKS.forEach(([a, b], k) => either(b, bearing(b, a), 1.1, DOOR_HALF + 1.1, 0.7, QUARTERS[k * 2]!));
  }

  /** What the town's level ground grows: round all that stands on it, clear of the hill, the sand, the quay and every door. */
  private green(): Meadow {
    const shape = hubShape(this.port);
    const flat = (q: UV): { x: number; z: number } => this.world(q);
    const line = (a: UV, b: UV): Segment => ({ ax: flat(a).x, az: flat(a).z, bx: flat(b).x, bz: flat(b).z });
    const mid = PROMENADE.depth / 2;
    const front = Array.from({ length: 9 }, (_, i) => PROMENADE.from + ((PROMENADE.to - PROMENADE.from) * i) / 8).map((t) => fromPolar(t, frontRadius(t) - mid));
    return {
      ...this.meadow({ ...toPort(this.port, shape.x, shape.z) }, shape.radius, 0, lawnGrid(this.port)),
      walks: [
        ...STREETS.map(([a, b]) => ({ ...line(a, b), half: STREET_HALF })),
        ...DOOR_WALKS.map(([a, b]) => ({ ...line(a, b), half: DOOR_HALF })),
        { ...line(STAGE, at(STAGE, STAGE.turn, rowR(2) + 1.4)), half: 0.9 },
        ...WALKS.flatMap((w) => w.slice(1).map((q, i) => ({ ...line(w[i]!, q), half: WALK.half + WALK.trim }))),
        ...front.slice(1).map((q, i) => ({ ...line(front[i]!, q), half: mid })),
        { ...line({ u: (APRON.u0 + APRON.u1) / 2, v: -APRON.half }, { u: (APRON.u0 + APRON.u1) / 2, v: APRON.half }), half: (APRON.u1 - APRON.u0) / 2 },
      ],
      slabs: Object.values(HOUSES).map((h) => line(h, at(h, h.turn, h.door + 0.6))),
      stones: [...this.stones(0), { ...flat(STAGE), r: THEATRE.r + 1.6 }, { ...flat(PLAZA), r: PLAZA.r + KERB.w }, { ...flat(MAZE), r: MAZE.r + 0.2 }, { ...flat(STUMP), r: STUMP_SIZE.out }, ...HEADS.map((d) => ({ ...flat(d), r: d.r })), { ...flat(TIERS[0]!), r: TIERS[0]!.r + 0.1 }],
    };
  }

  /** What terrace `k` grows: its edge, the way up from its stair to its middle left mown. */
  private terrace(k: number): Meadow {
    const t = TIERS[k]!;
    const up = TIERS[k + 1];
    const from = stairTop(STAIRS[k]!);
    const to = up ? at(stairTop(STAIRS[k + 1]!), STAIRS[k + 1]!.phi, 2.6) : at(from, STAIRS[k]!.phi, -14);
    const [a, b] = [this.world(from), this.world(to)];
    return {
      ...this.meadow(t, t.r, t.y, { rim: t.r, at: 0, edge: -t.r, radius: t.r }), parts: 2,
      slabs: [{ ax: a.x, az: a.z, bx: b.x, bz: b.z }],
      stones: [...this.stones(t.y), ...(up ? [{ ...this.world(up), r: up.r + 0.1 }] : [{ ...this.world({ u: t.u + TOWER_Z, v: t.v }), r: PAVED }])],
    };
  }

  /** A lawn round `c` at height `y`, with the trunks and beds on it. */
  private meadow(c: UV, radius: number, y: number, lawn: NonNullable<Meadow['lawn']>): Meadow {
    const mine = (q: UV): boolean => groundY(q) === y;
    return {
      ...this.world(c), y, radius, angle: 0, plots: [], walks: [], slabs: [], ends: [], water: [], stones: [], gate: this.world({ u: 0, v: 0 }), lawn,
      trunks: this.trunks.filter(mine).map(({ x, z }) => ({ x, z })),
      beds: this.beds.filter(mine).map((q) => ({ ...this.world(q), r: q.r, colour: q.colour })),
    };
  }

  /** What stands on the ground at height `y`, but for the trunks. */
  private stones(y: number): Obstacle[] {
    return this.obstacles.filter((o) => groundY(toPort(this.port, o.x, o.z)) === y && !this.trunks.some((t) => t.x === o.x && t.z === o.z));
  }

  /** Pennants waving at the promenade's ends. */
  private flags(): void {
    for (const t of [PROMENADE.from + 2 * DEG, PROMENADE.to - 2 * DEG]) {
      const q = fromPolar(t, frontRadius(t) - 1.4);
      const w = this.world(q);
      this.take(q, 0.4, true);
      this.life.push({ kind: 'flag', id: '', x: w.x, y: 0.07, z: w.z, yaw: this.port.yaw, height: 3.4 });
    }
  }

  /** A cat by the plaza, a dog by the swings, butterflies over the beds and the maze's treasure, ducks on the lagoon. */
  private creatures(): void {
    const put = (kind: Critter['kind'], q: UV, y: number, r: number): void => {
      const w = this.world(q);
      this.critters.push({ kind, x: w.x, y, z: w.z, r });
    };
    put('cat', at(PLAZA, 120 * DEG, PLAZA.r + 2.4), 0, 1.6);
    put('dog', at(PARK, 90 * DEG, 2.5), 0, 2);
    put('butterfly', at(PARK, 0, 1.3), 1.4, 2.2);
    put('butterfly', at(PLAZA, -60 * DEG, PLAZA.r + 1.8), 1.4, 2.4);
    put('butterfly', MAZE, 2.2, 1.8);
    for (const q of [{ u: -4, v: 29.5 }, { u: 18, v: 31 }]) put('duck', q, WATER_Y, 2.2);
  }

  /** The walks kids stroll: the streets, the walks beyond the town, and the promenade in chords along its middle. */
  private walks(): void {
    const seg = (a: UV, b: UV): Segment => {
      const wa = this.world(a);
      const wb = this.world(b);
      return { ax: wa.x, az: wa.z, bx: wb.x, bz: wb.z };
    };
    for (const [a, b] of STREETS) this.paths.push(seg(a, b));
    for (const w of WALKS) for (let i = 3; i < w.length; i += 3) this.paths.push(seg(w[i - 3]!, w[i]!));
    const mid = (PROMENADE.lip + PROMENADE.depth) / 2;
    const n = 6;
    for (let k = 0; k < n; k++) {
      const t0 = PROMENADE.from + ((PROMENADE.to - PROMENADE.from) * k) / n;
      const t1 = PROMENADE.from + ((PROMENADE.to - PROMENADE.from) * (k + 1)) / n;
      this.paths.push(seg(fromPolar(t0, frontRadius(t0) - mid), fromPolar(t1, frontRadius(t1) - mid)));
    }
  }

  /** Whether `q` is open ground for a prop of reach `r`: on the island, off the paving, stairs, harbour, cliffs, sand and fixtures. */
  private free(q: UV, r: number): boolean {
    if (Math.min(coastIn(q) - 1.2, lawnIn(q) - 0.4) < r) return false;
    if (WALKS.some((w) => w.some((p) => distance(p, q) < WALK.half + 1.3 + r))) return false;
    if (q.u > -8 && Math.abs(q.v) < 13) return false;
    if (Math.hypot(q.u - PLAZA.u, q.v - PLAZA.v) < PLAZA.r + r + 0.6) return false;
    const theta = bearing(CENTRE, q);
    if (theta > PROMENADE.from - 3 * DEG && theta < PROMENADE.to + 3 * DEG && Math.abs(distance(CENTRE, q) - frontRadius(theta) + PROMENADE.depth / 2) < PROMENADE.depth / 2 + r + 0.5) return false;
    if (STREETS.some(([a, b]) => segment(q, a, b) < STREET_HALF + r + 0.5)) return false;
    if (q.u > APRON.u0 - r - 0.5 && q.u < APRON.u1 + r + 0.5 && Math.abs(q.v) < APRON.half + r + 0.5) return false;
    const w = this.world(q);
    if (this.keep.some((b) => inBox(b, w.x, w.z, r + 0.6))) return false;
    // Level ground: wholly on a terrace's top, or clear of every terrace's cliff foot.
    const y = groundY(q);
    for (let k = 0; k < TIERS.length; k++) {
      const t = TIERS[k]!;
      const d = Math.hypot(q.u - t.u, q.v - t.v);
      if (t.y === y && d > t.r - r - 0.4) return false;
      if (t.y > y && d < t.r + r + 0.5) return false;
    }
    return true;
  }

  /** A kit model at `q` (ground height unless `y`), its front turned `face` off the harbour axis; false when its ground is taken. */
  private model(id: string, q: UV, h: number, face: number, o: { solid?: boolean; detail?: boolean; sway?: boolean; tint?: number; roof?: number; minor?: boolean; reach?: number; pad?: number; y?: number } = {}): boolean {
    const f = FOOT[id];
    const reach = o.reach ?? (f ? (f.r * h) / f.h : 0.5);
    const w = this.world(q);
    if (this.occ.hits(w.x, w.z, reach + (o.pad ?? 0))) return false;
    this.occ.add(w.x, w.z, reach);
    if (o.solid) this.obstacles.push({ x: w.x, z: w.z, r: reach });
    this.placements.push({
      id,
      x: w.x,
      y: o.y ?? groundY(q),
      z: w.z,
      yaw: this.port.yaw + face,
      height: h,
      solid: o.solid ?? false,
      detail: o.detail ?? false,
      ...(o.sway ? { sway: true } : {}),
      ...(o.tint !== undefined ? { tint: o.tint } : {}),
      ...(o.roof !== undefined ? { roof: o.roof } : {}),
      ...(o.minor ? { minor: true } : {}),
    });
    return true;
  }

  /** Ground taken by something the town does not place itself (a fixture, the harbour light); `solid` ones are walked round. */
  private take(q: UV, r: number, solid: boolean): void {
    const w = this.world(q);
    this.occ.add(w.x, w.z, r);
    if (solid) this.obstacles.push({ x: w.x, z: w.z, r });
  }
}

/** The point `d` metres from `c` at bearing `a` (radians off the harbour axis). */
function at(c: UV, a: number, d: number): UV {
  return { u: c.u + Math.cos(a) * d, v: c.v + Math.sin(a) * d };
}

/** The point `d` m to the right of `q` for one who goes along `a`. */
const beside = (q: UV, a: number, d: number): UV => at(q, a + Math.PI / 2, d);

/** The bearing (radians off the harbour axis) from a to b. */
const bearing = (a: UV, b: UV): number => Math.atan2(b.v - a.v, b.u - a.u);
const distance = (a: UV, b: UV): number => Math.hypot(b.u - a.u, b.v - a.v);

/** Distance from `q` to the segment a-b. */
function segment(q: UV, a: UV, b: UV): number {
  const du = b.u - a.u;
  const dv = b.v - a.v;
  const t = Math.max(0, Math.min(1, ((q.u - a.u) * du + (q.v - a.v) * dv) / (du * du + dv * dv)));
  return Math.hypot(q.u - a.u - du * t, q.v - a.v - dv * t);
}
