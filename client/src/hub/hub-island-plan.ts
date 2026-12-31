import { HUB_ISLAND_R, shopDoor, SHOPS } from './hub-layout';

/**
 * The hub island's plan in its port's frame (`ports.ts`: `u` metres out to sea from the quay's rim point, `v` to the right;
 * the island's centre at u -HUB_ISLAND_R). Pure data shared by the land, the hill, the town and the tests.
 */

/** A point in the port's frame. */
export interface UV {
  readonly u: number;
  readonly v: number;
}

/** A disc in the port's frame. */
export interface Disc extends UV {
  readonly r: number;
}

const DEG = Math.PI / 180;
/** The island's centre. */
export const CENTRE: UV = { u: -HUB_ISLAND_R, v: 0 };

/**
 * Coast radius (m) at bearings from the centre (degrees off the harbour axis, + to the right): a flat front for the quay and
 * the breakwater, a sandy cove on the right, a rocky inlet on the left, the hill's high ground at the back.
 */
const COAST: readonly (readonly [number, number])[] = [
  [-155, 34.5], [-132, 33], [-110, 28], [-88, 32.5], [-62, 35.5], [-38, 35.6], [-18, 36], [0, 36], [18, 35.8], [36, 35],
  [55, 33], [78, 27.5], [100, 29.5], [125, 33.5], [152, 31], [180, 33],
];

/** Coast radius (m) at bearing `theta` (radians off the harbour axis), read from `COAST_TABLE`. */
export function coastRadius(theta: number): number {
  return lookup(COAST_TABLE, theta);
}

/** The coast's closed Catmull-Rom through `COAST`, never past the reach. */
function coastSpline(theta: number): number {
  const deg = wrap(theta) / DEG;
  const n = COAST.length;
  let k = COAST.findIndex((c, i) => deg >= c[0] && deg < (i + 1 < n ? COAST[i + 1]![0] : COAST[0]![0] + 360));
  if (k < 0) k = n - 1;
  const at = (i: number): readonly [number, number] => {
    const c = COAST[((i % n) + n) % n]!;
    return [c[0] + 360 * Math.floor(i / n), c[1]];
  };
  const [a0, r0] = at(k - 1);
  const [a1, r1] = at(k);
  const [a2, r2] = at(k + 1);
  const [a3, r3] = at(k + 2);
  const d = deg < a1 ? deg + 360 : deg;
  const t = (d - a1) / (a2 - a1);
  // Tangents scaled to the segment's span (uneven spacing).
  const m1 = ((r2 - r0) / (a2 - a0)) * (a2 - a1);
  const m2 = ((r3 - r1) / (a3 - a1)) * (a2 - a1);
  const t2 = t * t;
  const t3 = t2 * t;
  const r = (2 * t3 - 3 * t2 + 1) * r1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * r2 + (t3 - t2) * m2;
  return Math.min(HUB_ISLAND_R, r);
}

/** Bearings sampled per turn by the radius tables (the town asks for radii thousands of times while it places things). */
const STEPS = 1440;
const sample = (f: (theta: number) => number): Float64Array => Float64Array.from({ length: STEPS + 1 }, (_, i) => f((i / STEPS) * 2 * Math.PI));
const COAST_TABLE = sample(coastSpline);

/** A table's value at bearing `theta`, linear between samples. */
function lookup(table: Float64Array, theta: number): number {
  const t = ((((theta / (2 * Math.PI)) % 1) + 1) % 1) * STEPS;
  const i = Math.floor(t);
  const f = t - i;
  return table[i]! * (1 - f) + table[i + 1]! * f;
}

/** Bearing (radians off the harbour axis) and distance of a point from the island's centre. */
export function polar(p: UV): { theta: number; rho: number } {
  return { theta: Math.atan2(p.v - CENTRE.v, p.u - CENTRE.u), rho: Math.hypot(p.u - CENTRE.u, p.v - CENTRE.v) };
}

/** The point at bearing `theta`, `rho` metres from the island's centre. */
export function fromPolar(theta: number, rho: number): UV {
  return { u: CENTRE.u + Math.cos(theta) * rho, v: CENTRE.v + Math.sin(theta) * rho };
}

