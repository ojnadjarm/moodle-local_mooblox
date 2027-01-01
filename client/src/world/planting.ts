import { BufferAttribute, BufferGeometry, Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshLambertMaterial, Sphere, Vector3, type Material } from 'three';
import { focus } from '../player/attention';
import { GROUND_UNIFORMS, SEASON_GLSL, SNOW_RGB } from './climate-look';
import { inland, type Coast } from './coast';
import { quayBack, quayHalf } from './quay-edge';
import type { Obstacle, Segment } from './dressing';
import { headland, WALK_HALF } from './land-plan';
import { lawnColour } from './lawn-colour';
import { CAMPUS } from './look';
import { seededRandom } from './random';
import { shelfCentre, type Shelf } from './shelf';
import { GUST_GLSL, WIND } from './wind';

type Spot = { readonly x: number; readonly z: number };

/** What an island's planting grows from: plain data, so that the build worker can grow it. */
export interface Meadow extends Spot {
  readonly radius: number;
  /** Meshes it is cut into each way; absent: by its radius. */
  readonly parts?: number;
  readonly angle: number;
  /** The lawn it grows on: a section's with its headlands, a plaza island's, the top of its shelf, one with a coast of its own, or none (only its beds). */
  readonly lawn: 'section' | 'plaza' | Shelf | Coast | null;
  /** Height of that ground (m). */
  readonly y?: number;
  readonly plots: readonly (Spot & { readonly colour: number })[];
  /** Flower beds, each in its own colour. */
  readonly beds?: readonly (Obstacle & { readonly colour: number })[];
  /** Single flowers, each on its spot. */
  readonly singles?: readonly (Spot & { readonly colour: number })[];
  /** `half`: how wide a walk is to each side where it is no section's walk. */
  readonly walks: readonly (Segment & { readonly half?: number })[];
  /** From each activity to its walk, and the round ends of the walks: kept free. */
  readonly slabs: readonly Segment[];
  readonly ends: readonly Spot[];
  readonly water: readonly Obstacle[];
  readonly bridge?: Segment;
  readonly trunks: readonly Spot[];
  /** Everything else that stands on the lawn. */
  readonly stones: readonly Obstacle[];
  /** Lawn the island's own animals keep short. */
  readonly worn?: Obstacle;
  /** Where the kid comes in: nothing tall stands between here and an activity. */
  readonly gate: Spot;
}

/** The plants of one part of an island, STRIDE floats each: x, z, height, width, r, g, b, rank (any lowest ranks are an even share of them). */
export interface PlantCell {
  readonly at: readonly [x: number, z: number, r: number, y: number];
  readonly grass: Float32Array;
  readonly flowers: Float32Array;
}
export const STRIDE = 8;

/** Metres between two places a plant may stand, and places per block tested together. */
const STEP = 0.42;
const BLOCK = 8;
const TIP = new Color(0xd3dd76);
/** Flowers that belong to no activity: daisies along the way in, flags by the water. */
const DAISY = 0xfff6e4;
const FLAG = 0x8f7be8;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const drift = (x: number, z: number, k: number): number => 0.5 + 0.27 * Math.sin(x * 0.83 * k + z * 0.41 * k + 1) + 0.27 * Math.cos(z * 0.77 * k - x * 0.52 * k);
const gap = (o: Obstacle, x: number, z: number): number => Math.sqrt((o.x - x) ** 2 + (o.z - z) ** 2) - o.r;
/** How far (x, z) lies from a walk; asked some 100,000 times an island. */
const off = (x: number, z: number, s: Segment): number => {
  const [dx, dz, px, pz] = [s.bx - s.ax, s.bz - s.az, x - s.ax, z - s.az];
  const t = Math.min(1, Math.max(0, (px * dx + pz * dz) / (dx * dx + dz * dz)));
  return Math.sqrt((px - dx * t) ** 2 + (pz - dz * t) ** 2);
};
const dist = (a: Spot, x: number, z: number): number => Math.sqrt((a.x - x) ** 2 + (a.z - z) ** 2);
const least = <T>(list: readonly T[], far: (t: T) => number): number => {
  let d = 99;
  for (const t of list) d = Math.min(d, far(t));
  return d;
};
const wayOff = (x: number, z: number, s: Meadow['walks'][number]): number => off(x, z, s) + WALK_HALF - (s.half ?? WALK_HALF);
/** Flat lawn left (m) towards the rim and the port's paving; headlands rise past the round rim and are not planted. */
const lawnLeft = (m: Meadow, x: number, z: number): number => {
  if (!m.lawn) return 99;
  const [ux, uz, dx, dz] = [(m.gate.x - m.x) / m.radius, (m.gate.z - m.z) / m.radius, x - m.x, z - m.z];
  const round = m.radius - 0.8 - Math.hypot(dx, dz);
  if (typeof m.lawn === 'object' && 'inner' in m.lawn) return inland(m.lawn, x, z) - 0.4;
  if (typeof m.lawn === 'object') return Math.min(round + 0.4, m.lawn.radius - 0.25 - dist(shelfCentre(m.lawn), dx, dz));
  const rim = m.lawn === 'section' ? round + Math.min(0, headland(m.angle + Math.PI - Math.atan2(dz, dx), m.radius)) : round;
  const half = quayHalf(m.lawn === 'plaza');
  return Math.abs(dx * uz - dz * ux) > half + 0.4 ? rim : Math.min(rim, m.radius + quayBack(m.radius, half) - 0.3 - dx * ux - dz * uz);
};

