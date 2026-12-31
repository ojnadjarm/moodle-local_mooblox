import { CatmullRomCurve3, Color, SphereGeometry, TorusGeometry, Vector3, type BufferGeometry } from 'three';
import { put } from '../sea/harbour-rough';
import type { Harbour } from '../sea/ports';
import { WATER_Y } from '../world/dressing';
import { alternate, bakeAo, box, cone, disc, facet, gore, lathe, prism } from '../world/landmarks/shapes';
import { block, join, limb, loft, painted, plate, tag } from '../world/loft';
import type { LookPalette } from '../world/look';
import { Surface, type SurfaceId } from '../world/surfaces';
import { LIGHTHOUSE, TIERS } from './hub-island-plan';

/** ROUGH: the dragon lighthouse and the houses that are the thing they are for. Port space: x = `v`, y up, z = `u`; a house faces +z in its own. */

type P3 = readonly [number, number, number];
type Frame = Pick<Harbour, 'x' | 'z' | 'yaw'>;
const world = (h: Frame, g: BufferGeometry): BufferGeometry => g.rotateY(h.yaw).translate(h.x, 0, h.z);
const as = (s: SurfaceId, ...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, s));

const EMBER = { hi: 0xe8553c, lo: 0xb93a30, gold: 0xf4c04a, web: 0xf59a35, webLo: 0xdb7428, horn: 0xf6ead3, ink: 0x2b2030 } as const;
const [CREAM, TRIM, TIMBER, BRASS, INK] = [0xf6ead3, 0xf4e6cc, 0x7a4f34, 0xd9a441, 0x2f3440];
/** Window glass by day. */
const GLASS = 0x56789c;

/** Where each house stands and the point its front looks at, [u, v]. */
export const PLOTS = {
  story: { u: -27.4, v: 13.6, to: [-12, 0] },
  weather: { u: -38.5, v: 11.5, to: [-22, -1] },
  kettle: { u: -29, v: -16.6, to: [-16, -1] },
} as const;

const TOWER = { base: TIERS[1]!.y, deck: 15.2, r0: 2.75, r1: 1.95 } as const;
const towerR = (y: number): number => TOWER.r0 + (TOWER.r1 - TOWER.r0) * Math.min(1, y / TOWER.deck);
/** The head in the tower's frame: its middle, size and the way it looks (towards the marked course's arch). */
export const HEAD = { x: 0, y: 21.4, z: 1.5, size: 1.6, turn: 0.1, tip: 0.52 } as const;
/** The light between its jaws, in the head's own frame. */
const PEARL = { y: -0.28, z: 1.95, r: 0.7 } as const;

/** A point of the head's frame in the tower's. */
const headPoint = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).multiplyScalar(HEAD.size).applyAxisAngle(new Vector3(1, 0, 0), HEAD.tip).applyAxisAngle(new Vector3(0, 1, 0), HEAD.turn).add(new Vector3(HEAD.x, HEAD.y, HEAD.z));
const setHead = (g: BufferGeometry): BufferGeometry => g.scale(HEAD.size, HEAD.size, HEAD.size).rotateX(HEAD.tip).rotateY(HEAD.turn).translate(HEAD.x, HEAD.y, HEAD.z);
const toTower = (g: BufferGeometry): BufferGeometry => g.translate(LIGHTHOUSE.v, TOWER.base, LIGHTHOUSE.u);

