import { CatmullRomCurve3, Color, ShapeUtils, SphereGeometry, Vector2, Vector3, type BufferGeometry } from 'three';
import { deck, put } from '../sea/harbour-rough';
import { portPoint, type Harbour } from '../sea/ports';
import { beastHead } from '../world/beasts';
import { WATER_Y } from '../world/dressing';
import type { HomeLand } from '../world/island-builder';
import { alternate, cone, facet, gore, hipRoof, lathe } from '../world/landmarks/shapes';
import type { Circle } from '../world/layout';
import { block, join, limb, plate, tag } from '../world/loft';
import type { LookPalette } from '../world/look';
import { Surface } from '../world/surfaces';
import { Mesher, type LandPart } from './hub-island-land';
import type { UV } from './hub-island-plan';

/** ROUGH: the bigger hub. The town stays where it is; new land reaches round the harbour and behind the hill. Port frame [u, v]. */

/** The coast, from the promenade's right end round the right arm, the back and the left side; `b` marks sand. */
const COAST: readonly (readonly [number, number, 'b'?])[] = [
  [-11.3, 23.8, 'b'], [-12.5, 29, 'b'], [-9, 33.5, 'b'], [-1, 36, 'b'], [9, 37, 'b'], [20, 37], [30, 34.5], [38, 29], [43, 22.5], [47, 18.5], [52, 20], [52.5, 27], [46, 36.5], [36, 45], [22, 50.5], [6, 51],
  [-10, 48], [-26, 44.5], [-42, 40], [-57, 33], [-70, 23], [-78, 9], [-78.5, -7], [-73, -21], [-65, -34], [-53, -45], [-38, -48.5], [-24, -45], [-13, -38.5], [-8.5, -32], [-7.5, -26],
];
/** The old front coast under the promenade stays: bearings -36..42 off the harbour axis, right to left reversed. */
const FRONT: readonly (readonly [number, number])[] = [[-7.6, -21.5], [-4.6, -17], [-2, -11.5], [0, 0], [-2, 11.5], [-4.8, 17], [-8.4, 21.6]];

interface Edge extends UV {
  readonly sand: boolean;
}

/** The whole outline, a point every 2.4 m or so, clockwise from the promenade's right end. */
const OUTLINE: readonly Edge[] = (() => {
  const all = [...COAST, ...FRONT.map(([u, v]) => [u, v] as const)];
  const curve = new CatmullRomCurve3(all.map(([u, v]) => new Vector3(u, 0, v)), true, 'centripetal');
  const n = 210;
  return Array.from({ length: n }, (_, i) => {
    const q = curve.getPoint(i / n);
    let best = 0;
    all.forEach(([u, v], k) => {
      if (Math.hypot(u - q.x, v - q.z) < Math.hypot(all[best]![0] - q.x, all[best]![1] - q.z)) best = k;
    });
    return { u: q.x, v: q.z, sand: all[best]![2] === 'b' };
  });
})();

/** Whether a point lies on the new land. */
export function onNewLand(q: UV): boolean {
  let inside = false;
  for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
    const [a, b] = [OUTLINE[i]!, OUTLINE[j]!];
    if (a.v > q.v !== b.v > q.v && q.u < ((b.u - a.u) * (q.v - a.v)) / (b.v - a.v) + a.u) inside = !inside;
  }
  return inside;
}
/** Metres to the nearest coast. */
export const coastGap = (q: UV): number => Math.min(...OUTLINE.map((e) => Math.hypot(e.u - q.u, e.v - q.v)));

/** The dragon asleep round the harbour's left: [u, v, height of its middle, radius], tail to neck. */
const DRAGON: readonly (readonly [number, number, number, number])[] = [
  [-60, -69, 0.4, 0.5], [-54, -65.5, -0.8, 1.2], [-45, -59.5, -1.6, 1.9], [-33, -55.5, -1.9, 2.5], [-20, -53.5, -2.2, 3.2], [-8, -51, -2.6, 3.8], [4, -49.5, -3, 4.7], [16, -46, -3.1, 5.2], [27, -40.5, -3.1, 5.1], [36, -33.5, -2.9, 4.4], [41.5, -26.5, -2.0, 3.5], [44, -20.5, -0.6, 2.9],
];
const HEAD = { u: 46.5, v: -18.2, y: 0.9, size: 8 } as const;
const JADE = { hi: 0x5fb58f, lo: 0x35796a, pale: 0xf0e0b0, wing: 0xe8674e, wingLo: 0xc94f41 } as const;

