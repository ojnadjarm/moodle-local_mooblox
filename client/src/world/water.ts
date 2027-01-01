import { BufferAttribute, BufferGeometry, Color, DataTexture, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, LinearMipmapNearestFilter, MathUtils, RedFormat, RepeatWrapping, ShaderMaterial, UniformsLib, UniformsUtils, Vector3, Vector4 } from 'three';
import { SURGE_FRONT, SWELL, SWELL_GLSL } from '../sea/swell-shape';
import { sharedPrep } from './build-worker';
import { SHADOW_STRENGTH, SHADOW_TINT, SHADOW_TURN } from './cloud-shadows';
import { AIR } from './climate-look';
import type { Circle } from './layout';
import type { Look } from './look';
import { seaMaps, SHORE_PAD, TILE, TILE_STEEP, waveTile } from './sea-maps';
import { SKY_GLSL } from './sky';
import { TIDE, TIDE_GLSL } from './tide-level';

/** Draw order of the sea: after the boat and its hull cap (`Boat`), so the cap's depth keeps the water out of the hull. */
export const WATER_ORDER = 1;
/** Brightest a water pixel gets: under the high tier's bloom threshold (1.4, post.ts), so a glint never blooms into a cloud. */
export const WATER_MAX = 1.3;
/** Low tier: cells a side of the grid, their size (m; the grid reaches past the haze), and segments of the plain disc round it. */
const GRID = 40;
const GRID_CELL = 5.2;
const RING = 48;
/** Radii (m) of that disc's rings: dense enough that the haze's colour can be told per corner. */
const RINGS = [GRID_CELL * GRID * 0.48, 180, 420, 1500];

/** Rows of waves a metre, and the two readings of the tile that bend them: tiles a metre, and rows a full height moves one. */
const ROW = 0.095;
const SWELLS = { scale: 0.0091, bend: 1.2 };
const CHOP = { scale: 0.027, bend: 0.3 };
/** GLSL: how far a slope of one turns the rows (a metre). */
const steep = (s: { scale: number; bend: number }): string => (s.scale * s.bend * TILE_STEEP).toFixed(4);

/** Vertex GLSL of the sea: the sky of this moment (a storm, an evening) and where a point lies on the turning ring of cloud shadows. */
const SKY_NOW = /* glsl */ `
      #include <fog_pars_vertex>
      uniform vec3 skySeaHorizon, uSky;
      uniform float uShadeSize;
      vec3 skyNow() { return pow(skySeaHorizon, vec3(2.2)); }
      vec3 moodNow() { return mix(vec3(1.0), skyNow() / uSky, 0.85); }
      vec2 shadeSpot(vec2 p) {
        float a = uTime * ${SHADOW_TURN.toFixed(4)};
        return mat2(cos(a), -sin(a), sin(a), cos(a)) * p / uShadeSize + 0.5;
      }`;
/** Vertex GLSL above low, among the declarations and after `world` and `mvPosition` (the swell patch lifts its own surface). */
export const SEA_VERTEX_PARS = /* glsl */ `
      uniform float uTime;${SKY_NOW}
      varying vec3 vWorld, vSky, vMood;
      varying vec2 vShade;`;
export const SEA_VERTEX = /* glsl */ `
        vWorld = world.xyz;
        vSky = skyNow();
        vMood = moodNow();
        vShade = shadeSpot(world.xz);
        #include <fog_vertex>`;

/** GLSL every tier shares: what the sea is read from, and its colour by the distance (m) from a shore. */
const SEA = /* glsl */ `
      uniform float uTime;
      uniform vec4 uShoreAt;
      uniform sampler2D uShore, uShade, uWaves;
      uniform vec3 uShallow, uMid, uDeep, uFoam, uGlint, uSun, uShadowTint;
      // How far the clouds have closed, how hard the wind drives the waves over a fair day's.
      uniform vec2 uAir;
      const vec2 WIND = vec2(0.809, 0.588);
      const vec3 SAND = vec3(0.90, 0.78, 0.52);
      float shoreAt(vec2 p) { return texture2D(uShore, (p - uShoreAt.xy) * uShoreAt.z + 0.5).r; }
      vec3 depthColour(float shore) {
        vec3 c = mix(mix(uShallow, uMid, smoothstep(3.0, 15.0, shore)), uDeep, smoothstep(10.0, 29.0, shore));
        return mix(c, SAND, 0.42 * (1.0 - smoothstep(0.0, 4.5, shore)));
      }
      vec3 shaded(vec3 c, float cloud, float shore) {
        return mix(c, c * uShadowTint, cloud * (1.0 - uAir.x) * smoothstep(5.0, 18.0, shore) * ${SHADOW_STRENGTH.toFixed(2)});
      }`;

