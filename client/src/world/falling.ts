import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, Points, ShaderMaterial, Vector3, type PerspectiveCamera } from 'three';
import type { Climate } from './climate';
import { DAYLIGHT, GROUND_UNIFORMS } from './climate-look';
import { WAKE, WAKE_FROM, WAKE_SLOTS } from './island-wake';
import { seededRandom } from './random';
import { WIND } from './wind';

/** A tree that lets its leaves go: its foot and height (m). */
export interface LeafTree {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly h: number;
}

/** How many of each there are at the most, on a phone and on a computer; leaves are for each tree, in the air and lying under it. */
const MOST = { flakes: [1000, 2200], drops: [420, 1000], rings: [22, 44], leaves: [9, 20], litter: [14, 32] } as const;
/** The box (m) of weather that goes with the camera. */
const SNOW_BOX = new Vector3(34, 16, 34);
const RAIN_BOX = new Vector3(30, 14, 30);
/** Metres a second: a flake and a drop fall, and a full wind carries them along. */
const SNOW = { fall: 1.05, blown: 2.6 } as const;
const RAIN = { fall: 12, blown: 4.2 } as const;
/** Seconds a ring of a drop shows on the ground, and how far round the player they show (m). */
const RING_S = 0.45;
const RING_R = 9;
/** Farther from the eye than this (m) no leaf of a tree is drawn. */
const LEAF_DRAW = 55;

/** `seen(at)`: 0 under the one roof, and the share of a thing of this rank that shows at `uMany`. */
const PARS = /* glsl */ `
uniform float uMany, uPx;
uniform vec4 uDry;
varying float vShow;
float seen(vec3 at, float rank) {
  float roof = uDry.z > 0.0 && at.y < uDry.w && distance(at.xz, uDry.xy) < uDry.z ? 0.0 : 1.0;
  return roof * clamp((uMany - rank) * 12.0, 0.0, 1.0);
}`;
const OUT = '#include <colorspace_fragment>';

/** What falls out of the sky and off the trees: snow, rain with its rings on the ground, leaves. Each is one draw of points with no triangles, moved by the GPU, and is not drawn while there is none. */
export class Falling {
  readonly group = new Group();
  private readonly snow: Points<BufferGeometry, ShaderMaterial>;
  private readonly rain: Points<BufferGeometry, ShaderMaterial>;
  private readonly rings: Points<BufferGeometry, ShaderMaterial>;
  private readonly leaves: Points<BufferGeometry, ShaderMaterial>;
  private readonly ring: BufferAttribute;
  private readonly right = new Vector3();
  private next = 0;
  private owed = 0;

