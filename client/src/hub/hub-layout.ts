import type { WorldData } from '../domain/types';
import { portPoint, type Harbour } from '../sea/ports';
import type { Circle } from '../world/layout';
import type { UV } from './hub-island-plan';

/** Where everything stands on the hub island. Pure data shared by the scene, the prompts and the tests. */

/** The hub island is the sea's home island alone: a course with no sections lays out one island (built by `hub-island.ts`) with its one port. */
export const HUB_WORLD: WorldData = { courseId: 0, courseName: '', firstName: '', sections: [], nextChange: 0, guide: null };

/** A point on the ground with the yaw its front (+z) faces. */
export interface Spot {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

/** A fixture in the port's own frame: `u` out to sea from the rim, `v` across, `turn` from facing the sea; `clear` its ground. */
interface PortSpot {
  readonly u: number;
  readonly v: number;
  readonly turn: number;
  readonly clear: number;
}

/** The town's radius (m), where its waterfront and port lie; the land runs further out (`hub-island-plan.ts` OUTLINE). */
export const HUB_ISLAND_R = 36;

/**
 * The harbour town round its plaza (`ports.ts` frame: quay u -1.2..3.5, v ±7.5; the island's centre at u -HUB_ISLAND_R). The
 * departure board on the promenade beside the quay, in the start view and turned to it, the treasury's four plinths round the plaza's globe (`hub-island-plan.ts`
 * PLAZA), the hall closing the plaza's far side, the logo gateway on the hill at the head of the grand stair. Each fixture's
 * ground is kept free of the town's dressing. The boatyard and the tailor's shop are buildings of their own (`SHOPS`).
 */
export const FIXTURES = {
  board: { u: -1.8, v: -6.2, turn: 2.73, clear: 3.2 },
  treasury: [
    { u: -11.75, v: 3.25, turn: Math.PI / 4, clear: 1.3 },
    { u: -11.75, v: -3.25, turn: -Math.PI / 4, clear: 1.3 },
    { u: -18.25, v: 3.25, turn: (3 * Math.PI) / 4, clear: 1.3 },
    { u: -18.25, v: -3.25, turn: (-3 * Math.PI) / 4, clear: 1.3 },
  ],
  hall: { u: -28.5, v: 0, turn: 0, clear: 4.2 },
  logo: { u: -42.4, v: 0, turn: 0, clear: 1.2 },
  globe: { u: -15, v: 0, turn: 0, clear: 1.6 },
} as const satisfies Record<string, PortSpot | readonly PortSpot[]>;

/** A shop on a house plot: its centre and the bearing its front faces (radians off the harbour axis), the discs its building takes in its own frame ([x across, z out of its front, r]) and how far out of the front its door spot lies. */
interface Shop extends UV {
  readonly turn: number;
  readonly discs: readonly (readonly [number, number, number])[];
  readonly door: number;
}

/**
 * The boatyard and the tailor's shop at the harbour square's two front corners, either side of the walk in from the quay and
 * mirrored across it, their fronts turned to the kids coming up from the boat: the yard on the beach side, its hull on the slip
 * out of the shed's door; the tailor's on the market side. The door spot is where the kid walks up to and E opens the customiser.
 */
export const SHOPS = {
  boatyard: { u: -14.5, v: 14.8, turn: -0.7, door: 4.3, discs: [[-2.2, -2.1, 1.7], [0, -2.1, 1.7], [2.2, -2.1, 1.7], [-2.2, 0.1, 1.7], [0, 0.1, 1.7], [2.2, 0.1, 1.7], [0, 1.8, 1.25], [3.65, 0.5, 0.55], [-2.0, 2.9, 0.7]] },
  tailor: { u: -14.5, v: -14.8, turn: 0.7, door: 3.9, discs: [[-2.3, -1.35, 1.73], [0, -1.35, 1.73], [2.3, -1.35, 1.73], [-2.3, 1.05, 1.73], [0, 1.05, 1.73], [2.3, 1.05, 1.73], [-3.2, 2.85, 0.7], [3.3, 2.9, 0.7]] },
} as const satisfies Record<string, Shop>;

/**
 * The town's three houses (`hub-houses.ts`): the Story House on the beach lane, the Weather House at the hill's foot by the hall's
 * right street, the Kettle on the market street, its counter to the street.
 */
export const HOUSES = {
  story: { u: -29, v: 12.9, turn: -1, door: 4.2, discs: [[-1.5, -1.05, 1.8], [1.5, -1.05, 1.8], [-1.5, 1.05, 1.8], [1.5, 1.05, 1.8], [-3.2, 0, 0.8]] },
  weather: { u: -40, v: 10.5, turn: -0.6, door: 3.8, discs: [[-1, -0.95, 1.65], [1, -0.95, 1.65], [-1, 0.95, 1.65], [1, 0.95, 1.65], [-1.7, -2.6, 0.6], [2.9, -1.7, 0.75]] },
  kettle: { u: -28.6, v: -17.6, turn: 1.22, door: 6.5, discs: [[0, 0, 3.45], [3.6, 0, 0.75], [-1.1, 3.55, 0.75], [0, 3.55, 0.75], [1.1, 3.55, 0.75], [-2.3, 3.7, 0.6], [-0.45, -3.9, 0.65], [0.45, -3.9, 0.65], [-2.4, -2.4, 0.8]] },
} as const satisfies Record<string, Shop>;
/** Where the one rig of the houses' moving parts stands. */
export const WORKS_AT: UV = { u: -33, v: -3 };

/** Ground (m) kept free in front of a shop's door. */
export const DOORSTEP = 1.4;

/** A point in a shop's own frame (x across, z out of its front) in the port's frame. */
export function shopPoint(s: UV & { readonly turn: number }, x: number, z: number): UV {
  const c = Math.cos(s.turn);
  const n = Math.sin(s.turn);
  return { u: s.u - x * n + z * c, v: s.v + x * c + z * n };
}

/** The hall's radius (its pedestal ring, `world/trophy-hall.ts`). */
export const HALL_R = 3.6;
/** The logo gateway's scale (its own frame: posts 12.8 m apart, beam at 9.6 m) and post spread once scaled. */
export const LOGO_SCALE = 0.72;
const LOGO_POST = 6.4 * LOGO_SCALE;

/** Every fixture spot of the hub, placed in the frame of its port: the tailor and the boatyard are their door spots, `shops` their buildings. */
export interface HubSpots {
  readonly board: Spot;
  readonly tailor: Spot;
  readonly treasury: readonly Spot[];
  readonly boatyard: Spot;
  readonly hall: Spot;
  readonly logo: Spot;
  readonly globe: Spot;
  readonly shops: { readonly tailor: Spot; readonly boatyard: Spot };
}

const place = (port: Pick<Harbour, 'x' | 'z' | 'yaw'>, s: UV & { readonly turn: number }): Spot => ({ ...portPoint(port, s.u, s.v), yaw: port.yaw + s.turn });

/** A shop's door spot in the port's frame, facing out of its front. */
export const shopDoor = (s: Shop): UV & { turn: number } => ({ ...shopPoint(s, 0, s.door), turn: s.turn });

/** The fixture spots round `port`. */
export function hubSpots(port: Pick<Harbour, 'x' | 'z' | 'yaw'>): HubSpots {
  const at = (s: UV & { readonly turn: number }): Spot => place(port, s);
  const { tailor, boatyard } = SHOPS;
  return {
    board: at(FIXTURES.board),
    tailor: at(shopDoor(tailor)),
    treasury: FIXTURES.treasury.map(at),
    boatyard: at(shopDoor(boatyard)),
    hall: at(FIXTURES.hall),
    logo: at(FIXTURES.logo),
    globe: at(FIXTURES.globe),
    shops: { tailor: at(tailor), boatyard: at(boatyard) },
  };
}

/** A shop's footprint discs in the port's frame. */
export function shopDiscs(s: Shop): (UV & { r: number })[] {
  return s.discs.map(([x, z, r]) => ({ ...shopPoint(s, x, z), r }));
}

/** Ground the designer leaves free for the fixtures: one circle per fixture, two for the logo gateway's posts, the shops' footprints and doorsteps. */
export function clearGround(port: Pick<Harbour, 'x' | 'z' | 'yaw'>): Circle[] {
  const { logo, treasury, ...one } = FIXTURES;
  const circle = (s: UV & { readonly clear: number }): Circle => ({ ...portPoint(port, s.u, s.v), radius: s.clear });
  const shops = Object.values(SHOPS).flatMap((s) => [...shopDiscs(s).map((d) => circle({ ...d, clear: d.r })), circle({ ...shopDoor(s), clear: DOORSTEP })]);
  return [...Object.values(one).map(circle), ...treasury.map(circle), ...[-1, 1].map((k) => circle({ ...logo, v: logo.v + k * LOGO_POST })), ...shops];
}

/** Metres from a fixture's spot within which its prompt shows (E or tap). */
export const REACH = 3.2;
