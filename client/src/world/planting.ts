import { BufferAttribute, BufferGeometry, Color, DoubleSide, InstancedMesh, MeshLambertMaterial, Object3D, Sphere, Vector3 } from 'three';
import { focus } from '../player/attention';
import type { Dressing, Segment } from './dressing';
import { headland, landPlan, rowPoint, ROW_WALK, zoneFrame } from './land-plan';
import { lawnColour } from './lawn-colour';
import type { Zone } from './layout';
import { CAMPUS } from './look';
import { PurposeColor } from './palette';
import { seededRandom } from './random';
import type { WorldView } from '../boot/app';

/** One tuft of grass or one flower: where, how high, how wide, its colour. */
interface Plant {
  readonly x: number;
  readonly z: number;
  readonly h: number;
  readonly w: number;
  readonly colour: number;
}

/** Metres between two places a plant may stand. */
const CELL = 0.42;
const TIP = new Color(0xd3dd76);
/** Flowers that belong to no activity: daisies along the way in, flags by the water. */
const DAISY = 0xfff6e4;
const FLAG = 0x8f7be8;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function fromSegment(x: number, z: number, s: Segment): number {
  const [dx, dz] = [s.bx - s.ax, s.bz - s.az];
  const t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t);
}

/**
 * What grows on a section's island, each thing in its place: a border along the walks that shows the way and turns to an
 * activity's own colour beside it, tall grass and flags at the water, longer grass round trunks, the stone beast's foot and
 * the back rim. The rest is mown lawn.
 */
export function plantZone(z: Zone, d: Dressing, colourOf: (activityId: number) => number): { grass: Plant[]; flowers: Plant[] } {
  const f = zoneFrame(z);
  const plan = landPlan(z.plots.length, z.radius);
  const rand = seededRandom(Math.round(z.x * 31 + z.z * 17));
  const mine = (x: number, zz: number, more = 6): boolean => Math.hypot(x - z.x, zz - z.z) < z.radius + more;
  const walks = d.paths.filter((p) => mine(p.ax, p.az));
  const stream = (d.streams ?? []).find((s) => mine(s.bridge.ax, s.bridge.az, 0));
  const trees = (d.trees ?? []).filter((t) => mine(t.x, t.z));
  const stones = d.obstacles.filter((o) => mine(o.x, o.z, 12) && !trees.some((t) => Math.hypot(t.x - o.x, t.z - o.z) < 0.5));
  // The slab from the walk to each activity stays free, and the round ends of the walks.
  const doors: Segment[] = plan.spots.map(([u, v]) => {
    const [a, b] = [f.at(u, v), f.at(...rowPoint(plan, Math.hypot(plan.off - u, v), Math.atan2(v, plan.off - u), ROW_WALK))];
    return { ax: a.x, az: a.z, bx: b.x, bz: b.z };
  });
  const ends = plan.rows.flatMap((r) => [r.from, r.to].filter(Boolean).map((t) => f.at(...rowPoint(plan, r.r, t, ROW_WALK))));
  const drift = (x: number, zz: number, k: number): number => 0.5 + 0.27 * Math.sin(x * 0.83 * k + zz * 0.41 * k + 1) + 0.27 * Math.cos(zz * 0.77 * k - x * 0.52 * k);
  const grass: Plant[] = [];
  const flowers: Plant[] = [];
  const c = new Color();
  const reach = z.radius + 8;
  for (let gx = -reach; gx < reach; gx += CELL) for (let gz = -reach; gz < reach; gz += CELL) {
    const [x, zz] = [z.x + gx + rand() * CELL, z.z + gz + rand() * CELL];
    const [r1, r2, r3] = [rand(), rand(), rand()];
    const out = Math.hypot(x - z.x, zz - z.z);
    if (out > reach) continue;
    const du = (x - z.x) * f.ux + (zz - z.z) * f.uz;
    const dv = (x - z.x) * f.uz - (zz - z.z) * f.ux;
    const bearing = Math.atan2(dv, du);
    // Headlands rise past the round rim; only the flat lawn is planted.
    const rim = z.radius - 0.8 + Math.min(0, headland(bearing, z.radius)) - out;
    if (rim < 0) continue;
    const way = Math.min(...walks.map((s) => fromSegment(x, zz, s)));
    if (way < 1.56) continue;
    if (doors.some((s) => fromSegment(x, zz, s) < 1.5) || ends.some((e) => Math.hypot(e.x - x, e.z - zz) < 2.2)) continue;
    const plot = z.plots.reduce((a, p) => (Math.hypot(p.x - x, p.z - zz) < Math.hypot(a.x - x, a.z - zz) ? p : a), z.plots[0] ?? { x: 1e3, z: 1e3, activityId: 0 });
    const toPlot = Math.hypot(plot.x - x, plot.z - zz);
    if (toPlot < 2.75) continue;
    if (stream && fromSegment(x, zz, stream.bridge) < 2.15) continue;
    const water = stream ? Math.min(...stream.water.map((w) => Math.hypot(w.x - x, w.z - zz) - w.r)) : 99;
    if (water < 0.42) continue;
    if (stones.some((o) => Math.hypot(o.x - x, o.z - zz) < o.r + 0.05)) continue;
    const trunk = trees.length ? Math.min(...trees.map((t) => Math.hypot(t.x - x, t.z - zz))) : 99;
    if (trunk < 0.45) continue;
    const foot = Math.min(99, ...stones.filter((o) => o.r > 0.5).map((o) => Math.hypot(o.x - x, o.z - zz) - o.r));
    const n = drift(x, zz, 1);

    const border = 1 - smooth(1.8, 2.4 + 1.9 * n, way);
    const bed = (1 - smooth(3.3, 3.9 + 0.7 * n, toPlot)) * 0.9;
    const bank = (1 - smooth(0.7, 1.1 + 1.7 * n, water)) * smooth(0.14, 0.38, n);
    const shade = (1 - smooth(0.8, 2.3, trunk)) * 0.75;
    const base = (1 - smooth(0.1, 0.9, foot)) * 0.9;
    const edge = (1 - smooth(0.2, 2.2, rim)) * smooth(0.4, 0.6, drift(x, zz, 0.45)) * 0.4;
    const most = Math.max(border, bed, bank, shade, base, edge);
    if (r1 > most) continue;
    const tall = most === bank ? 0.52 + 0.42 * n : most === shade || most === edge ? 0.4 : most === base ? 0.46 : most === bed ? 0.27 : 0.24 + 0.24 * smooth(1.6, 2.6, way);
    lawnColour(CAMPUS.palette, x, zz, c).lerp(TIP, 0.16 + 0.34 * n + 0.1 * r2);
    grass.push({ x, z: zz, h: tall * (0.75 + 0.5 * r2), w: 1.15 + tall * 0.4, colour: c.getHex() });

    // Round an activity stands a bed in its own colour, and the walk's border takes that colour on the way there.
    const near = toPlot < 4.7;
    const clump = drift(x + 40, zz, 1.7);
    if ((most === border || most === bed) && clump > 0.42 && r3 < (near ? 0.45 : 0.3)) flowers.push({ x: x + 0.1, z: zz + 0.1, h: tall + 0.16 + r2 * 0.14, w: near ? 1.05 + r2 * 0.3 : 0.75 + r2 * 0.25, colour: near ? colourOf(plot.activityId) : DAISY });
    else if (most === bank && clump > 0.5 && r3 < 0.2) flowers.push({ x, z: zz, h: tall + 0.24 + r2 * 0.2, w: 1.05, colour: FLAG });
    else if (most === shade && clump > 0.55 && r3 < 0.18) flowers.push({ x, z: zz, h: 0.34, w: 0.7, colour: DAISY });
  }
  return { grass, flowers };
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

const KID = { value: new Vector3() };
const TIME = { value: 0 };

/** Plants stand in the light of the lawn they grow on, move in the wind, and bow where a child walks. */
function plantMaterial(): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uKid: KID, uTime: TIME });
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;');
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float own;\nuniform vec3 uKid;\nuniform float uTime;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.xyz = mix(color.xyz, vColor.xyz, own);')
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);')
      .replace('#include <project_vertex>', `vec4 wpos = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
vec2 root = instanceMatrix[3].xz;
vec2 away = root - uKid.xz;
float hh = position.y;
float part = smoothstep(1.2, 0.3, length(away)) * hh;
float tall = wpos.y;
wpos.xz += vec2(0.8, 0.6) * sin(uTime * 1.7 + root.x * 0.35 + root.y * 0.27) * hh * hh * tall * 0.16 + normalize(away + 1e-3) * part * 0.45;
wpos.y -= part * 0.55 * tall;
vec4 mvPosition = viewMatrix * wpos;
gl_Position = projectionMatrix * mvPosition;`);
  };
  m.customProgramCacheKey = () => 'mooblox-plants';
  return m;
}