  constructor(
    private readonly low: boolean,
    /** The ground under (x, z), or the sea. */
    private readonly ground: (x: number, z: number) => number,
  ) {
    const k = low ? 0 : 1;
    this.snow = cloud(MOST.flakes[k], 23, { uDrift: { value: new Vector3() }, uT: { value: 0 } }, /* glsl */ `
      uniform vec3 uDrift;
      uniform float uT;
      void main() {
        vec3 box = ${vec(SNOW_BOX)}, q = position * box;
        q.y -= uDrift.y * (1.0 + position.x * 0.8);
        q.xz += uDrift.xz * (0.8 + 0.4 * position.z) + vec2(sin(uT * 0.8 + position.z * 40.0), cos(uT * 0.7 + position.x * 40.0)) * 0.5;
        vec3 at = cameraPosition + mod(q - cameraPosition, box) - box * 0.5;
        vec4 mv = viewMatrix * vec4(at, 1.0);
        vShow = seen(at, rank) * smoothstep(1.2, 3.5, -mv.z) * (1.0 - smoothstep(13.0, 17.0, length(at.xz - cameraPosition.xz)));
        gl_PointSize = vShow > 0.0 ? clamp(uPx * (0.06 + 0.06 * position.y) / -mv.z, 1.6, 26.0) : 0.0;
        gl_Position = projectionMatrix * mv;
      }`, /* glsl */ `
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vec3(0.94, 0.96, 1.0) * uDay, vShow * 0.9 * smoothstep(1.0, 0.45, d));
        ${OUT}
      }`);
    this.rain = cloud(MOST.drops[k], 41, { uDrift: { value: new Vector3() }, uSlant: { value: 0 } }, /* glsl */ `
      uniform vec3 uDrift;
      varying float vThin;
      void main() {
        vec3 box = ${vec(RAIN_BOX)}, q = position * box;
        q.y -= uDrift.y * (1.0 + position.x * 0.25);
        q.xz += uDrift.xz;
        vec3 at = cameraPosition + mod(q - cameraPosition, box) - box * 0.5;
        vec4 mv = viewMatrix * vec4(at, 1.0);
        vShow = seen(at, rank) * smoothstep(1.5, 4.0, -mv.z) * (1.0 - smoothstep(11.0, 15.0, length(at.xz - cameraPosition.xz)));
        gl_PointSize = vShow > 0.0 ? clamp(uPx * 0.62 / -mv.z, 6.0, 120.0) : 0.0;
        vThin = max(0.014, 0.75 / max(gl_PointSize, 1.0));
        gl_Position = projectionMatrix * mv;
      }`, /* glsl */ `
      uniform float uSlant;
      varying float vThin;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float a = smoothstep(vThin * 2.0, vThin * 0.5, abs(p.x + p.y * uSlant)) * smoothstep(0.5, 0.1, abs(p.y));
        if (a < 0.02) discard;
        gl_FragColor = vec4(vec3(0.74, 0.84, 0.95) * uDay, a * vShow * 0.42);
        ${OUT}
      }`);
    this.rings = cloud(MOST.rings[k], 5, {}, /* glsl */ `
      attribute float age;
      varying float vAge;
      varying float vFlat;
      void main() {
        vec4 mv = viewMatrix * vec4(position, 1.0);
        mv.xyz *= 1.0 - min(0.5, 0.4 / -mv.z); // before the ground its lower half would sink in
        vAge = age;
        vFlat = max(0.25, abs(normalize(cameraPosition - position).y));
        vShow = seen(position, 0.0) * (1.0 - age);
        gl_PointSize = age < 1.0 && vShow > 0.0 ? uPx * 0.5 / -mv.z : 0.0;
        gl_Position = projectionMatrix * mv;
      }`, /* glsl */ `
      varying float vAge;
      varying float vFlat;
      void main() {
        vec2 p = (gl_PointCoord - 0.5) * 2.0;
        float d = length(vec2(p.x, p.y / vFlat)), r = 0.2 + 0.7 * vAge;
        float a = smoothstep(0.16, 0.05, abs(d - r));
        if (a < 0.02) discard;
        gl_FragColor = vec4(vec3(0.86, 0.93, 1.0) * uDay, a * vShow * 0.55);
        ${OUT}
      }`);
    this.ring = new BufferAttribute(new Float32Array(MOST.rings[k]).fill(1), 1).setUsage(DynamicDrawUsage);
    this.rings.geometry.setAttribute('age', this.ring);
    (this.rings.geometry.getAttribute('position') as BufferAttribute).setUsage(DynamicDrawUsage);
    const { uLeafA, uLeafB, uSeason, uLie } = GROUND_UNIFORMS;
    this.leaves = cloud(0, 67, { uLeafA, uLeafB, uSeason, uLie, uWake: WAKE, uWakeFrom: WAKE_FROM, uWind: WIND, uT: { value: 0 } }, /* glsl */ `
      attribute vec4 tree;
      uniform vec3 uWind;
      uniform vec2 uSeason, uLie;
      uniform float uT;
      uniform vec4 uWake[${WAKE_SLOTS}];
      uniform vec2 uWakeFrom[${WAKE_SLOTS}];
      varying vec3 vLook;
      varying float vPick;
      varying float vFlat;
      varying float vGrey;
      float dice(float n) { return fract(sin(n * 12.9898 + position.x * 78.233 + position.z * 37.719) * 43758.5453); }
      void main() {
        // From the crown down to the ground, over and over, each time from another twig.
        float fall = 0.55 + 0.35 * position.y, high = tree.w * 0.72 - 0.25;
        float turn = uT * fall / high + position.x * 7.0, n = floor(turn), t = fract(turn) * high / fall;
        float a = dice(n) * 6.2832, out_ = tree.w * 0.36 * sqrt(dice(n + 0.5));
        vec3 at = tree.xyz + vec3(cos(a) * out_, high + 0.25 - fall * t, sin(a) * out_);
        float slip = t * (1.7 + position.z) + position.x * 6.2832;
        at.xz += uWind.xy * uWind.z * t * (1.1 + 1.5 * uWind.z) + vec2(sin(slip), cos(slip * 0.8)) * 0.45;
        at.y += 0.14 * cos(slip * 2.0);
        vec4 mv = viewMatrix * vec4(at, 1.0);
        vShow = seen(at, rank) * smoothstep(0.0, 0.5, t) * smoothstep(0.02, 0.3, at.y - tree.y);
        if (distance(tree.xz, cameraPosition.xz) > ${LEAF_DRAW.toFixed(1)} || -mv.z < 0.5) vShow = 0.0;
        // Which way its tip points, and how edge-on it is as it tumbles.
        float spin = slip * 0.9 + position.y * 6.2832;
        vLook = vec3(cos(spin), sin(spin), 0.25 + 0.75 * abs(cos(slip * 1.3)));
        vFlat = 1.0;
        vPick = dice(n + 0.25);
        // What came down lies under the crown, more of it downwind, until snow covers it.
        if (rank >= 1.0) {
          float far = tree.w * 0.5 * sqrt(position.z);
          at = tree.xyz + vec3(cos(position.x * 6.2832) * far, 0.06, sin(position.x * 6.2832) * far) + vec3(uWind.x, 0.0, uWind.y) * tree.w * 0.16;
          mv = viewMatrix * vec4(at, 1.0);
          mv.xyz *= 1.0 - min(0.5, 0.3 / -mv.z);
          vShow = distance(at.xz, cameraPosition.xz) < ${LEAF_DRAW.toFixed(1)} ? clamp((uSeason.x * (1.0 - uLie.x) - (rank - 1.0) * 0.8) * 8.0, 0.0, 1.0) : 0.0;
          vLook = vec3(cos(position.y * 6.2832), sin(position.y * 6.2832), 1.0);
          vFlat = max(0.3, normalize(cameraPosition - at).y);
          vPick = position.z;
        }
        // As grey as its island while that sleeps.
        vGrey = 0.0;
        for (int i = 0; i < ${WAKE_SLOTS}; i++) if (distance(at.xz, uWake[i].xy) < uWake[i].z) vGrey = 0.9 * smoothstep(uWake[i].w - 2.5, uWake[i].w + 2.5, distance(at.xz, uWakeFrom[i]));
        gl_PointSize = vShow > 0.0 ? clamp(uPx * (0.3 + 0.1 * position.y) / -mv.z, 2.0, 60.0) : 0.0;
        gl_Position = projectionMatrix * mv;
      }`, /* glsl */ `
      uniform vec3 uLeafA, uLeafB;
      varying vec3 vLook;
      varying float vPick;
      varying float vFlat;
      varying float vGrey;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        p.y /= vFlat;
        p = vec2(p.x * vLook.x + p.y * vLook.y, (p.y * vLook.x - p.x * vLook.y) / vLook.z);
        // Two halves that meet at the rib, pointed at both ends.
        float side = 0.3 * (1.0 - 4.0 * p.x * p.x) * (1.0 - 0.5 * p.x);
        if (vShow < 0.02 || abs(p.y) > side) discard;
        vec3 c = mix(uLeafA, uLeafB, smoothstep(0.25, 0.75, vPick)) * (0.85 + 0.3 * fract(vPick * 7.0));
        c = mix(c, vec3(dot(c, vec3(0.299, 0.587, 0.114)) * 0.8 + 0.06), vGrey);
        gl_FragColor = vec4(c * (p.y > 0.0 ? 1.12 : 0.82) * uDay, vShow);
        ${OUT}
      }`);
    this.group.add(this.snow, this.rain, this.rings, this.leaves);
    for (const p of this.parts) p.visible = false;
  }

