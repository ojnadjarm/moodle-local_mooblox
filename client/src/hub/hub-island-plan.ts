import { CatmullRomCurve3, Vector3 } from 'three';
import { portPoint, type Harbour } from '../sea/ports';
import { inland, type Coast, type Island } from '../world/coast';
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

/** The waterfront's radius (m) round the town at bearings from the centre (degrees off the harbour axis, + to the right). */
const FRONT: readonly (readonly [number, number])[] = [[-38, 35.6], [-18, 36], [16, 36], [36, 35], [44, 34.4]];

/** The waterfront's radius (m) at bearing `theta` (radians). */
export function frontRadius(theta: number): number {
  const d = theta / DEG;
  const k = Math.max(1, FRONT.findIndex(([at], i) => i > 0 && d <= at)) || 1;
  const [[a, r], [b, q]] = [FRONT[k - 1]!, FRONT[k]!];
  return r + ((q - r) * Math.min(b - a, Math.max(0, d - a))) / (b - a);
}

/** The rest of the coast, from the waterfront's right end round the lagoon, its far arm, the back and the left side to its left end. */
const COAST: readonly (readonly [number, number])[] = [
  [-12.2, 25.4], [-12.6, 29.5], [-9, 33.5], [-1, 36], [9, 37], [20, 37], [30, 34.5], [38, 29], [43, 22.5], [47, 18.5], [52, 20], [52.5, 27], [46, 36.5], [36, 45], [22, 50.5], [6, 51],
  [-10, 48], [-26, 44.5], [-42, 40], [-57, 33], [-70, 23], [-78, 9], [-78.5, -7], [-73, -21], [-65, -34], [-53, -45], [-38, -48.5], [-24, -45], [-13, -38.5], [-8.5, -32], [-7.5, -26],
];

/** A smooth line through `points` as corners about `step` m apart. */
export function spline(points: readonly (readonly [number, number])[], step: number, closed = false): UV[] {
  const c = new CatmullRomCurve3(points.map(([u, v]) => new Vector3(u, 0, v)), closed);
  c.arcLengthDivisions = points.length * 40;
  const at = c.getSpacedPoints(Math.round(c.getLength() / step)).map((p) => ({ u: p.x, v: p.z }));
  return closed ? at.slice(0, -1) : at;
}

/** The island's outline: a corner about every 2.4 m, from the waterfront's right end round by the lagoon. */
export const OUTLINE: readonly UV[] = spline([...COAST, ...Array.from({ length: 11 }, (_, i) => -36 + i * 7.6).map((d) => fromPolar(d * DEG, frontRadius(d * DEG))).map((q) => [q.u, q.v] as const)], 2.4, true);

/** The way inland at each corner of the outline. */
export const INWARD: readonly UV[] = OUTLINE.map((_, i) => {
  const [a, b] = [OUTLINE[(i + OUTLINE.length - 1) % OUTLINE.length]!, OUTLINE[(i + 1) % OUTLINE.length]!];
  const d = Math.hypot(b.u - a.u, b.v - a.v);
  return { u: -(b.v - a.v) / d, v: (b.u - a.u) / d };
});

/** The lagoon's beach: where it starts and ends on the coast, how far in the sand reaches, where its shelf starts to fall, how far out it dips under the water, and how much further out than at a cliff the water's edge lies (m). */
export const BEACH = { from: { u: -12.1, v: 25 }, to: { u: 17, v: 37.2 }, depth: 5.5, shelf: 2.2, out: 5.5, wet: 2.5 } as const;

/** How much of a beach each corner of the outline has: 0 none, 1 all of it. */
export const SANDY: readonly number[] = (() => {
  const nearest = (q: UV): number => OUTLINE.reduce((k, p, i) => (Math.hypot(p.u - q.u, p.v - q.v) < Math.hypot(OUTLINE[k]!.u - q.u, OUTLINE[k]!.v - q.v) ? i : k), 0);
  const [a, b] = [nearest(BEACH.from), nearest(BEACH.to)];
  return OUTLINE.map((_, i) => (i <= a || i >= b ? 0 : Math.sin((Math.PI * (i - a)) / (b - a)) ** 0.5));
})();