/** The lighthouse: from afar a white tower with a red stripe; nearer, the stripe is a young dragon wound up it, its back the stair, the light in its jaws. */
function lighthouse(p: LookPalette): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const { deck, r0, r1 } = TOWER;
  out.push(...as(Surface.rock, prism(r0 + 0.9, r0 + 1.3, 0.7, 10, p.stoneDark), prism(r0 + 0.35, r0 + 0.8, 0.6, 10, TRIM, 0, 0.7)));
  // Courses of big stones, every other one a shade warmer.
  const rows = 9;
  for (let k = 0; k < rows; k++) out.push(...as(Surface.rock, prism(towerR((deck * (k + 1)) / rows), towerR((deck * k) / rows), deck / rows, 10, k % 2 ? 0xfaf3e4 : 0xece0c8, 0, (deck * k) / rows)));
  // The lookout: a broad stone deck on a flared collar, a brass rail; the rope slide starts here.
  out.push(...as(Surface.rock, prism(r1 + 1.75, r1, 1.1, 10, 0xfaf3e4, 0, deck - 0.9), prism(r1 + 1.9, r1 + 1.9, 0.3, 10, TRIM, 0, deck + 0.2)));
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + 0.31;
    out.push(prism(0.09, 0.09, 1, 5, BRASS, Math.cos(a) * (r1 + 1.65), deck + 0.5, Math.sin(a) * (r1 + 1.65)));
  }
  out.push(facet(new TorusGeometry(r1 + 1.65, 0.09, 4, 20).rotateX(Math.PI / 2), BRASS, 0, deck + 1.5, 0));

  // Tail to neck: up round the tower, over the deck's back edge, the neck arching above it.
  const turns = 2.4;
  const n = 46;
  const wide = (t: number): number => 0.12 + 1.02 * Math.min(1, t * 1.75) ** 0.8;
  const spiral = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const a = -Math.PI / 2 - (1 - t) * turns * Math.PI * 2;
    const y = 0.75 + 14.2 * t ** 1.08;
    const r = towerR(y) + wide(t) * 0.72 + (t < 0.12 ? (0.12 - t) * 9 : 0);
    return { p: new Vector3(Math.cos(a) * r, y, Math.sin(a) * r), r: wide(t), a };
  });
  const skinOf = (q: Vector3, m: Vector3): number => {
    const inward = -(m.x * q.x + m.z * q.z) / Math.max(0.1, Math.hypot(q.x, q.z));
    return m.y < -0.45 || inward > 0.75 ? EMBER.gold : m.y > 0.35 ? EMBER.hi : EMBER.lo;
  };
  const neck: P3[] = [[0.1, 17.1, -4.2], [0, 19.2, -4.5], [0, 21.2, -3.2], [0, 21.8, -1.2]];
  const thick = [1.2, 1.08, 0.95, 0.9];
  out.push(...as(Surface.rock, limb([...spiral.map((s) => [s.p.x, s.p.y, s.p.z, s.r] as const), ...neck.map((q, i) => [...q, thick[i]!] as const)], (q, m) => (q.y > 16.4 ? (m.z > 0.45 || m.y < -0.5 ? EMBER.gold : m.y > 0.2 || Math.abs(m.x) < 0.5 ? EMBER.hi : EMBER.lo) : skinOf(q, m)), 8)));
  // The stair: a stone slab on its back every step, gold plates along the outside for a rail.
  const line = new CatmullRomCurve3(spiral.map((s) => s.p));
  for (let k = 0; k < 40; k++) {
    const t = 0.1 + (k / 40) * 0.86;
    const [c, d] = [line.getPoint(t), line.getTangent(t)];
    const r = wide(t);
    const flat = Math.hypot(d.x, d.z);
    out.push(...as(Surface.rock, put(block(1.25, 0.22, 0.72, k % 2 ? TRIM : 0xe0cdab, 0, 0, 0), c.x, c.y + r * 0.96, c.z, d.x / flat, d.z / flat)));
    if (k % 2) continue;
    const o = new Vector3(c.x, 0, c.z).normalize();
    const foot = c.clone().addScaledVector(o, r * 0.72).setY(c.y + r * 0.45);
    const [a, b] = [foot.clone().addScaledVector(d, -0.55), foot.clone().addScaledVector(d, 0.55)];
    const top = foot.clone().addScaledVector(o, 0.55).addScaledVector(d, -0.3).setY(foot.y + 1.25);
    out.push(plate([[a.x, a.y, a.z], [b.x, b.y, b.z], [top.x, top.y, top.z]], 0.26, EMBER.gold));
  }
  for (const [y, z, k] of [[18.2, -5.6, 1], [20.2, -5.4, 1], [22.2, -4.1, 0.9], [23.1, -2.3, 0.75]] as const) out.push(plate([[0, y - 0.7 * k, z + 0.5], [0, y + 0.8 * k, z + 0.45 * k], [0, y + 0.5 * k, z - 1.0 * k]], 0.28, EMBER.gold));
  // Claws over the deck's edge: it holds the tower.
  for (const s of [-1, 1]) {
    out.push(...as(Surface.rock, limb([[s * 1.0, 16.8, -3.9, 0.7], [s * 3.5, 17.6, -2.5, 0.55], [s * 3.9, 16.0, 0.4, 0.42]], EMBER.hi, 6)));
    for (const k of [-1, 0, 1]) out.push(limb([[s * 3.9, 16.0, 0.4 + k * 0.42, 0.26], [s * 4.15, 15.4, 0.55 + k * 0.5, 0.2], [s * 3.95, 14.7, 0.6 + k * 0.52, 0.03]], EMBER.gold, 5));
  }
  for (const s of [-1, 1]) out.push(...wing(s));
  out.push(...dragonHead().map(setHead));
  return [bakeAo(join(out), 0, 4, 0.2)].map(toTower);
}

/** One raised wing: an arm, three finger bones, webs scalloped between them. */
function wing(s: number): BufferGeometry[] {
  const root: P3 = [s * 0.9, 17.4, -4.4];
  const wrist: P3 = [s * 4.6, 22.6, -5.6];
  const tips: readonly P3[] = [[s * 10.4, 26.2, -6.2], [s * 11.2, 20.4, -5.9], [s * 8.4, 16.0, -5.4], [s * 3.4, 14.6, -4.7]];
  const out: BufferGeometry[] = [limb([[...root, 0.62], [s * 2.6, 20.6, -5.4, 0.42], [...wrist, 0.36]], EMBER.hi, 6), limb([[...wrist, 0.2], [s * 4.9, 23.9, -5.5, 0.03]], EMBER.gold, 5)];
  tips.forEach((q, k) => {
    const mid = (a: P3, up = 0.7): [number, number, number] => [(wrist[0] + a[0]) / 2, (wrist[1] + a[1]) / 2 + up, (wrist[2] + a[2]) / 2 - 0.25];
    if (k < 3) out.push(limb([[...wrist, 0.27], [...mid(q), 0.2], [...q, 0.05]], EMBER.hi, 5));
    const r = tips[k + 1];
    if (!r) return;
    const dip: P3 = [(q[0] + r[0]) / 2 + (wrist[0] - (q[0] + r[0]) / 2) * 0.3, (q[1] + r[1]) / 2 + (wrist[1] - (q[1] + r[1]) / 2) * 0.3, (q[2] + r[2]) / 2 + 0.25];
    const [m, o] = [mid(q), mid(r, k === 2 ? 0 : 0.7)];
    out.push(plate([wrist, m, o], 0.12, k % 2 ? EMBER.webLo : EMBER.web), plate([m, q, dip], 0.12, EMBER.web), plate([m, dip, o], 0.12, k % 2 ? EMBER.web : EMBER.webLo), plate([o, dip, r], 0.12, EMBER.webLo));
  });
  out.push(plate([root, wrist, tips[3]!], 0.12, EMBER.webLo));
  return out;
}

