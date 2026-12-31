import { Matrix4, Quaternion, Vector3, type BufferGeometry } from 'three';
import type { NameBoard, ShopParts } from '../../hub/hub-shops';
import { type Drive, type Part } from '../clockwork';
import { box, lathe, prism, without } from '../landmarks/shapes';
import { block, tag } from '../loft';
import type { LookPalette } from '../look';
import { Surface } from '../surfaces';
import { as, BRASS, lantern, limb, standing } from './bits';
import { apprenticeTailor, CREAM, ease, NEEDLE_EYE, SEW_DOWN, STEEL, STITCH, Watch, workerParts, type P3 } from './people';

/** The small Tailor Shop, front +z, ground y 0: a spool of thread to sit in, a needle taller than the shop leaning on it, and an apprentice sewing with the shop's own thread. */

const THREAD = 0xee5350;

export const SPOOL_NAME: NameBoard = { y: 4.92, z: 1.42, w: 1.9, h: 0.52 };
/** The spool: its thread's radius and middle, its height, foot and head, the turns of thread; open from turn `sill` to turn `top`, `gap` rad either side of its front. */
const SPOOL = { r: 1.5, z: -0.3, h: 5.75, rim: 0.36, turns: 11, sill: 4, top: 9, gap: 0.68 } as const;
const STEP = (SPOOL.h - SPOOL.rim * 2) / SPOOL.turns;
/** The seat, over a kid's head at the door, and the opening's top. */
const SEAT = SPOOL.rim + STEP * SPOOL.sill + 0.02;
const OPEN = SPOOL.rim + STEP * SPOOL.top;
const HALF = Math.sin(SPOOL.gap) * SPOOL.r;

/** Thread wound from turn `from` to turn `to`, round `sweep` rad from `turn`. */
function wound(from: number, to: number, sides: number, turn: number, sweep: number): BufferGeometry {
  const profile = Array.from({ length: (to - from) * 2 + 1 }, (_, k): [number, number] => [SPOOL.r + (k % 2 ? STEP * 0.28 : 0), SPOOL.rim + (from + k / 2) * STEP]);
  return tag(lathe(profile, sides, THREAD, 0, 0, SPOOL.z, false, turn, sweep), Surface.cloth);
}

/** The last of the shop's thread before the apprentice's hand: a hook under the opening's top. */
const HOOK: P3 = [HALF - 0.16, OPEN - 0.3, 1.12];

export function spoolShop(p: LookPalette): ShopParts {
  const { r, z, h, rim, turns, sill, top, gap } = SPOOL;
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  solid.push(...as(Surface.wood, standing(prism(r * 1.27, r * 1.27, rim, 14, p.wood, 0, 0, z)), prism(r * 1.2, r * 1.27, rim, 14, p.wood, 0, h - rim, z)));
  solid.push(wound(0, turns, 12, gap, Math.PI * 2 - gap * 2), wound(0, sill, 4, -gap, gap * 2), wound(top, turns, 4, -gap, gap * 2));
  // The room in it: cream walls, a lantern, floor and ceiling, the sill, a frame round the opening.
  solid.push(tag(insideOut(lathe([[r - 0.1, SEAT], [r - 0.1, OPEN]], 9, 0xffe9c0, 0, 0, z, false, gap * 0.9, Math.PI * 2 - gap * 1.8)), Surface.plaster));
  solid.push(...as(Surface.wood, prism(r - 0.05, r - 0.05, 0.12, 12, p.wood, 0, SEAT - 0.12, z), prism(r - 0.03, r - 0.03, 0.1, 12, p.wood, 0, OPEN - 0.1, z)));
  solid.push(...as(Surface.wood, box(HALF * 2 + 0.22, 0.19, 0.6, p.wood, 0, SEAT - 0.16, z + r - 0.12), box(HALF * 2, 0.2, 0.44, p.woodDark, 0, OPEN - 0.205, z + r - 0.18)));
  for (const s of [-1, 1]) solid.push(...as(Surface.wood, box(0.13, OPEN - SEAT, 0.2, p.woodDark, s * (HALF + 0.02), SEAT, z + Math.cos(gap) * r + 0.02)));
  solid.push(...as(Surface.wood, without(box(SPOOL_NAME.w + 0.12, SPOOL_NAME.h + 0.12, 0.2, p.woodDark, 0, SPOOL_NAME.y - SPOOL_NAME.h / 2 - 0.06, SPOOL_NAME.z - 0.12), 0, 0, -1)));
  // Two smaller spools are the steps up to the seat.
  for (const [x, sz, tall, colour] of [[-1.62, 1.75, 0.75, 0xf6c445], [-1.0, 1.72, 1.5, 0x2fa39a]] as const) {
    solid.push(...as(Surface.wood, standing(prism(0.36, 0.36, 0.1, 9, p.wood, x, 0, sz)), prism(0.36, 0.36, 0.1, 9, p.wood, x, tall - 0.1, sz)), ...as(Surface.cloth, prism(0.29, 0.29, tall - 0.2, 9, colour, x, 0.1, sz, true)));
  }
  // The needle, leaning on the spool's head.
  const [foot, eye] = [[2.42, 0, 1.1], [1.62, 6.75, 0.5]] as const;
  const along = (k: number): P3 => [foot[0] + (eye[0] - foot[0]) * k, foot[1] + (eye[1] - foot[1]) * k, foot[2] + (eye[2] - foot[2]) * k];
  const steel = 0xf2f5fb;
  const e = along(0.93);
  solid.push(limb([[...along(0), 0.03], [...along(0.16), 0.1], [...along(0.86), 0.12]], steel, 6));
  for (const s of [-1, 1]) solid.push(limb([[...along(0.85), 0.09], [e[0] + s * 0.14, e[1], e[2], 0.055], [...along(1), 0.07]], steel, 5));
  // Its thread, off the top of the spool, through the eye and down to the hook; the apprentice pulls the rest.
  trim.push(limb([[0.95, h - rim - 0.2, z + 1.3, 0.032], [1.3, h + 0.2, 0.75, 0.032], [e[0], e[1], e[2] + 0.02, 0.032], [e[0] + 0.05, 5.35, 1.0, 0.032], [1.42, 4.55, 1.32, 0.032], [HOOK[0], HOOK[1], HOOK[2], 0.032]], THREAD, 3));
  trim.push(limb([[HOOK[0], OPEN - 0.19, HOOK[2] - 0.02, 0.035], [HOOK[0], HOOK[1] - 0.05, HOOK[2] - 0.02, 0.035], [HOOK[0], HOOK[1] - 0.05, HOOK[2] + 0.08, 0.035]], BRASS, 4));
  trim.push(...lantern(-0.62, OPEN - 0.1, 0.35, 0.12));
  // A finished outfit on a peg out of the spool's head.
  trim.push(...as(Surface.wood, limb([[-1.4, h - 0.55, 0.3, 0.07], [-2.3, h - 0.45, 0.42, 0.06]], p.woodDark, 5)), ...outfit().map((g) => g.rotateY(-0.3).translate(-2.2, h - 4.55, 0.42)));
  return { solid, trim };
}