/** Where tall grass stands free for the wind to run through: the few widest pieces of lawn no walk, activity or view needs. */
export function swathes(m: Meadow): Obstacle[] {
  const open: Obstacle[] = [];
  if (!m.lawn) return open;
  const views = m.plots.map((p) => ({ ax: m.gate.x, az: m.gate.z, bx: p.x, bz: p.z }));
  for (let x = m.x - m.radius; x < m.x + m.radius; x += 1.2) for (let z = m.z - m.radius; z < m.z + m.radius; z += 1.2) {
    let room = lawnLeft(m, x, z);
    for (const far of [() => least(m.plots, (p) => dist(p, x, z)) - 3.2, () => least(m.walks, (s) => wayOff(x, z, s)) - 1.9, () => least(m.water, (w) => gap(w, x, z)) - 0.5, () => least(views, (s) => off(x, z, s)), () => least(m.stones, (o) => gap(o, x, z)) - 0.3]) {
      if (room > 1.5) room = Math.min(room, far());
    }
    if (room > 1.5) open.push({ x, z, r: Math.min(3.6, room) });
  }
  const out: Obstacle[] = [];
  for (const o of open.sort((a, b) => b.r - a.r)) if (out.length < Math.round(m.radius / 7) && out.every((p) => gap(p, o.x, o.z) > o.r + 3)) out.push(o);
  return out;
}

/**
 * What grows on an island, each thing in its place: a border along the walks that shows the way and turns to an activity's
 * own colour beside it, tall grass and flags at the water, longer grass round trunks and stones and along a shelf's edge, flower
 * beds, and a few swathes of high grass that show the wind. The lawn between stays mown.
 */
