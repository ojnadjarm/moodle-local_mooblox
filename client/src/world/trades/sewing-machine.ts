import { Color, Matrix4, Vector3, type BufferGeometry } from 'three';
import type { NameBoard, ShopParts } from '../../hub/hub-shops';
import { LIT, type Drive, type Part } from '../clockwork';
import { box, card, lathe, plaque, prism } from '../landmarks/shapes';
import { block, join, loft, painted, skin, tag } from '../loft';
import type { LookPalette } from '../look';
import { Surface } from '../surfaces';
import { as, BRASS, front, lantern, limb, plain, standing } from './bits';
import { masterTailor } from './masters';
import { CREAM, ease, PURPLE, RED, STEEL, Watch, workerParts, YELLOW, type P3 } from './people';

/** The hub's Tailor Shop, front +z, ground y 0: a sewing machine as big as a house, the master tailor at its table. */

const TEAL = 0x2fa39a;
const CORAL = 0xf07a5f;
const PLUM = 0x553a9e;
const PLUM_LIT = 0x7452c4;
const IRON = 0x3d4158;
const THREAD = 0xee5350;

/** The name on the machine's arm, and how far along it. */
export const MACHINE_NAME: NameBoard = { y: 5.35, z: 0.98, w: 2.5, h: 1.25 };
export const MACHINE_NAME_X = -0.2;
/** The table's top, the pillar (x), the arm's axis, where the needle comes down, the hand wheel, and how far the needle moves. */
const BENCH = 1.28;
const PILLAR = 2.35;
const ARM = { y: 5.4, z: -0.25 } as const;
const NEEDLE = { x: -2.55, z: 0.66 } as const;
const WHEEL: P3 = [3.8, 5.2, ARM.z];
const STROKE = 0.52;
/** The thread's last hook on the machine, and the one on the needle's clamp while it is up. */
const HOOK: P3 = [-2.62, 4.6, 1.06];
const CLAMP: P3 = [NEEDLE.x, 3.5, NEEDLE.z + 0.3];

/** The machine's pillar and arm, one body. */
function machine(): BufferGeometry[] {
  const pillar = [[0.16, 1.3, 1.75], [0.5, 1.3, 1.75], [0.62, 1.12, 1.55], [3.9, 1.0, 1.42], [4.7, 1.12, 1.42], [6.15, 1.12, 1.36], [6.5, 0.8, 1.0]] as const;
  const arm = [[-3.62, 0.72, 0.85], [-3.35, 0.98, 1.14], [-1.9, 0.98, 1.14], [-1.4, 0.76, 1.05], [0.9, 0.82, 1.08], [1.6, 1.0, 1.12]] as const;
  return [
    loft(pillar.map(([y, w, d]) => ({ z: y, y: 0.35, w, h: d, c: 0.28 })), (_, n) => (n.y > 0.5 || n.z > 0.5 ? PLUM_LIT : PLUM)).rotateX(-Math.PI / 2).translate(PILLAR, 0, 0),
    loft(arm.map(([x, h, d]) => ({ z: x, y: ARM.y, x: -ARM.z, w: d, h, c: 0.3 })), (_, n) => (n.y > 0.4 || n.x < -0.8 ? PLUM_LIT : PLUM)).rotateY(Math.PI / 2),
  ];
}

/** A spool of thread standing on y 0, its thread wound in `turns`. */
function spool(r: number, h: number, rim: number, turns: number, thread: number, wood: number): BufferGeometry[] {
  const step = (h - rim * 2) / turns;
  const profile = Array.from({ length: turns * 2 + 1 }, (_, k): [number, number] => [r + (k % 2 ? step * 0.28 : 0), rim + (k * step) / 2]);
  return [...as(Surface.wood, standing(prism(r * 1.27, r * 1.27, rim, 12, wood)), prism(r * 1.2, r * 1.27, rim, 12, wood, 0, h - rim)), ...as(Surface.cloth, lathe(profile, 10, thread, 0, 0, 0, false))];
}

