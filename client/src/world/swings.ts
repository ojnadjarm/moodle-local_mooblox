import { CylinderGeometry, type BufferGeometry } from 'three';
import { bar, lash, plank, pole, rope } from './props/craft';
import { Parts } from './props/parts';
import { PropColour as C } from './props/prop-shapes';

/** The radius of the sand the swings stand on (m). */
export const SWING_BED = 2.4;

const TOP = 2.55;
/** How far a leg leans (radians) and how far the frames stand off the middle. */
const LEAN = 0.27;
const FRAME_X = 1.55;

/**
 * The main island's swing set, front +z, its bed's sand at y 0: two timber frames lashed to a top pole, two plank seats on rope,
 * one left mid-swing, and the hollows feet have worn under them. `loose` stops nobody.
 */
export function swings(main: number, second: number, worn: number): { solid: BufferGeometry; loose: BufferGeometry } {
  const [solid, loose] = [new Parts(), new Parts()];
  const leg = (TOP + 0.22) / Math.cos(LEAN);
  for (const x of [-FRAME_X, FRAME_X]) {
    for (const s of [-1, 1]) solid.add(pole(0.08, leg, 6, 0.11), null, x, (TOP + 0.22) / 2, s * Math.sin(LEAN) * (leg / 2 - 0.2), 0, -s * LEAN);
    solid.add(plank(0.07, 0.13, 1.25), null, x, 0.75, 0);
    lash(loose, x, TOP, 0, 0.17, 3, 0, Math.PI / 2);
    loose.add(bar(0.115, 0.2, main), null, x * 1.2, TOP, 0, 0, 0, Math.PI / 2);
  }
  solid.add(pole(0.095, FRAME_X * 2 + 0.8), null, 0, TOP, 0, 0, 0, Math.PI / 2);
  for (const [x, swing, colour] of [[-0.68, 0, main], [0.68, 0.42, second]] as const) {
    const down = TOP - 0.62;
    const at = (r: number): readonly [number, number] => [TOP - Math.cos(swing) * r, Math.sin(swing) * r];
    const [y, z] = at(down);
    for (const s of [-0.24, 0.24]) {
      loose.add(rope([[x + s, TOP - 0.08, 0], [x + s, y, z]], 0.025, 1), C.rope, 0, 0, 0);
      loose.add(bar(0.125, 0.06, C.rope, 6), null, x + s, TOP, 0, 0, 0, Math.PI / 2);
    }
    loose.box(0.64, 0.07, 0.3, colour, x, y, z, 0, -swing);
    loose.add(new CylinderGeometry(0.42, 0.42, 0.012, 9).scale(1, 1, 1.5), worn, x, 0.004, 0);
  }
  return { solid: solid.geometry('swings'), loose: loose.geometry('swings') };
}
