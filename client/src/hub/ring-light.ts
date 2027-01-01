import { BoxGeometry, BufferGeometry, Color, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, Vector3, type Material } from 'three';
import type { Harbour } from '../sea/ports';
import { INK, LIT } from '../world/clockwork';
import { alternate, bakeAo, cone, facet, gore, lathe, prism } from '../world/landmarks/shapes';
import { block, join, limb, plate, skin, tag } from '../world/loft';
import { Surface, type SurfaceId } from '../world/surfaces';
import type { Tally } from './dragon-egg';

/**
 * The light at the end of the lagoon walk: a small stone tower with a stair round its outside up to an open lookout, and over the
 * lookout on a brass stem a ring with the lamp in its middle and a gem for every course. Tower frame: y up, the port's axes (`at`).
 */
const STONE = { hi: 0xf8efdc, lo: 0xe3d2b2, trim: 0xf4e6cc, step: 0xe6d3b0, low: 0xd2bc9a } as const;
const TEAL = { hi: 0x2fa39a, lo: 0x1f7a78 } as const;
const [BRASS, BRASS_LO] = [0xffc54a, 0xd99a34];
const DEG = Math.PI / 180;

/** The lookout's floor, its radius, and the ring's (m). */
export const LOOKOUT = { y: 5.6, r: 2.5 } as const;
const RING = { r: 1.65, w: 0.15, d: 0.18 } as const;
/** The stair: its first bearing at the foot, the turn of a step, how many risers, from and to which radius, and where the landing ends. */
export const SPIRAL = { from: 220, step: 10.5, rises: 19, r0: 2.55, r1: 4.2, end: 442 } as const;
/** The lookout's side open to the stair (bearings). */
const GAP = [36, 80] as const;
/** The walk comes from here. */
const WALK_SIDE = 130;

const as = (s: SurfaceId, ...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, s));
/** The point at bearing `a` (degrees off the harbour axis, + to the right), `r` from the tower's middle. */
const at = (a: number, r: number, y: number): Vector3 => new Vector3(Math.sin(a * DEG) * r, y, Math.cos(a * DEG) * r);
const on = (a: number, r: number, y: number, w: number): [number, number, number, number] => [Math.sin(a * DEG) * r, y, Math.cos(a * DEG) * r, w];

/** Step `k` of the stair (1 is the first): its bearings and its height; the last one is the landing. */
export const stairStep = (k: number): { a: number; b: number; y: number } => {
  const a = SPIRAL.from + (k - 1) * SPIRAL.step;
  return { a, b: k === SPIRAL.rises ? SPIRAL.end : a + SPIRAL.step, y: (k * LOOKOUT.y) / SPIRAL.rises - (k === SPIRAL.rises ? 0.01 : 0) };
};

/** A piece of a ring of stone from bearing `a` to `b`, `r0` to `r1`, `y0` to `y1`. */
function wedge(a: number, b: number, r0: number, r1: number, y0: number, y1: number, colour: number): BufferGeometry {
  const n = Math.max(1, Math.round((b - a) / 12));
  const edge = Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  const ring = (y: number): Vector3[] => [...edge.map((q) => at(q, r1, y)), ...[...edge].reverse().map((q) => at(q, r0, y))];
  return skin([ring(y0), ring(y1)], colour);
}