/** GLSL: a stroke along the front of a wave: `u` 0 to 1 back from its front, `wide` as wide, `px` a pixel. */
const STROKE = /* glsl */ `
      float stroke(float u, float wide, float px) {
        float off = abs(fract(u - wide * 0.5 + 0.5) - 0.5);
        return clamp((wide * 0.5 - off) / px + 0.5, 0.0, 1.0) * min(1.0, wide / px);
      }`;

/**
 * Crests as brush strokes. Waves run with the wind in rows; where a set of them stands high the front edge is inked, white and
 * swelling to its middle, turquoise light behind it and a dark hollow before it, and it tapers off again as the set passes. In
 * the calm between sets the same rows roll on as tone alone. Near a shore they turn to it, grow and break into lace.
 */
const WAVES = /* glsl */ `${STROKE}
      vec3 seaColour(vec2 p, float shore, vec3 view, float cloud, float grain, out float luck) {
        vec4 a = texture2D(uWaves, p * ${SWELLS.scale} + uTime * vec2(0.0065, 0.0047));
        vec4 b = texture2D(uWaves, vec2(p.y, -p.x) * ${CHOP.scale} + uTime * vec2(0.0105, -0.0160));
        float lace = texture2D(uWaves, p * 0.125 - WIND * uTime * 0.08).a;
        luck = lace;
        float open = smoothstep(9.0, 17.0, shore);
        vec3 col = depthColour(shore + (a.r - 0.5) * 6.0 * open);
        // Rows of the open sea; one that bends too far off the wind loses its ink before it can hook.
        float row = dot(p, WIND) * ${ROW} + (a.r - 0.5) * ${SWELLS.bend} + (b.r - 0.5) * ${CHOP.bend} - uTime * 0.21;
        vec2 run = WIND * ${ROW} + (a.gb - 0.5) * ${steep(SWELLS)} + vec2(0.5 - b.b, b.g - 0.5) * ${steep(CHOP)};
        float pace = length(run);
        float px = fwidth(row) * 1.1 + 1e-4;
        float calm = open * (1.0 - smoothstep(0.12, 0.45, px));
        float set = smoothstep(0.50, 0.74, a.r * 0.35 + b.r * 0.65 + 0.13 * uAir.y) * calm * smoothstep(0.60, 0.86, dot(run, WIND) / pace);
        float u = fract(-row);
        // As wide in metres wherever the bends stretch a row.
        float dense = clamp(pace / ${ROW}, 0.2, 1.4);
        float foam = stroke(u, set * (0.105 - 0.055 * lace) * dense, px);
        foam = max(foam, smoothstep(0.1, 0.6, set) * (1.0 - smoothstep(0.0, 0.06 + px, lace - 0.56 + u * 1.5 / dense)) * min(1.0, u / px) * 0.50);
        calm *= 1.0 - set;
        float body = set * (exp(-u * 5.0) * 0.85 - smoothstep(0.62, 1.0, u) * 0.75) + calm * (exp(-u * 4.0) * 0.34 - smoothstep(0.60, 1.0, u) * 0.30);
        // Small ones between them, a little across the wind.
        float row2 = dot(p, vec2(0.94, 0.34)) * 0.27 + (b.r - 0.5) * 0.8 + (a.r - 0.5) * 1.2 - uTime * 0.38;
        float px2 = fwidth(row2) * 0.75 + 1e-4;
        float set2 = smoothstep(0.54, 0.74, b.g * 0.7 + a.b * 0.3 + 0.10 * uAir.y) * calm * (1.0 - smoothstep(0.10, 0.36, px2));
        float u2 = fract(-row2);
        foam = max(foam, stroke(u2, set2 * 0.075, px2) * 0.6);
        body += set2 * (exp(-u2 * 4.0) * 0.40 - smoothstep(0.7, 1.0, u2) * 0.30);
        if (shore < 17.0) {
          // Surf: the rows follow the shore, thicken as they come and come apart in lace.
          float in1 = 1.0 - smoothstep(9.0, 16.0, shore);
          float row3 = -shore * 0.19 + (b.r - 0.5) * 0.5 + (a.r - 0.5) * 0.9 - uTime * 0.20;
          float px3 = fwidth(row3) * 1.3 + 1e-4;
          float u3 = fract(-row3);
          float set3 = in1 * smoothstep(0.30, 0.62, b.r * 0.6 + a.b * 0.4 + 0.22 * (1.0 - smoothstep(2.0, 9.0, shore)));
          float torn = smoothstep(9.0, 1.5, shore);
          foam = max(foam, stroke(u3, set3 * mix(0.10, 0.20, torn) * (1.0 - 0.35 * lace), px3) * 0.95);
          foam = max(foam, smoothstep(0.1, 0.5, set3) * torn * (1.0 - smoothstep(0.0, 0.06 + px3, lace - 0.58 + u3 * 0.62)) * min(1.0, u3 / px3) * 0.80);
          body += set3 * (exp(-u3 * 4.0) * 0.55 - smoothstep(0.66, 1.0, u3) * 0.35);
          foam = max(foam, 1.0 - smoothstep(0.2, 0.5 + grain, shore - 0.25 - (b.r - 0.5) * 1.2 - 0.25 * sin(uTime * 0.9 + a.r * 14.0)));
        }
        col = body > 0.0 ? mix(col, mix(uShallow, uMid, 0.25), min(body, 1.0) * 0.62) : col * (1.0 + body * vec3(0.55, 0.42, 0.26));
        col = shaded(col, cloud, shore) * vMood;
        vec2 tilt = (a.gb - 0.5) * 0.25 + WIND * body * 0.10;
        vec3 n = normalize(vec3(-tilt.x, 1.0, -tilt.y));
        float graze = 1.0 - max(dot(view, n), 0.0);
        graze *= graze;
        col = mix(col, vSky, graze * graze * 0.45);
        float lobe = pow(clamp(dot(n, normalize(view + uSun)), 0.0, 1.0), 120.0);
        col += uGlint * lobe * 0.07 * (1.0 - cloud) * (1.0 - uAir.x) * open * vMood;
        return mix(col, uFoam * vMood, foam * (1.0 - 0.35 * cloud * open));
      }`;