/** The roads that tie the new places together, each a chain of [u, v]. */
const ROADS: readonly (readonly (readonly [number, number])[])[] = [
  [[-24.5, 21], [-21, 29], [-13, 37.5], [0, 42.5], [16, 47], [28, 43.5], [38, 35.5], [45, 27.5]],
  [[-21, 29], [-34, 32], [-47, 28.5], [-59, 21.5]],
  [[-9.5, -21], [-15, -27], [-25, -32], [-34.5, -33.5]],
];

export const THEATRE = { u: 17, v: 45.5 } as const;
export const MAZE = { u: -44, v: -36.5 } as const;

/** Local (x = v, z = u) parts into the world. */
const world = (h: Pick<Harbour, 'x' | 'z' | 'yaw'>, g: BufferGeometry): BufferGeometry => g.rotateY(h.yaw).translate(h.x, 0, h.z);

/** The new hub's ground: one lawn inside the coast, cliffs or a sand slope round it, roads. */
export function roughLand(port: Pick<Harbour, 'x' | 'z' | 'yaw'>, paving: (p: LookPalette) => LandPart[]): HomeLand {
  const at = (q: UV) => portPoint(port, q.u, q.v);
  const shore: Circle[] = [];
  for (let i = 0; i < OUTLINE.length; i += 6) {
    const e = OUTLINE[i]!;
    const [a, b] = [OUTLINE[(i + 209) % 210]!, OUTLINE[(i + 1) % 210]!];
    const l = Math.hypot(b.u - a.u, b.v - a.v);
    const inward = { u: -(b.v - a.v) / l, v: (b.u - a.u) / l };
    const s = onNewLand({ u: e.u + inward.u * 2, v: e.v + inward.v * 2 }) ? 1 : -1;
    let r = 7;
    while (r > 2.5 && coastGap({ u: e.u + s * inward.u * r, v: e.v + s * inward.v * r }) < r - 0.4) r -= 0.5;
    shore.push({ ...at({ u: e.u + s * inward.u * r, v: e.v + s * inward.v * r }), radius: r });
  }
  DRAGON.slice(4).forEach(([u, v, , r]) => shore.push({ ...at({ u, v }), radius: r - 0.4 }));
  return { shore: shore.slice(0, 48), land: (p) => [...ground(at, p), ...paving(p)] };
}

