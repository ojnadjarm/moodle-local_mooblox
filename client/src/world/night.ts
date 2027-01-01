import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, Points, ShaderMaterial, type InterleavedBufferAttribute, type Material } from 'three';
import { NIGHT_NOW } from './climate-look';
import { PropColour } from './props/prop-shapes';
import { SKY_UNIFORMS } from './sky';

/** One light of the night: where it hangs, how far it reaches (m) and its colour times its strength (linear). */
export interface Lamp {
  x: number;
  y: number;
  z: number;
  readonly reach: number;
  readonly light: readonly [number, number, number];
  /** Metres nearer than it is when the nearest are chosen: what a child needs goes first. */
  readonly first?: number;
}

const LANDING = { reach: 7, light: [0.8, 0.56, 0.3] } as const;
/** Lamps that can shine at once; the low tier takes the first `low`. */
const SLOTS = 24;
const LOW_SLOTS = 10;
export const AT = new Float32Array(SLOTS * 4);
export const LIT = new Float32Array(SLOTS * 4);
export const COUNT = { value: 0 };

const lamp = new Color(PropColour.lamp);
/** What shines by itself after dark: the lamp's colour and a boat's lantern */
const PANES = [[lamp, 0.02], [new Color(0xffd65a), 0.02]] as const;
/** The light over an activity, of a lantern or a lit window, out of the dragon's jaws, and through her tower's door. */
const PLOT = { reach: 9, light: [0.9, 0.55, 0.2] } as const;
const LANTERN = { reach: 5.2, light: [0.85, 0.47, 0.15] } as const;
const WINDOW = { reach: 4.4, light: [0.62, 0.37, 0.14] } as const;
/** Metres between two lit panes of one light, and how far before its wall a window's light hangs. */
const ONE = 2.4;
const BEFORE = 0.8;

/** When a place's lamps come on between the first (0) and the last (1): neighbours together, not all at once. Twin: `lampsOn` in the shader. */
const turnAt = (x: number, z: number): number => 0.5 + 0.5 * Math.sin(x * 0.21 + 2 * Math.sin(z * 0.17));
const step = (a: number, b: number, v: number): number => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** The light over an activity's plot, before its face. */
export function plotLamp(x: number, y: number, z: number, facing: number): Lamp {
  return { x: x + Math.sin(facing) * 1.3, y: y + 3, z: z + Math.cos(facing) * 1.3, ...PLOT, first: 12 };
}

/** The light of a kit lantern `height` m tall, its foot at (`x`, `y`, `z`). */
export const lanternLamp = (x: number, y: number, z: number, height: number): Lamp => ({ x, y: y + height * 0.72, z, ...LANTERN });
/** The light over a port's rainbow landing, where its keeper waits. */
export const landingLamp = (x: number, y: number, z: number): Lamp => ({ x, y: y + 2.9, z, ...LANDING, first: 6 });

/** The child's boat's own light; it goes where the boat goes. */
export const boatLamp = (): Lamp => ({ x: 0, y: 2.9, z: 0, ...LANTERN, reach: 7.5, first: 20 });

/** The lanterns and lit windows of `parts`: every surface in the lamp's own colour, those close together as one. */
export function lampsIn(parts: readonly BufferGeometry[]): Lamp[] {
  const found: { x: number; y: number; z: number; nx: number; nz: number; n: number }[] = [];
  for (const g of parts) {
    const [c, p, n] = [g.getAttribute('color'), g.getAttribute('position'), g.getAttribute('normal')] as (BufferAttribute | InterleavedBufferAttribute | undefined)[];
    if (!c || !p) continue;
    for (let i = 0; i < p.count; i += 3) {
      if (Math.abs(c.getZ(i) - lamp.b) > 0.02 || Math.abs(c.getY(i) - lamp.g) > 0.02 || Math.abs(c.getX(i) - lamp.r) > 0.02) continue;
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      let to = found.find((f) => Math.hypot(f.x / f.n - x, f.y / f.n - y, f.z / f.n - z) < ONE);
      if (!to) found.push((to = { x: 0, y: 0, z: 0, nx: 0, nz: 0, n: 0 }));
      to.x += x, to.y += y, to.z += z, to.n++;
      if (n) to.nx += n.getX(i), to.nz += n.getZ(i);
    }
  }
  return found.map((f) => {
    const flat = Math.hypot(f.nx, f.nz) / f.n;
    const k = flat > 0.5 ? BEFORE / (flat * f.n) : 0;
    return { x: f.x / f.n + f.nx * k, y: f.y / f.n, z: f.z / f.n + f.nz * k, ...(k ? WINDOW : LANTERN) };
  });
}

