import type { BufferGeometry } from 'three';
import type { HomeIsland } from '../boot/sea';
import { portPoint, type Harbour } from '../sea/ports';
import { chimney } from '../world/chimney';
import { paintPlace, playground, WATER_Y, type Critter, type District, type Dressing, type Hangout, type LifeSpot, type Obstacle, type Placement, type Segment, type TerrainPart } from '../world/dressing';
import type { WorldLayout } from '../world/layout';
import type { LookPalette } from '../world/look';
import FOOTPRINTS from '../world/model-footprints.json';
import { Occupancy } from '../world/occupancy';
import { seededRandom } from '../world/random';
import type { SmokeSource } from '../world/smoke';
import { inBox, stairBoxes, type StairBox } from '../world/stair';
import { buildHill } from './hub-island-hill';
import { beachDepth, hubLand } from './hub-island-land';
import { APRON, AVENUE, CAMP, coastRadius, fromPolar, GARDEN, GROVES, groundY, HOUSES, LIGHTHOUSE, MARKET, MARKET_FACE, PARK, PLAZA, polar, PROMENADE, STREETS, STREET_HALF, TIERS, tierRadius, type UV } from './hub-island-plan';
import { roughModels, roughParts } from './hub-rough';
import { houseSpot, PLOTS, roughTown } from './hub-rough-town';
import { DOORSTEP, FIXTURES, HALL_R, HUB_ISLAND_R, LOGO_SCALE, SHOPS, shopDiscs, shopDoor } from './hub-layout';

const FOOT = FOOTPRINTS as Readonly<Record<string, { readonly h: number; readonly r: number }>>;
const DEG = Math.PI / 180;
const TREES: readonly (readonly [string, number])[] = [['nature/tree_oak', 4.4], ['nature/tree_default', 5], ['nature/tree_detailed', 4.8], ['nature/tree_pineRoundA', 4.6], ['town/tree-high-round', 5.6], ['nature/tree_fat', 3.8], ['suburb/tree-large', 5.2]];
const FLOWERS = ['nature/flower_redA', 'nature/flower_yellowA', 'nature/flower_purpleA', 'nature/flower_redB', 'nature/flower_yellowB', 'nature/flower_purpleC'];
const BUSHES = ['nature/plant_bushDetailed', 'nature/plant_bushLarge'];
const LEAF_TINT = 0xc8eaa0;
const ROCK_TINT = 0xf0e2f4;
/** Ground (m) a tree's trunk takes, and the room kept between crowns. */
const TRUNK = 0.4;
const CROWN = 2.1;
/** The lighthouse's plinth reach (m) and its top over the hill (the pennant's foot). */
const LIGHT_FOOT = 4.4;
const LIGHT_TOP = 18.9;
/** The golden angle: a grove's trees on a sunflower spiral, evenly spread at any count. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** Seats (m) of a bench. */
const SEAT = 0.55;

/** The hub's own island: a bigger harbour town with its own coast, hill and lighthouse, built by plan instead of the course designer. */
export function hubIsland(): HomeIsland {
  return {
    radius: HUB_ISLAND_R,
    land: (port) => hubLand(port),
    design: (layout, port, p) => new Town(port, p).build(layout),
  };
}

/** The town's dressing: houses round the plaza, lamps, benches, the beach camp, the park, trees and flowers, life and walks. */
class Town {
  private readonly placements: Placement[] = [];
  private readonly terrain: TerrainPart[] = [];
  private readonly obstacles: Obstacle[] = [];
  private readonly occ = new Occupancy();
  /** Tree crowns placed, kept apart from each other. */
  private readonly crowns = new Occupancy();
  private readonly critters: Critter[] = [];
  private readonly hangouts: Hangout[] = [];
  private readonly smoke: SmokeSource[] = [];
  private readonly life: LifeSpot[] = [];
  private readonly paths: Segment[] = [];
  private readonly random = seededRandom(0x40b15e);
  private readonly world: (q: UV) => { x: number; z: number };
  private keep: StairBox[] = [];

  constructor(
    private readonly port: Harbour,
    private readonly p: LookPalette,
  ) {
    this.world = (q) => portPoint(port, q.u, q.v);
  }

