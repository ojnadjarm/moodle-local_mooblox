import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, OctahedronGeometry, OneFactor, OneMinusSrcAlphaFactor, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { WATER_Y } from '../world/dressing';
import { BANDS } from './rainbow-arch-art';
import { ARCH, INNER_R, local, type ArchSpot } from './rainbow-arch-plan';

/** The portal inside a rainbow arch: a faceted swirl of the band colours filling the opening, and motes drawn into it. */

/** Rings and segments of the swirl (the arch's own 22 segments, so facets meet the bands). */
const RINGS = [0, 0.1, 0.2, 0.31, 0.43, 0.56, 0.7, 0.85, 1] as const;
const SEGMENTS = 22;
/** The swirl: spiral arms per half turn, how tightly they wind, the share of an arm painted (the rest is light), turns per second (calm: reduced motion). */
export const SWIRL = { arms: 3, twist: 1.5, paint: 0.62, speed: 0.32, calm: 0.06 } as const;
/** The light between the arms and at the middle. */
const CREAM = [1, 0.97, 0.9] as const;
/** Distances (m in front of the arch) over which the portal lights: dark past `far`, full inside `near`. */
export const LIGHT = { far: 85, near: 24 } as const;
/** Metres beside the opening a boat may be and still light it. */
const ASIDE = 8;
/** How fast (1/s) the light follows the boat. */
const EASE = 2.4;
const MOTES = 22;
/** Metres the swirl stands in front of the arch's middle plane, where the inner halo lies and writes depth (z-fight). */
const FRONT = 0.1;
/** Metres from the swirl's plane a camera sees it gone, and whole. */
const NEAR_FADE = { gone: 1.5, full: 7 } as const;
/** How see-through the swirl is (alpha): its painted arms, the clear light between them, the light at its middle and at its rim. */
export const VEIL = { arm: 0.5, gap: 0.1, core: 0.34, rim: 0.2 } as const;

/** How lit (0-1) arch `a`'s portal is for a boat at `boat`: in front of it, lined up with the opening, the nearer the brighter. */
export function portalLight(a: ArchSpot, boat: { readonly x: number; readonly z: number }): number {
  const p = local(a, boat);
  if (p.along <= -2) return 0;
  const near = smooth((LIGHT.far - Math.max(0, p.along)) / (LIGHT.far - LIGHT.near));
  const lined = smooth((INNER_R + ASIDE - Math.abs(p.across)) / ASIDE);
  return near * lined;
}

/**
 * The swirl's colour (linear 0-1 rgb) at `u` round the opening (0-1 per half turn), `r` out from its middle (0-1), time `t`
 * in turns: spiral arms in the band colours, in rainbow order round the turn, with light between them, all light at the middle.
 */
export function swirlColour(u: number, r: number, t: number, out: Color = new Color()): Color {
  const s = u * SWIRL.arms + Math.log2(r + 0.15) * SWIRL.twist - t;
  const i = Math.floor(s);
  if (swirlArm(u, r, t)) out.setHex(BANDS[((i % BANDS.length) + BANDS.length) % BANDS.length]!);
  else out.setRGB(...CREAM);
  const core = smooth((0.4 - r) / 0.4);
  return out.lerp(tmp.setRGB(...CREAM), 0.18 + 0.75 * core);
}
const tmp = new Color();

/** Whether the swirl at `u`, `r`, time `t` is a painted arm (else the light between arms). */
export function swirlArm(u: number, r: number, t: number): boolean {
  const s = u * SWIRL.arms + Math.log2(r + 0.15) * SWIRL.twist - t;
  return s - Math.floor(s) < SWIRL.paint;
}

