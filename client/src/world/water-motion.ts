import { BufferAttribute, BufferGeometry } from 'three';

/**
 * Water codes in the scenery `sway` attribute, past wind (0 to 1.5) and cloth (below 0): the scenery shader animates them
 * (`material-kit.ts`) on every tier, on low only brooks and spray. Ripple = RIPPLE + metres from where its rings start; stream = STREAM + the
 * fraction along its flow; splash = SPLASH + the fraction of its crown's height; spray = SPRAY + the phase of a drop's hop;
 * brook = BROOK + metres along and place across, packed (`brookCode`).
 */
export const WATER_CODE = 1.75;
export const RIPPLE = 2;
export const RIPPLE_REACH = 5.4;
export const STREAM = 8;
export const SPLASH = 10;
export const SPRAY = 12;
export const BROOK = 16;
/** Where a brook goes over its fall, in metres along: every brook counts towards it, so the shader knows the spot. */
export const LIP = 100;
/** Steps a metre along is packed in, and the furthest place across. */
const STEPS = 32;
const ACROSS = 2;

/** Codes a pool's flat water with its distance from a ring of radius `from` round (cx, cz): rings run outward from there and inward inside it. */
export function rippleCode(g: BufferGeometry, cx: number, cz: number, from: number): BufferGeometry {
  const pos = g.getAttribute('position');
  const w = swayOf(g);
  for (let i = 0; i < pos.count; i++) w.setX(i, RIPPLE + Math.min(RIPPLE_REACH, Math.abs(Math.hypot(pos.getX(i) - cx, pos.getZ(i) - cz) - from)));
  return g;
}

/** Codes a stream flowing from height `y0` to `y1` (down for a fall, up for a jet). */
export function streamCode(g: BufferGeometry, y0: number, y1: number): BufferGeometry {
  return codeBy(g, STREAM, y0, y1);
}

/** Codes a splash crown standing from `y0` to `y1`. */
export function splashCode(g: BufferGeometry, y0: number, y1: number): BufferGeometry {
  return codeBy(g, SPLASH, y0, y1);
}

/** The code of brook water `along` metres down its course and `across` it: 0 the middle, 1 (or -1) the bank, further out all foam. */
export function brookCode(along: number, across: number): number {
  return BROOK + Math.round(along * STEPS) + ((Math.min(ACROSS, Math.max(-ACROSS, across)) + ACROSS) / (2 * ACROSS)) * 0.98;
}

/** Codes every vertex with `code(vertex)`. */
export function codeEach(g: BufferGeometry, code: (vertex: number) => number): BufferGeometry {
  const w = swayOf(g);
  for (let i = 0; i < w.count; i++) w.setX(i, code(i));
  return g;
}

/** Re-centres the ripples of a placed model's pools on (cx, cz), rings starting `from` metres out (its own-built pools are radial fans). */
export function aimRipples(g: BufferGeometry, cx: number, cz: number, from: number): void {
  const w = g.getAttribute('sway');
  if (!w) return;
  const pos = g.getAttribute('position');
  for (let i = 0; i < w.count; i++) {
    const v = w.getX(i);
    if (v >= RIPPLE && v < STREAM) w.setX(i, RIPPLE + Math.min(RIPPLE_REACH, from + Math.hypot(pos.getX(i) - cx, pos.getZ(i) - cz)));
  }
}

/**
 * A kit model's flat water (non-indexed; `water(i)` true for its vertices) rebuilt as radial fans, one per water level,
 * coded as ripples round the model's axis; the rest is kept as it was. Returns the geometry unchanged when it has no water.
 */
