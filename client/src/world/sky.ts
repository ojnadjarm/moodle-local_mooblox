import {
  BufferAttribute,
  Color,
  DoubleSide,
  IcosahedronGeometry,
  Mesh,
  type PerspectiveCamera,
  ShaderMaterial,
  BufferGeometry,
  Float32BufferAttribute,
  SRGBColorSpace,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AIR, NIGHT_NOW } from './climate-look';
import { cloudPuffs, type CloudPuff } from './sky-data';
import type { Look, SkyScript } from './look';

type Vec = { x: number; y: number; z: number };
const vec = (): Vec => ({ x: 0, y: 0, z: 0 });

/**
 * The colour script's background, shared by reference with every fogged program (three clones its own math types when it
 * copies uniforms, plain objects are shared), so the haze always fades to exactly what the dome draws behind it.
 */
export const SKY_UNIFORMS = {
  skyZenith: { value: vec() },
  skyUpper: { value: vec() },
  skyHorizon: { value: vec() },
  skyGlow: { value: vec() },
  skyLine: { value: vec() },
  skySeaHorizon: { value: vec() },
  skySea: { value: vec() },
  skySun: { value: vec() },
};

/** GLSL: `skyColour(dir)`, the background along a world direction in sRGB (sky above the horizon, far sea below). */
export const SKY_GLSL = /* glsl */ `
uniform vec3 skyZenith, skyUpper, skyHorizon, skyGlow, skyLine, skySeaHorizon, skySea, skySun;
vec3 skyColour(vec3 dir) {
  float e = dir.y;
  vec2 fl = normalize(dir.xz + vec2(1e-5));
  float toSun = max(dot(fl, normalize(skySun.xz)), 0.0);
  vec3 horizon = mix(skyHorizon, skyGlow, pow(toSun, 5.0) * 0.8);
  vec3 c = mix(horizon, skyUpper, smoothstep(0.0, 0.2, e));
  c = mix(c, skyZenith, smoothstep(0.18, 0.8, e));
  vec3 sea = mix(skySeaHorizon, skySea, 1.0 - exp(e * 22.0));
  c = e >= 0.0 ? c : mix(skyLine, sea, smoothstep(0.0, 0.006, -e));
  float s = max(dot(dir, skySun), 0.0);
  return c + skyGlow * (pow(s, 24.0) * 0.22 * step(-0.02, e));
}`;

const srgb = (hex: number, out: Vec): void => {
  const c = new Color(hex).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
  out.x = c.r;
  out.y = c.g;
  out.z = c.b;
};

/** Writes a look's colour script and sun into the shared sky uniforms (before or after programs compile). */
export function setSkyScript(sky: SkyScript, sun: readonly [number, number, number]): void {
  const u = SKY_UNIFORMS;
  srgb(sky.zenith, u.skyZenith.value);
  srgb(sky.upper, u.skyUpper.value);
  srgb(sky.horizon, u.skyHorizon.value);
  srgb(sky.glow, u.skyGlow.value);
  srgb(sky.line, u.skyLine.value);
  srgb(sky.seaHorizon, u.skySeaHorizon.value);
  srgb(sky.sea, u.skySea.value);
  const d = new Vector3(...sun).normalize();
  Object.assign(u.skySun.value, { x: d.x, y: d.y, z: d.z });
}

/** Radians per second the cloud layer turns round the camera (a slow drift across the sky). */
const DRIFT = 0.0045;
/** Dome radius (m), inside the camera's far plane. */
const DOME = 800;
/** Lowest and highest camera (m) the ring clouds are seen from: faces turned away from both are never drawn. */
const EYE_HEIGHTS = [-5, 200] as const;

/**
 * Faces round the camera in order of their compass angle, each listed twice, so what a view shows of them is always one run.
 */
export class FaceRing {
  private readonly angles: Float64Array;
  /** The faces' numbers in that order. */
  readonly order: number[];
  /** The widest a face reaches past its middle (radians). */
  private reach = 0;

