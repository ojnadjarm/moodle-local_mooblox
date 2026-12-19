import { BufferAttribute, BufferGeometry, Quaternion, TorusGeometry, Vector3 } from 'three';
import { box, cone, disc, facet, gable, lathe, prism } from '../world/landmarks/shapes';
import type { LookPalette } from '../world/look';
import { grainTops, Surface, type SurfaceId } from '../world/surfaces';

/** A shop's geometry in its own frame (front +z, ground y 0): what the kid and the camera bump into, and light trim (ropes, bunting, flowers) that blocks nothing. */
export interface ShopParts {
  readonly solid: BufferGeometry[];
  readonly trim: BufferGeometry[];
}

/** Where a shop's name card hangs on its front: centre height, out of the front, size. */
export interface NameBoard {
  readonly y: number;
  readonly z: number;
  readonly w: number;
  readonly h: number;
}

type P3 = readonly [number, number, number];

const BRASS = 0xd9a441;
const IRON = 0x4a4f5c;
const ROPE = 0xf4e6cc;
const GLASS = 0x9fd8ef;
const LIT = 0xffd68a;
const RED = 0xe5484d;
const YELLOW = 0xf6c445;
const GREEN = 0x5db761;
const BLUE = 0x2f7fe0;
const PURPLE = 0x8e5ad8;
const TEAL = 0x2fa39a;
const TEAL_DARK = 0x1f7a78;
const CREAM = 0xfff4e0;
const RAINBOW = [RED, 0xf6a833, YELLOW, GREEN, BLUE, PURPLE] as const;

/** Tags every vertex with surface layer `s` (wood grain, roof tiles, plaster, cloth; metal = smooth paint). */
export function tag(g: BufferGeometry, s: SurfaceId): BufferGeometry {
  g.setAttribute('surface', new BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(s), 1));
  return g;
}

const UP = new Vector3(0, 1, 0);

/** A square-section beam (t thick) from `a` to `b`. */
export function beam(a: P3, b: P3, t: number, colour: number): BufferGeometry {
  const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const g = box(t, d.length(), t, colour);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(UP, d.normalize()));
  return g.translate(a[0], a[1], a[2]);
}

/** A two-sided triangle. */
export function tri(a: P3, b: P3, c: P3, colour: number): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([...a, ...b, ...c, ...a, ...c, ...b]), 3));
  return facet(g, colour);
}

/** A slab `len` long (x) by `depth` (z), `t` thick, centred, its x tilted by `tilt` (radians, +x end up), then moved to (x, y, z). */
function slab(len: number, t: number, depth: number, colour: number, tilt: number, x: number, y: number, z: number): BufferGeometry {
  return box(len, t, depth, colour).translate(0, -t / 2, 0).rotateZ(tilt).translate(x, y, z);
}

/** A pitched roof with its ridge along z: two tiled slabs from `ridge` down to `eave` at ±`half`, over z0..z1, and a ridge cap. */
export function roof(half: number, eave: number, ridge: number, z0: number, z1: number, colour: number, cap: number): BufferGeometry[] {
  const rise = ridge - eave;
  const len = Math.hypot(half, rise) + 0.12;
  const tilt = Math.atan2(rise, half);
  const out = [-1, 1].map((s) => tag(slab(len, 0.22, z1 - z0, colour, -s * tilt, (s * half) / 2, (eave + ridge) / 2 + 0.08, (z0 + z1) / 2), Surface.roof));
  out.push(tag(box(0.3, 0.3, z1 - z0 + 0.12, cap).translate(0, -0.15, 0).rotateZ(Math.PI / 4).translate(0, ridge + 0.14, (z0 + z1) / 2), Surface.wood));
  return out;
}

/** A weatherboard wall `len` along x, `h` high, `t` thick, centred on x 0 and z 0: boards in two tones, every other one standing a little proud. */
export function boards(len: number, h: number, t: number, a: number, b: number, board = 0.48): BufferGeometry[] {
  const n = Math.max(1, Math.round(h / board));
  const step = h / n;
  return Array.from({ length: n }, (_, k) => tag(box(len, step, t + (k % 2) * 0.04, k % 2 ? b : a, 0, k * step, 0), Surface.wood));
}

/** A lofted hull station: z, half beam, keel and gunwale heights. */
const STATIONS: readonly (readonly [number, number, number, number])[] = [
  [-2.3, 0.74, 0.3, 1.2],
  [-1.4, 0.98, 0.06, 1.14],
  [-0.3, 1.04, 0, 1.12],
  [0.8, 0.92, 0.04, 1.18],
  [1.7, 0.58, 0.2, 1.3],
  [2.4, 0.06, 0.55, 1.5],
];
/** Strake edges across a side, keel to gunwale: [fraction of the half beam, fraction of the height]. */
const STRAKES: readonly (readonly [number, number])[] = [[0, 0], [0.45, 0.12], [0.86, 0.46], [1, 1]];