function ground(at: (q: UV) => { x: number; z: number }, p: LookPalette): LandPart[] {
  const [grass, cliff, sand, road] = [new Mesher(at), new Mesher(at), new Mesher(at), new Mesher(at)];
  const lawn = new Color(p.grass).lerp(new Color(p.grassLight), 0.45);
  const n = OUTLINE.length;
  for (const [a, b, c] of ShapeUtils.triangulateShape(OUTLINE.map((e) => new Vector2(e.u, e.v)), [])) grass.tri([OUTLINE[a!]!, 0, lawn], [OUTLINE[b!]!, 0, lawn], [OUTLINE[c!]!, 0, lawn]);
  /** `d` metres out from the coast at point `i`. */
  const out = (i: number, d: number): UV => {
    const [a, b, e] = [OUTLINE[(i + n - 1) % n]!, OUTLINE[(i + 1) % n]!, OUTLINE[i]!];
    const l = Math.hypot(b.u - a.u, b.v - a.v);
    return { u: e.u + (SIDE * (b.v - a.v) * d) / l, v: e.v - (SIDE * (b.u - a.u) * d) / l };
  };
  const jag = (i: number, k: number): number => (((i % n) * 7919 + k * 104729) % 97) / 97;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [a, b] = [OUTLINE[i]!, OUTLINE[j]!];
    if (a.sand || b.sand) {
      const w = (k: number): number => (OUTLINE[k]!.sand ? 1 : 0);
      sand.quad([out(i, -4.5 * w(i)), 0.03, p.sand], [out(j, -4.5 * w(j)), 0.03, p.sand], [out(j, 0), 0.02, p.sand], [out(i, 0), 0.02, p.sand]);
      sand.quad([out(i, 0), 0.02, p.sand], [out(j, 0), 0.02, p.sand], [out(j, 1.5 + 4.5 * w(j)), WATER_Y - 0.2, 0xe9cf98], [out(i, 1.5 + 4.5 * w(i)), WATER_Y - 0.2, 0xe9cf98]);
      continue;
    }
    const inside = { u: (out(i, -6).u + out(j, -6).u) / 2, v: (out(i, -6).v + out(j, -6).v) / 2 };
    // Lip, then three bands of cut stone stepping out to a sand foot.
    const rows = (k: number): readonly (readonly [number, number])[] => [[0, 0], [0.35, -0.15], [0.3, -0.5 - jag(k, 1) * 0.4], [0.15 + jag(k, 2) * 0.6, -1.3], [0.6 + jag(k, 3) * 0.7, -2.2], [1 + jag(k, 4) * 0.6, WATER_Y + 0.2]];
    const [ra, rb] = [rows(i), rows(j)];
    for (let r = 0; r + 1 < ra.length; r++) {
      const colour = r < 2 ? p.grassLight : r === 2 ? p.cliffHigh : r === 3 ? [p.cliffHigh, p.cliffLow][i % 2]! : p.cliffLow;
      const q = (k: number, [d, y]: readonly [number, number]) => [out(k, d), y, colour] as const;
      (r < 2 ? grass : cliff).quad(q(i, ra[r]!), q(j, rb[r]!), q(j, rb[r + 1]!), q(i, ra[r + 1]!), inside);
    }
    sand.quad([out(i, 0.6), WATER_Y + 0.35, p.sand], [out(j, 0.6), WATER_Y + 0.35, p.sand], [out(j, 3), WATER_Y - 0.15, p.sand], [out(i, 3), WATER_Y - 0.15, p.sand]);
  }
  for (const line of ROADS) {
    const curve = new CatmullRomCurve3(line.map(([u, v]) => new Vector3(u, 0, v)));
    const m = Math.round(curve.getLength() / 1.6);
    const pts = curve.getSpacedPoints(m);
    for (let i = 0; i < m; i++) {
      const side = (k: number, s: number): UV => {
        const [a, b] = [pts[Math.max(0, k - 1)]!, pts[Math.min(m, k + 1)]!];
        const l = Math.hypot(b.x - a.x, b.z - a.z);
        return { u: pts[k]!.x - ((b.z - a.z) / l) * s, v: pts[k]!.z + ((b.x - a.x) / l) * s };
      };
      const c = [0xd7dde1, 0xc4ccd3][i % 2]!;
      road.quad([side(i, 1.5), 0.045, c], [side(i + 1, 1.5), 0.045, c], [side(i + 1, -1.5), 0.045, c], [side(i, -1.5), 0.045, c]);
      for (const s of [-1, 1]) road.quad([side(i, s * 1.5), 0.05, p.trim], [side(i + 1, s * 1.5), 0.05, p.trim], [side(i + 1, s * 1.8), 0.05, p.trim], [side(i, s * 1.8), 0.05, p.trim]);
    }
  }
  for (const [cu, cv, cr] of [[47.5, 24.5, 4.2], [-9.8, -24, 2.6]] as const) for (let k = 0; k < 20; k++) {
    const q = (a: number, d: number): UV => ({ u: cu + Math.cos((a / 20) * Math.PI * 2) * d, v: cv + Math.sin((a / 20) * Math.PI * 2) * d });
    road.tri([{ u: cu, v: cv }, 0.06, k % 2 ? 0xd7dde1 : 0xc4ccd3], [q(k, cr), 0.06, k % 2 ? 0xd7dde1 : 0xc4ccd3], [q(k + 1, cr), 0.06, k % 2 ? 0xd7dde1 : 0xc4ccd3]);
    road.quad([q(k, cr), 0.07, p.trim], [q(k + 1, cr), 0.07, p.trim], [q(k + 1, cr + 0.4), 0.07, p.trim], [q(k, cr + 0.4), 0.07, p.trim]);
  }
  return [
    { geometry: grass.geometry(), surface: Surface.grass }, { geometry: cliff.geometry(), surface: Surface.rock },
    { geometry: sand.geometry(), surface: Surface.sand }, { geometry: road.geometry(), surface: Surface.paving },
  ];
}
/** Which way out of the outline is: +1 or -1 by its winding. */
const SIDE = (() => {
  let a = 0;
  OUTLINE.forEach((p, i) => {
    const q = OUTLINE[(i + 1) % OUTLINE.length]!;
    a += p.u * q.v - q.u * p.v;
  });
  return a > 0 ? 1 : -1;
})();
/** The new land's area (m²). */
export const landArea = (): number => Math.abs(OUTLINE.reduce((a, p, i) => a + p.u * OUTLINE[(i + 1) % OUTLINE.length]!.v - OUTLINE[(i + 1) % OUTLINE.length]!.u * p.v, 0)) / 2;