export function plantZone(m: Meadow): PlantCell[] {
  const rand = seededRandom(Math.round(m.x * 31 + m.z * 17 + (m.y ?? 0) * 101));
  const reach = m.radius + 8;
  // An island's parts each way: a wide one has more, so that what is far off can thin out.
  const parts = m.parts ?? (m.radius > 50 ? 9 : m.radius > 30 ? 5 : m.radius < 10 ? 2 : 3);
  const size = (2 * reach) / parts;
  const cells = Array.from({ length: parts * parts }, () => ({ grass: [] as number[][], flowers: [] as number[][] }));
  const cellAt = (x: number, z: number) => cells[Math.min(parts - 1, Math.floor((x - m.x + reach) / size)) * parts + Math.min(parts - 1, Math.floor((z - m.z + reach) / size))]!;
  const c = new Color();
  const hue = new Color();
  const tall = swathes(m);
  const width = STEP * BLOCK;
  const shelf = m.lawn !== null && !!m.y;
  for (let bx = m.x - reach; bx < m.x + reach; bx += width) for (let bz = m.z - reach; bz < m.z + reach; bz += width) {
    const [mx, mz] = [bx + width / 2, bz + width / 2];
    const half = width * 0.71;
    if (Math.hypot(mx - m.x, mz - m.z) > m.radius + half) continue;
    // Only what is near this block matters to it.
    const walks = m.walks.filter((s) => wayOff(mx, mz, s) < 4.4 + half);
    const plots = m.plots.filter((p) => dist(p, mx, mz) < 4.8 + half);
    const water = m.water.filter((w) => gap(w, mx, mz) < 2.9 + half);
    const stones = m.stones.filter((o) => gap(o, mx, mz) < 1 + half);
    const trunks = m.trunks.filter((t) => dist(t, mx, mz) < 2.4 + half);
    const high = tall.filter((o) => gap(o, mx, mz) < 0.2 + half);
    const beds = (m.beds ?? []).filter((o) => gap(o, mx, mz) < half);
    const edge = shelf && lawnLeft(m, mx, mz) < 1.6 + half;
    if (!edge && ![walks, plots, water, stones, trunks, high, beds].some((l) => l.length)) continue;
    const slabs = m.slabs.filter((s) => off(mx, mz, s) < 1.5 + half);
    const ends = m.ends.filter((e) => dist(e, mx, mz) < 2.2 + half);
    const bridge = m.bridge && off(mx, mz, m.bridge) < 2.2 + half ? m.bridge : null;
    for (let i = 0; i < BLOCK; i++) for (let j = 0; j < BLOCK; j++) {
      const [x, z] = [bx + (i + rand()) * STEP, bz + (j + rand()) * STEP];
      const [r1, r2, r3] = [rand(), rand(), rand()];
      const rim = lawnLeft(m, x, z);
      if (rim < 0) continue;
      const way = least(walks, (s) => wayOff(x, z, s));
      if (way < 1.56 || least(slabs, (s) => off(x, z, s)) < 1.5 || least(ends, (e) => dist(e, x, z)) < 2.2) continue;
      const plot = plots.length ? plots.reduce((a, p) => (dist(p, x, z) < dist(a, x, z) ? p : a)) : null;
      const toPlot = plot ? dist(plot, x, z) : 99;
      const wet = least(water, (w) => gap(w, x, z));
      const foot = least(stones, (o) => gap(o, x, z));
      const trunk = least(trunks, (t) => dist(t, x, z));
      if (toPlot < 2.75 || wet < 0.42 || foot < 0.05 || trunk < 0.45 || (bridge && off(x, z, bridge) < 2.15)) continue;
      const n = drift(x, z, 1);
      const inside = Math.max(0, ...high.map((o) => 1 - dist(o, x, z) / (o.r * (0.78 + 0.24 * n))));

      const border = 1 - smooth(1.8, 2.4 + 1.9 * n, way);
      const bed = (1 - smooth(3.3, 3.9 + 0.7 * n, toPlot)) * 0.9;
      const bank = (1 - smooth(0.7, 1.1 + 1.7 * n, wet)) * smooth(0.14, 0.38, n);
      const shade = (1 - smooth(0.8, 2.3, trunk)) * 0.75;
      const base = (1 - smooth(0.1, 0.9, foot)) * 0.9;
      const swathe = smooth(0, 0.16, inside) * 0.95;
      const brink = shelf ? 1 - smooth(0.3, 0.5 + 1.1 * n, rim) : 0;
      const sown = beds.length ? beds.reduce((a, b) => (gap(b, x, z) < gap(a, x, z) ? b : a)) : null;
      const planted = sown && gap(sown, x, z) < 0 ? 1 : 0;
      const most = Math.max(border, bed, bank, shade, base, swathe, brink, planted);
      if (r1 > most || (m.worn && gap(m.worn, x, z) < 0.5)) continue;
      const h = planted ? 0.26 + 0.1 * r2 : most === swathe ? 0.5 + 0.42 * smooth(0, 0.5, inside) : most === bank ? 0.52 + 0.42 * n : most === shade ? 0.4 : most === base ? 0.46 : most === brink ? 0.36 : most === bed ? 0.27 : 0.24 + 0.24 * smooth(1.6, 2.6, way);
      lawnColour(CAMPUS.palette, x, z, c).lerp(TIP, 0.16 + 0.34 * n + 0.1 * r2);
      const cell = cellAt(x, z);
      cell.grass.push([x, z, h * (0.75 + 0.5 * r2), 1.15 + h * 0.4, c.r, c.g, c.b, rand()]);

      // Round an activity stands a bed in its own colour, and the walk's border takes that colour on the way there.
      const own = plot && toPlot < 4.7;
      const clump = drift(x + 40, z, 1.7);
      const bloom = (colour: number, up: number, w: number): void => {
        hue.set(colour);
        cell.flowers.push([x + 0.1, z + 0.1, h + up, w, hue.r, hue.g, hue.b, rand()]);
      };
      if (planted) {
        if (r3 < 0.55) bloom(sown!.colour, 0.14 + r2 * 0.16, 1.05 + r2 * 0.3);
      } else if ((most === border || most === bed) && clump > 0.42 && r3 < (own ? 0.45 : 0.3)) bloom(own ? plot.colour : DAISY, 0.16 + r2 * 0.14, own ? 1.05 + r2 * 0.3 : 0.75 + r2 * 0.25);
      else if (most === bank && clump > 0.5 && r3 < 0.2) bloom(FLAG, 0.24 + r2 * 0.2, 1.05);
      else if (most === shade && clump > 0.55 && r3 < 0.18) bloom(DAISY, -0.06, 0.7);
    }
  }
  for (const { x, z, colour } of m.singles ?? []) {
    hue.set(colour);
    lawnColour(CAMPUS.palette, x, z, c).lerp(TIP, 0.4);
    cellAt(x, z).grass.push([x, z, 0.24, 0.9, c.r, c.g, c.b, rand()]);
    cellAt(x, z).flowers.push([x, z, 0.38 + 0.12 * rand(), 1.1, hue.r, hue.g, hue.b, rand()]);
  }
  // Lowest rank first: a thinner meadow is the front of the list.
  const packed = (list: number[][]): Float32Array => new Float32Array(list.sort((a, b) => a[STRIDE - 1]! - b[STRIDE - 1]!).flatMap((p, i) => [...p.slice(0, STRIDE - 1), i / list.length]));
  return cells.filter((k) => k.grass.length).map(({ grass, flowers }) => {
    const [x0, x1, z0, z1] = [Math.min(...grass.map((p) => p[0]!)), Math.max(...grass.map((p) => p[0]!)), Math.min(...grass.map((p) => p[1]!)), Math.max(...grass.map((p) => p[1]!))];
    return { at: [(x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2 + 1, m.y ?? 0] as const, grass: packed(grass), flowers: packed(flowers) };
  });
}

/** The share of the plants drawn `d` metres from the eye: all of them near, fewer and wider ones far off. */
const THIN = { from: 8, over: 26, least: 0.25 } as const;
const share = (d: number, low: boolean): number => Math.min(1, Math.max(THIN.least, 1 - (d - THIN.from) / THIN.over)) * (low ? 0.55 : 1);

/** Farther from the eye than this (m) a wide island's plants are not drawn, its flowers sooner; they thin out to none over the last metres. */
const PLANTS_END = 40;
const FLOWERS_END = 26;
const PLANTS_LAST = 20;
/** How much sooner (m) they start to thin there. */
const WIDE_THIN = 8;

/** The plants of an island as meshes, each drawing only its share for the camera's distance; `wide`: none far off. */
export function plantMeshes(cells: readonly PlantCell[], material: Material, low: boolean, wide = false): Mesh[] {
  return cells.flatMap(({ at: [x, z, r, y], grass, flowers }) => ([[tuft(), grass], [flower(), flowers]] as const).filter(([, list]) => list.length).map(([shape, list]) => {
    const g = new InstancedBufferGeometry();
    for (const [name, a] of Object.entries(shape.attributes)) g.setAttribute(name, a);
    const n = list.length / STRIDE;
    const [plant, tint] = [new Float32Array(n * 4), new Float32Array(n * 4)];
    for (let i = 0; i < n; i++) plant.set(list.subarray(i * STRIDE, i * STRIDE + 4), i * 4), tint.set(list.subarray(i * STRIDE + 4, (i + 1) * STRIDE), i * 4);
    g.setAttribute('plant', new InstancedBufferAttribute(plant, 4));
    g.setAttribute('tint', new InstancedBufferAttribute(tint, 4));
    g.instanceCount = n;
    g.boundingSphere = new Sphere(new Vector3(x, 0, z), r);
    const end = list === flowers ? FLOWERS_END : PLANTS_END;
    const mesh = new Mesh(g, material);
    mesh.name = 'plants';
    mesh.userData['end'] = end;
    mesh.position.y = y;
    mesh.receiveShadow = true;
    mesh.onBeforeRender = (_r, _s, camera) => {
      const e = camera.matrixWorld.elements;
      const d = Math.hypot(e[12]! - x, e[14]! - z) - r;
      g.instanceCount = Math.ceil(n * (wide ? share(d + WIDE_THIN, low) * Math.min(1, Math.max(0, (end - d) / PLANTS_LAST)) : share(d, low)));
    };
    return mesh;
  }));
}

/** Six blades that lean out of one root: dark at the foot, light at the tip. */
function tuft(): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * Math.PI * 2 + 0.4;
    const [c, s, lean, top] = [Math.cos(a), Math.sin(a), 0.17 + (b % 3) * 0.08, 0.78 + (b % 3) * 0.16];
    pos.push(c * 0.13 + s * 0.05, 0, s * 0.13 - c * 0.05, c * 0.13 - s * 0.05, 0, s * 0.13 + c * 0.05, c * (0.13 + lean), top, s * (0.13 + lean));
    const k = 0.92 + (b % 2) * 0.14;
    col.push(0.62 * k, 0.72 * k, 0.6 * k, 0.62 * k, 0.72 * k, 0.6 * k, 1.28 * k, 1.24 * k, 0.98 * k);
  }
  return shape(pos, col, pos.map(() => 1));
}