/** The head, awake, jaws open round the light, in its own frame looking along +z. */
function dragonHead(): BufferGeometry[] {
  const out: BufferGeometry[] = [
    loft([{ z: -1.7, y: 0.25, w: 0.62, h: 0.6 }, { z: -0.9, y: 0.45, w: 1.12, h: 0.92 }, { z: 0.2, y: 0.68, w: 1.05, h: 0.72 }, { z: 1.7, y: 0.78, w: 0.7, h: 0.36 }, { z: 2.9, y: 0.86, w: 0.62, h: 0.36 }, { z: 3.25, y: 0.84, w: 0.36, h: 0.2 }], (_, m) => (m.y < -0.6 ? 0xb5403c : m.y > 0.1 ? EMBER.hi : EMBER.lo)),
    loft([{ z: -1.1, y: -0.35, w: 0.75, h: 0.42 }, { z: 0.2, y: -0.75, w: 0.78, h: 0.32 }, { z: 1.8, y: -1.22, w: 0.56, h: 0.22 }, { z: 2.7, y: -1.35, w: 0.34, h: 0.18 }], (_, m) => (m.y > 0.6 ? 0xb5403c : EMBER.gold)),
  ];
  for (const s of [-1, 1]) {
    out.push(limb([[s * 0.65, 1.15, -0.8, 0.34], [s * 1.15, 2.0, -1.8, 0.25], [s * 1.05, 2.9, -2.9, 0.04]], EMBER.horn, 6));
    out.push(plate([[s * 0.95, 0.75, -0.6], [s * 2.3, 1.25, -1.9], [s * 0.9, -0.35, -1.2]], 0.16, EMBER.web));
    out.push(plate([[s * 0.4, 1.28, 1.12], [s * 1.02, 1.44, 0.8], [s * 1.28, 1.62, -0.3], [s * 0.6, 1.5, -0.5]], 0.24, EMBER.lo));
    out.push(plate([[s * 0.86, 1.2, 1.06], [s * 0.97, 1.24, 0.94], [s * 0.99, 0.8, 0.96], [s * 0.88, 0.78, 1.08]], 0.24, EMBER.ink));
    out.push(block(0.2, 0.16, 0.24, EMBER.ink, s * 0.27, 1.2, 2.75));
    for (const [z, y, h] of [[2.75, 0.52, 0.55], [1.2, 0.4, 0.35]] as const) out.push(cone(0.13, h, 4, 0xffffff).rotateX(Math.PI).translate(s * 0.42, y, z));
    out.push(cone(0.12, 0.45, 4, 0xffffff, s * 0.32, -1.2, 2.35));
  }
  return out;
}

/** What shines on the lighthouse day and night: the light and the eyes. */
function lighthouseGlow(): BufferGeometry[] {
  const out = [facet(new SphereGeometry(PEARL.r, 12, 9), 0xffe9a8, 0, PEARL.y, PEARL.z)];
  for (const s of [-1, 1]) out.push(plate([[s * 0.58, 1.12, 1.16], [s * 0.98, 1.32, 0.86], [s * 1.12, 1.32, 0.3], [s * 1.12, 0.82, 0.42], [s * 0.84, 0.76, 1.08]], 0.2, 0xb8780c));
  return out.map(setHead).map(toTower);
}
export const pearlSpot = (): { u: number; v: number; y: number } => {
  const q = headPoint(0, PEARL.y, PEARL.z);
  return { u: LIGHTHOUSE.u + q.z, v: LIGHTHOUSE.v + q.x, y: TOWER.base + q.y };
};

/** Walls with corner posts and a plinth: the town's cream plaster and dark timber. */
function walls(w: number, d: number, h: number, colour = CREAM): BufferGeometry[] {
  const out = [...as(Surface.rock, box(w + 0.4, 0.35, d + 0.4, 0xd2bc9a)), ...as(Surface.plaster, box(w, h, d, colour, 0, 0.3, 0))];
  for (const x of [-1, 1]) for (const z of [-1, 1]) out.push(...as(Surface.wood, box(0.3, h, 0.3, TIMBER, (x * w) / 2, 0.3, (z * d) / 2)));
  out.push(...as(Surface.wood, box(w + 0.3, 0.24, d + 0.3, TIMBER, 0, h + 0.18, 0)));
  return out;
}
function door(x: number, z: number, colour: number, h = 2.1): BufferGeometry[] {
  return [...as(Surface.wood, box(1.5, h + 0.2, 0.2, TIMBER, x, 0.3, z), box(1.16, h, 0.28, colour, x, 0.3, z)), facet(new SphereGeometry(0.09, 6, 4), BRASS, x + 0.38, 1.3, z + 0.18), ...as(Surface.rock, box(1.9, 0.3, 0.9, TRIM, x, 0, z + 0.5))];
}
/** A framed window; its pane goes to `panes`, lit at night. */
function windowAt(panes: BufferGeometry[], x: number, y: number, z: number, w = 0.95, h = 1.05): BufferGeometry[] {
  panes.push(box(w, h, 0.1, GLASS, x, y - h / 2, z + 0.06));
  return as(Surface.wood, box(w + 0.3, h + 0.3, 0.12, TIMBER, x, y - h / 2 - 0.15, z), box(0.09, h, 0.06, TIMBER, x, y - h / 2, z + 0.12), box(w, 0.09, 0.06, TIMBER, x, y - 0.05, z + 0.12));
}