/** The point `d` m in from corner `i` of the outline. */
export const inFromCorner = (i: number, d: number): UV => ({ u: OUTLINE[i]!.u + INWARD[i]!.u * d, v: OUTLINE[i]!.v + INWARD[i]!.v * d });

/** Metres between two spots the coast's grids hold, and the sea they reach over. */
const GRID = { step: 1.5, sea: 6 } as const;

/** Metres in from the coast, and in from where the lawn starts, over the whole island (port frame: x is v, z is u). */
const grids = once((): { coast: Coast; lawn: Coast } => {
  const [us, vs] = [OUTLINE.map((p) => p.u), OUTLINE.map((p) => p.v)];
  const [u0, v0] = [Math.min(...us) - GRID.sea, Math.min(...vs) - GRID.sea];
  const [w, h] = [Math.ceil((Math.max(...us) + GRID.sea - u0) / GRID.step) + 1, Math.ceil((Math.max(...vs) + GRID.sea - v0) / GRID.step) + 1];
  const [inner, lawn] = [new Float32Array(w * h), new Float32Array(w * h)];
  const n = OUTLINE.length;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const [u, v] = [u0 + i * GRID.step, v0 + j * GRID.step];
    let [best, sand, inside] = [Infinity, 0, false];
    for (let k = 0; k < n; k++) {
      const [a, b] = [OUTLINE[k]!, OUTLINE[(k + 1) % n]!];
      const [du, dv, pu, pv] = [b.u - a.u, b.v - a.v, u - a.u, v - a.v];
      const t = Math.min(1, Math.max(0, (pu * du + pv * dv) / (du * du + dv * dv)));
      const d = (pu - du * t) ** 2 + (pv - dv * t) ** 2;
      if (d < best) best = d, sand = SANDY[k]! * (1 - t) + SANDY[(k + 1) % n]! * t;
      if (a.v > v !== b.v > v && u < a.u + ((v - a.v) * du) / dv) inside = !inside;
    }
    inner[j * w + i] = Math.sqrt(best) * (inside ? 1 : -1);
    lawn[j * w + i] = inner[j * w + i]! - sand * BEACH.depth;
  }
  const grid = { x: 0, z: 0, yaw: 0, u0, v0, step: GRID.step, w, h };
  return { coast: { ...grid, inner }, lawn: { ...grid, inner: lawn } };
});

function once<T>(make: () => T): () => T {
  let made: T | undefined;
  return () => (made ??= make());
}

/** Metres a point lies in from the coast, negative at sea. */
export const coastIn = (q: UV): number => inland(grids().coast, q.v, q.u);
/** Metres a point lies in from the edge of the grass: the coast, on the beach the sand's inner edge. */
export const lawnIn = (q: UV): number => inland(grids().lawn, q.v, q.u);
/** The lawn's edge round `port`, for the planting. */
export const lawnGrid = (port: Frame): Coast => ({ ...grids().lawn, x: port.x, z: port.z, yaw: port.yaw });

type Frame = Pick<Harbour, 'x' | 'z' | 'yaw'>;

/** The whole island round `port`: the circle all its land lies in, and its coast. */
export function hubShape(port: Frame): Island {
  const [us, vs] = [OUTLINE.map((p) => p.u), OUTLINE.map((p) => p.v)];
  const mid = { u: (Math.min(...us) + Math.max(...us)) / 2, v: (Math.min(...vs) + Math.max(...vs)) / 2 };
  const radius = Math.max(...OUTLINE.map((p) => Math.hypot(p.u - mid.u, p.v - mid.v))) + 0.5;
  return { ...portPoint(port, mid.u, mid.v), radius, coast: { ...grids().coast, x: port.x, z: port.z, yaw: port.yaw }, outline: OUTLINE.map((p) => portPoint(port, p.u, p.v)) };
}

/** The point at bearing `theta`, `rho` metres from the island's centre. */
export function fromPolar(theta: number, rho: number): UV {
  return { u: CENTRE.u + Math.cos(theta) * rho, v: CENTRE.v + Math.sin(theta) * rho };
}

