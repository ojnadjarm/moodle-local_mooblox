import { legFor, type Destination } from '../domain/destination';
import type { Pose } from '../sea/ports';
import type { Circle } from '../world/layout';
import { ROW_DISTANCE, ROW_STEP } from './horizon-plan';
import { ARCH } from './rainbow-arch-plan';

/** Where a course world raises the arch to the student's pick (another course or the hub). Pure: no three.js, no DOM. */

const DEG = Math.PI / 180;
/** Distances (m) out from the port mouth or the bow tried in turn, the hub's rows. */
export const GATE_OUT = [ROW_DISTANCE, ROW_DISTANCE + ROW_STEP, ROW_DISTANCE + 2 * ROW_STEP] as const;
/** Turns off the bow tried at each distance: straight on first, then alternating outwards. */
const TURNS = [0, 1, -1, 2, -2, 3, -3, 4, -4, 6, -6].map((k) => k * 15 * DEG);
/** Open water (m) kept between the arch's span and an island's rim. */
const CLEAR = 12;

/** The place the mark asks to cross to from course `here`: 'hub', another course's id, or null (no mark, or a mark in this course). */
export function gateTo(mark: Destination | null, here: number): number | 'hub' | null {
  const leg = legFor(mark, { place: 'course', course: here, section: 0, walking: false });
  return leg?.kind === 'gate' ? leg.to : null;
}

/** The arch's centre: ahead of `from` (the port mouth, or the bow afloat), turned and moved out until its span clears every island. */
export function gateSpot(from: Pose, islands: readonly Circle[]): { x: number; z: number } {
  const at = (d: number, t: number) => ({ x: from.x + Math.sin(from.yaw + t) * d, z: from.z + Math.cos(from.yaw + t) * d });
  for (const d of GATE_OUT) {
    for (const t of TURNS) {
      const p = at(d, t);
      if (islands.every((c) => Math.hypot(c.x - p.x, c.z - p.z) > c.radius + ARCH.r + CLEAR)) return p;
    }
  }
  return at(GATE_OUT[0], 0);
}
