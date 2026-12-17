import type { WorldData } from '../domain/types';
import { portPoint, type Harbour } from '../sea/ports';
import type { Circle } from '../world/layout';

/** Where everything stands on the hub island. Pure data shared by the scene, the prompts and the tests. */

/** The hub island is the sea's home island alone: a course with no sections lays out one plaza island with its one port. */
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

/**
 * The harbour town on the lawns either side of the avenue behind the quay (`ports.ts` frame: quay u -1.2..3.5, v ±7.5; the
 * avenue runs inland along v 0 to the plaza at u -22). On the keeper's side (v > 0): the departure board by the quay, the
 * boatyard on the shore, the hall further in; across the avenue: the treasury's four plinths, the tailor's stall further in;
 * the logo gateway spans the avenue at the plaza end. Each fixture's ground is kept free of the designer's trees and props.
 */
export const FIXTURES = {
  board: { u: -3.8, v: 5.6, turn: -0.8, clear: 3.2 },
  tailor: { u: -10.0, v: -6.6, turn: Math.PI / 2, clear: 2.8 },
  treasury: [
    { u: -3.8, v: -4.6, turn: 0.8, clear: 1.3 },
    { u: -3.8, v: -7.0, turn: 0.8, clear: 1.3 },
    { u: -6.2, v: -4.6, turn: 0.8, clear: 1.3 },
    { u: -6.2, v: -7.0, turn: 0.8, clear: 1.3 },
  ],
  boatyard: { u: -4.8, v: 10.0, turn: -0.7, clear: 2.4 },
  hall: { u: -11.0, v: 8.6, turn: -Math.PI / 2, clear: 4.2 },
  logo: { u: -14.5, v: 0, turn: 0, clear: 1.2 },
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
}

const place = (port: Pick<Harbour, 'x' | 'z' | 'yaw'>, s: PortSpot): Spot => ({ ...portPoint(port, s.u, s.v), yaw: port.yaw + s.turn });

/** The fixture spots round `port`. */
export function hubSpots(port: Pick<Harbour, 'x' | 'z' | 'yaw'>): HubSpots {
  const at = (s: PortSpot): Spot => place(port, s);
  return { board: at(FIXTURES.board), tailor: at(FIXTURES.tailor), treasury: FIXTURES.treasury.map(at), boatyard: at(FIXTURES.boatyard), hall: at(FIXTURES.hall), logo: at(FIXTURES.logo) };
}

/** Ground the designer leaves free for the fixtures: one circle per fixture, two for the logo gateway's posts. */
export function clearGround(port: Pick<Harbour, 'x' | 'z' | 'yaw'>): Circle[] {
  const { logo, treasury, ...one } = FIXTURES;
  const circle = (s: PortSpot): Circle => ({ ...portPoint(port, s.u, s.v), radius: s.clear });
  return [...Object.values(one).map(circle), ...treasury.map(circle), ...[-1, 1].map((k) => circle({ ...logo, v: logo.v + k * LOGO_POST }))];
}

/** Metres from a fixture's spot within which its prompt shows (E or tap). */
export const REACH = 3.2;