/** The tower in its own frame: what stands still, and the same in few triangles for far off. */
export function ringTower(): { solid: BufferGeometry; trim: BufferGeometry; far: BufferGeometry } {
  const [solid, trim]: [BufferGeometry[], BufferGeometry[]] = [[], []];
  // Foot, drum and shaft in cut stones of two shades, flaring out under the lookout.
  solid.push(...as(Surface.rock, prism(2.35, 2.45, 0.3, 12, STONE.low)));
  const wall = (rows: readonly (readonly [number, number])[], n = 12): void => {
    for (let i = 0; i + 1 < rows.length; i++) solid.push(...as(Surface.rock, alternate(lathe([rows[i]!, rows[i + 1]!], n, i % 2 ? STONE.lo : STONE.hi, 0, 0, 0, false), i % 2 ? STONE.hi : STONE.lo, gore(2))));
  };
  wall([[2.15, 0.3], [2.05, 1.05], [1.98, 1.8], [1.92, 2.55], [1.88, 3.3], [1.7, 3.7]]);
  wall([[1.7, 3.7], [1.58, 4.5], [1.9, 5.05], [2.3, 5.35]]);
  solid.push(...as(Surface.rock, prism(LOOKOUT.r, LOOKOUT.r - 0.14, 0.27, 20, STONE.trim, 0, LOOKOUT.y - 0.27)));
  for (let j = 0; j < 10; j++) {
    const a = j * 36 + 18;
    trim.push(...as(Surface.rock, limb([on(a, 1.62, 4.35, 0.09), on(a, 1.95, 4.8, 0.17), on(a, 2.3, 5.33, 0.2)], STONE.trim, 4)));
  }
  // The teal skirt roof on the walk's side, clear of the stair, closed by a stone fin at each end.
  const [r0, r1] = [5, 215];
  solid.push(...as(Surface.roof, alternate(lathe([[1.8, 3.16], [2.62, 3.16], [2.62, 3.26], [2.3, 3.5], [1.9, 3.84], [1.58, 4.2]], 14, TEAL.hi, 0, 0, 0, false, r0 * DEG, (r1 - r0) * DEG), TEAL.lo, gore(6))));
  for (const a of [r0, r1]) solid.push(...as(Surface.rock, plate([at(a, 1.5, 3.02), at(a, 2.74, 3.02), at(a, 2.74, 3.4), at(a, 2.0, 3.98), at(a, 1.5, 4.4)].map((p) => [p.x, p.y, p.z] as const), 0.16, STONE.trim)));
  // A tall lit window to the walk in a stone frame.
  const pointed = (w: number, h: number, z: number, d: number, c: number): BufferGeometry => plate([[-w, 0, z], [w, 0, z], [w, h * 0.62, z], [w * 0.55, h * 0.88, z], [0, h, z], [-w * 0.55, h * 0.88, z], [-w, h * 0.62, z]], d, c);
  trim.push(...[...as(Surface.rock, pointed(0.62, 2.06, 1.98, 0.34, STONE.trim), block(1.5, 0.16, 0.5, STONE.trim, 0, -0.02, 2.06)), pointed(0.42, 1.74, 2.0, 0.42, LIT).translate(0, 0.14, 0), block(0.07, 1.68, 0.05, INK, 0, 0.98, 2.22), block(0.8, 0.07, 0.05, INK, 0, 0.98, 2.225)].map((g) => g.translate(0, 0.78, 0).rotateY(WALK_SIDE * DEG)));

  // The stair: the first steps stand on the ground, the others reach out of the wall; a pier carries the last of the low ones.
  for (let k = 1; k <= SPIRAL.rises; k++) {
    const { a, b, y } = stairStep(k);
    const grounded = k <= 5;
    solid.push(...as(Surface.rock, wedge(a, k === SPIRAL.rises ? b : b + 1.6, 1.45, SPIRAL.r1, grounded ? -0.05 : y - 0.26, y, k % 2 ? STONE.trim : STONE.step)));
  }
  const pier = SPIRAL.from + 13 * SPIRAL.step;
  solid.push(...as(Surface.rock, wedge(pier - 9, pier - 1, 1.6, SPIRAL.r1 - 0.2, -0.05, stairStep(13).y - 0.24, STONE.low)));
  // Newels with brass balls where the stair starts, a brass rope up its outer side to the lookout.
  const q = SPIRAL.r1 - 0.12;
  for (const r of [2.42, q]) {
    const p = at(SPIRAL.from - 4, r, 0);
    solid.push(...as(Surface.rock, block(0.34, 1.5, 0.34, STONE.trim, p.x, 0.75, p.z, 1.12)));
    trim.push(facet(new IcosahedronGeometry(0.2, 0), BRASS, p.x, 1.66, p.z));
  }
  const rail = [on(SPIRAL.from - 4, q, 1.3, 0.05)];
  for (let k = 2; k <= SPIRAL.rises; k += 2) {
    const { a, y } = stairStep(k);
    const m = a + SPIRAL.step / 2;
    trim.push(limb([on(m, q, y - 0.02, 0.045), on(m, q, y + 1.05, 0.045)], BRASS_LO, 4));
    rail.push(on(m, q, y + 1.0, 0.05));
  }
  // Round the landing's outer side and its end, into the battlement.
  for (const [a, r] of [[SPIRAL.end - 22, q], [SPIRAL.end - 2, q], [SPIRAL.end - 2, 2.55]] as const) {
    if (r === q) trim.push(limb([on(a, r, LOOKOUT.y - 0.03, 0.045), on(a, r, LOOKOUT.y + 1.05, 0.045)], BRASS_LO, 4));
    rail.push(on(a, r, LOOKOUT.y + 1.0, 0.05));
  }
  trim.push(limb(rail, BRASS, 4));
  // The gate at its foot stands open against the wall.
  const hinge = at(SPIRAL.from - 4, 2.42, 0);
  const swing = (SPIRAL.from + 158) * DEG;
  const leaf = [...as(Surface.wood, pointed(0.72, 1.62, 0, 0.12, TEAL.hi)), ...[0.4, 0.95].map((y) => block(1.46, 0.1, 0.17, BRASS_LO, 0, y, 0)), facet(new IcosahedronGeometry(0.09, 0), BRASS, 0.5, 0.68, 0.12)];
  trim.push(...leaf.map((g) => g.translate(0.86, 0.14, 0).rotateY(swing).translate(hinge.x, 0, hinge.z)));

  // The lookout's battlement: stone posts with brass points and a rail between them, open to the stair.
  const posts = Array.from({ length: 11 }, (_, j) => GAP[1] + 1 + (j * (360 - GAP[1] + GAP[0] - 2)) / 10);
  const pr = LOOKOUT.r - 0.17;
  posts.forEach((a, j) => {
    const p = at(a, pr, LOOKOUT.y);
    solid.push(...as(Surface.rock, block(0.3, 0.78, 0.3, STONE.trim, 0, 0, 0, 0.9).rotateY(a * DEG).translate(p.x, p.y + 0.38, p.z)));
    trim.push(cone(0.19, 0.26, 4, BRASS, p.x, p.y + 0.77, p.z, a * DEG + Math.PI / 4));
    if (j) trim.push(limb([on(posts[j - 1]!, pr, LOOKOUT.y + 0.58, 0.05), on(a, pr, LOOKOUT.y + 0.58, 0.05)], BRASS, 4));
  });
  // The ring's stem and the works it turns on.
  const top = LOOKOUT.y;
  solid.push(...as(Surface.rock, prism(0.46, 0.58, 0.9, 8, STONE.trim, 0, top)));
  for (let j = 0; j < 12; j++) trim.push(block(0.13, 0.16, 0.16, BRASS_LO, 0, top + 1.0, 0.5).rotateY(j * 30 * DEG));
  trim.push(prism(0.48, 0.48, 0.2, 12, BRASS, 0, top + 0.9), limb([[0, top + 1.1, 0, 0.2], [0, top + 1.5, 0, 0.13], [0, top + 2.3, 0, 0.12], [0, top + 2.62, 0, 0.2]], BRASS_LO, 8));

  const far = [...as(Surface.rock, lathe([[2.3, 0], [1.9, 3.3]], 8, STONE.lo, 0, 0, 0, false), lathe([[1.62, 3.8], [1.58, 4.5], [2.4, 5.3], [LOOKOUT.r, LOOKOUT.y + 0.5], [0.3, LOOKOUT.y + 0.45]], 8, STONE.hi, 0, 0, 0, false)), ...as(Surface.roof, lathe([[2.62, 3.2], [1.58, 4.2]], 8, TEAL.hi, 0, 0, 0, false, r0 * DEG, (r1 - r0) * DEG)), limb([[0, top, 0, 0.18], [0, top + 2.6, 0, 0.16]], BRASS_LO, 4)];
  for (let k = 2; k <= SPIRAL.rises; k += 2) far.push(...as(Surface.rock, wedge(stairStep(k - 1).a, k > SPIRAL.rises - 2 ? SPIRAL.end : stairStep(k).b, 1.6, SPIRAL.r1, k < 6 ? 0 : stairStep(k).y - 0.66, stairStep(k).y, k % 4 ? STONE.trim : STONE.step)));
  far.push(limb(rail.filter((_, k) => k % 2 === 0), BRASS, 3), pointed(0.42, 1.74, 2.0, 0.3, LIT).translate(0, 0.92, 0.1).rotateY(WALK_SIDE * DEG), pointed(0.72, 1.62, 0, 0.12, TEAL.hi).translate(0.86, 0.14, 0).rotateY(swing).translate(hinge.x, 0, hinge.z));
  for (const a of posts) far.push(cone(0.2, 0.6, 3, BRASS_LO, at(a, pr, 0).x, LOOKOUT.y + 0.45, at(a, pr, 0).z));
  return { solid: bakeAo(join(solid), 0, 2, 0.22), trim: join(trim), far: bakeAo(join(far), 0, 2, 0.22) };
}