/** Every lamp of the world: the nearest ones shine, each coming and going by degrees as the child moves. */
export class NightLamps {
  private readonly groups = new Map<string, readonly Lamp[]>();
  private all: readonly Lamp[] = [];
  private away = new Float32Array(0);
  private readonly slots: number;
  private readonly near: Int32Array;

  constructor(low: boolean) {
    this.slots = low ? LOW_SLOTS : SLOTS;
    this.near = new Int32Array(this.slots + 1);
    COUNT.value = 0;
  }

  /** The lamps of one part of the world, in place of the ones it had. */
  set(part: string, lamps: readonly Lamp[]): void {
    this.groups.set(part, lamps);
    this.all = [...this.groups.values()].flat();
    this.away = new Float32Array(this.all.length);
  }

  /** Chooses what shines round (`x`, `z`), as far on as the dusk is. */
  update(x: number, z: number): void {
    const on = NIGHT_NOW.value.y;
    COUNT.value = 0;
    if (on <= 0) return;
    const { all, away, near, slots } = this;
    let n = 0;
    for (let i = 0; i < all.length; i++) {
      const l = all[i]!;
      const d = (away[i] = Math.hypot(l.x - x, l.z - z) - (l.first ?? 0));
      if (n > slots && d >= away[near[slots]!]!) continue;
      let k = Math.min(n, slots);
      for (; k > 0 && away[near[k - 1]!]! > d; k--) near[k] = near[k - 1]!;
      near[k] = i;
      n = Math.min(n + 1, slots + 1);
    }
    // The first one that finds no place marks where the last ones have faded out.
    const edge = n > slots ? away[near[slots]!]! : Infinity;
    COUNT.value = Math.min(n, slots);
    for (let k = 0; k < COUNT.value; k++) {
      const l = all[near[k]!]!;
      const t = turnAt(l.x, l.z) * 0.6;
      const s = step(t, t + 0.4, on) * step(0, 8, edge - away[near[k]!]!);
      AT[k * 4] = l.x, AT[k * 4 + 1] = l.y, AT[k * 4 + 2] = l.z, AT[k * 4 + 3] = 1 / (l.reach * l.reach);
      LIT[k * 4] = l.light[0] * s, LIT[k * 4 + 1] = l.light[1] * s, LIT[k * 4 + 2] = l.light[2] * s;
    }
  }
}

const vec = (c: Color): string => `vec3(${c.toArray().map((v) => v.toFixed(3)).join(', ')})`;

/** How a material takes the night: `own`, the share of its paint that shows by itself once the lamps are on (name plates). */
export interface NightLook {
  readonly own?: number;
}

/**
 * Lights a lit material by the lamps round the child and has its lamp-coloured surfaces shine as it gets dark; by day it costs one
 * comparison. Needs the scene fog, whose haze varying gives the world's place.
 */