/** A ring round x, `tube` thick, `r` out. */
const hoop = (r: number, tube: number, sides: number, colour: number): BufferGeometry =>
  lathe([[r + tube, -tube], [r + tube, tube], [r - tube, tube], [r - tube, -tube], [r + tube, -tube]], sides, colour, 0, 0, 0, false).rotateZ(Math.PI / 2).translate(...WHEEL);

/** What is sewn: from under the needle over the table's edge down to the grass, as rows of [y, z, x shift]. */
const ROWS: readonly P3[] = [[BENCH + 0.03, 0.05, 0], [BENCH + 0.03, 0.84, 0], [BENCH, 1.74, 0], [0.62, 1.88, 0.05], [0.16, 2.1, 0.12], [0.1, 2.9, 0.35]];
const PATCH = { x: -3.0, w: 0.86, n: 3 } as const;
function patchwork(far = false): { patches: BufferGeometry[]; stitches: BufferGeometry[] } {
  const tones = [CORAL, CREAM, TEAL, YELLOW, PURPLE];
  const patches: BufferGeometry[] = [];
  const stitches: BufferGeometry[] = [];
  for (let r = 0; r + 1 < ROWS.length; r++) {
    const [[ya, za, sa], [yb, zb, sb]] = [ROWS[r]!, ROWS[r + 1]!];
    const up = new Vector3(0, zb - za, ya - yb).normalize();
    for (let i = 0; i < PATCH.n; i++) {
      const xa = PATCH.x + i * PATCH.w;
      const ring = (k: number): Vector3[] => [[xa + sa, ya, za], [xa + sb, yb, zb], [xa + PATCH.w + sb, yb, zb], [xa + PATCH.w + sa, ya, za]].map((q) => new Vector3(...q).addScaledVector(up, k));
      const tone = tones[(i * 2 + r * 3) % 5]!;
      patches.push(tag(far ? flat(ring(0.05), tone) : skin([ring(0), ring(0.05)], tone, 'last'), Surface.cloth));
      if (far) continue;
      if (i < PATCH.n - 1) for (const s of [0.25, 0.75]) stitches.push(stitch(new Vector3(xa + PATCH.w + sa + (sb - sa) * s, ya + (yb - ya) * s, za + (zb - za) * s).addScaledVector(up, 0.075), new Vector3(1, 0, 0), up));
      if (r > 0) for (const s of [0.28, 0.72]) stitches.push(stitch(new Vector3(xa + sa + PATCH.w * s, ya, za).addScaledVector(up, 0.075), new Vector3(0, yb - ya, zb - za).normalize(), up));
    }
  }
  return { patches, stitches };
}

/** One big stitch lying on cloth: `along` its thread, `up` off the cloth. */
function stitch(at: Vector3, along: Vector3, up: Vector3): BufferGeometry {
  const side = along.clone().cross(up).multiplyScalar(0.03);
  const corner = (k: number, s: number): Vector3 => at.clone().addScaledVector(along, k * 0.12).addScaledVector(side, s);
  const [a, b, c, d] = [corner(-1, -1), corner(-1, 1), corner(1, 1), corner(1, -1)];
  return flat([a, b, c, d], THREAD);
}

/** A four-cornered piece, seen from the side its corners run anticlockwise on. */
function flat([a, b, c, d]: readonly Vector3[], colour: number): BufferGeometry {
  const q = new Color(colour);
  return painted([a, b, c, a, c, d].flatMap((v) => v!.toArray()), Array.from({ length: 6 }, () => [q.r, q.g, q.b]).flat());
}