/** Whether a point lies on the island at least `inset` metres in from the coast. */
export const onIsland = (q: UV, inset = 0): boolean => coastIn(q) >= inset;

/** The discs along the coast that the water's shore and the boat keep to: each touches it from inside, further out where the beach dips under. */
export function shoreDiscs(): Disc[] {
  return OUTLINE.flatMap((_, i) => {
    if (i % 3) return [];
    let r = 7;
    while (r > 1.5 && coastIn(inFromCorner(i, r)) < r - 0.2) r -= 0.5;
    return [{ ...inFromCorner(i, r - SANDY[i]! * BEACH.wet), r }];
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
/** The great lighthouse on the top terrace: base radius and its lantern's height (m) over the town's ground. */
export const LIGHTHOUSE = { u: TIERS[1]!.u, v: TIERS[1]!.v, r: 3, lantern: 18.1 } as const;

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
  return { u: t.u + Math.cos(s.phi) * t.r, v: t.v + Math.sin(s.phi) * t.r };
}

/** Walking height at a point: the highest terrace under it, else the town's level 0. */
export function groundY(p: UV): number {
  return Math.max(0, ...TIERS.filter((t) => Math.hypot(p.u - t.u, p.v - t.v) <= t.r).map((t) => t.y));
}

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

/** The beach camp: campfire ring, its logs, a tent, a rowboat drawn up on the sand, and another on the lagoon. */
export const CAMP = { fire: { u: -5.6, v: 38.7 }, tent: { u: -1.2, v: 41 }, beached: { u: 4.2, v: 39.3 }, boat: { u: 3, v: 28.5 } } as const;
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

/** Groves of three: round the town behind what stands in front of them, along the lagoon's arm, on the back lawn, and the wood behind the hill. */
export const GROVES: readonly UV[] = [
  { u: -24.6, v: -23.4 },
  { u: -15.5, v: 22.6 },
  { u: -30.5, v: -26 },
  { u: -51, v: 19 },
  { u: -58.5, v: -15.5 },
  { u: -58, v: 8.6 },
  { u: 27, v: 39 },
  { u: -26, v: 38 },
  { u: -35, v: 37 },
  { u: -48, v: 34 },
  { u: -70.2, v: 16 },
  { u: -74.4, v: 5 },
  { u: -74.4, v: -7 },
  { u: -69.6, v: -20.5 },
  { u: -62, v: -31.5 },
  { u: -23, v: -39.6 },
];

/** Half a walk of the new land without its cream trim, and the trim (m). */
export const WALK = { half: 1.5, trim: 0.3 } as const;
/** The walks beyond the town: out along the lagoon's arm to its light, over the back lawn, round behind the hill, and back to the waterfront's left end. */
export const WALKS: readonly (readonly UV[])[] = [
  spline([[-24.3, 20.4], [-22.6, 29], [-16.8, 37.8], [-4, 44.4], [8, 46.8], [17, 48], [27, 45], [38, 35.8], [45.4, 27]], 2.6),
  spline([[-22.3, 29.4], [-34, 32], [-47, 28.5], [-59, 21.5], [-66, 13.5], [-69.3, 3], [-69.3, -6], [-65.5, -15.5], [-58.5, -23.5], [-50.5, -26.4], [-41.5, -27], [-34, -32.6], [-25, -32], [-15, -27], [-10.4, -23.4]], 2.6),
];
/** The walks' round paved ends: the harbour light on the arm's head, and the waterfront's left end. */
export const HEADS: readonly Disc[] = [{ u: 47.5, v: 24.5, r: 4.2 }, { u: -9.8, v: -24, r: 2.6 }];

/** Ground kept clear and level for what the harbour town gets next. */
export const PLACES = {
  theatre: { u: 15.5, v: 41.9, r: 3.7 },
  maze: { u: -44, v: -36.5, r: 7.6 },
  dragon: { u: -16, v: -34.6, r: 3.6 },
} as const satisfies Record<string, Disc>;

/** Angles wrapped to (-π, π]. */
export function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