/** The sea of every tier but low, soft against the angular islands, all of it read from one tile of waves (`setWaterIslands` fills it in). */
export function waterMaterial(look: Look): ShaderMaterial {
  return seaMaterial(look, /* glsl */ `${SEA_VERTEX_PARS}
      ${TIDE_GLSL}
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        if (uTide.w > 0.0) world.y -= uTide.w * tideMask(tideAt(world.xz));
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        ${SEA_VERTEX}
      }`, /* glsl */ `
      #include <fog_pars_fragment>${SEA}${TIDE_GLSL}
      varying vec3 vWorld, vSky, vMood;
      varying vec2 vShade;${WAVES}
      void main() {
        vec2 p = vWorld.xz;
        float grain = length(fwidth(p));
        float luck;
        vec3 eye = cameraPosition - vWorld;
        float far = length(eye);
        float shore = shoreAt(p);
        if (uTide.w > 0.0) shore = tideShore(tideAt(p), vWorld.y, shore);
        vec3 col = seaColour(p, shore, eye / far, texture2D(uShade, vShade).r, grain, luck);
        col = min(col, vec3(${WATER_MAX.toFixed(2)}));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(vSky, 1.0)).rgb, smoothstep(60.0, 700.0, far) * 0.75);
      }`);
}

/**
 * Low-tier water, with `lowWaterGeometry`: the same waves, over a grid round the clear water in the haze. Colour, tone mapping
 * and haze are worked out per corner, for the screen (this tier has no post chain), and so is where each point lies on its wave;
 * a pixel bends that by one reading of the waves and looks its ink up in `strokeTile`. With `SURGE` defined it inks the storm's crests too.
 */