/** The Story House: its roof is a great book laid open, spine up; the bookmark hangs over the door. */
function storyHouse(panes: BufferGeometry[]): BufferGeometry[] {
  const [BLUE, BLUE_LO, PAGE] = [0x2f62b8, 0x234a90, 0xfdf6e6];
  const out = [...walls(5.6, 4.6, 2.7), ...door(0, 2.32, 0xe5484d)];
  for (const x of [-1.95, 1.95]) out.push(...windowAt(panes, x, 1.85, 2.3));
  for (const s of [-1, 1]) for (const z of [0]) {
    panes.push(box(0.1, 1.0, 1.4, GLASS, s * 2.86, 1.3, z));
    out.push(...as(Surface.wood, box(0.12, 1.3, 1.7, TIMBER, s * 2.8, 1.15, z)));
  }
  // The gable's plaster under the pages, a round window in it.
  const [ridge, eave, half] = [6.5, 2.75, 4.5];
  for (const z of [-2.1, 2.1]) out.push(...as(Surface.plaster, plate([[-2.8, 3.0, z], [2.8, 3.0, z], [0, 5.4, z]], 0.3, CREAM)));
  out.push(...as(Surface.wood, disc(0.72, 0.16, 12, TIMBER, 0, 3.95, 2.3)));
  panes.push(disc(0.54, 0.1, 12, GLASS, 0, 3.95, 2.38));
  for (const s of [-1, 1]) {
    // A sheaf of pages, each a little shorter than the one above, curling at the edge; the cover on top.
    for (let k = 0; k < 6; k++) {
      const [t, y] = [1 - k * 0.03, -0.16 - k * 0.15];
      const c = k % 2 ? 0xe9dcc0 : PAGE;
      const depth = 6.0 - k * 0.12;
      const line: P3[] = [[0, ridge + y, 0], [s * half * 0.5 * t, (ridge + eave) / 2 + 0.55 + y, 0], [s * half * t, eave + 0.1 + y + k * 0.05, 0], [s * (half * t + 0.35), eave + 0.12 + y + k * 0.05, 0]];
      for (let i = 0; i + 1 < line.length; i++) out.push(slabZ(line[i]!, line[i + 1]!, depth, 0.17, c));
    }
    const cover: P3[] = [[0, ridge + 0.05, 0], [s * half * 0.52, (ridge + eave) / 2 + 0.72, 0], [s * (half + 0.75), eave + 0.12, 0]];
    for (let i = 0; i + 1 < cover.length; i++) out.push(tag(slabZ(cover[i]!, cover[i + 1]!, 6.7, 0.24, i ? BLUE : 0x3a70c8), Surface.cloth));
    // Brass corners and a star on each cover.
    const at = (t: number, z: number, up = 0.2): [number, number, number] => [s * (half * 0.52 + (half * 0.48 + 0.75) * t), (ridge + eave) / 2 + 0.72 + (eave + 0.12 - (ridge + eave) / 2 - 0.72) * t + up, z];
    for (const z of [-1, 1]) out.push(plate([at(1.02, z * 3.38), at(1.02, z * 2.3), at(0.62, z * 3.38)], 0.16, BRASS));
    const star = Array.from({ length: 10 }, (_, k) => at(0.42 + Math.cos((k / 10) * Math.PI * 2) * (k % 2 ? 0.14 : 0.34), Math.sin((k / 10) * Math.PI * 2) * (k % 2 ? 0.45 : 1.1)));
    for (let k = 0; k < 10; k++) out.push(plate([at(0.42, 0), star[k]!, star[(k + 1) % 10]!], 0.12, BRASS));
  }
  // The spine, bound with brass.
  out.push(tag(limb([[0, ridge + 0.02, -3.4, 0.55, 0.7], [0, ridge + 0.02, 3.4, 0.55, 0.7]], BLUE_LO, 8), Surface.cloth));
  for (const z of [-2.6, 0, 2.6]) out.push(limb([[0, ridge + 0.02, z - 0.16, 0.63, 0.74], [0, ridge + 0.02, z + 0.16, 0.63, 0.74]], BRASS, 8));
  // The bookmark: a red ribbon out of the spine, down the gable to the door.
  out.push(tag(plate([[-0.34, ridge - 0.1, 3.42], [0.34, ridge - 0.1, 3.42], [0.34, 4.85, 3.5], [0, 5.15, 3.5], [-0.34, 4.85, 3.5]], 0.08, 0xe5484d), Surface.cloth));
  return out;
}
/** A slab from `a` to `b` (x, y), `depth` along z. */
function slabZ(a: P3, b: P3, depth: number, t: number, colour: number): BufferGeometry {
  return plate([[a[0], a[1], -depth / 2], [b[0], b[1], -depth / 2], [b[0], b[1], depth / 2], [a[0], a[1], depth / 2]], t, colour);
}