  /** The trees whose leaves come down. */
  grow(trees: readonly LeafTree[]): void {
    const k = this.low ? 0 : 1;
    const [air, per] = [MOST.leaves[k], MOST.leaves[k] + MOST.litter[k]];
    const old = this.leaves.geometry;
    const g = (this.leaves.geometry = seeds(trees.length * per, 67));
    g.setAttribute('tree', new BufferAttribute(new Float32Array(trees.flatMap((t) => Array.from({ length: per }, () => [t.x, t.y, t.z, t.h]).flat())), 4));
    // Each tree has leaves of every rank, so that all of them shed when few do; from 1 on those that lie.
    g.setAttribute('rank', new BufferAttribute(new Float32Array(trees.length * per).map((_, i) => (i % per < air ? ((i % per) + ((i * 0.618) % 1)) / air : 1 + ((i % per) - air) / (per - air))), 1));
    old.dispose();
  }

  /** `loose`: how many leaves come down (0..1); `px`: the canvas's height in pixels; `near`: the player. */
  update(c: Climate, loose: number, camera: PerspectiveCamera, px: number, near: { readonly x: number; readonly z: number }, dt: number): void {
    const scale = (px / 2) * camera.projectionMatrix.elements[5]!;
    const { snow, rain } = c.seen;
    const { x: wx, y: wz, z: wind } = WIND.value;
    const show = (p: Points<BufferGeometry, ShaderMaterial>, many: number): boolean => {
      p.visible = many > 0.005;
      const u = p.material.uniforms;
      u['uMany']!.value = Math.min(1.09, many * 1.09);
      u['uPx']!.value = scale;
      return p.visible;
    };
    const drift = (p: Points<BufferGeometry, ShaderMaterial>, { fall, blown }: { fall: number; blown: number }): void => {
      const d = p.material.uniforms['uDrift']!.value as Vector3;
      d.set(d.x + wx * wind * blown * dt, d.y + fall * dt, d.z + wz * wind * blown * dt);
    };
    if (show(this.snow, snow)) {
      drift(this.snow, SNOW);
      this.snow.material.uniforms['uT']!.value += dt;
    }
    if (show(this.rain, rain)) {
      drift(this.rain, RAIN);
      this.right.setFromMatrixColumn(camera.matrixWorld, 0);
      this.rain.material.uniforms['uSlant']!.value = ((this.right.x * wx + this.right.z * wz) * wind * RAIN.blown) / RAIN.fall;
    }
    const lie = GROUND_UNIFORMS.uSeason.value.x * (1 - GROUND_UNIFORMS.uLie.value.x);
    show(this.leaves, loose);
    this.leaves.visible = this.leaves.geometry.getAttribute('position').count > 0 && Math.max(loose, lie) > 0.005;
    if (loose > 0) this.leaves.material.uniforms['uT']!.value += dt;
    this.drip(rain, near, dt);
    show(this.rings, rain);
  }