export function lowWaterMaterial(look: Look): ShaderMaterial {
  const m = seaMaterial(look, /* glsl */ `${SEA}${TIDE_GLSL}${SKY_NOW}${SWELL_GLSL}
      #include <tonemapping_pars_fragment>
      ${SKY_GLSL.replace('skySeaHorizon, ', '')}
      uniform vec3 hazeCentre;
      uniform float fogNear, fogFar;
      varying vec3 vPaint, vFoam;
      varying vec4 vInk;
      varying vec2 vChop;
      varying float vRim;
      const float CELL = ${GRID_CELL.toFixed(2)};
      vec3 screen(vec3 c) { return mix(1.055 * pow(c, vec3(0.41666)) - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
      void main() {
        vec3 world = vec3(position.x + floor(hazeCentre.x / CELL + 0.5) * CELL, position.y, position.z + floor(hazeCentre.z / CELL + 0.5) * CELL);
        vec2 p = world.xz;
        float shore = shoreAt(p);
        if (uTide.w > 0.0) {
          vec2 t = tideAt(p);
          world.y -= uTide.w * tideMask(t);
          shore = tideShore(t, world.y, shore);
        }
        // The foam that laps at the beach: over 0 within half a metre of it.
        vRim = 1.9 - shore * 3.3;
        float swell = surge(p);
        float fade = (1.0 - smoothstep(0.55, 0.95, length(p - uSwell.xy) / ${SWELL.radius.toFixed(1)})) * smoothstep(${(SWELL.shoreIn - SHORE_PAD).toFixed(1)}, ${(SWELL.shoreOut - SHORE_PAD).toFixed(1)}, shore);
        vSurge.y *= fade;
        world.y += uSwell.z * fade * swell;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        float fog = smoothstep(fogNear, fogFar, length(world.xz - hazeCentre.xz));
        vec3 eye = cameraPosition - world;
        float far = length(eye);
        vec3 haze = fog > 0.0 ? screen(pow(skyColour(-eye / far), vec3(2.2))) : vec3(0.0);
        vChop = vec2(p.y, -p.x) * ${CHOP.scale} + fract(uTime * vec2(0.0105, -0.0160));
        vPaint = haze;
        vFoam = vec3(0.0);
        vInk = vec4(0.0);
        if (fog >= 1.0) return;
        float bend = texture2D(uWaves, p * ${SWELLS.scale} + uTime * vec2(0.0065, 0.0047)).r - 0.5;
        float grain = far * far / (max(eye.y, 0.5) * 900.0);
        // Along the row and across the stroke tile, for the open sea (xy) and for the surf (zw); neither has any ink where they meet.
        float open = smoothstep(9.0, 17.0, shore) * 2.0 - 1.0;
        float calm = (1.0 - smoothstep(1.2, 4.5, grain)) * (1.0 - smoothstep(0.6, 1.0, fog));
        vInk = vec4(
          fract(uTime * 0.21) - dot(p, WIND) * ${ROW} - bend * ${SWELLS.bend}, 0.5 * (bend * 0.35 - 0.5 + clamp(open, 0.0, 1.0) * calm * (1.0 + 0.13 * uAir.y)),
          fract(uTime * 0.20) + shore * 0.19 - bend * ${(SWELLS.bend * 0.4).toFixed(2)}, 1.0 - 0.5 * (bend * 0.35 - 0.5 + clamp(-open, 0.0, 1.0) * (1.12 - smoothstep(0.6, 1.0, fog))));
        vec3 mood = moodNow(), sky = skyNow();
        float graze = 1.0 - eye.y / far;
        graze *= graze;
        vec3 base = mix(shaded(depthColour(shore), texture2D(uShade, shadeSpot(p)).r, shore) * mood, sky, graze * graze * 0.42);
        // Dark hollows and lit backs, as the sun shades the big waves on the other tiers.
        base *= mix(1.0, 0.76 + 0.40 * swell, fade * smoothstep(0.1, 0.4, uSwell.z));
        vPaint = screen(NeutralToneMapping(base));
        vPaint = mix(vPaint, haze, fog);
        // Foam is what it adds to the paint; the light behind a wave is a teal share of it.
        vFoam = mix(screen(NeutralToneMapping(uFoam * mood)), haze, fog) - vPaint;
      }`, /* glsl */ `
      uniform sampler2D uWaves, uStroke;
      varying vec3 vPaint, vFoam;
      varying vec4 vInk;
      varying vec2 vChop;
      varying float vRim;
      #ifdef SURGE
      varying vec2 vSurge;
      #endif
      void main() {
        float b = texture2D(uWaves, vChop).r - 0.5;
        vec4 ink = texture2D(uStroke, (vRim > ${(1.9 - 13 * 3.3).toFixed(1)} ? vInk.zw : vInk.xy) + b * vec2(${(-CHOP.bend * 0.8).toFixed(2)}, 0.325));
        float foam = max(ink.r * ${(1 + HOLLOW).toFixed(2)} - ${HOLLOW.toFixed(2)}, min(vRim + b * 4.0, 1.0));
        #ifdef SURGE
        if (vSurge.y > 0.0) foam = max(foam, texture2D(uStroke, vec2(${SURGE_FRONT} - vSurge.x + b * 0.05, vSurge.y * 0.125 + 0.225)).r * ${(1 + HOLLOW).toFixed(2)} - ${HOLLOW.toFixed(2)});
        #endif
        gl_FragColor = vec4(vPaint + vFoam * (foam + vec3(0.02, 0.26, 0.17) * ink.g), 1.0);
      }`);
  m.uniforms['uStroke'] = { value: strokeTile() };
  return m;
}