/** What only a child bumps into, never the camera: the stair's and the lookout's open sides, the ring's stem, and the hollow under the stair. */
export function ringGuards(): BufferGeometry[] {
  const pos: number[] = [];
  const wall = (a: number, ra: number, b: number, rb: number, y0: number, y1: number): void => {
    const [p, q, r, s] = [at(a, ra, y0), at(b, rb, y0), at(b, rb, y1), at(a, ra, y1)];
    for (const v of [p, q, r, p, r, s]) pos.push(v.x, v.y, v.z);
  };
  const UP = 3;
  const [out, inner, edge] = [SPIRAL.r1 - 0.02, SPIRAL.r0, LOOKOUT.r - 0.08];
  for (let k = 1; k <= SPIRAL.rises; k++) {
    const { a, b, y } = stairStep(k);
    const low = k <= 13 ? -0.1 : y - 0.2;
    const n = k === SPIRAL.rises ? 3 : 1;
    for (let i = 0; i < n; i++) wall(a + ((b - a) * i) / n, out, a + ((b - a) * (i + 1)) / n, out, low, y + UP);
    // The lookout's flare over the steps: a tall child keeps clear of it.
    if (k > 4 && y < LOOKOUT.y - 0.5) wall(a, inner, b, inner, y, LOOKOUT.y - 0.05);
  }
  wall(SPIRAL.end - 1, 2.3, SPIRAL.end - 1, out, LOOKOUT.y - 0.2, LOOKOUT.y + UP);
  for (let a = GAP[1]; a < 360 + GAP[0]; a += 12) wall(a, edge, Math.min(360 + GAP[0], a + 12), edge, LOOKOUT.y - 0.05, LOOKOUT.y + UP);
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  const stem = new BoxGeometry(0.72, 3, 0.72).toNonIndexed().translate(0, LOOKOUT.y + 1.5, 0);
  stem.deleteAttribute('uv');
  stem.deleteAttribute('normal');
  return [g, stem];
}