/** The boat being built on the slip: bow +z, keel at y 0, the port side (-x) planked and painted, starboard planked low with its frames bare above. */
function hull(p: LookPalette): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const at = (i: number, j: number, s: number): P3 => {
    const [z, w, k, g] = STATIONS[i]!;
    const [fx, fy] = STRAKES[j]!;
    return [s * fx * w, k + fy * (g - k), z];
  };
  const paint = [RED, BLUE, CREAM];
  const raw = [p.wood, 0xd39a6e, p.wood];
  const inside = 0x9a6640;
  for (let i = 0; i + 1 < STATIONS.length; i++) {
    for (const s of [-1, 1]) {
      for (let j = 0; j + 1 < STRAKES.length; j++) {
        // Starboard's top strake only aft: forward of it the frames are still bare.
        if (s > 0 && j === 2 && i >= 2) continue;
        const a = at(i, j, s);
        const b = at(i + 1, j, s);
        const c = at(i + 1, j + 1, s);
        const d = at(i, j + 1, s);
        const outer = s < 0 ? paint[j]! : raw[j]!;
        for (const [q, r, t] of [[a, b, c], [a, c, d]] as const) {
          const mid: P3 = [(q[0] + r[0] + t[0]) / 3, (q[1] + r[1] + t[1]) / 3, (q[2] + r[2] + t[2]) / 3];
          const n = new Vector3(r[0] - q[0], r[1] - q[1], r[2] - q[2]).cross(new Vector3(t[0] - q[0], t[1] - q[1], t[2] - q[2]));
          const flip = n.dot(new Vector3(mid[0], mid[1] - 0.9, 0)) < 0;
          const [u, v] = flip ? [t, r] : [r, t];
          out.push(tag(facet(face(q, u, v), outer), s < 0 ? Surface.metal : Surface.wood), tag(facet(face(q, v, u), inside), Surface.wood));
        }
      }
    }
  }
  // Transom: a fan from the stern's middle, painted blue outside.
  const mid: P3 = [0, (STATIONS[0]![2] + STATIONS[0]![3]) / 2, STATIONS[0]![0]];
  const rim = [...[3, 2, 1].map((j) => at(0, j, -1)), at(0, 0, 1), ...[1, 2, 3].map((j) => at(0, j, 1))];
  for (let k = 0; k + 1 < rim.length; k++) out.push(tag(facet(face(mid, rim[k + 1]!, rim[k]!), BLUE), Surface.metal), tag(facet(face(mid, rim[k]!, rim[k + 1]!), inside), Surface.wood));
  // Keel, stem post, the frames standing bare on starboard and the gunwale stringers.
  for (let i = 0; i + 1 < STATIONS.length; i++) {
    out.push(tag(beam(at(i, 0, 1), at(i + 1, 0, 1), 0.16, p.woodDark), Surface.wood));
    out.push(tag(beam(at(i, 3, -1), at(i + 1, 3, -1), 0.1, p.woodDark), Surface.wood));
    out.push(tag(beam(at(i, 3, 1), at(i + 1, 3, 1), 0.08, p.woodDark), Surface.wood));
  }
  const bow = at(STATIONS.length - 1, 3, 1);
  out.push(tag(beam(at(STATIONS.length - 1, 0, 1), [0, bow[1] + 0.25, bow[2] + 0.05], 0.18, p.woodDark), Surface.wood));
  for (let i = 1; i + 1 < STATIONS.length; i++) for (const s of [-1, 1]) out.push(tag(beam(at(i, 1, s), at(i, 3, s), 0.09, 0xd9a36c), Surface.wood));
  return out;
}

/** One triangle (one-sided), for `facet`. */
function face(a: P3, b: P3, c: P3): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([...a, ...b, ...c]), 3));
  return g;
}

/** A flat ring (rope coil, life ring) lying on y or standing facing +z. */
export function ring(r: number, tube: number, colour: number, x: number, y: number, z: number, standing = false): BufferGeometry {
  const g = facet(new TorusGeometry(r, tube, 5, 12), colour);
  if (!standing) g.rotateX(Math.PI / 2);
  return g.translate(x, y, z);
}

/** Pennants hanging along a line from `a` to `b`, sagging `sag` in the middle, in the Mooblox rainbow. */
export function bunting(a: P3, b: P3, sag: number, flags: number): BufferGeometry[] {
  const pt = (t: number): P3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  const out: BufferGeometry[] = [];
  for (let k = 0; k < 8; k++) out.push(beam(pt(k / 8), pt((k + 1) / 8), 0.035, ROPE));
  for (let k = 1; k <= flags; k++) {
    const t0 = (k - 0.35) / (flags + 1);
    const t1 = (k + 0.35) / (flags + 1);
    const [l, r, m] = [pt(t0), pt(t1), pt(k / (flags + 1))];
    out.push(tag(tri(l, r, [m[0], m[1] - 0.42, m[2]], RAINBOW[k % RAINBOW.length]!), Surface.cloth));
  }
  return out;
}

/** The boatyard's name card: on the board over the shed's doorway. */
export const YARD_NAME: NameBoard = { y: 3.72, z: 1.3, w: 2.8, h: 1.4 };

/** The shed: walls (x ±3.2, z -3.1..1.1), the doorway (x ±2.0 to 3.0 m), wall top and ridge. */
const SHED = { half: 3.2, back: -3.1, front: 1.1, door: 2.0, doorH: 3.0, wall: 3.8, ridge: 6.1 } as const;

/**
 * The boatyard: a weatherboard boat shed under a teal roof, its gable a porthole and a hoist beam, its doorway open on the slip;
 * a boat being built sits on its cradle half out of the door (painted on port, bare frames on starboard), a ladder and paint
 * pots at it; a workbench and vice inside under a lit window, a ship's wheel and planks on that wall, a sawhorse on the apron;
 * oars, a life ring, an anchor and rope; bunting off the hoist.
 */