/** The sleeping dragon that is the harbour wall: you walk along its back to its brow. */
function dragon(): BufferGeometry[] {
  const curve = new CatmullRomCurve3(DRAGON.map(([u, v, y]) => new Vector3(v, y, u)));
  const n = 40;
  const at = (t: number): { c: Vector3; r: number; d: Vector3 } => {
    const f = t * (DRAGON.length - 1);
    const i = Math.min(DRAGON.length - 2, Math.floor(f));
    return { c: curve.getPoint(t), r: DRAGON[i]![3] + (DRAGON[i + 1]![3] - DRAGON[i]![3]) * (f - i), d: curve.getTangent(t).setY(0).normalize() };
  };
  const body = limb(Array.from({ length: n + 1 }, (_, i) => {
    const { c, r } = at(i / n);
    return [c.x, c.y, c.z, r * (i % 4 === 1 ? 1.04 : 1), 0.98] as const;
  }), (q, m) => (m.y > 0.55 ? (Math.floor(q.z * 0.45) + Math.floor(q.x * 0.45)) % 2 ? 0x6fc49d : JADE.hi : m.y < 0.12 ? JADE.lo : JADE.hi), 10);
  const out: BufferGeometry[] = [tag(body, Surface.rock)];
  // Plates along the sea side, a stone walk along the top.
  for (let i = 3; i < 30; i++) {
    const { c, r, d } = at((i + 0.5) / 31);
    const k = 0.35 + 0.22 * r;
    const side = new Vector3(d.z, 0, -d.x);
    const s = side.x < 0 || (Math.abs(side.x) < 0.3 && side.z > 0) ? 1 : -1;
    const foot = c.clone().addScaledVector(side, s * r * 0.55).setY(c.y + r * 0.72);
    const a = foot.clone().addScaledVector(d, -k * 1.15);
    const b = foot.clone().addScaledVector(d, k * 1.15);
    const top = foot.clone().addScaledVector(d, -k * 0.5).setY(foot.y + k * 2.1);
    out.push(plate([[a.x, a.y, a.z], [b.x, b.y, b.z], [top.x, top.y, top.z]], 0.5, i % 2 ? JADE.pale : 0xf6c445));
  }
  for (let i = 0; i < 38; i++) {
    const { c, r, d } = at(0.33 + (i / 38) * 0.6);
    out.push(put(tag(block(2.3, 0.25, 1.35, i % 2 ? 0xf4e6cc : 0xe0cdab, 0, 0, 0), Surface.rock), c.x, c.y + r + 0.02, c.z, d.x, d.z));
  }
  out.push(put(beastHead('dragon').scale(HEAD.size, HEAD.size, HEAD.size), HEAD.v, HEAD.y, HEAD.u, 0.92, 0.55));
  // The rock it lays its chin on, and a paw either side.
  out.push(tag(limb([[HEAD.v + 1, WATER_Y - 1, HEAD.u + 0.5, 5.6], [HEAD.v + 1, WATER_Y + 0.8, HEAD.u + 0.5, 4.6]], 0xc7bbc9, 8), Surface.rock));
  for (const [z, x, z1, x1] of [[33, -39, 43, -41], [2, -53, 11, -60.5]] as const) {
    out.push(tag(limb([[x, -2.4, z, 2.6], [(x + x1) / 2 - 1, -1.2, (z + z1) / 2, 2.1], [x1, -2.5, z1, 1.6]], JADE.hi, 7), Surface.rock));
    for (const k of [-1, 0, 1]) out.push(limb([[x1, -2.5, z1, 0.75], [x1 - 0.6 + k * 1.5, -2.7, z1 + 2.6, 0.5], [x1 - 0.8 + k * 1.9, -3.1, z1 + 4, 0.08]], k ? JADE.hi : JADE.lo, 5));
  }
  out.push(plate([[-68, 0.6, -59], [-72.5, 1.4, -60.5], [-73, 2.4, -67], [-67.5, 1.6, -64.5]], 0.6, 0xf6c445));
  // The near wing let down over the wharf: a red roof on three finger bones.
  const root = [-41, 2.6, 22] as const;
  const elbow = [-34.5, 9.6, 27] as const;
  const tips = [[-22, 2.4, 33], [-20.8, 1.7, 25], [-22.5, 1.7, 17], [-29.5, 1.5, 11]] as const;
  tips.forEach((q, k) => {
    out.push(limb([[...elbow, 0.42], [(elbow[0] + q[0]) / 2, (elbow[1] + q[1]) / 2 + 1.3, (elbow[2] + q[2]) / 2, 0.3], [...q, 0.12]], JADE.lo, 6));
    const r = tips[k + 1];
    if (!r) return;
    const m = (a: readonly [number, number, number]): [number, number, number] => [(elbow[0] + a[0]) / 2, (elbow[1] + a[1]) / 2 + 1.2, (elbow[2] + a[2]) / 2];
    const dip: [number, number, number] = [(q[0] + r[0]) / 2 - 2.6, (q[1] + r[1]) / 2 + 0.5, (q[2] + r[2]) / 2];
    out.push(plate([[...elbow], m(q), m(r)], 0.14, k % 2 ? JADE.wingLo : JADE.wing), plate([m(q), [...q], dip], 0.14, JADE.wing), plate([m(q), dip, m(r)], 0.14, k % 2 ? JADE.wing : JADE.wingLo), plate([m(r), dip, [...r]], 0.14, JADE.wingLo));
  });
  out.push(limb([[...root, 1.3], [(root[0] + elbow[0]) / 2 - 0.5, 7, 24.5, 0.9], [...elbow, 0.6]], JADE.hi, 7), plate([[...root], [...elbow], [-29.5, 1.5, 11]], 0.14, JADE.wingLo));
  return out;
}