/** Ground under and round the tower that is taken: [bearing, radius from its middle, radius]. */
export const RING_DISCS: readonly (readonly [number, number, number])[] = [[0, 0, 2.45], ...[226, 244, 262, 280, 298, 316, 334, 351].map((a) => [a, 3.4, 0.75] as const)];

/** The most gems the ring carries. */
const GEMS = 40;

/** The ring round its own middle, looking along +z: brass and the gems still dark; the lamp and the gems that burn, painted `burn` strong. */
export function ringHead(t: Tally, burn = 1): { solid: BufferGeometry; glow: BufferGeometry } {
  const [solid, glow]: [BufferGeometry[], BufferGeometry[]] = [[], []];
  const n = 28;
  const hoop = (r: number, w: number, d: number, c: number, c2: number): BufferGeometry => join(Array.from({ length: n }, (_, i) => {
    const ring = (q: number): Vector3[] => [[r - w, -d * 0.6], [r, -d], [r + w, -d * 0.6], [r + w, d * 0.6], [r, d], [r - w, d * 0.6]].map(([s, z]) => new Vector3(Math.cos(q) * s!, Math.sin(q) * s!, z));
    return skin([ring((i / n) * Math.PI * 2), ring(((i + 1) / n) * Math.PI * 2)], i % 2 ? c : c2, 'none');
  }));
  solid.push(hoop(RING.r, RING.w, RING.d, BRASS, 0xf2b440), hoop(RING.r * 0.66, 0.06, 0.08, BRASS, BRASS_LO).rotateX(Math.PI / 2 - 0.41));
  // The fork it stands in, its point, and the axle that carries the inner hoop and the lamp.
  solid.push(prism(0.3, 0.24, 0.14, 10, BRASS, 0, -2.5), limb([[0, -2.4, 0, 0.14], [0, -RING.r, 0, 0.1]], BRASS_LO, 6));
  for (const s of [-1, 1]) solid.push(limb([[s * 0.1, -2.36, 0, 0.12], [s * 0.62, -2.12, 0, 0.1], [s * 1.12, -1.66, 0, 0.09], [s * 1.32, -1.06, 0, 0.1]], BRASS_LO, 5));
  solid.push(cone(0.15, 0.55, 5, BRASS, 0, RING.r + 0.12, 0));
  for (const s of [-1, 1]) solid.push(limb([[s * (RING.r - 0.1), 0, 0, 0.06], [s * 0.5, 0, 0, 0.05]], INK, 5));
  // The gems go through the ring, cut on both faces: the finished ones first, from its left foot over the top to the right; past GEMS they share.
  const all = Math.min(GEMS, t.all);
  const size = Math.min(0.24, 3.3 / Math.max(1, all));
  for (let k = 0; k < all; k++) {
    const a = Math.PI * 1.34 - ((k + 0.5) / all) * Math.PI * 1.68;
    const lit = (k + 1) * t.all <= t.done * all;
    const cut = (r: number, z: number): Vector3[] => Array.from({ length: 6 }, (_, i) => new Vector3(Math.cos(a) * (RING.r + 0.02) + Math.cos(a + (i / 6) * 2 * Math.PI) * r, Math.sin(a) * (RING.r + 0.02) + Math.sin(a + (i / 6) * 2 * Math.PI) * r, z));
    const d = RING.d + 0.02;
    const tone = lit ? [0xffe08a, 0xffac3e, 0xf0761e] : [0x9aa6cc, 0x7480a8, 0x535d84];
    (lit ? glow : solid).push(skin([cut(size * 0.5, -d - size * 0.5), cut(size, -d), cut(size, d), cut(size * 0.5, d + size * 0.5)], (_, m) => (Math.abs(m.z) > 0.9 ? tone[0]! : m.y > 0 ? tone[1]! : tone[2]!)));
  }
  glow.push(lamp());
  const lights = join(glow);
  const c = lights.getAttribute('color');
  for (let i = 0; i < c.array.length; i++) c.array[i]! *= burn;
  return { solid: join(solid), glow: lights };
}