export function boatyardParts(p: LookPalette): ShopParts {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const { half, back, front, door, doorH, wall, ridge } = SHED;
  const deep = front - back;
  const mz = (front + back) / 2;
  const plank = 0xc58a58;
  // Floor of the shed and the apron in front: planks along the slip.
  solid.push(grainTops(tag(box(half * 2 + 0.24, 0.08, deep + 0.2, p.wood, 0, 0, mz), Surface.wood), 'z'));
  solid.push(grainTops(tag(box(4.8, 0.06, 2.7, p.wood, 0, 0, front + 1.35), Surface.wood), 'z'));
  // Back and side walls, the doorway's cheeks and the header over it.
  for (const g of boards(half * 2, wall, 0.16, p.wood, plank)) solid.push(g.translate(0, 0.08, back));
  for (const s of [-1, 1]) for (const g of boards(deep, wall, 0.16, p.wood, plank)) solid.push(g.rotateY(Math.PI / 2).translate(s * half, 0.08, mz));
  for (const s of [-1, 1]) for (const g of boards(half - door, doorH, 0.16, p.wood, plank)) solid.push(g.translate((s * (half + door)) / 2, 0.08, front));
  for (const g of boards(half * 2, wall - doorH, 0.16, plank, p.wood, 0.4)) solid.push(g.translate(0, doorH + 0.08, front));
  for (const x of [-half, half]) for (const z of [back, front]) solid.push(tag(box(0.3, wall + 0.1, 0.3, p.woodDark, x, 0, z), Surface.wood));
  for (const x of [-door, door]) solid.push(tag(box(0.22, doorH + 0.1, 0.26, p.woodDark, x, 0, front + 0.04), Surface.wood));
  // Gables in vertical boards, the porthole in front, the roof.
  for (const z of [back, front]) solid.push(tag(gable(0.18, half * 2 + 0.16, ridge - wall, p.woodDark, 0, 0, 0).rotateY(Math.PI / 2).translate(0, wall + 0.08, z), Surface.wood));
  solid.push(tag(disc(0.46, 0.14, 14, BRASS, 0, 5.12, front + 0.1), Surface.metal), tag(disc(0.34, 0.16, 14, GLASS, 0, 5.12, front + 0.12), Surface.metal));
  const k = (ridge - wall) / half;
  const over = half + 0.45;
  solid.push(...roof(over, ridge - k * over, ridge + 0.08, back - 0.35, front + 0.55, TEAL, p.woodDark));
  // The name board over the doorway, lanterns either side.
  solid.push(tag(box(YARD_NAME.w + 0.3, YARD_NAME.h + 0.3, 0.12, p.woodDark, 0, YARD_NAME.y - YARD_NAME.h / 2 - 0.15, YARD_NAME.z - 0.1), Surface.wood));
  for (const s of [-1, 1]) {
    const x = s * (YARD_NAME.w / 2 + 0.55);
    trim.push(beam([x, 3.55, front + 0.08], [x, 3.55, front + 0.4], 0.06, IRON), tag(box(0.26, 0.34, 0.26, LIT, x, 3.1, front + 0.4), Surface.metal), tag(cone(0.22, 0.18, 4, IRON, x, 3.44, front + 0.4, Math.PI / 4), Surface.metal));
  }
  // Hoist: a beam out of the gable's apex, its block and a rope down over the bow.
  const tip = front + 1.7;
  solid.push(tag(beam([0, ridge - 0.45, front - 0.3], [0, ridge - 0.45, tip], 0.24, p.woodDark), Surface.wood), tag(box(0.3, 0.4, 0.3, IRON, 0, ridge - 1.05, tip - 0.2), Surface.metal));
  trim.push(beam([0, ridge - 1.05, tip - 0.2], [0, 2.75, tip - 0.2], 0.05, ROPE), ring(0.12, 0.035, IRON, 0, 2.62, tip - 0.2, true));
  // Slip: rails on sleepers from the back of the shed out over the apron.
  for (let z = back + 0.4; z < front + 2.7; z += 0.7) solid.push(tag(box(2.2, 0.07, 0.24, p.woodDark, 0, 0.08, z), Surface.wood));
  for (const x of [-0.75, 0.75]) solid.push(tag(box(0.14, 0.1, front + 2.6 - back, IRON, x, 0.15, (front + 2.6 + back) / 2), Surface.metal));
  // The cradle: sleepers, keel blocks and V-chocks under the hull, shores at its sides.
  const lift = 0.62;
  const hz = -0.2;
  for (const z of [-1.6, -0.1, 1.2]) {
    solid.push(tag(box(2.2, 0.18, 0.34, p.woodDark, 0, 0.2, z + hz), Surface.wood));
    solid.push(tag(box(0.44, 0.12, 0.44, p.wood, 0, 0.38, z + hz), Surface.wood), tag(box(0.4, 0.12, 0.4, plank, 0, 0.5, z + hz), Surface.wood));
    for (const s of [-1, 1]) solid.push(tag(beam([s * 1.0, 0.3, z + hz], [s * 0.56, lift + 0.3, z + hz], 0.14, p.woodDark), Surface.wood));
  }
  for (const z of [-0.9, 0.7]) for (const s of [-1, 1]) solid.push(tag(beam([s * 1.95, 0.08, z + hz], [s * 0.98, lift + 0.62, z + hz], 0.12, p.wood), Surface.wood));
  for (const g of hull(p)) solid.push(g.translate(0, lift, hz));
  // A ladder up the bare side, paint pots and a brush at its foot, a bucket.
  const ladder: [P3, P3] = [[1.95, 0.08, -0.3], [1.05, 2.0, -0.3]];
  for (const dz of [-0.28, 0.28]) solid.push(tag(beam([ladder[0][0], ladder[0][1], ladder[0][2] + dz], [ladder[1][0], ladder[1][1], ladder[1][2] + dz], 0.08, plank), Surface.wood));
  for (let r = 1; r <= 4; r++) {
    const t = r / 5;
    const x = ladder[0][0] + (ladder[1][0] - ladder[0][0]) * t;
    const y = ladder[0][1] + (ladder[1][1] - ladder[0][1]) * t;
    solid.push(tag(box(0.07, 0.07, 0.62, plank, x, y, ladder[0][2]), Surface.wood));
  }
  [RED, BLUE, YELLOW, CREAM].forEach((c, i) => {
    const x = 1.6 + (i % 2) * 0.42;
    const z = 1.7 + Math.floor(i / 2) * 0.42;
    trim.push(tag(prism(0.17, 0.15, 0.32, 8, 0xc9ced8, x, 0.06, z), Surface.metal), tag(prism(0.16, 0.16, 0.03, 8, c, x, 0.38, z), Surface.metal));
  });
  trim.push(tag(beam([1.81, 0.42, 1.91], [2.15, 0.88, 2.2], 0.06, p.woodDark), Surface.wood), tag(box(0.12, 0.14, 0.05, RED, 2.17, 0.88, 2.22), Surface.cloth));
  // Workbench along the port wall inside, its vice, tools hung over it; a sawhorse with a plank out on the apron.
  const bx = -half + 0.55;
  solid.push(tag(box(0.8, 0.12, 1.8, p.wood, bx, 1.0, -2.0), Surface.wood));
  for (const z of [-2.75, -1.25]) for (const x of [bx - 0.3, bx + 0.3]) solid.push(tag(box(0.1, 1.0, 0.1, p.woodDark, x, 0.08, z), Surface.wood));
  solid.push(tag(box(0.3, 0.26, 0.24, IRON, bx + 0.2, 1.12, -1.3), Surface.metal));
  trim.push(tag(box(0.04, 0.42, 0.9, 0xc9ced8, -half + 0.12, 2.0, -2.4), Surface.metal), tag(box(0.08, 0.16, 0.36, p.woodDark, -half + 0.12, 2.12, -1.75), Surface.wood));
  trim.push(tag(box(0.06, 0.5, 0.08, p.woodDark, -half + 0.12, 1.75, -1.35), Surface.wood), tag(box(0.1, 0.12, 0.3, IRON, -half + 0.12, 2.2, -1.35), Surface.metal));
  trim.push(ring(0.28, 0.06, ROPE, 0, 0, 0, true).rotateY(Math.PI / 2).translate(-half + 0.14, 2.6, -0.6));
  const saw = { x: -2.0, z: front + 1.8 };
  for (const dz of [-0.45, 0.45]) for (const s of [-1, 1]) solid.push(tag(beam([saw.x + s * 0.32, 0.06, saw.z + dz], [saw.x, 0.8, saw.z + dz], 0.09, p.wood), Surface.wood));
  solid.push(tag(box(0.12, 0.08, 1.1, p.woodDark, saw.x, 0.78, saw.z), Surface.wood), tag(box(0.3, 0.05, 1.5, plank, saw.x, 0.86, saw.z - 0.1), Surface.wood));
  trim.push(tag(box(0.03, 0.3, 0.6, 0xc9ced8, saw.x + 0.05, 0.91, saw.z + 0.2), Surface.metal), tag(box(0.08, 0.12, 0.18, RED, saw.x + 0.05, 1.12, saw.z + 0.55), Surface.metal));
  // Port wall outside: a lit window over the bench with teal shutters, a ship's wheel, planks leant on it.
  const px = -half - 0.1;
  const wz = -1.9;
  solid.push(tag(box(0.06, 1.0, 1.1, LIT, px, 1.5, wz), Surface.metal), tag(box(0.3, 0.08, 1.3, p.woodDark, px - 0.08, 1.42, wz), Surface.wood));
  for (const [a, b] of [[[px - 0.05, 1.5, wz - 0.55], [px - 0.05, 2.5, wz - 0.55]], [[px - 0.05, 1.5, wz + 0.55], [px - 0.05, 2.5, wz + 0.55]], [[px - 0.05, 2.5, wz - 0.6], [px - 0.05, 2.5, wz + 0.6]], [[px - 0.05, 2.0, wz - 0.55], [px - 0.05, 2.0, wz + 0.55]], [[px - 0.05, 1.5, wz], [px - 0.05, 2.5, wz]]] as const) solid.push(tag(beam(a, b, 0.08, p.woodDark), Surface.wood));
  for (const d of [-1, 1]) solid.push(tag(box(0.06, 1.0, 0.36, TEAL, px - 0.02, 1.5, wz + d * 0.8), Surface.metal));
  const wheel = { y: 2.25, z: 0.05 };
  solid.push(tag(ring(0.5, 0.06, p.woodDark, 0, 0, 0, true).rotateY(Math.PI / 2).translate(px - 0.06, wheel.y, wheel.z), Surface.wood));
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const [cy, cz] = [Math.cos(a), Math.sin(a)];
    solid.push(tag(beam([px - 0.06, wheel.y, wheel.z], [px - 0.06, wheel.y + cy * 0.72, wheel.z + cz * 0.72], 0.06, p.wood), Surface.wood));
  }
  solid.push(tag(prism(0.12, 0.12, 0.12, 8, BRASS, 0, 0, 0).rotateZ(Math.PI / 2).translate(px - 0.12, wheel.y, wheel.z), Surface.metal));
  [0.7, 0.85, 1.0].forEach((z, i) => solid.push(tag(beam([px - 0.55 + i * 0.06, 0.08, z], [px - 0.06, 2.55 - i * 0.2, z + 0.05], 0.12, [plank, p.wood, 0xd9a066][i]!), Surface.wood)));
  // Starboard wall: crossed oars, a life ring, an anchor leaning on it, a coil of rope on the floor.
  const sx = half + 0.12;
  for (const s of [-1, 1]) {
    trim.push(tag(beam([sx, 0.9, mz - 1.2 * s], [sx, 3.0, mz + 1.0 * s], 0.08, p.woodDark), Surface.wood));
    trim.push(tag(box(0.06, 0.6, 0.26, RED, sx, 2.7, mz + 1.0 * s), Surface.metal));
  }
  const lr = { y: 2.0, z: back + 0.5, r: 0.34 };
  solid.push(tag(ring(lr.r, 0.1, RED, 0, 0, 0, true).rotateY(Math.PI / 2).translate(sx + 0.05, lr.y, lr.z), Surface.metal));
  for (let q = 0; q < 4; q++) {
    const a = (q + 0.5) * (Math.PI / 2);
    trim.push(tag(box(0.07, 0.1, 0.2, CREAM, 0, 0, 0).translate(0, -0.05, 0).rotateX(a + Math.PI / 2).translate(sx + 0.13, lr.y + Math.sin(a) * lr.r, lr.z + Math.cos(a) * lr.r), Surface.metal));
  }
  const ax = half + 0.55;
  const az = front - 0.6;
  solid.push(tag(beam([ax, 0.08, az], [sx + 0.08, 1.8, az], 0.14, IRON), Surface.metal));
  solid.push(tag(ring(0.18, 0.05, IRON, 0, 0, 0, true).rotateY(Math.PI / 2).translate(sx + 0.1, 1.95, az), Surface.metal));
  for (const s of [-1, 1]) solid.push(tag(beam([ax - 0.05, 0.15, az], [ax + 0.25, 0.55, az + s * 0.55], 0.1, IRON), Surface.metal));
  solid.push(tag(beam([sx + 0.25, 1.35, az - 0.35], [sx + 0.25, 1.35, az + 0.35], 0.08, IRON), Surface.metal));
  for (let k = 0; k < 3; k++) trim.push(ring(0.42 - k * 0.1, 0.07, ROPE, half + 0.75, 0.12 + k * 0.1, mz - 0.6));
  // Bunting from the hoist's tip to the shed's front corners.
  for (const s of [-1, 1]) trim.push(...bunting([0, ridge - 0.55, tip], [s * (half + 0.1), wall - 0.1, front + 0.1], 0.35, 5));
  return { solid, trim };
}