/** Texels of the low tier's stroke: along a row (it repeats), and across it (`strokeTile`). */
const STROKE_TILE = [128, 128] as const;
/** How dark the hollow before a wave is on the low tier: ink below none. */
const HOLLOW = 0.2;

/**
 * The waves of `WAVES` seen across, for the low tier: their ink from `HOLLOW` below none (r) and the light behind their front (g).
 * From the bottom up to the middle a wave of the open sea grows from nothing through the calm's tone to full ink, from the top
 * down one of the surf.
 */
function strokeTile(): DataTexture {
  const [n, rows] = STROKE_TILE;
  const smooth = MathUtils.smoothstep;
  const px = new Uint8Array(n * rows * 4);
  for (let k = 0; k < n * rows; k++) {
    const u = ((k % n) + 0.5) / n;
    const across = (Math.floor(k / n) + 0.5) / rows;
    const v = 1 - Math.abs(1 - 2 * across);
    const set = smooth(v, 0.47, 0.7);
    const body = smooth(v, 0.02, 0.1) * (0.35 + 0.65 * set);
    const ink = Math.min(1, Math.max(0, ((across < 0.5 ? 0.085 : 0.2) * set - u) * n + 0.5)) * set ** 0.25;
    const light = body * (1 - smooth(u, 0, 0.45)) * (1 - ink);
    px.set([((ink + HOLLOW * (1 - body * smooth(u, 0.62, 1))) / (1 + HOLLOW)) * 255, light * 255], k * 4);
  }
  const t = new DataTexture(px, n, rows);
  t.wrapS = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapNearestFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/** Grid of the low tier's sea at height y, and a plain disc from its rim to the horizon. */
export function lowWaterGeometry(y: number): BufferGeometry {
  const side = GRID + 1;
  const n = side * side;
  const pos = new Float32Array((n + RINGS.length * RING) * 3);
  const index: number[] = [];
  for (let k = 0; k < n; k++) pos.set([((k % side) - GRID / 2) * GRID_CELL, y, (Math.floor(k / side) - GRID / 2) * GRID_CELL], k * 3);
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const a = j * side + i;
      index.push(a, a + side, a + 1, a + 1, a + side, a + side + 1);
    }
  }
  const at = (r: number, k: number): number => n + r * RING + (k % RING);
  for (const [r, radius] of RINGS.entries()) {
    for (let k = 0; k < RING; k++) {
      const a = (k / RING) * Math.PI * 2;
      pos.set([Math.cos(a) * radius, y, Math.sin(a) * radius], at(r, k) * 3);
      if (r) index.push(at(r - 1, k), at(r - 1, k + 1), at(r, k + 1), at(r - 1, k), at(r, k + 1), at(r, k));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

/** The sea round island `c` at height y while the tide is out, above low: fine enough round it to slope, and plain from there to the horizon. */
export function tideWaterGeometry(c: Circle, y: number): BufferGeometry {
  const [n, rings] = [60, [0, c.radius - 1, ...[6, 14, 22, 30, 38, 46, 54, 62, 70, 79].map((d) => c.radius + d), 1900]];
  const pos = [c.x, y, c.z];
  const index: number[] = [];
  const at = (r: number, k: number): number => (r ? 1 + (r - 1) * n + (k % n) : 0);
  for (let r = 1; r < rings.length; r++) for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    pos.push(c.x + Math.cos(a) * rings[r]!, y, c.z + Math.sin(a) * rings[r]!);
    index.push(at(r - 1, k), at(r, k + 1), at(r, k));
    if (r > 1) index.push(at(r - 1, k), at(r - 1, k + 1), at(r, k + 1));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  return g;
}

function seaMaterial(look: Look, vertexShader: string, fragmentShader: string): ShaderMaterial {
  const m = new ShaderMaterial({
    fog: true,
    defines: { HAZE_PER_PIXEL: '' },
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        uTime: { value: 0 },
        uShoreAt: { value: new Vector4() },
        uShadeSize: { value: 1 },
        uShallow: { value: new Color(look.water.shallow) },
        uMid: { value: new Color(look.water.mid) },
        uDeep: { value: new Color(look.water.deep) },
        uFoam: { value: new Color(look.water.foam) },
        uGlint: { value: new Color(look.water.glint) },
        uSky: { value: new Color(look.sky.seaHorizon) },
        uSun: { value: new Vector3(...look.sun.dir).normalize() },
        uShadowTint: { value: new Vector3(...SHADOW_TINT) },
        uSwell: { value: new Vector4() },
        uSwellTime: { value: 0 },
        uWaves: { value: null },
        uShade: { value: null },
        uShore: { value: null },
      },
    ]),
    vertexShader,
    fragmentShader,
  });
  m.uniforms['uAir'] = AIR;
  Object.assign(m.uniforms, TIDE);
  return m;
}