/** The lamp: cut glass, paler where it looks up. */
function lamp(): BufferGeometry {
  const f = facet(new IcosahedronGeometry(0.58, 1), 0xffdc8a);
  const [n, c, warm, pale] = [f.getAttribute('normal'), f.getAttribute('color'), new Color(0xffc35c), new Color(0xfff0c4)];
  const k = new Color();
  for (let i = 0; i < n.count; i++) k.lerpColors(warm, pale, n.getY(i) * 0.5 + 0.5), c.setXYZ(i, k.r, k.g, k.b);
  return f;
}

/** How bright the lamp and the burning gems are drawn. */
const GEM_LIGHT = 1.15;
/** How fast (1/s) the ring turns to a mark. */
const TURN = 3.2;

/** The ring on its tower at `port`: it turns to where the beam goes, and back to the walk without one. */
export class RingLight {
  readonly group = new Group();
  private readonly rest: number;
  private first = true;

  constructor(port: Harbour, t: Tally, kit: { readonly plastic: Material; readonly glow: Material }) {
    const { solid, glow } = ringHead(t, GEM_LIGHT / (kit.glow as MeshBasicMaterial).color.r);
    this.group.name = 'ring-light';
    this.group.add(new Mesh(solid, kit.plastic), new Mesh(glow, kit.glow));
    this.group.position.set(port.light.x, port.light.y, port.light.z);
    this.rest = port.yaw + WALK_SIDE * DEG;
  }

  get yaw(): number {
    return this.group.rotation.y;
  }

  /** One frame, towards `yaw` or to rest. */
  update(dt: number, yaw: number | null): void {
    const d = (yaw ?? this.rest) - this.yaw;
    this.group.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * (this.first ? 1 : 1 - Math.exp(-TURN * dt));
    this.first = false;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const m of this.group.children) (m as Mesh).geometry.dispose();
  }
}