/** The opening as facets (front +z, centred like the arch): each facet carries its middle's place round and out (`facet`: u, r, a random phase). */
export function portalGeometry(): BufferGeometry {
  const pos: number[] = [];
  const facet: number[] = [];
  const R = INNER_R - 0.05;
  const at = (r: number, k: number): [number, number, number] => {
    const a = (k / SEGMENTS) * Math.PI;
    return [Math.cos(a) * r * R, -ARCH.sink + Math.sin(a) * r * R, FRONT];
  };
  let seed = 7;
  const rand = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const tri = (a: [number, number, number], b: [number, number, number], c: [number, number, number], u: number, r: number): void => {
    pos.push(...a, ...b, ...c);
    const phase = rand();
    for (let i = 0; i < 3; i++) facet.push(u, r, phase);
  };
  for (let ri = 0; ri + 1 < RINGS.length; ri++) {
    const r0 = RINGS[ri]!;
    const r1 = RINGS[ri + 1]!;
    for (let k = 0; k < SEGMENTS; k++) {
      const u = (k + 0.5) / SEGMENTS;
      if (r0 === 0) tri(at(0, k), at(r1, k), at(r1, k + 1), u, r1 / 2);
      else {
        tri(at(r0, k), at(r1, k), at(r1, k + 1), u, (r0 + r1) / 2);
        tri(at(r0, k), at(r1, k + 1), at(r0, k + 1), u, (r0 + r1) / 2);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('facet', new BufferAttribute(new Float32Array(facet), 3));
  return g;
}

const BANDS_GLSL = `vec3 portalBand(float i) {
  i = mod(i, 6.0);
  ${BANDS.map((hex, k) => `if (i < ${k}.5) return vec3(${new Color(hex).toArray().map((v) => v.toFixed(3)).join(', ')});`).join('\n  ')}
  return vec3(1.0);
}`;

/** The swirl material: each facet painted at its middle (flat, low-poly), see-through glass turning with `time`, as bright as `glow`. */
function portalMaterial(time: { value: number }, glow: { value: number }): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uTime: time, uGlow: glow },
    vertexShader: /* glsl */ `
attribute vec3 facet;
uniform float uTime;
varying vec3 vColour;
varying float vAlpha;
varying float vNear;
${BANDS_GLSL}
void main() {
  float s = facet.x * ${SWIRL.arms.toFixed(1)} + log2(facet.y + 0.15) * ${SWIRL.twist.toFixed(2)} - uTime;
  float i = floor(s);
  vec3 cream = vec3(${CREAM.join(', ')});
  bool arm = s - i < ${SWIRL.paint.toFixed(2)};
  vec3 c = arm ? portalBand(i) : cream;
  float core = smoothstep(0.4, 0.0, facet.y);
  c = mix(c, cream, 0.18 + 0.75 * core);
  float twinkle = pow(max(0.0, sin(uTime * 7.0 + facet.z * 40.0)), 14.0);
  vColour = c + twinkle * 0.45;
  // Glass: the arms tinted, clear light between them, a soft light at the middle and a brighter rim against the bands.
  vAlpha = mix(arm ? ${VEIL.arm.toFixed(2)} : ${VEIL.gap.toFixed(2)}, ${VEIL.core.toFixed(2)}, core) + smoothstep(0.7, 0.95, facet.y) * ${VEIL.rim.toFixed(2)} + twinkle * 0.3;
  // Seen from the front only: a camera passing through sees it thin out rather than a few huge facets, and none behind it.
  vec3 normal = normalize((modelMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
  float plane = dot(cameraPosition - (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, normal);
  vNear = smoothstep(${NEAR_FADE.gone.toFixed(1)}, ${NEAR_FADE.full.toFixed(1)}, plane);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform float uGlow;
varying vec3 vColour;
varying float vAlpha;
varying float vNear;
void main() {
  float a = min(1.0, vAlpha) * uGlow * vNear;
  gl_FragColor = vec4(vColour, a);
  #include <colorspace_fragment>
  gl_FragColor.rgb *= a + 0.12 * uGlow * vNear;
}`,
    transparent: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    depthWrite: false,
    side: DoubleSide,
    fog: false,
  });
}

/**
 * One portal, lit in whichever arch it is put: the swirl filling the opening and motes in the band colours spiralling into it.
 * Drawn only while lit; the rest of the time it costs nothing.
 */
export class ArchPortal {
  readonly group = new Group();
  readonly sheet: Mesh;
  readonly motes: InstancedMesh;
  private readonly time = { value: 0 };
  private readonly glowU = { value: 0 };
  private spot: ArchSpot | null = null;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly p = new Vector3();
  private readonly s = new Vector3();
  private readonly speed: number;

