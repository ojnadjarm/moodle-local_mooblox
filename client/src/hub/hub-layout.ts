import type { WorldData } from '../domain/types';
import { portPoint, type Harbour } from '../sea/ports';
import type { Circle } from '../world/layout';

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

/** The hub island's reach from its centre (m): the round plaza island of a course is 22; the horizon (LH) stands clear of it. */
export const HUB_ISLAND_R = 36;

/**
 * The harbour town round its plaza (`ports.ts` frame: quay u -1.2..3.5, v ±7.5; the island's centre at u -HUB_ISLAND_R). The
 * departure board on the promenade beside the quay, in the start view and turned to it, the treasury's four plinths round the plaza's globe (`hub-island-plan.ts`
 * PLAZA), the tailor's stall on the plaza's left, the boatyard on the shore by the breakwater, the hall closing the plaza's far
 * side, the logo gateway on the hill at the head of the grand stair. Each fixture's ground is kept free of the town's dressing.
 */
export const FIXTURES = {
  board: { u: -1.8, v: -6.2, turn: 2.73, clear: 3.2 },
  tailor: { u: -15.0, v: -13.5, turn: Math.PI / 2, clear: 2.8 },
  treasury: [
    { u: -11.75, v: 3.25, turn: Math.PI / 4, clear: 1.3 },
    { u: -11.75, v: -3.25, turn: -Math.PI / 4, clear: 1.3 },
    { u: -18.25, v: 3.25, turn: (3 * Math.PI) / 4, clear: 1.3 },
    { u: -18.25, v: -3.25, turn: (-3 * Math.PI) / 4, clear: 1.3 },
  ],
  boatyard: { u: -6.6, v: -13.6, turn: 1.2, clear: 2.4 },
  hall: { u: -28.5, v: 0, turn: 0, clear: 4.2 },
  logo: { u: -42.4, v: 0, turn: 0, clear: 1.2 },
  globe: { u: -15, v: 0, turn: 0, clear: 1.6 },
} as const satisfies Record<string, PortSpot | readonly PortSpot[]>;

/** The hall's radius (its pedestal ring, `world/trophy-hall.ts`). */
export const HALL_R = 3.6;
/** The logo gateway's scale (its own frame: posts 12.8 m apart, beam at 9.6 m) and post spread once scaled. */
export const LOGO_SCALE = 0.72;
const LOGO_POST = 6.4 * LOGO_SCALE;

/** Every fixture spot of the hub, placed in the frame of its port. */
export interface HubSpots {
  readonly board: Spot;
  readonly tailor: Spot;
  readonly treasury: readonly Spot[];
  readonly boatyard: Spot;
  readonly hall: Spot;
  readonly logo: Spot;
  readonly globe: Spot;
}

const place = (port: Pick<Harbour, 'x' | 'z' | 'yaw'>, s: PortSpot): Spot => ({ ...portPoint(port, s.u, s.v), yaw: port.yaw + s.turn });

/** The fixture spots round `port`. */
export function hubSpots(port: Pick<Harbour, 'x' | 'z' | 'yaw'>): HubSpots {
  const at = (s: PortSpot): Spot => place(port, s);
  return { board: at(FIXTURES.board), tailor: at(FIXTURES.tailor), treasury: FIXTURES.treasury.map(at), boatyard: at(FIXTURES.boatyard), hall: at(FIXTURES.hall), logo: at(FIXTURES.logo), globe: at(FIXTURES.globe) };
}

/** Ground the designer leaves free for the fixtures: one circle per fixture, two for the logo gateway's posts. */
export function clearGround(port: Pick<Harbour, 'x' | 'z' | 'yaw'>): Circle[] {
  const { logo, treasury, ...one } = FIXTURES;
  const circle = (s: PortSpot): Circle => ({ ...portPoint(port, s.u, s.v), radius: s.clear });
  return [...Object.values(one).map(circle), ...treasury.map(circle), ...[-1, 1].map((k) => circle({ ...logo, v: logo.v + k * LOGO_POST }))];
}

/** Metres from a fixture's spot within which its prompt shows (E or tap). */
export const REACH = 3.2;