/** The tailor's name card: on the board between the upper floor's windows. */
export const TAILOR_NAME: NameBoard = { y: 5.05, z: 2.4, w: 2.8, h: 1.4 };

/** The shop: walls (x ±3.3, z -2.4..2.0), plinth, ground floor top, the upper floor's jetty out front, eaves and ridge. */
const SHOP = { half: 3.3, back: -2.4, front: 2.0, plinth: 0.35, floor: 3.85, jetty: 0.22, eave: 6.2, ridge: 8.3 } as const;

/** A blocky mannequin (the kids' own avatar shape, faceless) in an outfit, on a round stand at `y`, `k` its scale. */
export function mannequin(shirt: number, legs: number, hat: 'cap' | 'crown' | 'beanie', x: number, y: number, z: number, k: number): BufferGeometry[] {
  const skin = 0xe8d5b5;
  const out = [prism(0.36, 0.4, 0.08, 10, BRASS, 0, 0, 0)];
  for (const s of [-1, 1]) out.push(box(0.26, 0.86, 0.3, legs, s * 0.15, 0.08, 0));
  out.push(box(0.76, 0.84, 0.4, shirt, 0, 0.94, 0));
  for (const s of [-1, 1]) out.push(box(0.24, 0.78, 0.3, shirt, s * 0.51, 1.0, 0), box(0.22, 0.2, 0.26, skin, s * 0.51, 0.82, 0));
  out.push(box(0.54, 0.54, 0.5, skin, 0, 1.8, 0));
  if (hat === 'cap') out.push(box(0.58, 0.2, 0.54, YELLOW, 0, 2.32, 0), box(0.5, 0.06, 0.3, YELLOW, 0, 2.32, 0.38));
  if (hat === 'beanie') out.push(lathe([[0.3, 0], [0.3, 0.12], [0.24, 0.3], [0.08, 0.38], [0, 0.4]], 8, GREEN, 0, 2.3, 0, false), prism(0.1, 0.1, 0.1, 6, CREAM, 0, 2.68, 0));
  if (hat === 'crown') {
    out.push(prism(0.3, 0.3, 0.16, 8, YELLOW, 0, 2.32, 0));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      out.push(cone(0.08, 0.2, 4, YELLOW, Math.sin(a) * 0.25, 2.48, Math.cos(a) * 0.25));
    }
    out.push(box(0.12, 0.12, 0.06, RED, 0, 2.34, 0.3));
  }
  return out.map((g) => tag(g.scale(k, k, k).translate(x, y, z), Surface.cloth));
}

