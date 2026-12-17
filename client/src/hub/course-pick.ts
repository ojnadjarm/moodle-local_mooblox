import type { Pose } from '../sea/ports';
import type { Slot } from './horizon-plan';

/** Courses up to which heading for a placeholder picks it (D16: over 10 a pick comes first). */
export const HEADING_PICKS = 10;
/** Seconds the bow has to stay on one placeholder before heading picks it. */
export const HOLD = 1.5;
/** Metres out from the harbour mouth past which, over 10 courses and with no pick, the "Pick a course" chip shows. */
export const HINT_OUT = 100;

/** The boat as the pick rules read it. */
export interface PickBoat {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly afloat: boolean;
}

/** A pick made by holding the bow on a placeholder. */
export interface HeadingPick {
  readonly course: number;
}

/** Whether a course can be picked at all: a course locked by its path cannot (it says why instead). */
export function pickable(state: 'open' | 'locked' | 'done'): boolean {
  return state !== 'locked';
}

/** Metres the boat is out to sea past the harbour mouth (negative inside the harbour). */
export function outFrom(mouth: Pose, boat: Pick<PickBoat, 'x' | 'z'>): number {
  return (boat.x - mouth.x) * Math.sin(mouth.yaw) + (boat.z - mouth.z) * Math.cos(mouth.yaw);
}

/**
 * The pick rules at sea (pure). Up to 10 courses: past the breakwater with no mark, the bow held within half a pitch of one
 * placeholder for 1.5 s picks it; an explicit pick (any mark) is never overridden. Over 10: heading picks nothing, and past
 * 100 m out with no mark `hint` asks for a pick.
 */
export class CoursePick {
  hint = false;
  private aim: number | null = null;
  private held = 0;

  constructor(
    private readonly mouth: Pose,
    private readonly open: (course: number) => boolean = () => true,
  ) {}

  /** One step of `dt` seconds; `marked` is whether the student has a mark. Returns the course picked by heading, if any. */
  step(dt: number, boat: PickBoat, slots: readonly Slot[], marked: boolean): HeadingPick | null {
    const out = boat.afloat ? outFrom(this.mouth, boat) : -Infinity;
    this.hint = slots.length > HEADING_PICKS && !marked && out > HINT_OUT;
    const aim = slots.length <= HEADING_PICKS && !marked && out > 0 ? this.aimed(boat, slots) : null;
    if (aim !== this.aim) {
      this.aim = aim;
      this.held = 0;
    }
    if (aim === null) return null;
    this.held += dt;
    if (this.held < HOLD) return null;
    this.aim = null;
    this.held = 0;
    return { course: aim };
  }

  /** The open placeholder the bow points at within half a pitch, nearest the bow line. */
  private aimed(boat: PickBoat, slots: readonly Slot[]): number | null {
    let best: number | null = null;
    let bestOff = Infinity;
    for (const s of slots) {
      if (!this.open(s.course)) continue;
      const to = Math.atan2(s.x - boat.x, s.z - boat.z);
      const off = Math.abs(Math.atan2(Math.sin(to - boat.yaw), Math.cos(to - boat.yaw)));
      if (off < s.pitch / 2 && off < bestOff) {
        best = s.course;
        bestOff = off;
      }
    }
    return best;
  }
}