/** The sea theatre on the right arm: rows of stone seats facing a round stage under a striped shell. */
function theatre(p: LookPalette): BufferGeometry[] {
  const { u } = THEATRE;
  const stage = 37;
  const out: BufferGeometry[] = [tag(limb([[stage - 1.5, WATER_Y - 0.8, u, 4.4], [stage - 1.5, 0.35, u, 4.9]], p.trim, 14), Surface.rock), tag(limb([[stage - 1.5, 0.35, u, 4.5], [stage - 1.5, 0.5, u, 4.5]], p.wood, 14), Surface.wood)];
  const shell = alternate(lathe([[4.7, 0], [4.55, 1.8], [3.9, 3.6], [2.5, 5], [0.05, 5.6]], 12, 0xf07a5f, 0, 0, 0, false, Math.PI, Math.PI), 0xfdf6e6, gore(5));
  const inner = alternate(lathe([[0.05, 5.4], [2.35, 4.85], [3.7, 3.5], [4.35, 1.75], [4.5, 0]], 12, 0x2fa39a, 0, 0, 0, false, Math.PI, Math.PI), 0x1f7a78, gore(5));
  out.push(shell.translate(stage - 1.2, 0.5, u), inner.translate(stage - 1.2, 0.5, u));
  for (let row = 0; row < 4; row++) {
    const r = 6.2 + row * 1.75;
    const m = Math.round(r * 1.55);
    for (let k = 0; k < m; k++) {
      const a = (-68 + (136 * (k + 0.5)) / m) * (Math.PI / 180);
      if (Math.abs(a) < 0.1) continue;
      const [x, z] = [stage + Math.cos(a) * r, u + Math.sin(a) * r];
      const high = 0.55 + row * 0.55;
      out.push(put(tag(block((2.37 * r) / m + 0.06, high, 1.6, (k + row) % 2 ? 0xf4e6cc : 0xe6d3b2, 0, high / 2, 0), Surface.rock), x, 0, z, Math.cos(a), Math.sin(a)));
    }
  }
  return out;
}

/** A hedge maze with a golden prize in the middle. */
function maze(): BufferGeometry[] {
  const { u, v } = MAZE;
  const cell = 1.55;
  const plan = ['#########', '#...#...#', '#.#.#.#.#', '#.#...#.#', '#.##*##..', '#.#...#.#', '#.#.#.#.#', '#...#...#', '#########'];
  const out: BufferGeometry[] = [];
  plan.forEach((line, i) => [...line].forEach((c, j) => {
    const [x, z] = [v + (i - 4) * cell, u + (j - 4) * cell * 1.15];
    if (c === '#') out.push(tag(block(cell, 1.5, cell * 1.15, (i + j) % 2 ? 0x4aa257 : 0x3f9350, x, 0.75, z, 1), Surface.foliage));
    else if (c === '*') out.push(tag(block(1.2, 0.9, 1.2, 0xf4e6cc, x, 0.45, z), Surface.rock), facet(new SphereGeometry(0.75, 8, 6), 0xf6c445, x, 1.7, z), cone(0.35, 1.3, 5, 0xf6c445, x, 2.2, z));
  }));
  return out;
}