/** A dress form on a tripod: hourglass torso in a half-made dress, a tape measure round its neck. */
function dressForm(dress: number, x: number, z: number): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    out.push(beam([x + Math.sin(a) * 0.45, 0, z + Math.cos(a) * 0.45], [x, 0.7, z], 0.06, 0x8a5636));
  }
  out.push(prism(0.04, 0.04, 0.7, 6, 0x8a5636, x, 0.6, z));
  out.push(tag(lathe([[0.36, 0], [0.4, 0.2], [0.3, 0.55], [0.4, 0.95], [0.34, 1.12], [0.12, 1.2], [0.1, 1.38], [0, 1.42]], 10, 0xf0e2cf, x, 1.2, z, true), Surface.cloth));
  out.push(tag(lathe([[0.62, 0], [0.48, 0.35], [0.33, 0.62], [0.33, 0.66], [0, 0.67]], 10, dress, x, 1.15, z, false), Surface.cloth));
  out.push(tag(lathe([[0.42, 0], [0.42, 0.12], [0, 0.13]], 10, YELLOW, x, 1.73, z, false), Surface.cloth));
  out.push(tag(beam([x - 0.16, 2.4, z + 0.12], [x - 0.3, 1.6, z + 0.3], 0.05, YELLOW), Surface.cloth), tag(beam([x + 0.16, 2.4, z + 0.12], [x + 0.24, 1.75, z + 0.34], 0.05, YELLOW), Surface.cloth));
  return out;
}