/** A flower: two leaves, a stem, five petals round a golden heart. Only the petals take the colour it is given. */
function flower(): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const own: number[] = [];
  const add = (p: readonly (readonly [number, number, number])[], k: readonly [number, number, number], mine: number): void => p.forEach((q) => (pos.push(...q), col.push(...k), own.push(mine)));
  const green = [0.13, 0.42, 0.13] as const;
  add([[-0.018, 0, 0], [0.018, 0, 0], [0, 0.95, 0]], green, 0);
  add([[0, 0.02, 0], [0.13, 0.34, 0.05], [0.05, 0.4, -0.02]], green, 0);
  add([[0, 0.02, 0], [-0.12, 0.28, -0.06], [-0.04, 0.36, 0.03]], green, 0);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const at = (r: number, t: number, y: number): [number, number, number] => [Math.cos(a + t) * r, y, Math.sin(a + t) * r];
    add([at(0.02, 0, 0.93), at(0.17, -0.45, 1.01), at(0.17, 0.45, 1.0)], i % 2 ? [1, 1, 1] : [0.86, 0.84, 0.88], 1);
  }
  for (let i = 0; i < 3; i++) {
    const [a, b] = [(i / 3) * Math.PI * 2, ((i + 1) / 3) * Math.PI * 2];
    add([[Math.cos(a) * 0.05, 0.98, Math.sin(a) * 0.05], [Math.cos(b) * 0.05, 0.98, Math.sin(b) * 0.05], [0, 1.05, 0]], [1, 0.62, 0.08], 0);
  }
  return shape(pos, col, own);
}