export function withNight(m: Material, look: NightLook = {}): void {
  const before = m.onBeforeCompile.bind(m);
  const key = m.customProgramCacheKey.bind(m);
  const painted = (m as { vertexColors?: boolean }).vertexColors === true;
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    Object.assign(shader.uniforms, { uNight: NIGHT_NOW, uLampAt: { value: AT }, uLampLit: { value: LIT }, uLampN: COUNT });
    if (painted) {
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'varying float vShines;\nvoid main() {')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  // 1: a pane, in the lamp's colour; 2: a room painted brighter than white, in its own.
  vec3 off;
  vShines = 2.0 * step(1.02, color.r);
${PANES.map(([c, near]) => `  off = abs(color.rgb - ${vec(c)}); if (max(off.r, max(off.g, off.b)) < ${near.toFixed(3)}) vShines = 1.0;`).join('\n')}
}`);
    }
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `uniform vec4 uNight;
uniform int uLampN;
uniform vec4 uLampAt[${SLOTS}];
uniform vec4 uLampLit[${SLOTS}];
${painted ? 'varying float vShines;' : ''}
void main() {`)
      .replace('#include <opaque_fragment>', `#ifdef USE_FOG
if (uNight.y > 0.0) {
  vec3 lampN = normal * mat3(viewMatrix), lamps = vec3(0.0);
  for (int i = 0; i < uLampN; i++) {
    vec3 d = uLampAt[i].xyz - vHazeWorld;
    float far = dot(d, d), q = 1.0 - far * uLampAt[i].w;
    if (q > 0.0) lamps += uLampLit[i].rgb * q * q * max(0.0, 0.42 + 0.58 * dot(lampN, d) * inversesqrt(far + 0.2));
  }
  outgoingLight += (diffuseColor.rgb * 0.9 + 0.05) * (lamps${look.own ? ` + ${look.own.toFixed(2)} * uNight.y` : ''});
  ${painted ? `if (vShines > 0.5) {
    float t = 0.3 + 0.3 * sin(vHazeWorld.x * 0.21 + 2.0 * sin(vHazeWorld.z * 0.17));
    outgoingLight += (vShines > 1.5 ? vColor.rgb * 0.8 : ${vec(lamp)}) * smoothstep(t, t + 0.4, uNight.y);
  }` : ''}
}
#endif
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `${key()}-night${look.own ?? ''}`;
}

/** Stars over the sea's edge: bright ones few, faint ones many, each with its own slow twinkle. Drawn only while some show. */
export function starField(low: boolean): Points<BufferGeometry, ShaderMaterial> {
  const n = low ? 420 : 900;
  const [at, kind] = [new Float32Array(n * 3), new Float32Array(n * 2)];
  let s = 20270101;
  const draw = (): number => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < n; i++) {
    const [y, a] = [0.06 + 0.92 * draw() ** 1.15, draw() * Math.PI * 2];
    const r = Math.sqrt(1 - y * y);
    at.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
    kind.set([draw() ** 7, draw() * 6.283], i * 2);
  }
  const g = new BufferGeometry().setAttribute('position', new BufferAttribute(at, 3)).setAttribute('kind', new BufferAttribute(kind, 2));
  const stars = new Points(g, new ShaderMaterial({
    uniforms: { uNight: NIGHT_NOW, uTime: { value: 0 }, uDot: { value: 1 } },
    transparent: true, depthWrite: false, fog: false, toneMapped: false,
    vertexShader: /* glsl */ `
      attribute vec2 kind;
      uniform vec4 uNight;
      uniform float uTime, uDot;
      varying vec3 vStar;
      varying float vOn;
      void main() {
        vOn = uNight.z * smoothstep(0.04, 0.22, position.y) * (0.72 + 0.28 * kind.x) * (0.86 + 0.14 * sin(uTime * 0.9 + kind.y * 7.0));
        vStar = mix(vec3(0.80, 0.87, 1.0), vec3(1.0, 0.93, 0.80), step(4.6, kind.y));
        gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 790.0, 1.0);
        gl_PointSize = uDot * (2.6 + 3.2 * kind.x);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vStar;
      varying float vOn;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vStar, vOn * (1.0 - smoothstep(0.45, 1.0, d)));
        #include <colorspace_fragment>
      }`,
  }));
  stars.name = 'stars';
  stars.frustumCulled = false;
  return stars;
}