/** Whether a point lies on the island at least `inset` metres in from the coast (measured along its bearing). */
export function onIsland(p: UV, inset = 0): boolean {
  const { theta, rho } = polar(p);
  return rho <= coastRadius(theta) - inset;
}

/** Coast points: one every 3° (about 1.9 m), the low-poly facets of the island's outline. */
export const COAST_SEGMENTS = 120;
/** Shore discs the water's gradient and foam follow: each touches the coast from inside, their union is the island. */
const SHORE = { count: 24, r: 12 } as const;

export function shoreDiscs(): Disc[] {
  return Array.from({ length: SHORE.count }, (_, i) => {
    const theta = (i / SHORE.count) * 2 * Math.PI;
    return { ...fromPolar(theta, coastRadius(theta) - SHORE.r), r: SHORE.r };
  });
}

/** The compass-rose plaza at the town's heart (the globe in the middle). */
export const PLAZA: Disc = { u: -15, v: 0, r: 9 };
/** The paved waterfront: along the coast from `from` to `to` (bearings), `depth` metres deep from the coast's lip. */
export const PROMENADE = { from: -38 * DEG, to: 44 * DEG, depth: 6.5, lip: 0.6 } as const;
/** Paved streets: plaza to the stair's apron either side of the hall, to the beach, to the park. */
export const STREET_HALF = 1.2;
export const STREETS: readonly (readonly [UV, UV])[] = [
  [{ u: -22.3, v: -5.6 }, { u: -34.5, v: -5.4 }],
  [{ u: -22.3, v: 5.6 }, { u: -34.5, v: 5.4 }],
  [{ u: -20, v: 8 }, { u: -24.5, v: 21 }],
  [{ u: -21, v: -6.5 }, { u: -38, v: -17 }],
];
/** Paved ways from the plaza's rim to each shop's door, `DOOR_HALF` wide to each side. */
export const DOOR_HALF = 0.95;
export const DOOR_WALKS: readonly (readonly [UV, UV])[] = Object.values(SHOPS).map((shop) => {
  const door = shopDoor(shop);
  const d = Math.hypot(door.u - PLAZA.u, door.v - PLAZA.v);
  const at = (k: number): UV => ({ u: PLAZA.u + ((door.u - PLAZA.u) * k) / d, v: PLAZA.v + ((door.v - PLAZA.v) * k) / d });
  return [at(PLAZA.r + 0.2), at(d - 0.3)] as const;
});
/** Paved apron at the foot of the grand stair (u from..to, v ±half). */
export const APRON = { u0: -38.6, u1: -34, half: 6.6 } as const;

/** The hill's terraces, low to high: centre, radius and walking height. */
export const TIERS: readonly (Disc & { readonly y: number })[] = [
  { u: -52, v: 0, r: 13.5, y: 1.5 },
  { u: -55, v: -4, r: 7.8, y: 3.0 },
];
/** Least ground (m) a terrace keeps from the coast. */
const TIER_COAST = 2.5;
/** The great lighthouse on the top terrace: base radius and its lantern's height (m) over the town's ground. */
export const LIGHTHOUSE = { u: TIERS[1]!.u, v: TIERS[1]!.v, r: 3, lantern: 18.1 } as const;

/** A terrace's edge distance (m) from its centre at bearing `phi` (radians off the harbour axis), read from `TIER_TABLES`. */
export function tierRadius(k: number, phi: number): number {
  return lookup(TIER_TABLES[k]!, phi);
}

/** A terrace's circle at bearing `phi`, cut back where it would come within `TIER_COAST` of the coast. */
function tierEdge(k: number, phi: number): number {
  const t = TIERS[k]!;
  let d = 0;
  while (d < t.r && onIsland({ u: t.u + Math.cos(phi) * (d + 0.25), v: t.v + Math.sin(phi) * (d + 0.25) }, TIER_COAST)) d += 0.25;
  return Math.min(t.r, d);
}

const TIER_TABLES = TIERS.map((_, k) => sample((phi) => tierEdge(k, phi)));