/** The planting of the islands near the camera: two draws an island, built when it first comes near (low: half the plants). */
export function planting(view: WorldView, teardown: (() => void)[]): (t: number, dt: number) => void {
  const low = view.quality.tier === 'low';
  const [blade, bloom, material] = [tuft(), flower(), plantMaterial()];
  const purposes = new Map(view.world.sections.flatMap((s) => s.activities).map((a) => [a.id, a.purpose]));
  const colourOf = (id: number): number => PurposeColor[purposes.get(id) ?? 'other'] ?? DAISY;
  const made = new Map<Zone, InstancedMesh[]>();
  const [o, c] = [new Object3D(), new Color()];
  const lay = (g: BufferGeometry, list: readonly Plant[], z: Zone, thick: number): InstancedMesh => {
    const mesh = new InstancedMesh(g, material, list.length);
    list.forEach((p, i) => {
      o.position.set(p.x, -0.02, p.z);
      o.rotation.y = i * 2.4;
      o.scale.set(p.w * thick, p.h, p.w * thick);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, c.set(p.colour));
    });
    mesh.boundingSphere = new Sphere(new Vector3(z.x, 0, z.z), z.radius + 2);
    mesh.receiveShadow = true;
    mesh.name = 'planting';
    view.stage.add(mesh);
    return mesh;
  };
  teardown.push(() => {
    for (const m of [...made.values()].flat()) m.removeFromParent(), m.dispose();
    for (const x of [blade, bloom, material]) x.dispose();
  });
  const eye = view.stage.camera.position;
  return (t) => {
    KID.value.set(focus.x, 0, focus.z);
    TIME.value = t;
    for (const z of view.layout.zones) {
      const far = Math.hypot(eye.x - z.x, eye.z - z.z) - z.radius;
      const own = made.get(z);
      if (own) for (const m of own) m.visible = far < 30;
      else if (far < 24) {
        const { grass, flowers } = plantZone(z, view.dressing, colourOf);
        made.set(z, [lay(blade, low ? grass.filter((_, i) => i % 2 === 0) : grass, z, low ? 1.35 : 1), lay(bloom, low ? flowers.filter((_, i) => i % 2 === 0) : flowers, z, low ? 1.25 : 1)]);
        return;
      }
    }
  };
}