export function kitPools(g: BufferGeometry, water: (vertex: number) => boolean, sides = 24): BufferGeometry {
  const pos = g.getAttribute('position');
  const levels = new Map<number, { r: number; vertex: number }>();
  const keep: number[] = [];
  for (let t = 0; t < pos.count; t += 3) {
    if (!(water(t) && water(t + 1) && water(t + 2))) {
      keep.push(t);
      continue;
    }
    const y = Math.round(pos.getY(t) * 100) / 100;
    const level = levels.get(y) ?? { r: 0, vertex: t };
    for (let k = t; k < t + 3; k++) level.r = Math.max(level.r, Math.hypot(pos.getX(k), pos.getZ(k)));
    levels.set(y, level);
  }
  if (!levels.size) return g;
  const n = keep.length * 3 + levels.size * sides * 3;
  const out = new BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const size = a.itemSize;
    const arr = new Float32Array(n * size);
    let o = 0;
    for (const t of keep) for (let k = t; k < t + 3; k++) for (let c = 0; c < size; c++) arr[o++] = a.getComponent(k, c);
    for (const [y, level] of levels) {
      for (let s = 0; s < sides; s++) {
        const a0 = (s / sides) * Math.PI * 2;
        const a1 = ((s + 1) / sides) * Math.PI * 2;
        const corners: [number, number][] = [[0, 0], [Math.cos(a1) * level.r, Math.sin(a1) * level.r], [Math.cos(a0) * level.r, Math.sin(a0) * level.r]];
        for (const [x, z] of corners) {
          for (let c = 0; c < size; c++) {
            if (name === 'position') arr[o++] = [x, y, z][c]!;
            else if (name === 'normal') arr[o++] = c === 1 ? 1 : 0;
            else arr[o++] = a.getComponent(level.vertex, c);
          }
        }
      }
    }
    out.setAttribute(name, new BufferAttribute(arr, size));
  }
  const w = swayOf(out);
  const p = out.getAttribute('position');
  for (let i = keep.length * 3; i < n; i++) w.setX(i, RIPPLE + Math.min(RIPPLE_REACH, Math.hypot(p.getX(i), p.getZ(i))));
  return out;
}

const f1 = (n: number): string => n.toFixed(1);

/** Scenery vertex GLSL after `wp` (world position), low tier: a brook's code unpacked and passed on, spray hopping out of the sea and back. */
export const BROOK_VERTEX = `vWater = vec2(0.0);
if (sway > ${f1(BROOK - 0.5)}) {
  vWater = vec2(${f1(BROOK)} + floor(sway - ${f1(BROOK)}) / ${f1(STEPS)}, fract(sway) / 0.98 * ${f1(2 * ACROSS)} - ${f1(ACROSS)});
} else if (sway > ${f1(SPRAY - 0.5)}) {
  vWater.x = sway;
  float wH = fract(uTime * 0.85 + sway);
  transformed.y += 4.4 * wH * (1.0 - wH);
}`;

/** The other tiers: also streams that shimmer sideways and splash crowns that bob. */
export const WATER_VERTEX = `${BROOK_VERTEX}
if (sway > ${WATER_CODE.toFixed(2)} && sway < ${f1(SPRAY - 0.5)}) {
  vWater = vec2(sway, dot(wp.xz, vec2(2.3, 3.1)));
  if (sway > ${f1(SPLASH - 0.5)}) {
    float wK = sway - ${f1(SPLASH)};
    transformed.y += wK * (0.04 + 0.07 * sin(uTime * 7.0 + wp.x * 4.1 + wp.z * 3.7));
  } else if (sway > ${f1(STREAM - 0.5)}) {
    float wF = sway - ${f1(STREAM)};
    transformed.x += sin(uTime * 9.0 + wp.y * 7.0 + wp.z * 2.0) * 0.014 * wF;
    transformed.z += cos(uTime * 8.0 + wp.y * 6.0 + wp.x * 2.0) * 0.014 * wF;
  }
}`;

/** Scenery fragment GLSL among the declarations: the soft noise a brook's foam is cut from. */
export const WATER_PARS = `const vec3 wFoam = vec3(0.88, 0.98, 1.0);
float wHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1, 0)), f.x), mix(wHash(i + vec2(0, 1)), wHash(i + vec2(1, 1)), f.x), f.y);
}`;

/**
 * Scenery fragment GLSL after the colour and atlas, every tier: a brook carries long streaks down its middle and slower foam
 * along its banks, both whitening over the fall, with edges as soft as a pixel is wide so that nothing sparkles from afar; spray is white.
 */