  constructor(position: ArrayLike<number>) {
    const turns = Array.from({ length: position.length / 9 }, (_, f) => {
      const [a, b, c] = [0, 3, 6].map((k) => Math.atan2(position[f * 9 + k + 2]!, position[f * 9 + k]!)) as [number, number, number];
      const [db, dc] = [turned(b - a), turned(c - a)];
      const low = Math.min(0, db, dc);
      const high = Math.max(0, db, dc);
      this.reach = Math.max(this.reach, (high - low) / 2);
      return turned(a + (low + high) / 2);
    });
    const once = turns.map((_, f) => f).sort((f, g) => turns[f]! - turns[g]!);
    this.order = [...once, ...once];
    this.angles = Float64Array.from(this.order, (f, i) => turns[f]! + (i < once.length ? 0 : 2 * Math.PI));
  }

  /** The run of `order` a view towards `at` shows that is `half` wide to either side (radians). */
  run(at: number, half: number): { start: number; count: number } {
    const wide = half + this.reach;
    if (wide >= Math.PI) return { start: 0, count: this.order.length / 2 };
    const from = turned(at - wide);
    const start = this.first(from);
    return { start, count: this.first(from + 2 * wide) - start };
  }

  private first(angle: number): number {
    let [a, b] = [0, this.angles.length];
    while (a < b) {
      const m = (a + b) >> 1;
      if (this.angles[m]! < angle) a = m + 1;
      else b = m;
    }
    return a;
  }
}

/** An angle brought into -pi..pi. */
const turned = (a: number): number => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI));

/** How far either side of its compass direction (radians) a camera sees; pi when straight up or down is in the picture. */
export function compassHalf(camera: PerspectiveCamera, dirY: number): number {
  const [w, h] = [1 / camera.projectionMatrix.elements[0]!, 1 / camera.projectionMatrix.elements[5]!];
  const cone = Math.sin(Math.atan(Math.hypot(w, h))) / Math.sqrt(Math.max(0, 1 - dirY * dirY));
  return cone < 1 ? Math.asin(cone) : Math.PI;
}

/**
 * Designed sky: gradient dome with sun disc and halo plus soft cumulus, centred on the camera. One mesh and one program, only
 * the faces in view drawn: `sky` = 0 the camera's cloud ring, 1 dome (colour from `skyColour`).
 */
export class Sky {
  readonly mesh: Mesh;
  private readonly drift = { value: 0 };
  private readonly rings: readonly FaceRing[];
  private readonly look = new Vector3();

  constructor(look: Look, seed: number) {
    setSkyScript(look.sky, look.sun.dir);
    const parts = [cloudGeometry(cloudPuffs(seed), look, EYE_HEIGHTS), domeGeometry()];
    const domeCount = parts[1]!.getAttribute('position').count;
    parts[1]!.setAttribute('color', new BufferAttribute(new Float32Array(domeCount * 3), 3));
    for (const [i, g] of parts.entries()) {
      if (g.getAttribute('normal')) g.deleteAttribute('normal');
      g.setAttribute('sky', new BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(i), 1));
      if (i) g.setAttribute('lift', new BufferAttribute(new Float32Array(domeCount), 1));
    }
    this.rings = parts.map((g) => new FaceRing(g.getAttribute('position').array));
    const geometry = mergeGeometries(parts, false)!;
    const clouds = parts[0]!.getAttribute('position').count / 3;
    geometry.setIndex(this.rings.flatMap((r, i) => r.order.flatMap((f) => [0, 1, 2].map((k) => (f + i * clouds) * 3 + k))));
    for (const g of parts) g.dispose();
    const material = skyMaterial(look.sky.disc, this.drift);
    this.mesh = new Mesh(geometry, [material, material]);
    this.mesh.name = 'sky';
    // Drawn after every opaque part: depth test rejects the covered pixels before shading.
    this.mesh.renderOrder = 2;
    this.mesh.frustumCulled = false;
  }

  /** Turns the cloud layer by the wall clock (drifts on, whatever the frame rate) and picks the faces `camera` sees. */
  update(camera: PerspectiveCamera): void {
    this.drift.value = (performance.now() / 1000) * DRIFT;
    camera.getWorldDirection(this.look);
    const at = Math.atan2(this.look.z, this.look.x);
    const half = compassHalf(camera, this.look.y);
    let offset = 0;
    this.mesh.geometry.groups = this.rings.map((ring, i) => {
      const { start, count } = ring.run(i === 0 ? at + this.drift.value : at, half);
      const group = { start: (offset + start) * 3, count: count * 3, materialIndex: i };
      offset += ring.order.length;
      return group;
    });
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as ShaderMaterial[])[0]!.dispose();
  }
}