/**
 * The tailor's shop: a two-storey shop on a stone plinth, a teal shopfront with two window displays (blocky mannequins in
 * outfits, folded clothes) either side of a red door, a striped awning, a half-timbered upper floor jettied over the street
 * with flower boxes and the name board, a purple roof whose gable is a giant button; a spool hangs off the corner on an iron
 * arm; fabric bolts in a crate and a dress form stand outside.
 */
export function tailorParts(p: LookPalette): ShopParts {
  const solid: BufferGeometry[] = [];
  const trim: BufferGeometry[] = [];
  const { half, back, front, plinth, floor, jetty, eave, ridge } = SHOP;
  const mz = (front + back) / 2;
  const deep = front - back;
  const f = front + jetty;
  // Stone plinth, a step to the door, the ground floor's walls.
  solid.push(tag(box(half * 2 + 0.3, plinth, deep + 0.3, p.stoneDark, 0, 0, mz), Surface.rock));
  solid.push(tag(box(2.0, plinth * 0.5, 0.55, p.stone, 0, 0, front + 0.42), Surface.rock));
  solid.push(tag(box(half * 2, floor - plinth, 0.3, p.stone, 0, plinth, back + 0.15), Surface.rock));
  for (const s of [-1, 1]) solid.push(tag(box(0.3, floor - plinth, deep, p.stone, s * (half - 0.15), plinth, mz), Surface.rock));
  // Shopfront: stall risers, pilasters with brass caps, the header the awning hangs from.
  const win = { x0: 1.18, x1: 2.94, y0: 1.05, y1: 3.3 } as const;
  const wx = (win.x0 + win.x1) / 2;
  const ww = win.x1 - win.x0;
  for (const s of [-1, 1]) {
    solid.push(tag(box(ww, win.y0 - plinth, 0.3, TEAL, s * wx, plinth, front - 0.1), Surface.metal));
    // The corner pilaster stands 4 cm proud of the side wall, its cap 2 cm past the header: no shared plane to flicker (T2812).
    for (const [x, w] of [[win.x0 - 0.18, 0.36], [win.x1 + 0.2, 0.4]] as const) solid.push(tag(box(w, floor - plinth, 0.4, TEAL_DARK, s * x, plinth, front), Surface.metal), tag(box(0.46, 0.14, 0.5, BRASS, s * x, win.y1 + 0.05, front), Surface.metal));
  }
  solid.push(tag(box(half * 2 + 0.1, floor - win.y1, 0.42, TEAL, 0, win.y1, front), Surface.metal), tag(box(half * 2 + 0.2, 0.08, 0.5, BRASS, 0, win.y1 + 0.18, front), Surface.metal));
  // Window displays: a warm-lit bay behind each frame, a red cloth stage, a mannequin in a look, folded clothes and a spool.
  const bay = 0.9;
  for (const s of [-1, 1]) {
    const x = s * wx;
    solid.push(tag(box(ww - 0.02, win.y1 - win.y0, 0.08, 0xffe4c4, x, win.y0, front - bay), Surface.plaster));
    solid.push(tag(box(ww - 0.02, 0.12, bay - 0.02, RED, x, win.y0 - 0.06, front - bay / 2), Surface.cloth));
    for (const [a, b] of [[[x - ww / 2, win.y0, front + 0.2], [x + ww / 2, win.y0, front + 0.2]], [[x - ww / 2, win.y1, front + 0.2], [x + ww / 2, win.y1, front + 0.2]], [[x - ww / 2, win.y0, front + 0.2], [x - ww / 2, win.y1, front + 0.2]], [[x + ww / 2, win.y0, front + 0.2], [x + ww / 2, win.y1, front + 0.2]]] as const) solid.push(tag(beam(a, b, 0.1, BRASS), Surface.metal));
    solid.push(tag(beam([x - ww / 2, 2.9, front + 0.18], [x + ww / 2, 2.9, front + 0.18], 0.06, BRASS), Surface.metal));
    solid.push(tag(box(0.06, win.y1 - win.y0, bay, 0xf2d3b0, x - ww / 2 + 0.03, win.y0, front - bay / 2), Surface.plaster), tag(box(0.06, win.y1 - win.y0, bay, 0xf2d3b0, x + ww / 2 - 0.03, win.y0, front - bay / 2), Surface.plaster));
    solid.push(tag(box(ww - 0.02, 0.08, bay, 0xf2d3b0, x, win.y1 - 0.08, front - bay / 2), Surface.plaster));
    solid.push(...(s < 0 ? mannequin(RED, BLUE, 'cap', x + s * 0.28, win.y0 + 0.06, front - 0.45, 0.72) : mannequin(BLUE, GREEN, 'crown', x + s * 0.28, win.y0 + 0.06, front - 0.45, 0.72)));
    const cx = x - s * 0.55;
    [YELLOW, GREEN, PURPLE].forEach((c, i) => trim.push(tag(box(0.46, 0.1, 0.34, c, cx, win.y0 + 0.06 + i * 0.1, front - 0.3), Surface.cloth)));
    trim.push(tag(prism(0.1, 0.1, 0.04, 8, p.wood, cx, win.y0 + 0.36, front - 0.3), Surface.wood), tag(prism(0.07, 0.07, 0.14, 8, s < 0 ? BLUE : RED, cx, win.y0 + 0.4, front - 0.3), Surface.cloth));
  }
  // The door: a red leaf with a lit window and brass knob, a fanlight over it.
  solid.push(tag(box(1.64, win.y1 - plinth, 0.1, RED, 0, plinth, front - 0.12), Surface.metal));
  solid.push(tag(box(0.8, 0.9, 0.04, LIT, 0, 2.05, front - 0.05), Surface.metal), tag(box(0.06, 0.94, 0.06, 0xb23a3e, 0, 2.03, front - 0.03), Surface.metal));
  solid.push(tag(prism(0.08, 0.08, 0.08, 8, BRASS, 0.55, 1.7, front - 0.03), Surface.metal));
  // Striped awning on iron arms, its scalloped valance and closed sides.
  const aw = { y0: 3.75, y1: 3.08, out: 1.45, n: 9 } as const;
  const slope = Math.atan2(aw.y0 - aw.y1, aw.out);
  const sw = (half * 2 + 0.3) / aw.n;
  for (let i = 0; i < aw.n; i++) {
    const x = -half - 0.15 + sw * (i + 0.5);
    const c = i % 2 ? CREAM : PURPLE;
    solid.push(tag(box(sw, 0.07, Math.hypot(aw.out, aw.y0 - aw.y1) + 0.05, c, 0, 0, 0).translate(0, -0.035, 0).rotateX(slope).translate(x, (aw.y0 + aw.y1) / 2, front + 0.2 + aw.out / 2), Surface.cloth));
    trim.push(tag(box(sw, 0.24, 0.04, c, x, aw.y1 - 0.24, front + 0.2 + aw.out), Surface.cloth));
    trim.push(tag(tri([x - sw / 2, aw.y1 - 0.24, front + 0.2 + aw.out], [x + sw / 2, aw.y1 - 0.24, front + 0.2 + aw.out], [x, aw.y1 - 0.46, front + 0.2 + aw.out], c), Surface.cloth));
  }
  for (const s of [-1, 1]) {
    const x = s * (half + 0.15);
    trim.push(tag(tri([x, aw.y0, front + 0.2], [x, aw.y1, front + 0.2 + aw.out], [x, aw.y1, front + 0.2], PURPLE), Surface.cloth));
    solid.push(tag(beam([x * 0.97, 2.7, front + 0.2], [x * 0.97, aw.y1 - 0.02, front + 0.2 + aw.out - 0.05], 0.07, IRON), Surface.metal));
  }
  // Upper floor jettied over the front: plaster, timber posts and rails, two windows with shutters and flower boxes.
  solid.push(tag(box(half * 2, eave - floor, 0.3, p.wall, 0, floor, f - 0.15), Surface.plaster));
  solid.push(tag(box(half * 2, eave - floor, 0.3, p.wall, 0, floor, back + 0.15), Surface.plaster));
  for (const s of [-1, 1]) solid.push(tag(box(0.3, eave - floor, deep + jetty, p.wall, s * (half - 0.15), floor, mz + jetty / 2), Surface.plaster));
  solid.push(tag(box(half * 2 + 0.2, 0.22, deep + jetty + 0.2, p.woodDark, 0, floor - 0.04, mz + jetty / 2), Surface.wood));
  for (const x of [-half + 0.06, -1.68, 1.68, half - 0.06]) solid.push(tag(box(0.16, eave - floor - 0.18, 0.08, p.woodDark, x, floor, f + 0.02), Surface.wood));
  solid.push(tag(box(half * 2 + 0.04, 0.18, 0.08, p.woodDark, 0, eave - 0.18, f + 0.02), Surface.wood));
  for (const s of [-1, 1]) {
    const x = s * 2.45;
    solid.push(tag(box(0.9, 1.1, 0.06, LIT, x, 4.4, f + 0.02), Surface.metal));
    for (const [a, b] of [[[x - 0.5, 4.4, f + 0.06], [x + 0.5, 4.4, f + 0.06]], [[x - 0.5, 5.5, f + 0.06], [x + 0.5, 5.5, f + 0.06]], [[x, 4.4, f + 0.06], [x, 5.5, f + 0.06]], [[x - 0.5, 4.95, f + 0.06], [x + 0.5, 4.95, f + 0.06]]] as const) solid.push(tag(beam(a, b, 0.09, p.woodDark), Surface.wood));
    for (const d of [-1, 1]) solid.push(tag(box(0.12, 1.1, 0.05, TEAL, x + d * 0.58, 4.4, f + 0.06), Surface.metal));
    solid.push(tag(box(1.1, 0.26, 0.34, p.wood, x, 4.12, f + 0.2), Surface.wood));
    for (let k = 0; k < 5; k++) trim.push(tag(prism(0.11, 0.08, 0.2, 6, k % 2 ? GREEN : [RED, YELLOW, PURPLE][k / 2]!, x - 0.42 + k * 0.21, 4.38, f + 0.2 + (k % 2) * 0.05), Surface.metal));
  }
  // The name board between the windows.
  solid.push(tag(box(TAILOR_NAME.w + 0.3, TAILOR_NAME.h + 0.3, 0.12, p.woodDark, 0, TAILOR_NAME.y - TAILOR_NAME.h / 2 - 0.15, TAILOR_NAME.z - 0.1), Surface.wood));
  // Gables, the button window, the roof and a chimney.
  for (const z of [back, f]) solid.push(tag(gable(0.24, half * 2 + 0.1, ridge - eave, p.wall, 0, 0, 0).rotateY(Math.PI / 2).translate(0, eave, z + (z === back ? 0.12 : -0.12)), Surface.plaster));
  const by = eave + 0.85;
  solid.push(tag(disc(0.66, 0.14, 16, BRASS, 0, by, f + 0.02), Surface.metal), tag(disc(0.58, 0.18, 16, YELLOW, 0, by, f + 0.02), Surface.metal));
  for (const [dx, dy] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]] as const) solid.push(tag(disc(0.09, 0.2, 8, 0x6b4a1a, dx, by + dy, f + 0.03), Surface.metal));
  for (const s of [-1, 1]) solid.push(tag(beam([-0.18 * s, by - 0.18, f + 0.13], [0.18 * s, by + 0.18, f + 0.13], 0.05, RED), Surface.cloth));
  const k = (ridge - eave) / half;
  const over = half + 0.45;
  solid.push(...roof(over, ridge - k * over, ridge + 0.06, back - 0.4, f + 0.45, PURPLE, p.woodDark));
  solid.push(tag(box(0.7, 2.2, 0.7, 0xc8553d, 1.6, ridge - 1.5, back + 0.9), Surface.brick), tag(box(0.86, 0.14, 0.86, p.stoneDark, 1.6, ridge + 0.7, back + 0.9), Surface.rock));
  // A spool of thread hanging off the corner on an iron arm, a needle through it.
  const hx = half + 0.05;
  const hz = f + 1.15;
  solid.push(tag(beam([hx, 4.75, f], [hx, 4.75, hz + 0.25], 0.1, IRON), Surface.metal), tag(beam([hx, 4.15, f], [hx, 4.7, f + 0.6], 0.07, IRON), Surface.metal));
  trim.push(tag(beam([hx, 4.75, hz - 0.3], [hx, 4.42, hz], 0.03, IRON), Surface.metal), tag(beam([hx, 4.75, hz + 0.3], [hx, 4.42, hz], 0.03, IRON), Surface.metal));
  const spool = [prism(0.44, 0.44, 0.12, 12, p.wood, 0, -0.32, 0), prism(0.44, 0.44, 0.12, 12, p.wood, 0, 0.2, 0), prism(0.31, 0.31, 0.4, 12, RED, 0, -0.2, 0), prism(0.12, 0.12, 0.66, 8, p.woodDark, 0, -0.33, 0)];
  for (const g of spool) solid.push(tag(g.rotateZ(Math.PI / 2).rotateY(Math.PI / 4).translate(hx, 3.95, hz), Surface.wood));
  solid.push(tag(beam([hx - 0.05, 3.3, hz + 0.75], [hx - 0.05, 4.55, hz - 0.2], 0.06, 0xd8dde6), Surface.metal));
  // Outside the front corners: fabric bolts in a crate on the left, a dress form on the right.
  const cr = { x: -half + 0.1, z: front + 0.85 };
  solid.push(tag(box(1.0, 0.55, 0.9, p.wood, cr.x, 0, cr.z), Surface.wood));
  RAINBOW.forEach((c, i) => {
    const bx = cr.x - 0.3 + (i % 3) * 0.3;
    const bz = cr.z - 0.22 + Math.floor(i / 3) * 0.42;
    solid.push(tag(prism(0.15, 0.15, 1.35, 8, c, 0, 0, 0).rotateX((i % 2 ? 1 : -1) * 0.08).rotateZ((i - 2.5) * 0.05).translate(bx, 0.15, bz), Surface.cloth));
  });
  solid.push(...dressForm(PURPLE, half, front + 0.9).map((g) => (g.getAttribute('surface') ? g : tag(g, Surface.wood))));
  return { solid, trim };
}