/** A jacket still missing a sleeve, on a wooden form; pins where the sleeve will go. */
function jacketForm(p: LookPalette): { form: BufferGeometry[]; pins: BufferGeometry[] } {
  const c = (w: number, h: number, d: number, colour: number, x: number, y: number): BufferGeometry => tag(block(w, h, d, colour, x, y, 0), Surface.cloth);
  const form = [...as(Surface.wood, standing(prism(0.42, 0.5, 0.12, 8, p.woodDark)), prism(0.07, 0.07, 0.95, 6, p.woodDark, 0, 0.1), prism(0.14, 0.2, 0.2, 8, p.wood, 0, 2.0), prism(0.09, 0.12, 0.12, 8, BRASS, 0, 2.2))];
  form.push(c(0.84, 1.0, 0.62, TEAL, 0, 1.5), c(0.9, 0.16, 0.68, 0x1f7a78, 0, 1.06), c(0.34, 0.9, 0.44, 0xe8d5b5, -0.6, 1.52), c(0.4, 0.98, 0.5, TEAL, 0.62, 1.5), c(0.42, 0.14, 0.52, YELLOW, 0.62, 1.065));
  const pins = [0, 1, 2].map((k) => plaque(0.07, 0.06, 6, YELLOW, 0.1, 1.28 + k * 0.26, 0.31));
  for (const s of [-1, 1]) pins.push(tag(block(0.2, 0.34, 0.06, YELLOW, 0, 0, 0).rotateZ(s * 0.35).translate(s * 0.13, 1.86, 0.32), Surface.cloth));
  for (const y of [1.3, 1.6, 1.88]) pins.push(limb([[-0.42, y, 0.3, 0.02], [-0.52, y, 0.42, 0.02]], RED, 3));
  return { form, pins };
}
/** Where the jacket stands. */
const JACKET = new Matrix4().makeRotationY(0.3).setPosition(-3.95, 0, 2.3);

/** Rolls of cloth on the store's shelves: a pair in each bay. */
const ROLLS = [[CORAL, YELLOW, TEAL], [TEAL, 0x2f7fe0, CORAL]] as const;

