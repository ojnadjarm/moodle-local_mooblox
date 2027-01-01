import { BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshLambertMaterial, PlaneGeometry, ShaderMaterial, Vector3, type Material } from 'three';
import { paint, prism } from '../../world/landmarks/shapes';
import { block, join, limb, skin } from '../../world/loft';
import { withNight } from '../../world/night';
import { stone } from '../../world/props/craft';
import { star } from '../../world/props/prop-shapes';
import { seededRandom } from '../../world/random';
import { SKY_GLSL } from '../../world/sky';
import { TIDE } from '../../world/tide-level';
import { bedAt, ROAD } from './tide-plan';

const [BRASS, BRASS_LO, BRASS_HI, GREEN, KELP, KELP_HI] = [0xd9a441, 0xa8762a, 0xf2cf74, 0x4f9f8f, 0x4d7f3f, 0x6b9a4a] as const;
const CUT = [0xa79db4, 0x8e86a3, 0xb9aebf] as const;
/** How high the middle of the machine's rings stands over the bed, and how tall it all is (m). */
const HEART = 7.9;
export const MACHINE_TALL = 16.5;
/** The bed's height `d` metres out along the road. */
export const roadAt = (d: number): number => bedAt(0, 0, d);

/** The bed's sand: in its hollows the sea left pools, which hold the sky; where the water has just been it is dark. */
export function sand(): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms['uTide'] = TIDE.uTide;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float pools;\nvarying float vPools;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPools = pools;');
    s.fragmentShader = s.fragmentShader.replace('void main() {', `${SKY_GLSL}\nuniform vec4 uTide;\nvarying float vPools;\nvoid main() {\nfloat pool = 0.0;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 p = vHazeWorld.xz;
        float away = length(vHazeWorld - cameraPosition);
        float n = sin(p.x * 0.23 + 1.7 * sin(p.y * 0.11)) * sin(p.y * 0.19 + 1.3 * sin(p.x * 0.14)) + 0.28 * sin(p.x * 0.71 + p.y * 0.53);
        n -= 1.2 * (1.0 - vPools);
        pool = smoothstep(0.50, 0.53, n);
        float edge = smoothstep(0.34, 0.50, n) * (1.0 - pool);
        float rib = smoothstep(0.55, 0.8, sin(dot(p, vec2(2.1, 1.3)) + 1.6 * sin(p.x * 0.37) + sin(p.y * 0.45)));
        float wet = 1.0 - smoothstep(0.15, 0.5, vHazeWorld.y + 3.0 + uTide.w);
        diffuseColor.rgb *= (1.0 - 0.14 * rib * (1.0 - pool) * (1.0 - smoothstep(18.0, 45.0, away))) * (1.0 - 0.28 * max(edge, wet));`)
      .replace('#include <opaque_fragment>', `
        if (pool > 0.0) {
          vec3 eye = (vHazeWorld - cameraPosition) / away;
          vec3 held = pow(skyColour(normalize(vec3(eye.x, abs(eye.y) + 0.02, eye.z))), vec3(2.2));
          outgoingLight = mix(outgoingLight, mix(vec3(0.10, 0.36, 0.42), held, 0.62 + 0.38 * pow(max(0.0, 1.0 - abs(eye.y)), 3.0)), pool * 0.92);
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'mooblox-tide-sand';
  return m;
}

const weed = (x: number, y: number, z: number, l: number, hex: number, out = 0.1): BufferGeometry => limb([[x, y, z, 0.11, 0.35], [x + out, y - l * 0.5, z + out, 0.15, 0.3], [x - out * 0.4, y - l, z + out * 0.5, 0.04, 0.3]], hex, 3);

/** The old road out from the steps' foot: broken slabs between stone posts, with what the sea has left on it; and the part of it that stands in the way. */
export function road(low: boolean): { all: BufferGeometry; solid: BufferGeometry } {
  const rand = seededRandom(12);
  const [all, solid]: [BufferGeometry[], BufferGeometry[]] = [[], []];
  const lay = (g: BufferGeometry, d: number, x: number, up: number, turn = 0): BufferGeometry => g.rotateY(turn).translate(x, roadAt(d) + up, d);
  const end = ROAD.machine - 7.4;
  for (let d = ROAD.steps + 0.9, i = 0; d < end; d += 1.55, i++) for (const x of i % 2 ? [-0.95, 0.95] : [-1.5, 0, 1.5]) {
    if (rand() < 0.07) continue;
    all.push(lay(stone((i % 2 ? 1.82 : 1.42) * (0.94 + rand() * 0.06), 0.34, 1.44, Math.floor(rand() * 3)), d, x, -0.09 + rand() * 0.06, (rand() - 0.5) * 0.07));
  }
  [10, 16, 22].forEach((d, i) => [-1, 1].forEach((s) => {
    const h = [2.3, 1.2, 2.9, 2.6, 1.9, 3.2][i * 2 + (s > 0 ? 1 : 0)]!;
    const post = lay(join([stone(0.95, 0.5, 0.95, 1).translate(0, 0.2, 0), stone(0.68, h, 0.68, 0).translate(0, h / 2 + 0.4, 0), stone(0.8, 0.22, 0.8, 2).translate(0, h * 0.42, 0)]), d, s * 3, 0, rand() * 0.3);
    solid.push(post);
    all.push(post, lay(weed(0.36, h * 0.9, 0.1, h * 0.8, KELP), d, s * 3, 0), lay(weed(-0.1, h * 0.7, 0.36, h * 0.6, KELP_HI), d, s * 3, 0));
  }));
  for (const [d, x, c] of [[8.6, -4.4, 0xf07a5f], [12.4, 4.6, 0xff9a3c], [18.5, -5, 0xf07a5f], [20.2, 1.2, 0xff9a3c]] as const) all.push(lay(paint(star(0.5, 0.2).rotateX(-Math.PI / 2).toNonIndexed(), c), d, x, 0.16, rand() * 3));
  for (const [d, x, k] of [[13, -7.5, 1.4], [14.4, -9, 0.9], [19, 8.5, 1.7], [20.6, 10.4, 1], [26, -12, 2], [10.5, 8.8, 1]] as const) {
    const rock = lay(paint(new IcosahedronGeometry(k, 0).toNonIndexed().scale(1, 0.62, 1), CUT[1]), d, x, 0, k);
    rock.computeVertexNormals();
    solid.push(rock);
    all.push(rock);
    for (let i = 0; i < (low ? 1 : 3); i++) all.push(lay(limb([[0, 0, 0, 0.16, 0.4], [0.2, 0.5, 0.1, 0.22, 0.35], [0.7, 0.5, 0.3, 0.12, 0.35], [1, 0.1, 0.4, 0.03]], i % 2 ? KELP : KELP_HI, 4), d, x + k * 0.2, k * 0.35, i * 2.1));
  }
  return { all: join(all), solid: join(solid.map((g) => g.clone())) };
}

/** The steps from the grass down to the bed, their top at 0, and the slope a child walks on them. */
export function steps(): { all: BufferGeometry; slope: BufferGeometry } {
  const [z0, z1, y1] = [ROAD.first, ROAD.steps, roadAt(ROAD.steps)];
  const n = 10;
  const rand = seededRandom(4);
  const all: BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const [y, z] = [(y1 * i) / n, z0 + ((z1 - z0) * (i + 0.5)) / n];
    all.push(stone(3.1 + (rand() - 0.5) * 0.16, 1.1, (z1 - z0) / n + 0.16, i % 2 ? 0 : 2, 1).translate((rand() - 0.5) * 0.1, y - 0.55, z));
  }
  for (const s of [-1, 1]) all.push(weed(s * 1.5, y1 * 0.72 + 0.1, z0 + (z1 - z0) * 0.78, 0.7, KELP, 0.12 * s));
  const slope = skin([-1.55, 1.55].map((x) => [new Vector3(x, 0, z0 - 0.3), new Vector3(x, 0, z0), new Vector3(x, y1, z1), new Vector3(x, y1 - 1.4, z1), new Vector3(x, y1 - 1.4, z0 - 0.3)]), 0);
  return { all: join(all), slope };
}

/** A flat hoop of brass, `r` m, its inner side darker, green where the sea has sat on it. */
function hoop(r: number, w: number, d: number, n: number): BufferGeometry {
  const at = (i: number, k: number, y: number): Vector3 => new Vector3(Math.cos((i / n) * Math.PI * 2) * (r + k), y, Math.sin((i / n) * Math.PI * 2) * (r + k));
  const out: BufferGeometry[] = [];
  const quad = (a: Vector3, b: Vector3, c: Vector3, e: Vector3, hex: number): void => void out.push(paint(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array([a, b, c, a, c, e].flatMap((v) => v.toArray())), 3)), hex));
  for (let i = 0; i < n; i++) {
    const old = Math.sin(i * 1.7) + Math.sin(i * 0.6 + r) > 0.9;
    quad(at(i, d, -w), at(i, d, w), at(i + 1, d, w), at(i + 1, d, -w), old ? GREEN : i % 2 ? BRASS : BRASS_HI);
    quad(at(i, -d, -w), at(i + 1, -d, -w), at(i + 1, -d, w), at(i, -d, w), BRASS_LO);
    quad(at(i, -d, w), at(i + 1, -d, w), at(i + 1, d, w), at(i, d, w), old ? GREEN : BRASS_HI);
    quad(at(i, -d, -w), at(i, d, -w), at(i + 1, d, -w), at(i + 1, -d, -w), BRASS_LO);
  }
  for (const g of out) g.computeVertexNormals();
  for (let i = 0; i < 12; i++) out.push(block(0.16, w * 1.3, 0.16, BRASS_LO, r + d, 0, 0).rotateY((i / 12) * Math.PI * 2));
  return join(out);
}

/** How the rings stand: folded in one plane under the sea, open as it left them, and in line with the moon (rad round x and z). */
const RINGS = [
  { r: 6, w: 0.34, d: 0.2, fold: [Math.PI / 2, 0], open: [0, 0], line: [0.55, 0] },
  { r: 5.4, w: 0.34, d: 0.2, fold: [Math.PI / 2, 0], open: [0.5, 0.95], line: [0.55, Math.PI / 2] },
  { r: 3.2, w: 0.2, d: 0.14, fold: [Math.PI / 2, 0], open: [1.1, 0.6], line: [-1.02, 0] },
] as const;

/** The great star machine on its claw of stone: its rings open and turn, its heart lights. Its foot lies at 0, +z away from the island. */
export class StarMachine {
  readonly group = new Group();
  /** What a child cannot walk through. */
  readonly solid: BufferGeometry;
  readonly heart = new Vector3(0, HEART, 0);
  private readonly rings: Mesh[];
  private readonly glow: MeshLambertMaterial;
  private readonly core: Mesh;
  /** The middle of it all leans as the sea left it, and stands up straight when its rings are in line. */
  private readonly lean = new Group();

  constructor(low: boolean, material: Material) {
    const n = low ? 22 : 36;
    const rand = seededRandom(5);
    const claws = [0, 1, 2].map((i) => limb([[0, 0.8, 3.2, 1], [0, 2.1, 3.6, 0.85], [0, 3.6, 5, 0.6], [0, 5.5, 6.6, 0.28]], (_, f) => (f.y > 0.4 ? CUT[2] : CUT[i]!), 5).rotateY((i * Math.PI * 2) / 3 + Math.PI / 3));
    const dais = [prism(7.2, 7.5, 0.55, 12, CUT[1], 0, -0.2, 0), prism(5.9, 6.2, 0.35, 12, CUT[0], 0, 0.35, 0), prism(4.6, 4.9, 0.35, 12, CUT[2], 0, 0.7, 0)];
    this.solid = join([...dais, ...claws].map((g) => g.clone()));
    const shells = Array.from({ length: low ? 12 : 26 }, (_, i) => paint(new ConeGeometry(0.16 + rand() * 0.14, 0.24, 5).toNonIndexed(), 0xf4ead8).translate(Math.cos(i * 2.4) * (6.4 + rand() * 0.6), 0.42, Math.sin(i * 2.4) * (6.4 + rand() * 0.6)));
    const mesh = (parts: BufferGeometry[]): Mesh => {
      const m = new Mesh(join(parts), material);
      m.castShadow = m.receiveShadow = true;
      m.raycast = () => undefined;
      return m;
    };
    this.lean.position.copy(this.heart);
    const fixed = mesh([
      hoop(6.6, 0.42, 0.24, n).rotateX(Math.PI / 2),
      paint(new CylinderGeometry(0.16, 0.16, 15.2, 6).toNonIndexed(), BRASS_LO),
      paint(new ConeGeometry(0.5, 1.3, 6).toNonIndexed(), BRASS_HI).translate(0, 8, 0),
      ...Array.from({ length: low ? 7 : 12 }, (_, i) => {
        const a = (i / (low ? 7 : 12)) * Math.PI * 2 + rand() * 0.3;
        return weed(Math.cos(a) * 6.5, Math.sin(a) * 6.5, 0.42, 1.2 + rand() * 1.9, i % 2 ? KELP : KELP_HI);
      }),
    ]);
    this.rings = RINGS.map(({ r, w, d }) => mesh([hoop(r, w, d, n)]));
    this.glow = new MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: 0x39c9dd });
    withNight(this.glow);
    this.core = new Mesh(paint(new IcosahedronGeometry(1.25, 0), 0xaef6ff).scale(1, 1.35, 1), this.glow);
    this.core.raycast = () => undefined;
    this.lean.add(fixed, ...this.rings, this.core);
    this.group.add(mesh([...dais, ...claws, ...shells]), this.lean);
  }

  /** `open` 0-1 from folded to how the sea left it, `line` 0-1 on to in line with the moon, `lit` its heart, `turned` seconds it has run. */
  pose(open: number, line: number, lit: number, turned: number): void {
    this.lean.rotation.set(0.12 * (1 - line), 0, -0.3 * open * (1 - line));
    RINGS.forEach((q, i) => {
      const at = (k: 0 | 1): number => q.fold[k] + (q.open[k] - q.fold[k]) * open + (q.line[k] - q.open[k]) * line;
      this.rings[i]!.rotation.set(at(0), turned * [0.5, -0.35, 0.9][i]!, at(1));
    });
    this.core.rotation.y = turned * 0.6;
    this.core.scale.set(1, 1.35, 1).multiplyScalar(1 + 0.12 * lit);
    this.glow.emissiveIntensity = 0.35 + 1.1 * lit;
  }
}

/** The find: a pearl as pale as the day's moon. */
export function pearl(): Mesh<BufferGeometry, MeshLambertMaterial> {
  const m = new Mesh(paint(new IcosahedronGeometry(0.3, 2), 0xf4f1ff), new MeshLambertMaterial({ vertexColors: true, emissive: 0x8fb4d8, emissiveIntensity: 0.55 }));
  m.raycast = () => undefined;
  return m;
}

/** A day moon, large and low: it is what pulls the sea away. `uShow` 0-1. */
export function dayMoon(): Mesh<PlaneGeometry, ShaderMaterial> {
  const mesh = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, toneMapped: false, uniforms: { uShow: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `uniform float uShow; varying vec2 vP;
      float sea(vec2 c, float r) { return smoothstep(r, r - 0.09, length(vP - c)); }
      void main() {
        float d = length(vP);
        float s = min(1.0, sea(vec2(-0.25, 0.28), 0.40) + sea(vec2(0.24, 0.05), 0.33) + sea(vec2(-0.18, -0.40), 0.24) + sea(vec2(0.42, -0.42), 0.15));
        float lit = smoothstep(-0.9, 0.55, dot(vP, vec2(-0.55, 0.6)) + 0.35);
        gl_FragColor = vec4(mix(vec3(1.0, 0.98, 0.93), vec3(0.70, 0.79, 0.90), s * 0.55), smoothstep(1.0, 0.975, d) * mix(0.35, 0.92, lit) * uShow);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.raycast = () => undefined;
  return mesh;
}
