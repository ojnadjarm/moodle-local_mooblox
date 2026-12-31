import { SphereGeometry, Vector3, type BufferGeometry } from 'three';
import { alternate, bakeAo, cone, facet, gore, lathe, prism } from '../world/landmarks/shapes';
import { block, join, limb, plate, skin, tag } from '../world/loft';
import type { LookPalette } from '../world/look';
import { Surface, type SurfaceId } from '../world/surfaces';
import type { Tally } from './dragon-egg';

/**
 * ROUGH: the light at the end of the lagoon walk: a small stone tower that holds up a brass ring as tall as a house, the lamp
 * floating in its middle, a gem in the ring for every course. The ring turns to the marked course. Its own frame: y up, door to -z.
 */
const STONE = { hi: 0xf8efdc, lo: 0xe3d2b2, trim: 0xf4e6cc, trimLo: 0xd2bc9a } as const;
const TEAL = { hi: 0x2fa39a, lo: 0x1f7a78 } as const;
const [BRASS, BRASS_LO, INK] = [0xe0b04a, 0xb8862f, 0x2f3440];
/** Heights (m): the skirt roof, the lookout, the ring's middle and its radius. */
const H = { eaves: 2.7, shaft: 3.7, deck: 7.2, ring: 9.75, r: 1.95 } as const;
export const RING_Y = H.ring;
const DECK_R = 2.3;
const as = (s: SurfaceId, ...g: BufferGeometry[]): BufferGeometry[] => g.map((x) => tag(x, s));

/** The tower that stands still. */
export function ringTower(p: LookPalette): BufferGeometry {
  const out: BufferGeometry[] = [];
  out.push(...as(Surface.rock, prism(3.0, 3.1, 0.3, 12, p.stoneDark), prism(2.6, 2.7, 0.25, 12, STONE.trim, 0, 0.3)));
  // Foot and shaft: cut stones in two shades, course by course.
  const wall = (rows: readonly (readonly [number, number])[], n: number): void => {
    for (let i = 0; i + 1 < rows.length; i++) {
      const [[r0, y0], [r1, y1]] = [rows[i]!, rows[i + 1]!];
      out.push(...as(Surface.rock, alternate(lathe([[r0, y0], [r1, y1]], n, i % 2 ? STONE.lo : STONE.hi, 0, 0, 0, false), i % 2 ? STONE.hi : STONE.lo, gore(2))));
    }
  };
  wall([[2.15, 0.55], [2.05, 1.25], [1.98, 1.95], [1.95, H.eaves]], 12);
  wall([[1.5, H.shaft], [1.36, 4.5], [1.26, 5.3], [1.28, 6.0], [1.6, 6.6], [2.2, H.deck]], 12);
  out.push(...as(Surface.roof, alternate(lathe([[2.55, 0], [2.4, 0.22], [1.85, 0.62], [1.45, 1.12]], 12, TEAL.hi, 0, H.eaves - 0.06, 0, false), TEAL.lo, gore(4))));
  // The door to the walk, under a pointed stone arch.
  const leaf = (w: number, h: number, z: number, d: number, c: number): BufferGeometry => plate([[-w, 0.55, z], [w, 0.55, z], [w, 0.55 + h * 0.62, z], [w * 0.55, 0.55 + h * 0.88, z], [0, 0.55 + h, z], [-w * 0.55, 0.55 + h * 0.88, z], [-w, 0.55 + h * 0.62, z]], d, c);
  out.push(...as(Surface.rock, leaf(0.82, 2.0, -2.05, 0.3, STONE.trim)), ...as(Surface.wood, leaf(0.58, 1.72, -2.12, 0.34, TEAL.lo)), facet(new SphereGeometry(0.07, 6, 4), BRASS, 0.34, 1.35, -2.34));
  // Steps winding up the outside to the lookout, a brass rope beside them.
  const steps = 20;
  const spot = (k: number): { a: number; r: number; y: number } => ({ a: -Math.PI / 2 + 0.75 + (k / steps) * Math.PI * 2.25, r: k < 7 ? 2.72 - k * 0.03 : 2.1, y: 0.62 + (k / (steps - 1)) * (H.deck - 0.5) });
  const rail: [number, number, number, number][] = [];
  for (let k = 0; k < steps; k++) {
    const { a, r, y } = spot(k);
    out.push(...as(Surface.rock, block(1.15, 0.22, 0.62, k % 2 ? STONE.trim : 0xe6d3b0, 0, 0, 0).rotateY(-a).translate(Math.cos(a) * r, y, Math.sin(a) * r)));
    const q = r + 0.52;
    rail.push([Math.cos(a) * q, y + 0.85, Math.sin(a) * q, 0.045]);
    if (k % 2 === 0) out.push(limb([[Math.cos(a) * q, y, Math.sin(a) * q, 0.05], [Math.cos(a) * q, y + 0.88, Math.sin(a) * q, 0.05]], BRASS_LO, 4));
  }
  out.push(limb(rail, BRASS, 4));
  // The lookout: carved teeth under a round deck, posts with a brass rail, a telescope on the rainbows.
  for (let j = 0; j < 10; j++) {
    const a = ((j + 0.5) / 10) * Math.PI * 2;
    out.push(...as(Surface.rock, limb([[Math.cos(a) * 1.2, 5.9, Math.sin(a) * 1.2, 0.08], [Math.cos(a) * 1.75, 6.6, Math.sin(a) * 1.75, 0.2], [Math.cos(a) * 2.15, H.deck, Math.sin(a) * 2.15, 0.26]], STONE.trim, 4)));
  }
  out.push(...as(Surface.rock, prism(DECK_R + 0.12, DECK_R - 0.05, 0.28, 16, STONE.trim, 0, H.deck)));
  const top = H.deck + 0.28;
  for (let j = 0; j < 12; j++) {
    const a = ((j + 0.5) / 12) * Math.PI * 2;
    const b = ((j + 1.5) / 12) * Math.PI * 2;
    const [r, q] = [DECK_R - 0.05, [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)] as const];
    if (j === 0) continue;
    out.push(...as(Surface.rock, block(0.24, 0.72, 0.24, STONE.trim, q[0] * r, top + 0.36, q[1] * r)), cone(0.17, 0.2, 4, BRASS, q[0] * r, top + 0.72, q[1] * r));
    if (j < 11) out.push(limb([[q[0] * r, top + 0.55, q[1] * r, 0.05], [q[2] * r, top + 0.55, q[3] * r, 0.05]], BRASS, 4));
  }
  // The turntable the ring stands on.
  out.push(prism(0.62, 0.75, 0.3, 10, BRASS_LO, 0, top), prism(0.5, 0.5, 0.12, 10, BRASS, 0, top + 0.3));
  return bakeAo(join(out), 0, 2.2, 0.22);
}