/** The Weather House: a tall clockwork house; the sky wheel turns behind a cloud and shows what comes next, the vane shows the wind. */
function weatherHouse(panes: BufferGeometry[], turn: number): BufferGeometry[] {
  const out = [...walls(3.9, 3.7, 5.3), ...door(0, 1.88, 0x2f7fe0)];
  out.push(...as(Surface.wood, box(4.2, 0.22, 4.0, TIMBER, 0, 2.95, 0)));
  // The roof: a steep hat with a flared brim.
  out.push(...as(Surface.roof, alternate(lathe([[3.15, 0], [2.4, 0.8], [1.5, 2.6], [0.7, 4.5], [0.06, 5.7]], 8, 0xf6b73c, 0, 5.5, 0, false, Math.PI / 8), 0xe79a2c, gore(5))));
  // The wheel, half in front of the wall: four quarters of sky with a sign in each.
  const [y, z, r] = [5.35, 3.0, 2.3];
  const quarter = [0x5bb8ee, 0x9fb4cc, 0xdcebfa, 0x232c5e];
  const wheel: BufferGeometry[] = [disc(r + 0.22, 0.24, 24, BRASS, 0, 0, -0.06)];
  quarter.forEach((c, q) => {
    for (let k = 0; k < 6; k++) {
      const [a, b] = [q * 6 + k, q * 6 + k + 1].map((i) => (i / 24) * Math.PI * 2 + Math.PI / 4);
      wheel.push(plate([[0, 0, 0.1], [Math.cos(a!) * r, Math.sin(a!) * r, 0.1], [Math.cos(b!) * r, Math.sin(b!) * r, 0.1]], 0.1, c));
    }
  });
  const sign = (q: number, parts: BufferGeometry[]): void => void wheel.push(...parts.map((g) => g.translate(0, r * 0.62, 0.2).rotateZ((q * Math.PI) / 2)));
  const rays = Array.from({ length: 8 }, (_, k) => plate([[-0.13, 0.52, 0], [0.13, 0.52, 0], [0, 0.82, 0]], 0.1, 0xf6c445).rotateZ((k / 8) * Math.PI * 2));
  sign(0, [disc(0.44, 0.14, 12, 0xffd23c), ...rays]);
  sign(1, [disc(0.34, 0.12, 9, 0xffffff, -0.34, 0, 0), disc(0.46, 0.14, 9, 0xffffff, 0.08, 0.14, 0), disc(0.3, 0.12, 9, 0xffffff, 0.5, 0, 0)]);
  sign(2, [0, 1, 2].map((k) => block(0.13, 1.3, 0.12, 0x4f8fd8, 0, 0, 0).rotateZ((k * Math.PI) / 3)));
  sign(3, [disc(0.5, 0.12, 14, 0xffeeb8), disc(0.42, 0.14, 14, 0x232c5e, 0.24, 0.12, 0.03), disc(0.09, 0.12, 5, 0xffeeb8, 0.62, 0.45), disc(0.07, 0.12, 5, 0xffeeb8, -0.72, 0.3)]);
  out.push(...wheel.map((g) => g.rotateZ(-turn * (Math.PI / 2)).translate(0, y, z)));
  out.push(...as(Surface.wood, box(0.7, 0.7, 1.4, TIMBER, 0, y - 0.35, z - 0.9)));
  // The cloud over the wheel's lower half.
  for (const [x, dy, k] of [[-2.0, -1.0, 0.8], [-0.95, -0.7, 0.95], [0.25, -0.85, 1.05], [1.4, -0.7, 0.9], [2.25, -1.1, 0.7]] as const) out.push(facet(new SphereGeometry(k, 8, 6).scale(1, 0.85, 0.45), 0xffffff, x, y + dy - 0.35, z + 0.3));
  out.push(block(4.4, 0.9, 0.6, 0xe6ecf4, 0.1, y - 1.75, z + 0.24, 0.9));
  for (const x of [-1.25, 1.25]) out.push(...windowAt(panes, x, 1.9, 1.84, 0.7, 0.95));
  for (const s of [-1, 1]) {
    out.push(...as(Surface.wood, box(0.12, 1.3, 1.2, TIMBER, s * 1.96, 4.0, 0)));
    panes.push(box(0.1, 1.0, 0.9, GLASS, s * 2.0, 4.15, 0));
  }
  // The vane: a brass gull-less arrow, and cups that spin with the wind.
  out.push(prism(0.06, 0.09, 1.7, 5, INK, 0, 11.1, 0), block(2.1, 0.12, 0.12, BRASS, 0, 12.2, 0), plate([[1.0, 11.85, 0], [1.75, 12.2, 0], [1.0, 12.55, 0]], 0.12, BRASS), plate([[-1.3, 11.8, 0], [-0.75, 12.2, 0], [-1.3, 12.6, 0]], 0.12, 0xe5484d));
  for (let k = 0; k < 3; k++) out.push(limb([[0, 12.75, 0, 0.05], [Math.cos(k * 2.09) * 0.8, 12.75, Math.sin(k * 2.09) * 0.8, 0.05]], INK, 4), facet(new SphereGeometry(0.22, 6, 5), TRIM, Math.cos(k * 2.09) * 0.85, 12.75, Math.sin(k * 2.09) * 0.85));
  return out;
}