  /** Rings where drops land round the player, a few looked up each frame. */
  private drip(rain: number, near: { readonly x: number; readonly z: number }, dt: number): void {
    if (rain <= 0) return;
    const at = this.rings.geometry.getAttribute('position') as BufferAttribute;
    const n = at.count;
    for (let i = 0; i < n; i++) this.ring.setX(i, Math.min(1, this.ring.getX(i) + dt / RING_S));
    this.owed = Math.min(3, this.owed + (rain * n * dt) / RING_S);
    for (; this.owed >= 1; this.owed--) {
      const [a, d] = [Math.random() * Math.PI * 2, Math.sqrt(Math.random()) * RING_R];
      const [x, z] = [near.x + Math.cos(a) * d, near.z + Math.sin(a) * d];
      at.setXYZ(this.next, x, this.ground(x, z) + 0.03, z);
      this.ring.setX(this.next, 0);
      this.next = (this.next + 1) % n;
    }
    at.needsUpdate = this.ring.needsUpdate = true;
  }

  private get parts(): Points<BufferGeometry, ShaderMaterial>[] {
    return [this.snow, this.rain, this.rings, this.leaves];
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const p of this.parts) {
      p.geometry.dispose();
      p.material.dispose();
    }
  }
}

const vec = (v: Vector3): string => `vec3(${v.toArray().map((x) => x.toFixed(1)).join(', ')})`;

/** `n` random spots in a unit cube, ranked. */
function seeds(n: number, seed: number): BufferGeometry {
  const rand = seededRandom(seed);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3).map(() => rand()), 3));
  g.setAttribute('rank', new BufferAttribute(new Float32Array(n).map((_, i) => i / n), 1));
  return g;
}

function cloud(n: number, seed: number, uniforms: ShaderMaterial['uniforms'], vertex: string, fragment: string): Points<BufferGeometry, ShaderMaterial> {
  const p = new Points(seeds(n, seed), new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...uniforms, uMany: { value: 0 }, uPx: { value: 1 }, uDry: GROUND_UNIFORMS.uDry, uDay: DAYLIGHT },
    vertexShader: `attribute float rank;${PARS}${vertex}`,
    fragmentShader: `uniform float uDay;\nvarying float vShow;${fragment}`,
  }));
  p.frustumCulled = false;
  p.renderOrder = 8;
  p.raycast = () => undefined;
  return p;
}