/** The machine with its table, its cloth store and what it sews; `small` shows from close by. */
export function sewingMachine(p: LookPalette): ShopParts & { readonly small: BufferGeometry[] } {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const small: BufferGeometry[] = [];
  solid.push(...as(Surface.rock, standing(box(7.4, 0.16, 4.3, p.stoneDark, 0, 0, -0.3))), ...machine());
  // The cloth store closes the back: rolls on two shelves, outside its boards, posts, a lit window and a shelf of bobbins.
  solid.push(...as(Surface.wood, box(4.7, 4.5, 0.16, p.wood, -1.15, 0.16, -2.2), box(0.22, 4.6, 0.95, p.woodDark, -3.45, 0.16, -1.87)));
  for (const y of [1.55, 2.95, 4.3]) solid.push(...as(Surface.wood, box(4.6, 0.12, 0.8, p.woodDark, -1.15, y, -1.76)));
  ROLLS.forEach((row, j) => row.forEach((c, i) => {
    const [x, y] = [-2.65 + i * 1.5, 1.67 + j * 1.4];
    for (const [dy, dz, tone] of [[0.3, 0, c], [0.82, -0.12, row[(i + 1) % 3]!]] as const) trim.push(...as(Surface.cloth, limb([[x - 0.66, y + dy, -1.72 + dz, 0.27], [x + 0.66, y + dy, -1.72 + dz, 0.27]], tone, 6)));
  }));
  const back = (g: BufferGeometry): BufferGeometry => g.rotateY(Math.PI).translate(-1.15, 0, -2.28);
  for (const x of [-1.45, 0, 1.45]) solid.push(...as(Surface.wood, back(front(0.2, 4.45, 0.14, p.woodDark, x, 0.16, 0))));
  for (const x of [-0.72, 0.72]) trim.push(...[front(1.0, 1.2, 0.12, BRASS, x, 2.5, 0), front(0.8, 1.0, 0.18, LIT, x, 2.6, 0), front(0.06, 1.0, 0.24, BRASS, x, 2.6, 0), front(0.8, 0.06, 0.24, BRASS, x, 3.07, 0)].map(back));
  solid.push(...as(Surface.wood, back(box(2.9, 0.1, 0.5, p.woodDark, 0, 1.1, 0.25))));
  [TEAL, YELLOW, CORAL, PURPLE].forEach((c, k) => small.push(...spool(0.19, 0.62, 0.09, 3, c, p.wood).map((g) => back(g.translate(-1.05 + k * 0.7, 1.2, 0.28)))));
  // The door in the pillar, a round window where a machine has its stitch dial, one more on the back and under the wheel; a lantern to sew by.
  const z = 1.21;
  solid.push(...as(Surface.rock, standing(box(1.7, 0.28, 0.6, p.trim, PILLAR, 0, 1.75))));
  solid.push(...as(Surface.wood, front(1.5, 2.2, 0.2, BRASS, PILLAR, 0.5, z), plaque(0.75, 0.2, 14, BRASS, PILLAR, 2.7, z), front(1.2, 2.16, 0.28, RED, PILLAR, 0.54, z), plaque(0.6, 0.28, 14, RED, PILLAR, 2.7, z)));
  trim.push(plaque(0.32, 0.34, 10, LIT, PILLAR, 2.55, z), plaque(0.09, 0.44, 6, BRASS, PILLAR + 0.42, 1.6, z));
  const dial = (y: number): BufferGeometry[] => [plaque(0.62, 0.26, 16, BRASS, 0, y, 0), plaque(0.47, 0.32, 14, LIT, 0, y, 0), front(0.07, 0.94, 0.38, BRASS, 0, y - 0.47, 0), front(0.94, 0.07, 0.38, BRASS, 0, y - 0.035, 0)];
  trim.push(...dial(5.0).map((g) => g.translate(PILLAR, 0, 0.98)), ...dial(3.2).map((g) => g.rotateY(Math.PI).translate(PILLAR, 0, -1.74)), ...dial(2.5).map((g) => g.rotateY(Math.PI / 2).translate(PILLAR + 1.02, 0, ARM.z)), ...lantern(0.62, 4.68, 0.3, 0.2));
  // Brass lines along the arm, front and back; the head's front plate.
  for (const dy of [0.62, -0.5]) trim.push(front(2.7, 0.07, 0.1, BRASS, MACHINE_NAME_X, ARM.y + dy - 0.03, 0.8), front(4.2, 0.07, 0.1, BRASS, 0, ARM.y + dy - 0.03, 0).rotateY(Math.PI).translate(-0.4, 0, -1.32));
  solid.push(front(1.2, 1.35, 0.12, BRASS, -2.62, ARM.y - 0.72, 0.9), front(0.98, 1.13, 0.16, PLUM, -2.62, ARM.y - 0.61, 0.9));
  // The bush the needle bar runs in, the foot that holds the cloth, the wheel's axle.
  solid.push(prism(0.3, 0.36, 0.5, 8, BRASS, NEEDLE.x, 4.02, NEEDLE.z), prism(0.08, 0.08, 3.0, 5, BRASS, NEEDLE.x, BENCH + 0.12, NEEDLE.z - 0.62), block(0.62, 0.1, 0.8, BRASS, NEEDLE.x, BENCH + 0.12, NEEDLE.z - 0.5), limb([[3.4, 5.2, ARM.z, 0.16], [3.95, 5.2, ARM.z, 0.16]], BRASS, 6));
  // The spool on the arm, its thread over the guide and down the head to the hook.
  solid.push(...spool(0.62, 1.75, 0.2, 5, THREAD, p.wood).map((g) => g.translate(0.55, 6.1, ARM.z)), prism(0.1, 0.1, 0.3, 6, BRASS, 0.55, 7.85, ARM.z));
  trim.push(prism(0.07, 0.07, 0.75, 5, BRASS, -1.75, 6.25, ARM.z), prism(0.14, 0.14, 0.14, 6, BRASS, -1.75, 6.95, ARM.z), limb([[-2.62, 4.72, 1.0, 0.05], [-2.62, 4.55, 1.12, 0.05]], BRASS, 4));
  trim.push(limb([[0.1, 7.3, 0.3, 0.035], [-1.75, 7.03, ARM.z + 0.13, 0.035], [-2.62, 6.35, 0.55, 0.035], [-2.62, 6.1, 1.0, 0.035], [...HOOK, 0.035]], THREAD, 3));
  // The table on two iron legs, the treadle between them.
  solid.push(...as(Surface.wood, box(4.9, 0.16, 1.7, p.wood, -1.1, BENCH - 0.18, 0.86)));
  for (const x of [-3.2, 0.8]) for (const s of [-1, 1]) solid.push(limb([[x, BENCH - 0.2, 0.86 + s * 0.64, 0.09], [x, 0.7, 0.86, 0.09], [x, 0.18, 0.86 + s * 0.64, 0.09]], IRON, 5));
  trim.push(...as(Surface.metal, box(1.5, 0.09, 0.8, IRON, -0.6, 0.36, 0.5)));
  const { patches, stitches } = patchwork();
  trim.push(...patches);
  small.push(...stitches);
  // The big shears on the table.
  for (const s of [-1, 1]) {
    small.push(limb([[0.62, BENCH + 0.05, 0.62, 0.075], [0.62 + s * 0.13, BENCH + 0.05, -0.1, 0.02]], STEEL, 4));
    small.push(limb(Array.from({ length: 6 }, (_, k) => [0.62 + s * 0.17 + Math.cos(k * 1.257) * 0.15, BENCH + 0.05, 0.92 + Math.sin(k * 1.257) * 0.15, 0.045] as const), RED, 3));
  }
  const { form, pins } = jacketForm(p);
  solid.push(...form.map((g) => g.applyMatrix4(JACKET)));
  small.push(...pins.map((g) => g.applyMatrix4(JACKET)));
  return { solid: plain(solid), trim: plain(trim), small: plain(small) };
}