/** The Kettle: the harbour's kitchen in a great copper kettle on its hearth, steam from the spout, a hatch with an awning. */
function kettle(panes: BufferGeometry[], embers: BufferGeometry[]): BufferGeometry[] {
  const [COPPER, COPPER_LO, PATINA] = [0xe08a55, 0xb9603a, 0x3fae9c];
  const out: BufferGeometry[] = [...as(Surface.rock, prism(3.3, 3.6, 0.8, 12, 0xc9b592)), prism(3.0, 3.0, 0.2, 12, INK, 0, 0.8)];
  // Fire holes round the hearth.
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + 0.35;
    if (Math.cos(a - Math.PI / 2) > 0.8) continue;
    embers.push(put(block(0.7, 0.42, 0.14, 0xff8a3a, 0, 0, 0), Math.cos(a) * 3.4, 0.42, Math.sin(a) * 3.4, Math.cos(a), Math.sin(a)));
  }
  out.push(facet(lathe([[2.9, 1.0], [3.35, 1.6], [3.45, 2.5], [3.1, 3.6], [2.3, 4.4], [1.5, 4.75]], 14, COPPER, 0, 0, 0, false), COPPER));
  out.push(prism(3.52, 3.52, 0.28, 14, PATINA, 0, 2.35, 0));
  out.push(prism(1.55, 1.8, 0.3, 12, COPPER_LO, 0, 4.7), lathe([[1.5, 0], [1.1, 0.4], [0.05, 0.62]], 12, COPPER, 0, 5.0, 0, false), facet(new SphereGeometry(0.34, 8, 6), PATINA, 0, 5.85, 0));
  // The spout is the chimney; the handle arches over the lid.
  out.push(limb([[2.7, 2.3, 0, 0.95], [4.1, 3.3, 0, 0.62], [4.6, 4.7, 0, 0.45], [5.2, 5.5, 0, 0.42]], (_, m) => (m.y < -0.2 ? COPPER_LO : COPPER), 8), limb([[5.1, 5.35, 0, 0.55], [5.32, 5.68, 0, 0.55]], PATINA, 8));
  const arc = Array.from({ length: 9 }, (_, k) => {
    const a = Math.PI * (k / 8);
    return [Math.cos(a) * 2.6, 3.9 + Math.sin(a) * 3.5, 0, k > 2 && k < 6 ? 0.3 : 0.18] as const;
  });
  out.push(limb(arc.slice(0, 4), COPPER_LO, 6), ...as(Surface.wood, limb(arc.slice(3, 6), TIMBER, 7)), limb(arc.slice(5), COPPER_LO, 6));
  // The hatch: a lit window in the belly, a counter, a striped awning.
  panes.push(box(2.3, 1.15, 0.2, GLASS, 0, 1.75, 3.2));
  out.push(...as(Surface.wood, box(2.7, 0.16, 0.5, TIMBER, 0, 2.9, 3.2), ...[-1.27, 1.27].map((x) => box(0.18, 1.5, 0.5, TIMBER, x, 1.55, 3.2)), box(3.1, 0.16, 1.0, 0xb97a4a, 0, 1.55, 3.6), ...[-1.35, 1.35].map((x) => box(0.16, 1.55, 0.16, TIMBER, x, 0, 3.95))));
  for (let k = 0; k < 6; k++) {
    const x0 = -1.65 + k * 0.55;
    out.push(...as(Surface.cloth, plate([[x0, 3.35, 3.0], [x0 + 0.55, 3.35, 3.0], [x0 + 0.55, 2.7, 4.5], [x0, 2.7, 4.5]], 0.1, k % 2 ? 0xfdf6e6 : 0xe5484d), plate([[x0, 2.72, 4.5], [x0 + 0.55, 2.72, 4.5], [x0 + 0.275, 2.3, 4.52]], 0.08, k % 2 ? 0xfdf6e6 : 0xe5484d)));
  }
  // What it serves: three cups on the counter.
  for (const [x, c] of [[-0.8, 0x2f7fe0], [0, 0xf6c445], [0.8, PATINA]] as const) out.push(prism(0.2, 0.15, 0.32, 8, c, x, 1.71, 3.75));
  return out;
}