/** Elevations (degrees) of the dome's rings: dense round the horizon line, where the colour script changes fastest. */
const RINGS = [-90, -40, -16, -7, -3, -1.2, -0.4, 0, 0.6, 2, 5, 9, 15, 23, 33, 46, 62, 78, 90];
const SEGMENTS = 40;

/** Unit dome as rings of latitude (non-indexed triangles, position only). */
function domeGeometry(): BufferGeometry {
  const ring = (deg: number, k: number): number[] => {
    const e = (deg * Math.PI) / 180;
    const a = (k / SEGMENTS) * Math.PI * 2;
    return [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)];
  };
  const pos: number[] = [];
  for (let r = 0; r < RINGS.length - 1; r++) {
    for (let k = 0; k < SEGMENTS; k++) {
      const a = ring(RINGS[r]!, k);
      const b = ring(RINGS[r]!, k + 1);
      const c = ring(RINGS[r + 1]!, k);
      const d = ring(RINGS[r + 1]!, k + 1);
      pos.push(...a, ...c, ...b, ...b, ...c, ...d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  return g;
}

/** The sky's one material (no fog, no tone mapping): dome = `skyColour` plus a soft sun disc, clouds = their paint. */
function skyMaterial(disc: number, drift: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { ...SKY_UNIFORMS, uDisc: { value: new Color(disc) }, uDrift: drift, uAir: AIR, uNight: NIGHT_NOW },
    side: DoubleSide,
    fog: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      ${SKY_GLSL}
      attribute vec3 color;
      attribute float sky;
      // Metres over its cloud's base.
      attribute float lift;
      uniform float uDrift;
      uniform vec2 uAir;
      uniform vec4 uNight;
      varying vec3 vDir;
      varying vec3 vColor;
      varying float vSky;
      vec3 turn(vec3 p, float a) {
        float c = cos(a), s = sin(a);
        return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
      }
      void main() {
        vDir = position;
        bool dome = abs(sky - 1.0) < 0.5;
        vSky = dome ? 1.0 : 0.0;
        // The gradient per vertex (rings dense at the horizon); only the sun disc is per pixel.
        vColor = dome ? pow(skyColour(normalize(position)), vec3(2.2)) : color;
        // A closing sky: clouds swell and take its grey, darker underneath.
        if (!dome) vColor = mix(vColor, pow(mix(skyUpper, skyHorizon, 0.35), vec3(2.2)) * (0.55 + 0.75 * dot(color, vec3(0.333))), uAir.x * 0.85);
        // By night a cloud is a little lighter than the sky behind it.
        if (!dome) vColor *= mix(vec3(1.0), 1.25 * pow(mix(skyUpper, skyHorizon, 0.5), vec3(2.2)), uNight.x);
        vec3 world = cameraPosition + position * ${DOME}.0;
        if (sky < 0.5) world = vec3(cameraPosition.x, 0.0, cameraPosition.z) + turn(position + vec3(0.0, lift * uAir.x * 0.3, 0.0), uDrift);
        // Behind everything on the horizon, just before the dome.
        if (sky < 0.5) world = mix(cameraPosition, world, 0.3 + 650.0 / distance(world, cameraPosition));
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 skySun;
      uniform vec3 uDisc;
      uniform vec2 uAir;
      uniform vec4 uNight;
      varying vec3 vDir;
      varying vec3 vColor;
      varying float vSky;
      void main() {
        vec3 dir = normalize(vDir), paint = uDisc;
        float near = dot(dir, skySun);
        // It sets and rises behind the sea's edge.
        float disc = vSky > 0.5 && near > 0.998 ? smoothstep(0.9988, 0.9993, near) * (1.0 - smoothstep(0.3, 0.8, uAir.x)) * smoothstep(0.0, 0.004, dir.y) : 0.0;
        if (disc > 0.0 && uNight.w > 0.5) {
          vec3 side = normalize(vec3(-skySun.z, 0.0, skySun.x));
          vec2 p = vec2(dot(dir, side), dot(dir, cross(side, skySun))) / 0.049;
          float seas = smoothstep(0.42, 0.30, length(p - vec2(-0.25, 0.28))) + smoothstep(0.34, 0.24, length(p - vec2(0.22, 0.02))) + smoothstep(0.24, 0.16, length(p - vec2(-0.20, -0.40)));
          paint = mix(vec3(0.93, 0.92, 0.80), vec3(0.66, 0.69, 0.72), min(seas, 1.0) * 0.6);
        }
        gl_FragColor = vec4(mix(vColor, paint, disc), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** Billows are spheres squashed to this height, so a cumulus reads round, not flat. */
const SQUASH = 0.8;

/**
 * Every cloud as smooth-shaded billows on one flat base: bright where they face up and high in the cloud, warm on the sun
 * side, cool blue-grey at the base and underneath (the concepts' soft cumulus). With `eye` (camera heights over the ring's
 * centre) the faces turned away from every such camera are left out: a closed billow always hides them behind its front.
 */
function cloudGeometry(puffs: readonly CloudPuff[], look: Look, eye: readonly [number, number]): BufferGeometry {
  const sun = new Vector3(...look.sun.dir).normalize();
  const lit = new Color(look.sky.cloudLit);
  const warm = new Color(look.sky.cloudWarm);
  const shade = new Color(look.sky.cloudShade);
  const parts: BufferGeometry[] = [];
  const n = new Vector3();
  const c = new Color();
  for (const p of puffs) {
    const top = Math.max(...p.lumps.map((l) => l.dy + l.r * SQUASH));
    for (const lump of p.lumps) {
      const g = new IcosahedronGeometry(1, 1);
      g.deleteAttribute('uv');
      const pos = g.getAttribute('position') as BufferAttribute;
      const nor = g.getAttribute('normal') as BufferAttribute;
      const height = new Float32Array(pos.count);
      for (let i = 0; i < pos.count; i++) {
        n.fromBufferAttribute(pos, i);
        const y = n.y * lump.r * SQUASH + lump.dy;
        height[i] = Math.max(y, 0) / top;
        pos.setXYZ(i, n.x * lump.r + lump.dx, Math.max(y, 0), n.z * lump.r + lump.dz);
        if (y < 0) nor.setXYZ(i, 0, -1, 0);
        else nor.setXYZ(i, n.x, n.y / SQUASH, n.z);
      }
      g.rotateY(p.yaw);
      g.translate(p.x, p.y, p.z);
      const col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        n.fromBufferAttribute(nor, i).normalize();
        const h = height[i]!;
        c.copy(shade).lerp(lit, Math.min(1, Math.max(0, 0.45 + 0.45 * h + 0.35 * n.y)));
        c.lerp(warm, Math.max(0, n.dot(sun)) * 0.3 * h);
        col.set([c.r, c.g, c.b], i * 3);
      }
      g.setAttribute('color', new BufferAttribute(col, 3));
      g.setAttribute('lift', new BufferAttribute(height.map((h) => h * top), 1));
      parts.push(facing(g, eye));
    }
  }
  const merged = mergeGeometries(parts, false)!;
  for (const g of parts) g.dispose();
  return merged;
}

/** The faces of a non-indexed geometry that face a camera at (0, y, 0) for some y in `eye` (front-facing at either end). */
export function facing(g: BufferGeometry, eye: readonly [number, number]): BufferGeometry {
  const pos = g.getAttribute('position');
  const keep: number[] = [];
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  for (let f = 0; f < pos.count / 3; f++) {
    a.fromBufferAttribute(pos, f * 3);
    b.fromBufferAttribute(pos, f * 3 + 1).sub(a);
    c.fromBufferAttribute(pos, f * 3 + 2).sub(a);
    const n = b.cross(c);
    // n . (a - camera) < 0 is front-facing; linear in the camera height, so both ends of the range decide.
    if (eye.some((y) => n.x * a.x + n.y * (a.y - y) + n.z * a.z < 0)) keep.push(f);
  }
  const out = new BufferGeometry();
  for (const [name, attr] of Object.entries(g.attributes)) {
    const k = attr.itemSize;
    const src = attr.array as Float32Array;
    const dst = new Float32Array(keep.length * 3 * k);
    keep.forEach((f, i) => dst.set(src.subarray(f * 3 * k, (f + 1) * 3 * k), i * 3 * k));
    out.setAttribute(name, new BufferAttribute(dst, k));
  }
  g.dispose();
  return out;
}