  build(layout: WorldLayout): Dressing {
    const hill = buildHill(this.port, this.p);
    this.terrain.push(...hill.terrain);
    this.keep = hill.stairs.flatMap((s) => Object.values(stairBoxes(s)));
    this.fixtures();
    this.lamps();
    this.benches();
    this.camp();
    this.park();
    this.garden();
    const town = this.rough();
    this.trees();
    this.flowers();
    this.flags();
    this.creatures();
    this.walks();
    this.ground();
    const district: District = { island: layout.hubs[0]!, placements: this.placements, terrain: this.terrain, glow: [...hill.glow, ...town], blockers: [] };
    const light = this.world(LIGHTHOUSE);
    const start = portPoint(this.port, -3, 0);
    return {
      districts: [district],
      life: this.life,
      paths: this.paths,
      obstacles: this.obstacles,
      bridges: [],
      spans: [],
      critters: this.critters,
      hangouts: this.hangouts,
      smoke: this.smoke,
      sails: [],
      landmarks: [{ theme: 'hub', x: light.x, z: light.z, y: TIERS[1]!.y, reach: LIGHT_FOOT, top: TIERS[1]!.y + LIGHT_TOP }],
      stairs: hill.stairs,
      lawns: TIERS.map((t) => ({ ...this.world(t), r: t.r, h: t.y })),
      lookouts: [],
      kerbs: [],
      focus: light,
      start: { ...start, face: this.port.yaw + Math.PI },
      occupancy: this.occ,
      hall: null,
      monument: null,
      draws: [],
    };
  }

  /** The fixtures' ground (board, plinths, hall, gateway posts, globe, the shops and their doorsteps) and the lighthouse: taken, and walked round. */
  private fixtures(): void {
    const { logo, treasury, hall, ...one } = FIXTURES;
    for (const s of [...Object.values(one), ...treasury]) this.take(s, s.clear, true);
    this.take(hall, HALL_R + 0.4, true);
    for (const k of [-1, 1]) this.take({ u: logo.u, v: logo.v + k * 6.4 * LOGO_SCALE }, logo.clear, true);
    this.take(LIGHTHOUSE, LIGHT_FOOT, true);
    for (const shop of Object.values(SHOPS)) {
      for (const d of shopDiscs(shop)) this.take(d, d.r, true);
      this.take(shopDoor(shop), DOORSTEP, false);
    }
  }

  /** The kit houses, doors to the plaza, roofs in the Mooblox colours; some with a smoking chimney. */
  protected houses(): void {
    for (const h of HOUSES) {
      const yaw = this.port.yaw + h.face + Math.PI;
      if (!this.model(h.id, h, h.h, h.face + Math.PI, { solid: true, roof: h.roof })) continue;
      const w = this.world(h);
      const stack = chimney(h.id, FOOT[h.id]!.h, h.h, w.x, w.z, yaw, this.p);
      if (!stack) continue;
      for (const part of stack.parts) this.terrain.push({ geometry: paintPlace(part.geometry, part.color, stack.x, stack.y + part.y, stack.z, yaw), solid: false, detail: false });
      if (this.random() < 0.6) this.smoke.push({ ...stack.smoke, kind: 'chimney' });
    }
  }

  /** Lanterns round the plaza's rim between its openings, and along the promenade's inland edge. */
  private lamps(): void {
    for (const a of [70, 96, 166, -70, -96, -166]) this.model('town/lantern', at(PLAZA, a * DEG, PLAZA.r + 0.7), 2.6, 0, { solid: true, detail: true, reach: 0.3 });
    for (let t = PROMENADE.from + 4 * DEG; t <= PROMENADE.to - 2 * DEG; t += 9 * DEG) {
      const q = fromPolar(t, coastRadius(t) - PROMENADE.depth + 0.5);
      if (q.u > -9 && Math.abs(q.v) < 9) continue;
      this.model('town/lantern', q, 2.6, 0, { solid: true, detail: true, reach: 0.3, pad: 0.6 });
    }
  }

  /** Benches facing the globe on the plaza's sides, and facing the sea on the promenade; kids sit on them. */
  private benches(): void {
    for (const a of [83, -83, 180 - 25, -(180 - 25)]) this.bench(at(PLAZA, a * DEG, PLAZA.r - 1.4), PLAZA);
    for (const t of [-30, -20, 24, 34]) {
      const q = fromPolar(t * DEG, coastRadius(t * DEG) - 2.2);
      this.bench(q, fromPolar(t * DEG, 60));
    }
    // Park benches round its lawn, facing its middle.
    for (const a of [40, 200]) this.bench(at(PARK, a * DEG, PARK.r - 1.2), PARK);
  }