/** The fish house on the wharf: an angler fish whose open mouth is the counter, its lamp hangs over the fishing place. Faces +z. */
function angler(panes: BufferGeometry[], embers: BufferGeometry[]): BufferGeometry[] {
  const [DEEP, DEEP_LO, FIN] = [0x4f86d6, 0x3a63ac, 0x35b3b0];
  panes.push(box(4.6, 1.9, 0.1, 0x5a2236, 0, 1.25, 0.86));
  const out: BufferGeometry[] = [
    loft([{ z: -5.2, y: 2.4, w: 0.35, h: 0.8 }, { z: -3.4, y: 2.2, w: 1.5, h: 1.6 }, { z: -1.2, y: 2.3, w: 2.8, h: 2.5 }, { z: 0.8, y: 2.4, w: 3.0, h: 2.7 }], (_, m) => (m.z > 0.9 ? 0x5a2236 : m.y < -0.3 ? 0xcfd9ea : m.y > 0.3 ? DEEP : DEEP_LO)),
    // Brow and jaw either side of the mouth.
    loft([{ z: 0.6, y: 4.0, w: 2.9, h: 1.05 }, { z: 2.0, y: 4.0, w: 2.6, h: 0.75 }, { z: 2.9, y: 3.85, w: 2.0, h: 0.4 }], (_, m) => (m.y < -0.5 ? 0x7a2f4a : m.y > 0.3 ? DEEP : DEEP_LO)),
    loft([{ z: 0.6, y: 0.55, w: 2.95, h: 0.6 }, { z: 2.4, y: 0.65, w: 2.75, h: 0.5 }, { z: 3.3, y: 0.75, w: 2.2, h: 0.35 }], (_, m) => (m.y > 0.6 ? 0xb97a4a : 0xcfd9ea)),
    plate([[0, 2.6, -4.8], [0, 5.4, -7.0], [0, 2.9, -6.3], [0, 0.4, -7.0]], 0.3, FIN), plate([[0, 4.6, -2.6], [0, 6.2, -2.6], [0, 5.9, -0.8], [0, 4.9, 0.3]], 0.25, FIN),
    limb([[0, 4.6, 1.2, 0.24], [0, 6.6, 2.0, 0.17], [0, 7.2, 4.0, 0.12], [0, 6.2, 5.6, 0.08]], DEEP_LO, 6),
  ];
  for (const s of [-1, 1]) {
    out.push(facet(new SphereGeometry(0.75, 10, 8), 0xfdf6e6, s * 2.2, 4.35, 1.5), facet(new SphereGeometry(0.36, 8, 6), INK, s * 2.52, 4.42, 2.02), plate([[s * 2.9, 1.9, -0.6], [s * 4.5, 2.6, -2.2], [s * 4.1, 0.9, -2.0]], 0.2, FIN));
    out.push(plate([[s * 2.95, 0.9, 0.7], [s * 2.95, 3.7, 0.7], [s * 2.6, 3.6, 1.5], [s * 2.7, 1.0, 1.5]], 0.3, DEEP_LO));
  }
  for (let k = 0; k < 6; k++) out.push(cone(0.22, k % 5 ? 0.55 : 0.8, 4, 0xffffff).rotateX(Math.PI).translate(-1.75 + k * 0.7, 3.55, 2.55), cone(0.2, 0.45, 4, 0xffffff, -1.75 + k * 0.7, 1.0, 3.05));
  embers.push(facet(new SphereGeometry(0.5, 10, 8), 0xffe08a, 0, 5.75, 5.7));
  return out;
}

/** The sea theatre's shell: a great scallop standing behind the stage, its ribs fanning up from the hinge. Opens to +z. */
function scallop(): BufferGeometry {
  const [ribs, per, rows] = [9, 4, 5];
  const n = ribs * per;
  const pos: number[] = [];
  const col: number[] = [];
  const at = (i: number, j: number, back: number): number[] => {
    const a = Math.PI * (0.03 + 0.94 * (i / n));
    const puff = Math.abs(Math.sin(((i % per) / per) * Math.PI)) ** 0.7;
    const t = j / rows;
    const r = 0.7 + t * (5.1 + puff * 0.55);
    return [-Math.cos(a) * r * 1.05, 0.2 + Math.sin(a) * r * 1.1, -2 * Math.cos(t * 1.45) - puff * 0.42 * t - back + 1.4 * t * t];
  };
  const c = new Color();
  const tri = (a: number[], b: number[], d: number[], hex: number): void => {
    pos.push(...a, ...b, ...d);
    c.set(hex);
    for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
  };
  const inside = [0xf07a5f, 0xf59a83, 0xfab9a6, 0xfdd6c6, 0xfff1e6];
  for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
    const outer = Math.floor(i / per) % 2 ? 0xfbe3cf : 0xf07a5f;
    const q = (back: number): number[][] => [at(i, j, back), at(i + 1, j, back), at(i + 1, j + 1, back), at(i, j + 1, back)];
    const [f, b] = [q(0), q(0.22)];
    tri(f[0]!, f[2]!, f[1]!, inside[j]!), tri(f[0]!, f[3]!, f[2]!, inside[j]!), tri(b[0]!, b[1]!, b[2]!, outer), tri(b[0]!, b[2]!, b[3]!, outer);
    if (j === rows - 1) tri(f[3]!, b[3]!, b[2]!, 0xfdf6e6), tri(f[3]!, b[2]!, f[2]!, 0xfdf6e6);
  }
  return painted(pos, col);
}