function shape(pos: number[], col: number[], own: number[]): BufferGeometry {
  const g = new BufferGeometry();
  const n = pos.length / 3;
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(pos.map((_, i) => (i % 3 === 1 ? 1 : 0))), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
  g.setAttribute('own', new BufferAttribute(new Float32Array(own.slice(0, n)), 1));
  return g;
}

/** Plants stand in the light of the lawn they grow on, run with the gusts, bow where the kid walks, and thin out with distance (`share`) without a pop. */
export function plantMaterial(time: { value: number }, low: boolean): Material {
  const m = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uKid: { value: focus }, uTime: time, uWind: WIND }, GROUND_UNIFORMS);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float own;\nattribute vec4 plant;\nattribute vec4 tint;\nuniform vec3 uKid;\nuniform float uTime;\n${GUST_GLSL}${SEASON_GLSL}`)
      .replace('#include <color_vertex>', `float hh = position.y;
float lie = uLie.x * openSky(vec3(plant.x, 0.0, plant.y));
float gust = gustAt(plant.xy);
vColor.xyz = color.xyz * mix(vec3(1.0), tint.rgb, own) * (1.0 + gust * hh * 0.5 * own);
if (vColor.g > vColor.r * 1.05 && vColor.g > vColor.b) vColor.xyz = mix(climateLawn(vColor.xyz), ${SNOW_RGB}, 0.85 * lie * hh);`)
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);')
      .replace('#include <begin_vertex>', `float part_ = clamp(1.0 - (distance(plant.xy, cameraPosition.xz) - ${THIN.from.toFixed(1)}) / ${THIN.over.toFixed(1)}, ${THIN.least}, 1.0);
float tall = plant.z * (1.0 - smoothstep(part_ - 0.12, part_, tint.w * ${low ? '1.82' : '1.0'}) * step(part_, 0.999));
tall *= 1.0 - 0.45 * lie * step(tint.r, tint.g) * step(tint.b, tint.g);
float wide = plant.w * (1.0 + 0.7 * (1.0 - part_)) * ${low ? '1.3' : '1.0'};
float turn = fract(plant.x * 7.31 + plant.y * 3.77) * 6.2832;
vec2 away = plant.xy - uKid.xz;
float bow = smoothstep(1.3, 0.3, length(away)) * hh;
vec3 transformed = vec3(mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xz * wide, hh * tall - 0.02).xzy;
transformed.xz += plant.xy + uWind.xy * (gust * 0.95 + 0.1 * uWind.z * sin(uTime * 3.0 + plant.x * 1.3 + plant.y)) * hh * hh * tall * 1.3 + normalize(away + 1e-3) * bow * 0.45;
transformed.y -= (gust * 0.42 + bow * 0.55) * hh * tall;`);
  };
  m.customProgramCacheKey = () => `mooblox-plants${low ? '-low' : ''}`;
  return m;
}