/**
 * Sets the shores a sea breaks on to `islands`: at the start, and when a course gained or lost islands. Its maps are drawn in the
 * build worker (inline without one), and the sea shows them once this resolves.
 */
export async function setWaterIslands(m: ShaderMaterial, islands: readonly Circle[], low: boolean): Promise<void> {
  const ask = (asked.get(m) ?? 0) + 1;
  asked.set(m, ask);
  const prep = sharedPrep();
  const [waves, maps] = await Promise.all([prep?.waves(), prep?.seaMaps(islands)]).catch(() => []);
  if (asked.get(m) !== ask) return;
  const { shore, shade } = maps ?? seaMaps(islands);
  const u = m.uniforms;
  if (!u['uWaves']!.value) {
    const t = new DataTexture(waves ?? waveTile(), TILE, TILE);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.magFilter = LinearFilter;
    t.minFilter = low ? LinearMipmapNearestFilter : LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = low ? 1 : 4;
    t.needsUpdate = true;
    u['uWaves']!.value = t;
    // The clouds keep their course when an island comes or goes.
    u['uShade']!.value = smoothMap(new DataTexture(shade.px, shade.side, shade.side, RedFormat));
    u['uShadeSize']!.value = shade.size;
  }
  (u['uShore']!.value as DataTexture | null)?.dispose();
  u['uShore']!.value = smoothMap(new DataTexture(shore.px, shore.side, shore.side, RedFormat, HalfFloatType));
  (u['uShoreAt']!.value as Vector4).set(shore.x, shore.z, 1 / shore.size, 0);
}

/** How often each sea was given islands: only the last ones count. */
const asked = new WeakMap<ShaderMaterial, number>();

function smoothMap(t: DataTexture): DataTexture {
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