/** A flight up to terrace `tier` from the level below: its top edge on the terrace's edge at bearing `phi` (down the flight), its width. */
export interface HillStair {
  readonly tier: number;
  readonly phi: number;
  readonly width: number;
}

/** The grand stair on the harbour axis up to the logo gateway, and the side stair up to the lighthouse. */
export const STAIRS: readonly HillStair[] = [
  { tier: 0, phi: 0, width: 4 },
  { tier: 1, phi: -0.35, width: 2.4 },
];

/** Where a stair's top edge meets its terrace. */
export function stairTop(s: HillStair): UV {
  const t = TIERS[s.tier]!;
  const r = tierRadius(s.tier, s.phi);
  return { u: t.u + Math.cos(s.phi) * r, v: t.v + Math.sin(s.phi) * r };
}

/** Walking height at a point: the highest terrace under it, else the town's level 0. */
export function groundY(p: UV): number {
  let y = 0;
  TIERS.forEach((t, k) => {
    const d = Math.hypot(p.u - t.u, p.v - t.v);
    if (d <= tierRadius(k, Math.atan2(p.v - t.v, p.u - t.u))) y = Math.max(y, t.y);
  });
  return y;
}

/** The sandy cove on the right: bearings it spans and how far in from the coast the sand reaches. */
export const BEACH = { from: 52 * DEG, to: 104 * DEG, depth: 7 } as const;

/** A kit house of the town: its ground spot, the way its door faces (radians off the harbour axis), height and roof colour. */
export interface House extends UV {
  readonly id: string;
  readonly face: number;
  readonly h: number;
  readonly roof: number;
}

const facing = (from: UV, to: UV): number => Math.atan2(to.v - from.v, to.u - from.u);
const house = (u: number, v: number, id: string, h: number, roof: number, face?: number): House => ({ u, v, id, h, roof, face: face ?? facing({ u, v }, PLAZA) });

/**
 * The houses, each fronting a street: one on the beach lane (STREETS[2]) and one by the hall's right street, one on the market
 * street (STREETS[3]) past the market, one on the lawn under the hill's right flank.
 */
export const HOUSES: readonly House[] = [
  house(-27.6, 12.8, 'suburb/building-type-h', 4, 0xf6a833, 0.333),
  house(-38, 11, 'suburb/building-type-h', 3.8, 0xe0844f, -Math.PI / 2),
  house(-31.8, -19.4, 'suburb/building-type-a', 3.6, 0x2fa39a, 2.124),
  house(-46.5, 16, 'suburb/building-type-h', 4, 0x5db761, -2.2),
];

/** The beach camp: campfire ring, its logs, a tent, a rowboat drawn up on the sand, and another off the cove. */
export const CAMP = { fire: { u: -27, v: 22 }, tent: { u: -31.5, v: 20.5 }, beached: { u: -24, v: 25.5 }, boat: { u: -30.5, v: 30.5 } } as const;
/** The park by the left inlet: its centre and radius (a swing and a slide, flower beds, a sign, benches, a ring of trees). */
export const PARK: Disc = { u: -41, v: -20, r: 6 };
/** The harbour market on the market street (STREETS[3]) out of the plaza's left: two stalls, a cart and goods, fronts to the street. */
export const MARKET: Disc = { u: -25, v: -13.3, r: 3.6 };
/** Where the market's stalls face: across the street. */
export const MARKET_FACE: UV = { u: -30.3, v: -4.8 };
/** The vegetable garden at the hill's left foot: three crop rows behind a fence. */
export const GARDEN: Disc = { u: -50, v: -20, r: 2.8 };

/** The old tree in blossom on the green between the market street and the hall: seen from the plaza, the market and the streets. */
export const BLOSSOM: UV = { u: -33.4, v: -9.9 };

/** Groves of three round the town, behind what stands in front of them: the market, the boatyard, the park, the right lawn, and the hill's two flanks and crown. */
export const GROVES: readonly UV[] = [
  { u: -21, v: -22.5 },
  { u: -15.5, v: 22.6 },
  { u: -34.5, v: -26.5 },
  { u: -52, v: 21 },
  { u: -60, v: -16 },
  { u: -58, v: 8.6 },
];

/** Angles wrapped to (-π, π]. */
export function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