export const BROOK_FRAGMENT = `vec2 wPx = fwidth(vWater);
if (vWater.x > ${f1(BROOK - 0.5)}) {
  float wS = vWater.x - ${f1(BROOK)};
  float wK = vWater.y;
  float wFall = smoothstep(${f1(LIP - 0.5)}, ${f1(LIP + 0.8)}, wS);
  float wSoft = 0.018 + min(0.5, wPx.x * 0.8 + wPx.y * 1.6);
  float wAcross = wK * (1.0 + wFall * 1.2);
  float wLong = wNoise(vec2((wS - uTime * 1.9) * 0.6, wAcross * 4.6 + 3.0)) * 0.6 + wNoise(vec2((wS - uTime * 2.7) * 1.1, wAcross * 7.0 + 11.0)) * 0.4;
  float wStreak = smoothstep(-wSoft, wSoft, wLong - mix(0.6, 0.52, wFall)) * mix(0.36, 0.8, wFall);
  float wEdge = 0.28 * wNoise(vec2((wS - uTime * 1.2) * 1.7, wK > 0.0 ? 5.0 : 9.0));
  float wMix = max(wStreak, 0.9 * smoothstep(-wSoft, wSoft, abs(wK) - 1.0 + wEdge));
  totalEmissiveRadiance += wFoam * wMix * mix(0.2, 0.3, wFall) + diffuseColor.rgb * wFall * 0.35;
  diffuseColor.rgb = mix(diffuseColor.rgb, wFoam, wMix);
} else if (vWater.x > ${f1(SPRAY - 0.5)}) {
  diffuseColor.rgb = wFoam;
  totalEmissiveRadiance += wFoam * 0.6;
}`;

/** The other tiers: also ripple rings running out from their start, light bands falling down streams, flickering splashes; the foam lights itself a little. */
export const WATER_FRAGMENT = `${BROOK_FRAGMENT}
else if (vWater.x > ${WATER_CODE.toFixed(2)}) {
  float wMix;
  float wGlow;
  if (vWater.x < ${f1(STREAM - 0.5)}) {
    float wR = vWater.x - ${f1(RIPPLE)};
    float wK = fract(wR * 1.5 - uTime * 0.5);
    float wRing = smoothstep(0.0, 0.08, wK) * (1.0 - smoothstep(0.08, 0.32, wK));
    wMix = wRing * (0.42 - 0.22 * smoothstep(0.4, 2.0, wR)) + (1.0 - smoothstep(0.0, 0.22, wR)) * (0.3 + 0.12 * sin(uTime * 13.0 + vWater.y * 3.0));
    wMix += 0.04 * sin(vWater.y * 1.7 + uTime * 1.9) + 0.04;
    wGlow = wMix * 0.25;
  } else if (vWater.x < ${f1(SPLASH - 0.5)}) {
    float wF = vWater.x - ${f1(STREAM)};
    float wK = fract(wF * 2.6 - uTime * 2.1 + sin(vWater.y * 2.0) * 0.2);
    wMix = 0.45 + 0.45 * smoothstep(0.0, 0.18, wK) * (1.0 - smoothstep(0.32, 0.75, wK));
    wGlow = 0.1 + wMix * 0.3;
  } else {
    wMix = 0.8 + 0.2 * sin(uTime * 11.0 + vWater.y);
    wGlow = 0.35;
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, wFoam, clamp(wMix, 0.0, 1.0));
  totalEmissiveRadiance += wFoam * wGlow;
}`;

function codeBy(g: BufferGeometry, base: number, y0: number, y1: number): BufferGeometry {
  const pos = g.getAttribute('position');
  const w = swayOf(g);
  for (let i = 0; i < pos.count; i++) w.setX(i, base + Math.min(1, Math.max(0, (pos.getY(i) - y0) / (y1 - y0))));
  return g;
}

function swayOf(g: BufferGeometry): BufferAttribute {
  const have = g.getAttribute('sway');
  if (have instanceof BufferAttribute && have.count === g.getAttribute('position').count) return have;
  const w = new BufferAttribute(new Float32Array(g.getAttribute('position').count), 1);
  g.setAttribute('sway', w);
  return w;
}