/** The fishing wharf under the dragon's wing, with the fish house where the catch hangs. */
function wharf(p: LookPalette): BufferGeometry[] {
  const y = -0.9;
  const out = [...deck(p, -29.2, -25.2, -8.5, 29, y), ...deck(p, -25.2, -17, 9, 11.6, -2.1, 'x')];
  const [x, z] = [-33.4, 2.5];
  out.push(...deck(p, x - 3.4, x + 4, z - 4, z + 4, y), tag(block(5, 3.3, 6, 0xf6ead3, x, y + 1.65, z), Surface.plaster), tag(hipRoof(7, 8, 3.2, 0xf6c445, x, y + 3.3, z), Surface.roof));
  out.push(tag(block(0.16, 2.2, 1.5, p.woodDark, x + 2.55, y + 1.1, z), Surface.wood));
  // The sign: a big fish over the door.
  out.push(limb([[x + 2.9, y + 3.6, z - 1.5, 0.05], [x + 2.9, y + 3.6, z - 0.4, 0.62, 0.8], [x + 2.9, y + 3.6, z + 0.6, 0.42, 0.8], [x + 2.9, y + 3.6, z + 1.2, 0.1]], 0x2f7fe0, 6), plate([[x + 2.9, y + 3.6, z + 1], [x + 2.9, y + 4.3, z + 1.9], [x + 2.9, y + 2.9, z + 1.9]], 0.15, 0x2f7fe0));
  return out;
}

/** The rope slide from the lighthouse gallery to the beach by the boats. */
function ropeSlide(p: LookPalette): BufferGeometry[] {
  const from = [-2, 16.4, -54] as const;
  const to = [34, 3.4, -13] as const;
  const out = [limb(Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - 9 * t * (1 - t), from[2] + (to[2] - from[2]) * t, 0.12] as const;
  }), 0x5d4a3a, 5)];
  for (const s of [-1, 1]) out.push(tag(limb([[34 + s * 1.3, 0, -13 + s * 1.2, 0.24], [34 + s * 0.2, 4.2, -13 + s * 0.2, 0.18]], p.woodDark, 6), Surface.wood));
  const t = 0.62;
  const [x, y, z] = [from[0] + 36 * t, 16.4 - 13 * t - 9 * t * (1 - t), -54 + 41 * t];
  out.push(limb([[x, y, z, 0.06], [x, y - 1.6, z, 0.06]], 0x5d4a3a, 4), block(1.5, 0.3, 1.1, 0xe5484d, x, y - 1.7, z), ...[-1, 1].map((s) => limb([[x, y - 0.2, z, 0.04], [x + s * 0.7, y - 1.6, z, 0.04]], 0xd9c38f, 3)));
  return out;
}

/** Everything new that stands on or round the hub, in world space. */
export function roughParts(port: Pick<Harbour, 'x' | 'z' | 'yaw'>, p: LookPalette): BufferGeometry[] {
  return [dragon(), theatre(p), maze(), wharf(p), ropeSlide(p)].map((g) => world(port, join(g)));
}

/** The finders' wood behind the lighthouse: [model, u, v, height, yaw]. */
export function roughModels(): (readonly [string, number, number, number, number])[] {
  const out: (readonly [string, number, number, number, number])[] = [];
  const trees = ['nature/tree_pineRoundA', 'nature/tree_oak', 'town/tree-high-round', 'nature/tree_detailed'];
  let k = 0;
  const grove = (u: number, v: number, r: number, n: number): void => {
    for (let i = 0; i < n; i++, k++) {
      const [a, d] = [i * 2.4, r * Math.sqrt((i + 0.4) / n)];
      const q = { u: u + Math.cos(a) * d, v: v + Math.sin(a) * d };
      if (coastGap(q) < 2 || !onNewLand(q) || nearRoad(q) < 3 || (Math.abs(q.u - MAZE.u) < 10 && Math.abs(q.v - MAZE.v) < 9)) continue;
      out.push([trees[(k * 3) % 4]!, q.u, q.v, 4.8 + ((k * 13) % 10) * 0.28, k]);
    }
  };
  grove(-69, 8, 14, 44);
  grove(-66, -14, 12, 32);
  grove(-58, 27, 7, 12);
  return out;
}
const nearRoad = (q: UV): number => Math.min(...ROADS.flatMap((line) => new CatmullRomCurve3(line.map(([u, v]) => new Vector3(u, 0, v))).getSpacedPoints(60).map((s) => Math.hypot(s.x - q.u, s.z - q.v))));
