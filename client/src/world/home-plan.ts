/**
 * The course's main island at sea (island 0), laid by hand in its own frame: `u` metres from the island's centre towards its
 * port, `v` to the right of a kid facing out to sea (the port frame's `v`, `ports.ts`). Pure data shared by the designer,
 * the sea and the tests. The arrival reads as one walk: quay, the two small shops either side, the name gateway, the
 * fountain plaza, the stair up to the clock tower; side walks to the hall's lawn and the market, two cottages behind.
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
 * from the quay and from the plaza alike): the boat-repair hut on the keeper's side, the tailor's kiosk across from it.
 */
export const SHOPS = {
  yard: { u: 19, v: -7.6, turn: Math.PI / 2, door: 3.4, discs: [[-1.3, -0.6, 1.2], [1.3, -0.6, 1.2], [0, 1.6, 1.0], [-2.1, 1.2, 0.5], [2.15, 1.3, 0.45]] },
  tailor: { u: 19, v: 7.6, turn: -Math.PI / 2, door: 2.7, discs: [[-1.0, -0.4, 1.25], [1.0, -0.4, 1.25], [-2.0, 0.9, 0.5], [2.0, 1.0, 0.5]] },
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

/** The cottages on the back diagonals: kit id, height, roof colour, doors to the plaza. */
export const COTTAGES: readonly (HomeSpot & { readonly id: string; readonly h: number; readonly roof: number })[] = [
  { u: -8.6, v: 14.8, turn: -1.04, id: 'suburb/building-type-a', h: 3.6, roof: 0xf07a5f },
  { u: -8.6, v: -14.8, turn: 1.04, id: 'suburb/building-type-h', h: 3.8, roof: 0x2fa39a },
];

/** Tree clumps: the front corners (out of the walk's view), behind the hall and the market, flanking the cottages. */
export const GROVES: readonly { readonly u: number; readonly v: number }[] = [
  { u: 13.6, v: -18.6 },
  { u: -1.5, v: 22 },
  { u: 6, v: -21 },
  { u: -15.5, v: 18.2 },
  { u: -15.5, v: -18.2 },
];

/** Coast trees framing the island: bearings off the harbour axis (rad), m in from the rim; the port's arc stays open to the sea. */
export const COAST: readonly { readonly at: number; readonly in: number }[] = Array.from({ length: 15 }, (_, k) => ({ at: 1.05 + k * 0.3, in: k % 2 ? 3.6 : 2.4 }));

/** Flower beds: at the shops' corners, the gateway's feet and along the walk's quay end. */
export const BEDS: readonly { readonly u: number; readonly v: number }[] = [
  { u: 16.6, v: -4.6 },
  { u: 16.6, v: 4.6 },
  { u: 22.6, v: -3.4 },
  { u: 22.6, v: 3.4 },
  { u: 8.4, v: 12.4 },
  { u: 8.4, v: -12.4 },
];

/** Lamp pairs along the walk (u, v either side). */
export const LAMPS: readonly { readonly u: number; readonly v: number }[] = [{ u: 21.6, v: 2.1 }];

/** How far back (m from the centre) the clock tower's shelf may begin: the cottages and side lawns keep the ground before it. */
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
