/**
 * The course's main island at sea (island 0), laid by hand in its own frame: `u` metres from the island's centre towards its
 * port, `v` to the right of a kid facing out to sea (the port frame's `v`, `ports.ts`). Pure data shared by the designer,
 * the sea and the tests. The arrival reads as one walk: quay, the two small shops either side, the name gateway, the
 * fountain plaza, the stair up to the Timekeeper; side walks to the hall's lawn and the market, the Spyglass and Music House behind.
 */

/** The main island's reach (m): a little bigger than the round plaza islands it was (22), still well under the hub's 36. */
export const HOME_R = 26;

/** A spot in the island's frame and the bearing its front faces (radians off the harbour axis; 0 faces the port). */
export interface HomeSpot {
  readonly u: number;
  readonly v: number;
  readonly turn: number;
}

/** The name gateway over the walk: its centre, the posts' half spread, the board (size, centre height) and the posts' height. */
export const ARCH = { u: 14.5, v: 0, turn: 0, half: 3.3, board: { w: 5.0, h: 1.8, y: 5.05 }, post: 0.8, top: 6.9 } as const;

/** Where the shop's door spot lies out of its front, and its name card on the front (centre height, out of the front, size). */
export interface SmallShop extends HomeSpot {
  readonly door: number;
  /** Footprint discs in the shop's own frame ([x across, z out of its front, r]). */
  readonly discs: readonly (readonly [number, number, number])[];
}

/**
 * The two small businesses either side of the walk between the quay and the gateway, fronts on the walk (seen three-quarter
 * from the quay and from the plaza alike): the Boatyard on the keeper's side, the Tailor Shop across from it (`trades/`).
 */
export const SHOPS = {
  yard: { u: 19, v: -7.6, turn: Math.PI / 2, door: 3.4, discs: [[-0.55, -0.85, 1.1], [0.55, -0.85, 1.1], [-1.9, 0.25, 0.45], [-1.45, 1.55, 0.8], [-0.4, 1.55, 0.85], [0.35, 1.55, 0.75], [0.95, 2.25, 0.3], [1.5, 1.2, 0.65]] },
  tailor: { u: 19, v: 7.6, turn: -Math.PI / 2, door: 2.7, discs: [[0, -0.3, 1.95], [-1.35, 1.75, 0.75], [2.3, 1.05, 0.35]] },
} as const satisfies Record<string, SmallShop>;

/** Side walks off the plaza (bearing off the harbour axis, out to `to` m from the centre, half width). */
export const SIDE_WALKS: readonly { readonly at: number; readonly to: number; readonly half: number }[] = [
  { at: Math.PI / 2, to: 14.2, half: 1.1 },
  { at: -Math.PI / 2, to: 14.2, half: 1.1 },
];

/** The trophy hall's lawn at the end of the right walk, facing the plaza (the hall stands there only while rewards are on). */
export const HALL: HomeSpot & { readonly r: number } = { u: 0, v: 17.6, turn: -Math.PI / 2, r: 3.6 };

/** The market stall at the end of the left walk, facing the plaza (the designer keeps stalls 4.6 m off a walk's line). */
export const MARKET: HomeSpot = { u: 0, v: -19, turn: Math.PI / 2 };
/** The playground on the front-right lawn, facing the plaza. */
export const PARK: HomeSpot = { u: 9.2, v: 17.2, turn: -2.06 };

/** A box only the kid bumps into, in its building's own frame: the middle [x, y, z] and the size. */
export interface Guard {
  readonly at: readonly [number, number, number];
  readonly size: readonly [number, number, number];
}

/** The two houses on the back diagonals, doors to the plaza: the discs they stand on in their own frame ([x, z, r]) and what guards their moving parts. */
export const HOUSES: readonly (HomeSpot & { readonly id: 'music' | 'spyglass'; readonly discs: readonly (readonly [number, number, number])[]; readonly guard: Guard })[] = [
  { u: -8.6, v: 14.8, turn: -1.04, id: 'music', discs: [[-1.1, 0, 1.9], [1.1, 0, 1.9], [-1.05, 2.4, 1.1]], guard: { at: [2.65, 1.5, 0.35], size: [1, 2, 1.9] } },
  { u: -8.6, v: -14.8, turn: 1.04, id: 'spyglass', discs: [[-1.6, 0, 1.8], [0.6, 0, 1.8], [2.9, 0, 1.2], [2.7, 1.8, 0.9], [-2.85, 1.75, 0.4]], guard: { at: [4.15, 2.15, 0], size: [1.1, 2, 1.9] } },
];

/** Groves framing the island: the front corners (out of the walk's view) and between the houses and the side walks' ends. */
export const GROVES: readonly { readonly u: number; readonly v: number }[] = [
  { u: 13.6, v: -18.4 },
  { u: -4.4, v: 22.4 },
  { u: -4.4, v: -22.4 },
  { u: 16.4, v: 16.6 },
];

/** Flower beds either side of the shops' doors, in each shop's own colour. */
export const BEDS: readonly { readonly u: number; readonly v: number; readonly r: number; readonly colour: number }[] = [
  { u: 17.1, v: -2.9, r: 0.75, colour: 0x4fc3e8 },
  { u: 20.9, v: -2.9, r: 0.75, colour: 0x4fc3e8 },
  { u: 17.1, v: 2.9, r: 0.75, colour: 0xa678ee },
  { u: 20.9, v: 2.9, r: 0.75, colour: 0xa678ee },
];

/** The flowers of the plaza's planters, a colour to each quarter between two walks (from the harbour walk on, towards the hall). */
export const QUARTERS: readonly number[] = [0xf06c8a, 0xf6c445, 0x9a7be0, 0xfff4e0];

/** How far back (m from the centre) the Timekeeper's shelf may begin: the houses and side lawns keep the ground before it. */
export const SHELF_NEAR = 13.6;

/** A point in the island's frame as world x, z: `c` the island's centre, `b` its port's bearing (atan2(z, x)). */
export function homePoint(c: { readonly x: number; readonly z: number }, b: number, u: number, v: number): { x: number; z: number } {
  const cb = Math.cos(b);
  const sb = Math.sin(b);
  return { x: c.x + cb * u + sb * v, z: c.z + sb * u - cb * v };
}

/** The world yaw (0 = +z) of a front turned `turn` off the harbour axis of a port at bearing `b`. */
export function homeYaw(b: number, turn: number): number {
  return Math.PI / 2 - b + turn;
}

/** A point in a shop's own frame (x across, z out of its front) in the island's frame. */
export function shopPoint(s: HomeSpot, x: number, z: number): { u: number; v: number } {
  const c = Math.cos(s.turn);
  const n = Math.sin(s.turn);
  return { u: s.u - x * n + z * c, v: s.v + x * c + z * n };
}

/** A shop's door spot in the island's frame. */
export function shopDoor(s: SmallShop): { u: number; v: number } {
  return shopPoint(s, 0, s.door);
}