/** The machine from farther off, and the shadow it throws at any distance. */
export function machineFar(p: LookPalette): BufferGeometry[] {
  const out = [...machine(), ...as(Surface.rock, standing(box(7.4, 0.16, 4.3, p.stoneDark, 0, 0, -0.3)))];
  out.push(...as(Surface.wood, standing(box(4.9, 4.5, 0.3, p.wood, -1.15, 0.16, -2.15)), standing(box(0.22, 4.6, 0.95, p.woodDark, -3.45, 0.16, -1.87)), box(4.9, 0.2, 1.7, p.wood, -1.1, BENCH - 0.2, 0.86)));
  ROLLS.forEach((row, j) => row.forEach((c, i) => out.push(card(1.32, 0.56, c, -2.65 + i * 1.5, 1.97 + j * 1.4, -1.45), card(1.32, 0.5, row[(i + 1) % 3]!, -2.65 + i * 1.5, 2.49 + j * 1.4, -1.5))));
  for (const x of [-3.2, 0.8]) out.push(standing(box(0.16, 1.0, 1.1, IRON, x, 0.1, 0.86)));
  out.push(standing(front(1.5, 3.0, 0.1, BRASS, PILLAR, 0.45, 1.24)), front(1.16, 2.7, 0.14, RED, PILLAR, 0.5, 1.24), standing(front(1.7, 0.3, 0.6, p.trim, PILLAR, 0, 1.75)));
  out.push(plaque(0.62, 0.2, 7, BRASS, PILLAR, 5.0, 0.98), plaque(0.47, 0.26, 7, LIT, PILLAR, 5.0, 0.98), plaque(0.55, 0.14, 6, LIT, 0, 3.2, 0).rotateY(Math.PI).translate(PILLAR, 0, -1.74), plaque(0.55, 0.14, 6, LIT, 0, 2.5, 0).rotateY(Math.PI / 2).translate(PILLAR + 1.06, 0, ARM.z));
  for (const x of [-1.87, -0.43]) out.push(card(0.9, 1.1, LIT, 0, 0, 0).rotateY(Math.PI).translate(x, 3.1, -2.36));
  out.push(front(1.1, 1.25, 0.14, BRASS, -2.62, ARM.y - 0.67, 0.9), prism(0.3, 0.3, 0.5, 4, BRASS, NEEDLE.x, 4.02, NEEDLE.z), prism(0.1, 0.06, 2.4, 4, STEEL, NEEDLE.x, BENCH + 0.5, NEEDLE.z));
  // Inside the wheel that turns, so the two never fight.
  out.push(hoop(1.05, 0.11, 8, BRASS), ...as(Surface.wood, prism(0.78, 0.78, 0.2, 7, p.wood, 0.55, 6.1, ARM.z), prism(0.78, 0.78, 0.2, 7, p.wood, 0.55, 7.65, ARM.z)), ...as(Surface.cloth, prism(0.66, 0.66, 1.35, 7, THREAD, 0.55, 6.3, ARM.z, true)));
  out.push(...patchwork(true).patches);
  const c = (w: number, h: number, colour: number, x: number, y: number): BufferGeometry => box(w, h, 0.56, colour, x, y, 0).applyMatrix4(JACKET);
  return plain([...out, c(0.84, 1.05, TEAL, 0, 1.0), c(0.36, 1.0, TEAL, 0.6, 1.0), c(0.3, 0.9, 0xe8d5b5, -0.57, 1.07), c(0.16, 1.0, p.woodDark, 0, 0)]);
}