  private bench(q: UV, facing: UV): void {
    const face = Math.atan2(facing.v - q.v, facing.u - q.u);
    if (!this.model('town/stall-bench', q, SEAT, face + Math.PI / 2, { solid: true, pad: 0.3 })) return;
    const w = this.world(q);
    this.hangouts.push({ kind: 'sit', x: w.x, z: w.z, face: this.port.yaw + face, seat: SEAT });
  }

  /** The beach camp in the cove: a campfire with its logs and smoke, a tent, a rowboat drawn up on the sand, another out on the water. */
  private camp(): void {
    const { fire, tent, beached, boat } = CAMP;
    const toFire = Math.atan2(fire.v - tent.v, fire.u - tent.u);
    this.model('nature/tent_smallOpen', tent, 1.5, toFire, { solid: true, detail: true });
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
    this.model('pirate/boat-row-small', beached, 0.9, 1.1, { solid: true, detail: true, y: 0 });
    for (const [du, dv, id, h] of [[-1.6, 1.6, 'pirate/barrel', 0.8], [-2.3, 0.6, 'pirate/crate', 0.8]] as const) this.model(id, { u: beached.u + du, v: beached.v + dv }, h, this.random() * 6, { solid: true, detail: true });
    const b = this.world(boat);
    this.life.push({ kind: 'boat', id: 'pirate/boat-row-small', x: b.x, y: WATER_Y - 0.15, z: b.z, yaw: this.port.yaw - 0.6, height: 1.1 });
  }