/** The egg at the harbour mouth: the dragon sleeps with its head towards it, and it glows at night to show the way in. */
export const EGG = { u: 47.5, v: 24.5 } as const;
function egg(embers: BufferGeometry[]): BufferGeometry[] {
  const out: BufferGeometry[] = [];
  const body = lathe([[0.6, 0], [1.55, 0.7], [1.95, 1.8], [1.75, 3.0], [1.1, 4.1], [0.05, 4.75]], 9, 0x5fb58f, 0, 0.5, 0, false);
  out.push(...as(Surface.rock, alternate(body, 0x7fd0ab, 3)));
  // Stones of the nest, leaning in like claws.
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.2;
    out.push(...as(Surface.rock, limb([[Math.cos(a) * 2.7, -0.2, Math.sin(a) * 2.7, 0.8], [Math.cos(a) * 2.55, 0.9, Math.sin(a) * 2.55, 0.55], [Math.cos(a) * 2.05, 1.75 + (k % 3) * 0.3, Math.sin(a) * 2.05, 0.1]], k % 2 ? 0xc7bbc9 : 0x9d93b0, 5)));
  }
  // The crack its light comes out of.
  const crack = [[-0.2, 1.9], [0.25, 2.5], [-0.3, 3.0], [0.2, 3.6], [-0.1, 4.2]] as const;
  for (const turn of [0, 2.1, 4.2]) for (let k = 0; k + 1 < crack.length; k++) {
    const r = (y: number): number => [1.98, 1.9, 1.75, 1.4, 1.0][k + (y > crack[k]![1] ? 1 : 0)]! * 0.99;
    const q = (i: number, w: number): P3 => [crack[i]![0] + w, crack[i]![1], r(crack[i]![1])];
    embers.push(plate([q(k, -0.13), q(k, 0.13), q(k + 1, 0.13), q(k + 1, -0.13)], 0.12, 0xffc24a).rotateY(turn));
  }
  return out;
}

export interface RoughTown {
  readonly solid: BufferGeometry[];
  /** Lit by day and night. */
  readonly glow: BufferGeometry[];
  /** Panes: glass by day (part of `solid`), a warm light at night. */
  readonly panes: BufferGeometry[];
  readonly steam: { readonly u: number; readonly v: number; readonly y: number };
}

/** Everything of the new town in world space; `turn` = the sky wheel's quarter on top (0 sun, 1 cloud, 2 snow, 3 moon). */
export function roughTown(port: Frame, p: LookPalette, turn = 0): RoughTown {
  const out: RoughTown = { solid: [], glow: [], panes: [], steam: { ...houseSpot('kettle', 5.4, 0), y: 6.0 } };
  const stand = (key: keyof typeof PLOTS, make: (panes: BufferGeometry[], embers: BufferGeometry[]) => BufferGeometry[]): void => {
    const s = PLOTS[key];
    const [panes, embers]: [BufferGeometry[], BufferGeometry[]] = [[], []];
    const at = (g: BufferGeometry): BufferGeometry => world(port, put(g, s.v, 0, s.u, s.to[1] - s.v, s.to[0] - s.u));
    out.solid.push(at(join(make(panes, embers))));
    out.panes.push(...panes.map((g) => at(join([g]))));
    out.glow.push(...embers.map((g) => at(bare(g))));
  };
  stand('story', storyHouse);
  stand('weather', (w) => weatherHouse(w, turn));
  stand('kettle', kettle);
  out.solid.push(...lighthouse(p).map((g) => world(port, g)));
  out.glow.push(...lighthouseGlow().map((g) => world(port, bare(g))));
  const embers: BufferGeometry[] = [];
  const mouth: BufferGeometry[] = [];
  out.solid.push(world(port, join(angler(mouth, embers)).rotateY(Math.PI / 2).translate(-32.4, -0.9, 2.5)));
  out.panes.push(...mouth.map((g) => world(port, join([g]).rotateY(Math.PI / 2).translate(-32.4, -0.9, 2.5))));
  out.glow.push(...embers.splice(0).map((g) => world(port, bare(g.rotateY(Math.PI / 2).translate(-32.4, -0.9, 2.5)))));
  out.solid.push(world(port, scallop().rotateY(Math.PI / 2).translate(34.6, 0.3, 17)));
  out.solid.push(world(port, join(egg(embers)).rotateY(-0.7).translate(EGG.v, 0, EGG.u)));
  out.glow.push(...embers.map((g) => world(port, bare(g.rotateY(-0.7).translate(EGG.v, 0, EGG.u)))));
  return out;
}
const bare = (g: BufferGeometry): BufferGeometry => {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.deleteAttribute('surface');
  return flat;
};
/** A point `x` across and `z` out of the front of a house, in the port's frame. */
export function houseSpot(key: keyof typeof PLOTS, x: number, z: number): { u: number; v: number } {
  const s = PLOTS[key];
  const q = new Vector3(x, 0, z).applyAxisAngle(new Vector3(0, 1, 0), Math.atan2(s.to[1] - s.v, s.to[0] - s.u));
  return { u: s.u + q.z, v: s.v + q.x };
}

/** Lights for the night: [u, v, height, ground pool radius, strength, halo size]. */
export function townLights(): readonly (readonly [number, number, number, number, number, number])[] {
  const at = (key: keyof typeof PLOTS, z: number, y: number, r: number, k: number, halo: number) => {
    const q = houseSpot(key, 0, z);
    return [q.u, q.v, y, r, k, halo] as const;
  };
  const pearl = pearlSpot();
  return [
    [pearl.u, pearl.v, pearl.y, 0, 0, 11], [LIGHTHOUSE.u + 3, LIGHTHOUSE.v, 3, 11, 0.55, 0], [EGG.u, EGG.v, 2.6, 9, 0.9, 7],
    [2.5, -26.7, WATER_Y + 7, 9, 0.9, 4], at('story', 3.4, 2.4, 6.5, 0.8, 0), at('weather', 3, 2.6, 5.5, 0.7, 0), at('kettle', 4.4, 2.2, 6.5, 0.95, 0), [17, 37.5, 1, 7, 0.7, 0],
  ];
}