/** Where the master stands, and the middle of the head. */
const STAND = new Matrix4().makeScale(0.9, 0.9, 0.9).setPosition(-0.95, 0.16, -0.4);

/** The master (body, head, both arms), the needle with its bar, the hand wheel, the thread from the hook to the needle. */
export function masterTailorParts(): Part[] {
  const { x, z } = NEEDLE;
  const needle = [prism(0.19, 0.19, 1.3, 8, STEEL, x, 3.4, z), prism(0.28, 0.22, 0.4, 8, BRASS, x, 3.28, z), prism(0.13, 0.02, 1.52, 6, 0xf2f5fb, x, BENCH + STROKE, z), limb([[...CLAMP, 0.03], [x, 2.25, z + 0.1, 0.03]], THREAD, 3)];
  const wheel = [hoop(1.05, 0.15, 14, BRASS)];
  for (const a of [0.4, 0.4 + Math.PI / 2]) wheel.push(limb([[WHEEL[0], WHEEL[1] + Math.cos(a), WHEEL[2] + Math.sin(a), 0.08], [WHEEL[0], WHEEL[1] - Math.cos(a), WHEEL[2] - Math.sin(a), 0.08]], BRASS, 4));
  return [
    ...workerParts(masterTailor([[-0.72, 1.38, 0.72], [0.66, 1.38, 0.72]]), STAND),
    { geometry: join(needle), rest: new Matrix4() },
    { geometry: join(wheel).translate(-WHEEL[0], -WHEEL[1], -WHEEL[2]), rest: new Matrix4().makeTranslation(...WHEEL) },
    { geometry: join([limb([[0, 0, 0, 0.035], [0, 1, 0, 0.035]], THREAD, 3)]), rest: new Matrix4() },
  ];
}

/** Stitches in a row, seconds for each, and the rest after them, the cloth drawn back in its first part. */
const SEWING = { stitches: 5, each: 1.4, rest: 4.5, back: 1.4 } as const;

/** A few stitches, wheel and needle together, the hands leading the cloth on; then a rest. A kid who comes is looked at first. */
export function masterTailorDrive(): Drive {
  const watch = new Watch();
  const [hook, clamp] = [new Vector3(...HOOK), new Vector3()];
  let clock = 0;
  return (rig, t, dt, works) => {
    watch.step(works.kid, -0.95, -0.4, 0, dt);
    clock += dt * (1 - watch.look);
    const s = clock % (SEWING.stitches * SEWING.each + SEWING.rest);
    const n = Math.min(SEWING.stitches, s / SEWING.each);
    const turn = Math.floor(n) + ease(n % 1);
    const home = ease((s - SEWING.stitches * SEWING.each) / SEWING.back);
    rig.pose(1, 0.3 + (watch.yaw - 0.3) * watch.look + Math.sin(t * 0.5) * 0.03, 0.24 - watch.look * 0.16, 0.03);
    rig.pose(2, 0, -0.05 * Math.sin(home * Math.PI), 0, (turn / SEWING.stitches) * (1 - home) * 0.2);
    rig.slide(3, -STROKE * Math.sin((turn % 1) * Math.PI) ** 2);
    rig.turn(4, 'X', turn * 2 * Math.PI);
    rig.point(3, clamp.set(...CLAMP));
    rig.stretch(5, hook, clamp);
  };
}