/** The lights of islands far off, where no lamp is chosen: a warm glimmer at every one of `lamps`, out of the haze at dusk, gone once the real light is near. */
export function farLights(): Points<BufferGeometry, ShaderMaterial> & { show(lamps: readonly Lamp[]): void } {
  const lights = new Points(new BufferGeometry(), new ShaderMaterial({
    uniforms: { uNight: NIGHT_NOW, uDot: { value: 1 } },
    transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform vec4 uNight;
      uniform float uDot;
      varying float vOn;
      void main() {
        vec4 at = viewMatrix * vec4(position, 1.0);
        float d = length(at.xyz);
        vOn = uNight.y * smoothstep(50.0, 95.0, d) * (1.0 - smoothstep(300.0, 385.0, d));
        gl_Position = projectionMatrix * at;
        gl_PointSize = uDot * clamp(projectionMatrix[1][1] * 1500.0 / d, 9.0, 26.0);
        if (vOn <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vOn;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0, soft = max(0.0, 1.0 - d);
        gl_FragColor = vec4(vec3(0.5, 0.18, 0.02) * soft * soft + vec3(0.62, 0.27, 0.04) * smoothstep(0.42, 0.18, d), vOn);
        #include <colorspace_fragment>
      }`,
  }));
  lights.name = 'far-lights';
  lights.frustumCulled = false;
  return Object.assign(lights, {
    show(lamps: readonly Lamp[]): void {
      lights.geometry.dispose();
      lights.geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(lamps.flatMap((l) => [l.x, l.y, l.z])), 3));
    },
  });
}

const FOLDS = 44;
/** The northern lights of a clear winter night: two curtains across the sky away from the moon. Drawn only while there is any. */
export function northernLights(): Mesh<BufferGeometry, ShaderMaterial> {
  const [at, index] = [[] as number[], [] as number[]];
  for (const c of [0, 1]) for (let i = 0; i <= FOLDS; i++) {
    at.push(i / FOLDS, 0, c, i / FOLDS, 1, c);
    const k = (c * (FOLDS + 1) + i) * 2;
    if (i < FOLDS) index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
  const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  g.setIndex(index);
  const mesh = new Mesh(g, new ShaderMaterial({
    uniforms: { ...SKY_UNIFORMS, uTime: { value: 0 }, uShow: { value: 0 }, uTurn: { value: 0 } },
    transparent: true, depthWrite: false, fog: false, toneMapped: false, side: DoubleSide, blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform vec3 skySun;
      uniform float uTime, uTurn;
      varying vec3 vAt;
      void main() {
        vAt = position;
        float s = position.x, c = position.z;
        float a = atan(-skySun.x, -skySun.z) + uTurn + (s - 0.5) * (3.3 - 1.1 * c) + 0.35 * c + 0.045 * sin(s * 21.0 + uTime * 0.10 + c * 2.0);
        float e = 0.20 + 0.16 * c + 0.07 * sin(s * 6.0 + c * 2.4 + uTime * 0.05) + 0.03 * sin(s * 17.0 - uTime * 0.11) + position.y * (0.36 + 0.10 * sin(s * 11.0 + c + uTime * 0.07));
        gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + vec3(sin(a) * cos(e), sin(e), cos(a) * cos(e)) * 780.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uShow;
      varying vec3 vAt;
      void main() {
        float s = vAt.x, h = vAt.y;
        float rays = 0.62 + 0.24 * sin(s * 95.0 + 4.0 * sin(s * 13.0 + uTime * 0.13)) + 0.14 * sin(s * 211.0 - uTime * 0.35);
        float body = smoothstep(0.0, 0.10, h) * pow(1.0 - h, 1.7) * smoothstep(0.0, 0.18, s) * smoothstep(1.0, 0.82, s);
        vec3 c = mix(vec3(0.06, 0.66, 0.24), vec3(0.32, 0.14, 0.60), smoothstep(0.12, 0.75, h));
        gl_FragColor = vec4(c * (0.75 - 0.25 * vAt.z), body * rays * uShow);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.name = 'aurora';
  mesh.frustumCulled = false;
  return mesh;
}