/** The ring that turns, round its own middle, looking along +z: `solid` brass and dark gems, `lamp` and `lit` shine. */
export function ringHead(t: Tally): { solid: BufferGeometry; lamp: BufferGeometry; lit: BufferGeometry | null } {
  const [solid, lit]: [BufferGeometry[], BufferGeometry[]] = [[], []];
  const n = 28;
  const hoop = (r: number, w: number, d: number, c: number, c2: number): BufferGeometry[] => Array.from({ length: n }, (_, i) => {
    const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
    const ring = (q: number): Vector3[] => [[r - w, -d], [r + w, -d], [r + w, d], [r - w, d]].map(([s, z]) => new Vector3(Math.cos(q) * s!, Math.sin(q) * s!, z));
    return skin([ring(a), ring(b)], i % 2 ? c : c2, 'none');
  });
  solid.push(...hoop(H.r, 0.17, 0.2, BRASS, 0xd4a23e));
  solid.push(...hoop(H.r * 0.68, 0.07, 0.09, BRASS, BRASS_LO).map((g) => g.rotateX(Math.PI / 2 - 0.41)));
  // Stem to the turntable, and the needle that carries the lamp's inner ring.
  solid.push(limb([[0, -H.r - 0.45, 0, 0.3], [0, -H.r + 0.05, 0, 0.16]], BRASS_LO, 8), cone(0.16, 0.6, 5, BRASS, 0, H.r + 0.12, 0));
  for (const s of [-1, 1]) solid.push(limb([[s * (H.r - 0.1), 0, 0, 0.07], [s * H.r * 0.66, 0, 0, 0.05]], INK, 5));
  // A gem for every course, in both faces of the ring, from the left foot over the top to the right.
  const size = Math.min(0.25, 3.6 / Math.max(1, t.all));
  for (let k = 0; k < t.all; k++) {
    const a = Math.PI * 1.32 - ((k + 0.5) / t.all) * Math.PI * 1.64;
    const on = k < t.done;
    for (const f of [-1, 1]) {
      const ring = (r: number, z: number): Vector3[] => Array.from({ length: 6 }, (_, i) => new Vector3(Math.cos(a) * H.r + Math.cos((i / 6) * 6.2832) * r, Math.sin(a) * H.r + Math.sin((i / 6) * 6.2832) * r, z * f));
      (on ? lit : solid).push(skin([ring(size, 0.19), ring(size * 0.55, 0.19 + size * 0.75)], (_, m) => (on ? (m.z * f > 0.9 ? 0xffd070 : m.y > 0 ? 0xff9a34 : 0xe8661c) : m.z * f > 0.9 ? 0x5d6478 : m.y > 0 ? 0x4a5064 : 0x353a4c), 'last'));
    }
  }
  return { solid: join(solid), lamp: facet(new SphereGeometry(0.72, 12, 8), 0xffdc8a), lit: lit.length ? join(lit) : null };
}