  constructor(calm = reducedMotion()) {
    this.speed = calm ? SWIRL.calm : SWIRL.speed;
    this.sheet = new Mesh(portalGeometry(), portalMaterial(this.time, this.glowU));
    this.sheet.name = 'arch-portal';
    this.sheet.frustumCulled = false;
    const mote = new MeshBasicMaterial({ transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false, fog: false });
    // Added light: dimmed to nothing as a camera passes through the swirl and gone behind it, like the swirl itself.
    mote.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vNear;').replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec3 plateNormal = normalize((modelMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
vNear = smoothstep(${NEAR_FADE.gone.toFixed(1)}, ${NEAR_FADE.full.toFixed(1)}, dot(cameraPosition - (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, plateNormal));`,
      );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vNear;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.rgb *= vNear;');
    };
    this.motes = new InstancedMesh(new OctahedronGeometry(0.32, 0), mote, MOTES);
    this.motes.name = 'arch-portal-motes';
    this.motes.frustumCulled = false;
    const c = new Color();
    for (let i = 0; i < MOTES; i++) this.motes.setColorAt(i, c.setHex(BANDS[i % BANDS.length]!).lerp(tmp.setRGB(1, 1, 1), 0.35));
    this.group.add(this.sheet, this.motes);
    this.group.name = 'arch-portal';
    this.group.visible = false;
  }

  /** How lit it is now (0-1). */
  get glow(): number {
    return this.glowU.value;
  }

  /** The arch it lights, null when none. */
  get course(): number | null {
    return this.spot?.course ?? null;
  }

  /** Puts the portal in `spot` (lit `glow` at once), or nowhere. */
  set(spot: ArchSpot | null, glow = 0): void {
    this.spot = spot;
    this.glowU.value = spot ? glow : 0;
    if (spot) {
      this.group.position.set(spot.x, WATER_Y, spot.z);
      this.group.rotation.y = spot.yaw;
    }
    this.group.visible = this.glowU.value > 0.004;
  }

  /** One frame: the light eases towards `target` (moving to `spot` once dark), the swirl turns and the motes spiral in. True while drawn. */
  update(dt: number, spot: ArchSpot | null, target: number): boolean {
    if (spot && spot !== this.spot && this.glowU.value < 0.02) this.set(spot);
    const want = spot && spot === this.spot ? target : 0;
    this.glowU.value += (want - this.glowU.value) * (1 - Math.exp(-EASE * dt));
    if (this.glowU.value < 0.004 && want === 0) this.glowU.value = 0;
    this.time.value += dt * this.speed;
    const on = this.glowU.value > 0.004;
    this.group.visible = on;
    if (on) this.spin();
    return on;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.sheet.geometry.dispose();
    (this.sheet.material as ShaderMaterial).dispose();
    this.motes.geometry.dispose();
    (this.motes.material as MeshBasicMaterial).dispose();
    this.motes.dispose();
  }

  /** The motes: each on its own lap from the rim into the middle, a little in front of the swirl, growing with the light. */
  private spin(): void {
    const t = this.time.value;
    const R = INNER_R - 0.6;
    for (let i = 0; i < MOTES; i++) {
      const phase = (i * 0.618034) % 1;
      const r = 1 - ((phase + t * 1.4) % 1);
      const a = Math.PI * (0.08 + 0.84 * ((phase * 7.3) % 1)) + (1 - r) * 2.2;
      const y = -ARCH.sink + Math.abs(Math.sin(a)) * r * R;
      this.p.set(Math.cos(a) * r * R, Math.max(0.4, y), 0.5);
      this.q.setFromAxisAngle(this.s.set(0, 1, 0), t * 6 + i);
      this.m.compose(this.p, this.q, this.s.setScalar(this.glowU.value * (0.35 + 0.65 * r)));
      this.motes.setMatrixAt(i, this.m);
    }
    this.motes.instanceMatrix.needsUpdate = true;
  }
}

/** Whether the student asked for less motion (the portal swirls slowly, the crossing fades). */
export function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Smoothstep of t clamped to 0-1. */
function smooth(t: number): number {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
}