/** `g` seen from inside. */
function insideOut(g: BufferGeometry): BufferGeometry {
  const pos = g.getAttribute('position');
  const [b, c] = [new Vector3(), new Vector3()];
  for (let i = 0; i < pos.count; i += 3) {
    b.fromBufferAttribute(pos, i + 1), c.fromBufferAttribute(pos, i + 2);
    pos.setXYZ(i + 1, c.x, c.y, c.z), pos.setXYZ(i + 2, b.x, b.y, b.z);
  }
  g.computeVertexNormals();
  return g;
}

/** A shirt and trousers on a hanger. */
function outfit(): BufferGeometry[] {
  const [blue, navy] = [0x2f7fe0, 0x3a3f73];
  const y = 3.35;
  const out = as(Surface.cloth, block(0.86, 0.95, 0.3, blue, 0, y - 0.55, 0), block(0.9, 0.16, 0.34, CREAM, 0, y - 0.5, 0));
  for (const s of [-1, 1]) out.push(...as(Surface.cloth, block(0.3, 0.6, 0.28, blue, 0, -0.28, 0).rotateZ(s * 0.22).translate(s * 0.52, y - 0.1, 0), block(0.38, 0.85, 0.28, navy, s * 0.21, y - 1.42, 0, 0.9)));
  return [...out, limb([[0, y + 0.72, 0, 0.03], [0, y + 0.1, 0, 0.03]], STEEL, 4), limb([[-0.55, y - 0.08, 0, 0.045], [0, y + 0.12, 0, 0.045], [0.55, y - 0.08, 0, 0.045]], 0x8a5636, 4)];
}

/** The box that keeps a kid out of the opening. */
export const TAILOR_GUARD = { at: [0, (SEAT + OPEN) / 2, 0.75], size: [HALF * 2, OPEN - SEAT, 1.1] } as const;

/** Where the apprentice sits. */
const SIT = new Matrix4().compose(new Vector3(-0.03, SEAT, SPOOL.z + SPOOL.r - 0.36), new Quaternion(), new Vector3(0.84, 0.84, 0.84));
const NECK = new Vector3(0, 1.3, 0).applyMatrix4(SIT);

/** The apprentice (body, head, the arm that sews), the thread from the hook to the needle, and from the needle to the stitch. */
export const tailorParts = (): Part[] => [
  ...workerParts(apprenticeTailor(), SIT),
  ...[0.026, 0.018].map((r) => ({ geometry: limb([[0, 0, 0, r], [0, 1, 0, r]], THREAD, 3), rest: new Matrix4() })),
];

/** Stitches in a row, seconds for each, and the rest after them. */
const SEWING = { stitches: 4, each: 3, rest: 3.2 } as const;

/** Down into the cloth and up with the thread, a few stitches, then a rest; a kid who comes is looked at first. */
export function tailorDrive(): Drive {
  const watch = new Watch();
  const [hook, stitch, eye, turn, still] = [new Vector3(...HOOK), new Vector3(...STITCH).applyMatrix4(SIT), new Vector3(), new Quaternion(), new Quaternion()];
  let clock = 0;
  return (rig, _, dt, works) => {
    watch.step(works.kid, NECK.x, NECK.z, 0, dt);
    clock += dt * (1 - watch.look);
    const s = clock % (SEWING.stitches * SEWING.each + SEWING.rest);
    const q = s % SEWING.each;
    const down = s < SEWING.stitches * SEWING.each ? ease(q / 0.9) * (1 - ease((q - 1.1) / 1.2)) : 0;
    rig.pose(1, 0.08 - down * 0.06 + (watch.yaw - 0.08) * watch.look, 0.22 + down * 0.08 + watch.look * 0.02, -0.06);
    rig.spin(2, turn.slerpQuaternions(still, SEW_DOWN, down));
    rig.point(2, eye.copy(NEEDLE_EYE));
    rig.stretch(3, hook, eye);
    rig.stretch(4, eye, stitch);
  };
}