  /** The park by the left inlet: a swing and a slide kids play on, flower beds, a sign, and a ring of trees. */
  private park(): void {
    const toPlaza = Math.atan2(PLAZA.v - PARK.v, PLAZA.u - PARK.u);
    for (const [kind, a, d] of [[0, toPlaza + 1.1, 2.6], [1, toPlaza - 1.3, 2.4]] as const) {
      const q = at(PARK, a, d);
      const piece = playground(kind, 0xe0844f, 0x2fa39a, this.p.wood);
      this.structure(q, a + Math.PI / 2, piece.r, piece.parts);
      const w = this.world(at(q, a + Math.PI, piece.r + 0.6));
      this.hangouts.push({ kind: 'play', x: w.x, z: w.z, face: this.port.yaw + a });
    }
    for (let k = 0; k < 4; k++) {
      const a = toPlaza + Math.PI + (k - 1.5) * 0.5;
      this.model(FLOWERS[k % FLOWERS.length]!, at(PARK, a, 2.2), 0.55, this.random() * 6, { detail: true, minor: true, sway: true, reach: 0.3 });
    }
    const sign = at(PARK, -150 * DEG, PARK.r - 0.6);
    this.model('nature/sign', sign, 1.2, Math.atan2(PLAZA.v - sign.v, PLAZA.u - sign.u), { solid: true, detail: true });
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * 2 * Math.PI + 0.9;
      this.tree(at(PARK, a, PARK.r + 1.6 + this.random() * 1.2));
    }
  }

  /** The harbour market: a red and a green stall side by side, a cart, barrels, crates and banners, stools kids sit on. */
  protected market(): void {
    const face = Math.atan2(MARKET_FACE.v - MARKET.v, MARKET_FACE.u - MARKET.u);
    const local = (dx: number, dz: number): UV => ({ u: MARKET.u + Math.cos(face) * dz - Math.sin(face) * dx, v: MARKET.v + Math.sin(face) * dz + Math.cos(face) * dx });
    for (const [id, dx] of [['town/stall-red', -1.5], ['town/stall-green', 1.5]] as const) this.model(id, local(dx, 0), 2.6, face + Math.PI, { solid: true });
    // Goods with their own footprints (m): the cart's wheels, a barrel, a crate, a banner's pole.
    const goods: readonly (readonly [string, number, number, number, number])[] = [['town/cart', -4.2, -1.4, 1.1, 1.1], ['pirate/barrel', 3.6, 0.5, 0.8, 0.45], ['pirate/crate', 3.9, -1.0, 0.8, 0.55], ['pirate/barrel', -3.4, 1.0, 0.8, 0.45], ['town/banner-red', -3.1, 2.1, 2.4, 0.3], ['town/banner-green', 3.1, 2.1, 2.4, 0.3]];
    for (const [id, dx, dz, h, reach] of goods) this.model(id, local(dx, dz), h, face + this.random() * 0.6, { solid: true, detail: true, reach });
    for (const dx of [-1.5, 1.5]) {
      const q = local(dx, -1.9);
      if (!this.model('town/stall-stool', q, 0.45, this.random() * 6, { detail: true, minor: true })) continue;
      const w = this.world(q);
      this.hangouts.push({ kind: 'sit', x: w.x, z: w.z, face: this.port.yaw + face + Math.PI, seat: 0.45 });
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

  /** Own-built solid geometry (the playground kit) at `q`, turned `face` off the harbour axis, claiming one footprint of radius `r`. */
  private structure(q: UV, face: number, r: number, parts: readonly (readonly [BufferGeometry, number, number, number, number])[]): void {
    const w = this.world(q);
    this.occ.add(w.x, w.z, r + 0.2);
    this.obstacles.push({ x: w.x, z: w.z, r });
    const yaw = this.port.yaw + face;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    for (const [g, colour, px, py, pz] of parts) this.terrain.push({ geometry: paintPlace(g, colour, w.x + px * c + pz * s, py, w.z - px * s + pz * c, yaw), solid: true, detail: false });
  }

  /** ROUGH: the new land's places. */
  private rough(): BufferGeometry[] {
    const night = typeof location === 'undefined' ? false : /night=1/.test(location.search);
    const town = roughTown(this.port, this.p, night ? 3 : 0);
    for (const geometry of [...town.solid, ...town.panes]) this.terrain.push({ geometry, solid: true, detail: false });
    for (const s of Object.values(PLOTS)) this.take(s, 3.9, true);
    this.take(houseSpot('kettle', 4.6, 0), 1.2, true);
    const spout = this.world(town.steam);
    this.smoke.push({ x: spout.x, y: town.steam.y, z: spout.z, kind: 'chimney' });
    for (const geometry of roughParts(this.port, this.p)) this.terrain.push({ geometry, solid: true, detail: false });
    for (const [id, u, v, h, yaw] of roughModels()) this.model(id, { u, v }, h, yaw, { solid: true, sway: true, y: groundY({ u, v }), tint: LEAF_TINT, reach: TRUNK });
    return town.glow;
  }

  /** Rock groups on the bare coast: the left inlet, the hill's seaward flank, the cove's horns. */
  protected rocks(): void {
    const groups: readonly (readonly [number, number])[] = [[-112, 2.2], [-100, 2.6], [-140, 2.4], [168, 2.4], [-172, 2.6], [108, 2.2], [48, 1.8]];
    for (const [deg, inset] of groups) {
      const t = deg * DEG;
      const q = fromPolar(t, coastRadius(t) - inset);
      const big = this.random() < 0.5 ? 'nature/rock_tallA' : 'nature/rock_tallB';
      this.model(big, q, 1.4 + this.random() * 0.8, this.random() * 6, { solid: true, detail: true, tint: ROCK_TINT, y: groundY(q) });
      for (let k = 0; k < 2; k++) {
        const r = fromPolar(t + (this.random() - 0.5) * 0.09, coastRadius(t) - inset + (this.random() - 0.3) * 1.6);
        this.model(this.random() < 0.5 ? 'nature/rock_largeA' : 'nature/rock_largeC', r, 0.5 + this.random() * 0.3, this.random() * 6, { detail: true, tint: ROCK_TINT, minor: true });
      }
    }
  }

  /** Trees by plan: the groves filled from the middle out, then street trees along the streets; none on the paving or in the view up to the lighthouse. */
  private trees(): void {
    for (const g of GROVES) {
      const tries = g.n * 4;
      for (let k = 0, placed = 0; k < tries && placed < g.n; k++) if (this.tree(at(g, k * GOLDEN, g.r * Math.sqrt((k + 0.5) / tries)))) placed++;
    }
    for (const [a, b] of STREETS) {
      const len = Math.hypot(b.u - a.u, b.v - a.v);
      const du = (b.u - a.u) / len;
      const dv = (b.v - a.v) / len;
      for (let t = AVENUE.step / 2; t < len; t += AVENUE.step) for (const side of [-1, 1]) this.tree({ u: a.u + du * t - dv * side * AVENUE.off, v: a.v + dv * t + du * side * AVENUE.off });
    }
  }

  private tree(q: UV): boolean {
    if (!this.free(q, CROWN * 0.6, true) || this.crowns.hits(this.world(q).x, this.world(q).z, CROWN)) return false;
    // Nothing stands before a house's front.
    for (const s of Object.values(PLOTS)) if (segment(q, s, { u: s.to[0], v: s.to[1] }) < 3.6) return false;
    // The sightline from the quay up the axis to the lighthouse stays open.
    if (Math.abs(q.v - LIGHTHOUSE.v * ((q.u - 0) / (LIGHTHOUSE.u - 0))) < 4.5 && q.u > LIGHTHOUSE.u) return false;
    const [id, h] = TREES[Math.floor(this.random() * TREES.length)]!;
    if (!this.model(id, q, h * (0.85 + this.random() * 0.3), this.random() * 6, { solid: true, sway: true, tint: LEAF_TINT, reach: TRUNK })) return false;
    const w = this.world(q);
    this.crowns.add(w.x, w.z, 0.01);
    return true;
  }

  /** Flower beds by plan: either side of every house's and shop's door, round the plaza's rim, ringing the lighthouse, along the promenade's inland edge; every third with a bush. */
  private flowers(): void {
    let k = 0;
    const bed = (q: UV): void => {
      if (!this.free(q, 0.6, true)) return;
      const bush = k % 3 === 2;
      this.model(bush ? BUSHES[k % BUSHES.length]! : FLOWERS[k % FLOWERS.length]!, q, bush ? 0.9 : 0.55, k, { detail: true, minor: !bush, sway: true, reach: 0.2 });
      for (const a of [0.7, 2.8]) this.model(FLOWERS[(k + 1) % FLOWERS.length]!, at(q, a + k, 0.5), 0.5, k + a, { detail: true, minor: true, sway: true, reach: 0.2 });
      k++;
    };
    const beside = (q: UV, face: number, out: number, side: number): void => {
      for (const s of [-1, 1]) bed(at(at(q, face, out), face + Math.PI / 2, s * side));
    };
    for (const s of Object.values(PLOTS)) beside(s, Math.atan2(s.to[1] - s.v, s.to[0] - s.u), 3.4, 2.6);
    for (const shop of Object.values(SHOPS)) beside(shopDoor(shop), shop.turn, -0.4, 2.1);
    for (const a of [40, -40, 130, -130]) bed(at(PLAZA, a * DEG, PLAZA.r + 1.5));
    for (let a = 30; a < 360; a += 60) bed(at(LIGHTHOUSE, a * DEG, LIGHT_FOOT + 1));
    for (let t = PROMENADE.from + 8.5 * DEG; t < PROMENADE.to; t += 9 * DEG) bed(fromPolar(t, coastRadius(t) - PROMENADE.depth - 1.4));
  }

  /** Pennants waving at the promenade's ends and over the lighthouse. */
  private flags(): void {
    for (const t of [PROMENADE.from + 2 * DEG, PROMENADE.to - 2 * DEG]) {
      const q = fromPolar(t, coastRadius(t) - 1.4);
      const w = this.world(q);
      this.take(q, 0.4, true);
      this.life.push({ kind: 'flag', id: 'pirate/flag-pennant', x: w.x, y: 0.07, z: w.z, yaw: this.port.yaw, height: 3.4 });
    }
  }

  /** A cat by the plaza, a dog in the park, butterflies over the beds, ducks in the cove, a buoy off the beach. */
  private creatures(): void {
    const put = (kind: Critter['kind'], q: UV, y: number, r: number): void => {
      const w = this.world(q);
      this.critters.push({ kind, x: w.x, y, z: w.z, r });
    };
    put('cat', at(PLAZA, 120 * DEG, PLAZA.r + 2.4), 0, 1.6);
    put('dog', at(PARK, 90 * DEG, 2.5), 0, 2);
    put('butterfly', at(PARK, 0, 1.3), 1.4, 2.2);
    put('butterfly', at(PLAZA, -60 * DEG, PLAZA.r + 1.8), 1.4, 2.4);
    put('butterfly', { u: -47, v: 9 }, TIERS[0]!.y + 1.4, 2.2);
    for (const deg of [70, 92]) put('duck', fromPolar(deg * DEG, coastRadius(deg * DEG) + 6), WATER_Y, 2.2);
    const b = this.world(fromPolar(84 * DEG, coastRadius(84 * DEG) + 12));
    this.life.push({ kind: 'buoy', id: 'buoy', x: b.x, y: WATER_Y, z: b.z, yaw: 0, height: 1 });
  }

  /** The walks kids stroll: the streets, and the promenade in chords along its middle. */
  private walks(): void {
    const seg = (a: UV, b: UV): Segment => {
      const wa = this.world(a);
      const wb = this.world(b);
      return { ax: wa.x, az: wa.z, bx: wb.x, bz: wb.z };
    };
    for (const [a, b] of STREETS) this.paths.push(seg(a, b));
    const mid = (PROMENADE.lip + PROMENADE.depth) / 2;
    const n = 6;
    for (let k = 0; k < n; k++) {
      const t0 = PROMENADE.from + ((PROMENADE.to - PROMENADE.from) * k) / n;
      const t1 = PROMENADE.from + ((PROMENADE.to - PROMENADE.from) * (k + 1)) / n;
      this.paths.push(seg(fromPolar(t0, coastRadius(t0) - mid), fromPolar(t1, coastRadius(t1) - mid)));
    }
  }

  /** Ground no tuft grows on: the paving, the beach, and the water inside the island's round reach. */
  private ground(): void {
    const add = (q: UV, r: number): void => {
      const w = this.world(q);
      this.occ.add(w.x, w.z, r);
    };
    add(PLAZA, PLAZA.r + 0.3);
    for (let t = PROMENADE.from; t <= PROMENADE.to; t += 4 * DEG) add(fromPolar(t, coastRadius(t) - PROMENADE.depth / 2), PROMENADE.depth / 2 + 0.6);
    for (let u = APRON.u0; u <= APRON.u1; u += 2) for (let v = -APRON.half; v <= APRON.half; v += 2) add({ u, v }, 1.5);
    for (let t = 0; t < 2 * Math.PI; t += 2 * DEG) {
      const c = coastRadius(t);
      for (let d = c - beachDepth(t) + 1.6; d < HUB_ISLAND_R + 2; d += 2.4) add(fromPolar(t, d), 1.6);
    }
  }

  /** Whether `q` is open ground for a prop of reach `r`: on the island, off the paving, stairs, harbour, cliffs, sand and fixtures. */
  private free(q: UV, r: number, lawn = false): boolean {
    const { theta, rho } = polar(q);
    if (rho > coastRadius(theta) - r - 1.2) return false;
    if (lawn && rho > coastRadius(theta) - beachDepth(theta) - r - 0.4) return false;
    if (q.u > -8 && Math.abs(q.v) < 13) return false;
    if (Math.hypot(q.u - PLAZA.u, q.v - PLAZA.v) < PLAZA.r + r + 0.6) return false;
    if (theta > PROMENADE.from - 3 * DEG && theta < PROMENADE.to + 3 * DEG && rho > coastRadius(theta) - PROMENADE.depth - r - 0.5) return false;
    if (STREETS.some(([a, b]) => segment(q, a, b) < STREET_HALF + r + 0.5)) return false;
    if (q.u > APRON.u0 - r - 0.5 && q.u < APRON.u1 + r + 0.5 && Math.abs(q.v) < APRON.half + r + 0.5) return false;
    const w = this.world(q);
    if (this.keep.some((b) => inBox(b, w.x, w.z, r + 0.6))) return false;
    // Level ground: wholly on a terrace's top, or clear of every terrace's cliff foot.
    const y = groundY(q);
    for (let k = 0; k < TIERS.length; k++) {
      const t = TIERS[k]!;
      const d = Math.hypot(q.u - t.u, q.v - t.v);
      const edge = tierRadius(k, Math.atan2(q.v - t.v, q.u - t.u));
      if (t.y === y && d > edge - r - 0.4) return false;
      if (t.y > y && d < edge + r + 0.5) return false;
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

  /** Ground taken by something the town does not place itself (a fixture, the lighthouse); `solid` ones are walked round. */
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

/** Distance from `q` to the segment a-b. */
function segment(q: UV, a: UV, b: UV): number {
  const du = b.u - a.u;
  const dv = b.v - a.v;
  const t = Math.max(0, Math.min(1, ((q.u - a.u) * du + (q.v - a.v) * dv) / (du * du + dv * dv)));
  return Math.hypot(q.u - a.u - du * t, q.v - a.v - dv * t);
}
