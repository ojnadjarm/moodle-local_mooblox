import { BufferAttribute, BufferGeometry, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, LinearMipmapNearestFilter, RedFormat, RepeatWrapping, ShaderMaterial, UniformsLib, UniformsUtils, Vector3, Vector4 } from 'three';
import { SHADOW_STRENGTH, SHADOW_TINT, SHADOW_TURN, shadowMap } from './cloud-shadows';
import type { Circle } from './layout';
import type { Look } from './look';
import { seededRandom } from './random';
import { SKY_GLSL } from './sky';

/** How far past an island's circle its shore lies (m). */
export const SHORE_PAD = 1.6;
/** Draw order of the sea: after the boat and its hull cap (`Boat`), so the cap's depth keeps the water out of the hull. */
export const WATER_ORDER = 1;
/** Brightest a water pixel gets: under the high tier's bloom threshold (1.4, post.ts), so a glint never blooms into a cloud. */
export const WATER_MAX = 1.3;
/** The shore map: texels a side, and how far out from a shore (m) it tells the distance. */
const SHORE_MAP = 256;
const SHORE_FAR = 30;
/** The wave tile: texels a side, how many waves make its swell and how many cells its foam's lace has a side. */
const TILE = 256;
const TILE_WAVES = 18;
const LACE = 9;
/** Low tier: cells a side of the grid, their size (m; the grid reaches past the haze), and segments of the plain disc round it. */
const GRID = 46;
const GRID_CELL = 4.6;
const RING = 48;
/** Radii (m) of that disc's rings: dense enough that the haze's colour can be told per corner. */
const RINGS = [GRID_CELL * GRID * 0.48, 180, 420, 1500];

/** T3280, two rough looks to choose from: `?water=drawn` the lively sea with drawn crests, else the clear one. */
export type WaterStyle = 'clear' | 'drawn';
const STYLE: WaterStyle = new URLSearchParams(globalThis.location?.search ?? '').get('water') === 'drawn' ? 'drawn' : 'clear';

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

/** Low tier's big waves until `liftSea` (sea/swell.ts) fills them in: their height (m) at a point, and the foam that high. */
export const NO_SWELL = 'float swellAt(vec2 p) { return 0.0; }\n      float whitecap(float lift) { return 0.0; }';

/** GLSL every tier shares: what the sea is read from, and its colour by the distance (m) from a shore. */
const SEA = /* glsl */ `
      uniform float uTime;
      uniform vec4 uShoreAt;
      uniform sampler2D uShore, uShade, uWaves;
      uniform vec3 uShallow, uMid, uDeep, uFoam, uGlint, uSun, uShadowTint;
      const vec3 SAND = vec3(0.90, 0.78, 0.52);
      float shoreAt(vec2 p) { return texture2D(uShore, (p - uShoreAt.xy) * uShoreAt.z + 0.5).r; }
      vec3 depthColour(float shore) {
        vec3 c = mix(mix(uShallow, uMid, smoothstep(3.0, 15.0, shore)), uDeep, smoothstep(10.0, 29.0, shore));
        return mix(c, SAND, 0.42 * (1.0 - smoothstep(0.0, 4.5, shore)));
      }
      vec3 shaded(vec3 c, float cloud, float shore) {
        return mix(c, c * uShadowTint, cloud * smoothstep(5.0, 18.0, shore) * ${SHADOW_STRENGTH.toFixed(2)});
      }`;

/**
 * Look "clear": glassy swells that carry the sky on their backs in long soft ribbons, over water you can see down through: the
 * sand, its dark weed beds and the light that wanders over them lie below the surface and slide against it. One thin wave at a
 * time washes in, leaves its lace on the shallows and is drawn back.
 */
const CLEAR = /* glsl */ `
      vec3 seaColour(vec2 p, float shore, vec3 view, float cloud, float grain, out float luck) {
        vec2 q = vec2(dot(p, vec2(0.809, 0.588)), dot(p, vec2(-0.588, 0.809)));
        vec4 a = texture2D(uWaves, q * vec2(0.0170, 0.0090) - uTime * vec2(0.0270, 0.0015));
        vec4 b = texture2D(uWaves, q * vec2(0.0520, 0.0370) + vec2(0.37, 0.61) - uTime * vec2(0.0330, -0.0060));
        vec2 tilt = vec2((a.g - 0.5) * 0.30 + (b.g - 0.5) * 0.24, (a.b - 0.5) * 0.10 + (b.b - 0.5) * 0.10);
        luck = b.a;
        vec3 col = depthColour(shore + (a.r - 0.5) * 7.0 * smoothstep(3.0, 14.0, shore));
        float near = 1.0 - smoothstep(13.0, 22.0, shore);
        float open = smoothstep(8.0, 20.0, shore);
        if (open > 0.0) {
          // Swells: the deep in their hollows, the shallows' colour on their backs, and threads of light that swell and thin as they cross them.
          col = mix(col, uDeep * vec3(0.70, 0.80, 0.95), (1.0 - smoothstep(0.34, 0.52, a.r)) * 0.50 * open);
          col = mix(col, mix(uMid, uShallow, 0.30), smoothstep(0.50, 0.72, a.r) * 0.55 * open);
          float web = b.r * 0.62 + texture2D(uWaves, q.yx * vec2(0.093, 0.071) + uTime * vec2(0.012, -0.019)).r * 0.38 - 0.5;
          float wide = 0.004 + 0.026 * smoothstep(0.40, 0.72, a.r);
          float soft = 0.014 + grain * 0.13;
          float thread = (1.0 - smoothstep(wide, wide + soft, abs(web))) * min(1.0, (wide + 0.012) / soft);
          col = mix(col, mix(uShallow, vSky, 0.45), thread * 0.42 * open);
        }
        if (near > 0.0) {
          // The bed, seen through the surface: further off its spot the deeper it lies and the more the water leans.
          vec2 bed = p - view.xz / max(view.y, 0.25) * min(shore * 0.11, 1.7) + tilt * 2.0;
          vec4 c = texture2D(uWaves, bed * 0.047 + 0.31);
          float weed = smoothstep(0.55, 0.60, c.r) * smoothstep(3.0, 7.0, shore);
          col = mix(col, uDeep * vec3(0.55, 0.95, 0.72), weed * near * 0.40);
          vec4 e = texture2D(uWaves, bed * 0.071 + uTime * vec2(0.010, -0.013));
          float net = 1.0 - smoothstep(0.0, 0.055 + grain * 0.12, abs(e.r - 0.5 - (c.g - 0.5) * 0.6));
          col += vec3(0.95, 1.0, 0.80) * net * near * (1.0 - weed) * 0.20 / (1.0 + grain * 3.0);
        }
        col = shaded(col, cloud, shore) * vMood;
        vec3 n = normalize(vec3(-tilt.x, 1.0, -tilt.y));
        float face = max(dot(view, n), 0.0);
        float up = 2.0 * face * n.y - view.y;
        float graze = 1.0 - face;
        vec3 sky = mix(vSky, vSky * vec3(0.42, 0.74, 1.02), smoothstep(0.10, 0.62, up));
        col = mix(col, sky, clamp(0.05 + graze * graze * graze * 0.62, 0.0, 1.0));
        float lobe = pow(clamp(dot(n, normalize(view + uSun)), 0.0, 1.0), 220.0);
        col += uGlint * lobe * 0.42 * (1.0 - cloud) * smoothstep(2.0, 8.0, shore) * vMood;
        if (shore < 8.0) {
          // One wave: its front runs in, thins out on the sand, and the lace it leaves slides back and melts.
          float s = fract(uTime * 0.125 + a.r * 1.6);
          float front = mix(6.5, 0.25, smoothstep(0.0, 0.62, s)) + (b.r - 0.5) * 1.6;
          float soft = grain + 0.05;
          float behind = shore - front;
          float lace = texture2D(uWaves, p * 0.120 + tilt * 0.3 + vec2(0.0, uTime * 0.004)).a;
          float line = smoothstep(-soft, soft, behind) * (1.0 - smoothstep(0.10, 0.55, behind)) * smoothstep(0.05, 0.35, s) * (1.0 - smoothstep(0.62, 0.80, s));
          float left = smoothstep(-soft, soft, behind) * (1.0 - smoothstep(0.3, 3.2, behind)) * (1.0 - smoothstep(0.0, 0.10, lace - 0.52 + 0.34 * smoothstep(0.0, 3.0, behind) + 0.2 * smoothstep(0.62, 1.0, s))) * smoothstep(0.2, 0.5, s) * (1.0 - smoothstep(0.70, 1.0, s));
          float rim = 1.0 - smoothstep(0.18, 0.45 + soft, shore - 0.12 - (b.r - 0.5) * 0.5);
          col = mix(col, uFoam * vMood, max(max(line * 0.92, left * 0.62), rim * 0.85));
        }
        return col;
      }`;

/**
 * Look "drawn": crests as brush strokes. Waves run with the wind in bent rows; where a set of them stands high the front edge
 * is inked, white and swelling to its middle, turquoise light behind it and a dark hollow before it, and it tapers off again as
 * the set passes. Near a shore the rows turn to it, grow and break into lace.
 */
const DRAWN = /* glsl */ `
      /** A stroke along the front of a wave: \`u\` 0 to 1 back from its front, \`wide\` as wide, \`px\` a pixel. */
      float stroke(float u, float wide, float px) {
        float off = abs(fract(u - wide * 0.5 + 0.5) - 0.5);
        return clamp((wide * 0.5 - off) / px + 0.5, 0.0, 1.0) * min(1.0, wide / px);
      }
      vec3 seaColour(vec2 p, float shore, vec3 view, float cloud, float grain, out float luck) {
        const vec2 WIND = vec2(0.809, 0.588);
        vec4 a = texture2D(uWaves, p * 0.0091 + uTime * vec2(0.0065, 0.0047));
        vec4 b = texture2D(uWaves, vec2(p.y, -p.x) * 0.0270 + uTime * vec2(0.0105, -0.0160));
        float lace = texture2D(uWaves, p * 0.125 - WIND * uTime * 0.08).a;
        luck = lace;
        float open = smoothstep(9.0, 17.0, shore);
        vec3 col = depthColour(shore + (a.r - 0.5) * 6.0 * open);
        // Rows of the open sea.
        float row = dot(p, WIND) * 0.095 + (a.r - 0.5) * 1.7 + (b.r - 0.5) * 0.42 - uTime * 0.21;
        float px = fwidth(row) * 1.1 + 1e-4;
        float set = smoothstep(0.50, 0.74, a.r * 0.35 + b.r * 0.65) * open * (1.0 - smoothstep(0.22, 0.60, px));
        float u = fract(-row);
        // As wide in metres wherever the bends stretch a row.
        float dense = clamp(length(WIND * 0.095 + (a.gb - 0.5) * 0.35 + vec2(0.5 - b.b, b.g - 0.5) * 0.25) * 10.5, 0.2, 1.4);
        float foam = stroke(u, set * (0.105 - 0.055 * lace) * dense, px);
        foam = max(foam, smoothstep(0.1, 0.6, set) * (1.0 - smoothstep(0.0, 0.06 + px, lace - 0.56 + u * 1.5 / dense)) * min(1.0, u / px) * 0.50);
        float body = set * (exp(-u * 5.0) * 0.85 - smoothstep(0.62, 1.0, u) * 0.75);
        // Small ones between them, a little across the wind.
        float row2 = dot(p, vec2(0.94, 0.34)) * 0.27 + (b.r - 0.5) * 1.5 + (a.r - 0.5) * 1.6 - uTime * 0.38;
        float px2 = fwidth(row2) * 0.75 + 1e-4;
        float set2 = smoothstep(0.54, 0.74, b.g * 0.7 + a.b * 0.3) * open * (1.0 - smoothstep(0.2, 0.5, px2)) * (1.0 - set);
        float u2 = fract(-row2);
        foam = max(foam, stroke(u2, set2 * 0.075, px2) * 0.6);
        body += set2 * (exp(-u2 * 4.0) * 0.40 - smoothstep(0.7, 1.0, u2) * 0.30);
        if (shore < 17.0) {
          // Surf: the rows follow the shore, thicken as they come and come apart in lace.
          float in1 = 1.0 - smoothstep(9.0, 16.0, shore);
          float row3 = -shore * 0.19 + (b.r - 0.5) * 0.7 + (a.r - 0.5) * 0.9 - uTime * 0.20;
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
        col += uGlint * lobe * 0.07 * (1.0 - cloud) * open * vMood;
        return mix(col, uFoam * vMood, foam * (1.0 - 0.35 * cloud * open));
      }`;

/** The sea of every tier but low, soft against the angular islands: `STYLE` picks its look, all of it read from one tile of waves. */
export function waterMaterial(look: Look, islands: readonly Circle[], style: WaterStyle = STYLE): ShaderMaterial {
  return seaMaterial(look, islands, /* glsl */ `${SEA_VERTEX_PARS}
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        ${SEA_VERTEX}
      }`, /* glsl */ `
      #include <fog_pars_fragment>${SEA}
      varying vec3 vWorld, vSky, vMood;
      varying vec2 vShade;${style === 'drawn' ? DRAWN : CLEAR}
      void main() {
        vec2 p = vWorld.xz;
        float grain = length(fwidth(p));
        float luck;
        vec3 eye = cameraPosition - vWorld;
        float far = length(eye);
        vec3 col = seaColour(p, shoreAt(p), eye / far, texture2D(uShade, vShade).r, grain, luck);
        col = min(col, vec3(${WATER_MAX.toFixed(2)}));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(vSky, 1.0)).rgb, smoothstep(60.0, 700.0, far) * 0.75);
      }`);
}

/** Low tier, where each corner reads its swell: the wide waves of both looks, too slow to need a pixel. */
const LOW_SWELL = {
  clear: 'texture2D(uWaves, vec2(dot(p, vec2(0.809, 0.588)), dot(p, vec2(-0.588, 0.809))) * vec2(0.0130, 0.0080) - uTime * vec2(0.0207, 0.0013)).r',
  drawn: 'texture2D(uWaves, p * 0.0091 + uTime * vec2(0.0065, 0.0047)).r',
};
/** Low tier, per pixel, one read: `clear` the threads of light on their swells, and the wave that washes in. */
const CLEAR_LOW = /* glsl */ `
        float b = texture2D(uWaves, vec2(dot(vSpot, vec2(0.0421, 0.0306)), dot(vSpot, vec2(-0.0218, 0.0299))) + uTime * vec2(-0.0330, 0.0060)).r - 0.5;
        float wide = 0.006 + 0.034 * smoothstep(0.40, 0.72, vSwell);
        float soft = 0.014 + vGrain * 0.13;
        vec3 col = vPaint + vLift * (smoothstep(0.36, 0.70, vSwell) * 0.75 + (1.0 - smoothstep(wide, wide + soft, abs(b))) * min(1.0, (wide + 0.012) / soft) * 0.75);
        float foam = 0.0;
        if (vShore < 8.0) {
          float s = fract(uTime * 0.125 + vSwell * 1.6);
          float behind = vShore - mix(6.5, 0.25, smoothstep(0.0, 0.62, s)) - b * 1.6;
          foam = smoothstep(-0.08, 0.08, behind) * (1.0 - smoothstep(0.10, 0.60, behind)) * smoothstep(0.05, 0.35, s) * (1.0 - smoothstep(0.62, 0.80, s));
          foam = max(foam, 1.0 - smoothstep(0.2, 0.5, vShore - 0.12 - b * 0.5));
        }`;
/** Low tier: `drawn`, the big rows and the surf without their small ones and lace. */
const DRAWN_LOW = /* glsl */ `
        float b = texture2D(uWaves, vec2(vSpot.y, -vSpot.x) * 0.0270 + uTime * vec2(0.0105, -0.0160)).r - 0.5;
        bool surf = vShore < 12.0;
        float open = smoothstep(9.0, 17.0, vShore);
        float bend = (vSwell - 0.5) * 1.7 + b * 0.42;
        float row = surf ? bend * 0.4 - vShore * 0.19 - uTime * 0.20 : bend + dot(vSpot, vec2(0.0769, 0.0559)) - uTime * 0.21;
        float px = 0.02 + vGrain * 0.1;
        float set = smoothstep(-0.03, 0.20, (vSwell - 0.5) * 0.35 + b * 0.65 + 0.12 * (1.0 - open)) * abs(open * 2.0 - 1.0) * (1.0 - smoothstep(0.22, 0.60, px));
        float u = fract(-row);
        float wide = set * (surf ? 0.22 : 0.11);
        float off = abs(fract(u - wide * 0.5 + 0.5) - 0.5);
        float foam = clamp((wide * 0.5 - off) / px + 0.5, 0.0, 1.0) * min(1.0, wide / px);
        vec3 col = vPaint + vLift * set * (1.0 - smoothstep(0.0, 0.45, u) - smoothstep(0.62, 1.0, u) * 0.6);
        if (surf) foam = max(foam, 1.0 - smoothstep(0.2, 0.5, vShore - 0.25 - b * 1.2));`;

/**
 * Low-tier water, with `lowWaterGeometry`: the same waves, over a grid round the clear water in the haze. Colour, tone mapping
 * and haze are worked out per corner, for the screen (this tier has no post chain); a pixel adds the waves and the foam.
 */
export function lowWaterMaterial(look: Look, islands: readonly Circle[], style: WaterStyle = STYLE): ShaderMaterial {
  return seaMaterial(look, islands, /* glsl */ `${SEA}${SKY_NOW}
      #include <tonemapping_pars_fragment>
      ${SKY_GLSL.replace('skySeaHorizon, ', '')}
      uniform vec3 hazeCentre;
      uniform float fogNear, fogFar;
      flat varying vec3 vFoam;
      varying vec3 vPaint, vLift;
      varying vec4 vHaze;
      varying vec2 vSpot;
      varying float vShore, vGrain, vSwell;
      const float CELL = ${GRID_CELL.toFixed(2)};
      vec3 screen(vec3 c) { return mix(1.055 * pow(c, vec3(0.41666)) - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
      ${NO_SWELL}
      void main() {
        vec3 world = vec3(position.x + floor(hazeCentre.x / CELL + 0.5) * CELL, position.y, position.z + floor(hazeCentre.z / CELL + 0.5) * CELL);
        float lift = swellAt(world.xz);
        world.y += lift;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        float fog = smoothstep(fogNear, fogFar, length(world.xz - hazeCentre.xz));
        vec3 eye = cameraPosition - world;
        float far = length(eye);
        vHaze = vec4(fog > 0.0 ? screen(pow(skyColour(-eye / far), vec3(2.2))) : vec3(0.0), fog);
        vec2 p = vSpot = world.xz;
        vShore = shoreAt(p);
        vSwell = ${LOW_SWELL[style]};
        vGrain = far * far / (max(eye.y, 0.5) * 900.0);
        vec3 mood = moodNow(), sky = skyNow();
        float graze = 1.0 - eye.y / far;
        graze *= graze;
        vec3 base = mix(shaded(depthColour(vShore), texture2D(uShade, shadeSpot(vSpot)).r, vShore) * mood, sky, graze * graze * 0.42);
        vPaint = screen(NeutralToneMapping(base));
        vLift = (screen(NeutralToneMapping(mix(base, ${style === 'drawn' ? 'uShallow * mood, 0.55' : 'mix(mix(vec3(0.85, 1.0, 0.90) * mood, uShallow * mood, smoothstep(6.0, 16.0, vShore)), sky, 0.35), 0.45'}))) - vPaint) * (1.0 - smoothstep(0.4, 1.6, vGrain));
        ${style === 'drawn' ? '' : 'vPaint -= vLift * 0.35;'}
        vFoam = screen(NeutralToneMapping(uFoam * mood));
        vPaint = mix(vPaint, vFoam, whitecap(lift));
      }`, /* glsl */ `
      uniform float uTime;
      uniform sampler2D uWaves;
      flat varying vec3 vFoam;
      varying vec3 vPaint, vLift;
      varying vec4 vHaze;
      varying vec2 vSpot;
      varying float vShore, vGrain, vSwell;
      void main() {
        gl_FragColor = vec4(vHaze.rgb, 1.0);
        if (vHaze.a >= 1.0) return;${style === 'drawn' ? DRAWN_LOW : CLEAR_LOW}
        gl_FragColor = vec4(mix(mix(col, vFoam, foam), vHaze.rgb, vHaze.a), 1.0);
      }`, true);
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

function seaMaterial(look: Look, islands: readonly Circle[], vertexShader: string, fragmentShader: string, low = false): ShaderMaterial {
  const shade = shadowMap(islands);
  const m = new ShaderMaterial({
    fog: true,
    defines: { HAZE_PER_PIXEL: '' },
    uniforms: UniformsUtils.merge([
      UniformsLib.fog,
      {
        uTime: { value: 0 },
        uShoreAt: { value: new Vector4() },
        uShadeSize: { value: shade.size },
        uShallow: { value: new Color(look.water.shallow) },
        uMid: { value: new Color(look.water.mid) },
        uDeep: { value: new Color(look.water.deep) },
        uFoam: { value: new Color(look.water.foam) },
        uGlint: { value: new Color(look.water.glint) },
        uSky: { value: new Color(look.sky.seaHorizon) },
        uSun: { value: new Vector3(...look.sun.dir).normalize() },
        uShadowTint: { value: new Vector3(...SHADOW_TINT) },
      },
    ]),
    vertexShader,
    fragmentShader,
  });
  m.uniforms['uWaves'] = { value: waveTile(low) };
  m.uniforms['uShade'] = { value: shade.texture };
  m.uniforms['uShore'] = { value: null };
  setWaterIslands(m, islands);
  return m;
}

/** Sets the shores a running sea foams round to `islands` (a course that gained or lost islands). */
export function setWaterIslands(m: ShaderMaterial, islands: readonly Circle[]): void {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const c of islands) {
    const r = c.radius + SHORE_PAD + SHORE_FAR;
    box.splice(0, 4, Math.min(box[0]!, c.x - r), Math.min(box[1]!, c.z - r), Math.max(box[2]!, c.x + r), Math.max(box[3]!, c.z + r));
  }
  const [x0, z0, x1, z1] = islands.length ? (box as [number, number, number, number]) : [-1, -1, 1, 1];
  const size = Math.max(x1 - x0, z1 - z0) + 4;
  const step = size / SHORE_MAP;
  const left = (x0 + x1 - size) / 2;
  const top = (z0 + z1 - size) / 2;
  const d = new Float32Array(SHORE_MAP * SHORE_MAP).fill(SHORE_FAR);
  for (const c of islands) {
    const r = c.radius + SHORE_PAD + SHORE_FAR;
    const [i0, i1] = [c.x - r - left, c.x + r - left].map((v) => Math.min(SHORE_MAP, Math.max(0, Math.round(v / step)))) as [number, number];
    const [j0, j1] = [c.z - r - top, c.z + r - top].map((v) => Math.min(SHORE_MAP, Math.max(0, Math.round(v / step)))) as [number, number];
    for (let j = j0; j < j1; j++) {
      const dz = top + (j + 0.5) * step - c.z;
      for (let i = i0; i < i1; i++) {
        const dx = left + (i + 0.5) * step - c.x;
        const at = j * SHORE_MAP + i;
        d[at] = Math.min(d[at]!, Math.sqrt(dx * dx + dz * dz) - c.radius - SHORE_PAD);
      }
    }
  }
  const map = new DataTexture(Uint16Array.from(d, (v) => DataUtils.toHalfFloat(v)), SHORE_MAP, SHORE_MAP, RedFormat, HalfFloatType);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  (m.uniforms['uShore']!.value as DataTexture | null)?.dispose();
  m.uniforms['uShore']!.value = map;
  (m.uniforms['uShoreAt']!.value as Vector4).set(left + size / 2, top + size / 2, 1 / size, 0);
}

/**
 * One tile of sea, `TILE` texels a side, that repeats without a seam: height (r), slope along x and z (g, b; 0.5 is flat) and
 * the lace of foam (a: 1 in the middle of its round holes, less on its threads, least where they meet). Both looks and every tier are drawn from it.
 */
function waveTile(low: boolean): DataTexture {
  const rand = seededRandom(0x3280);
  const n = TILE;
  const h = new Float32Array(n * n);
  const sx = new Float32Array(n * n);
  const sz = new Float32Array(n * n);
  let power = 0;
  for (let w = 0; w < TILE_WAVES; w++) {
    // Whole waves along each side, so that the tile closes.
    const a = (w * 2.399963) % (Math.PI * 2);
    const len = 2 + 4.6 * (w / TILE_WAVES);
    const kx = Math.round(Math.cos(a) * len);
    const kz = Math.round(Math.sin(a) * len);
    const k = Math.hypot(kx, kz) || 1;
    const amp = 1 / k;
    power += (amp * amp) / 2;
    const phase = rand() * Math.PI * 2;
    // A whole wave takes only n different values over the tile.
    const sin = Float32Array.from({ length: n }, (_, i) => Math.sin((i * Math.PI * 2) / n + phase) * amp);
    const cos = Float32Array.from({ length: n }, (_, i) => Math.cos((i * Math.PI * 2) / n + phase) * amp);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const step = (kx * i + kz * j) & (n - 1);
        const c = cos[step]!;
        const at = j * n + i;
        h[at] = h[at]! + sin[step]!;
        sx[at] = sx[at]! + c * kx;
        sz[at] = sz[at]! + c * kz;
      }
    }
  }
  const dots = Array.from({ length: LACE * LACE }, () => [0.12 + rand() * 0.76, 0.12 + rand() * 0.76, 0.72 + rand() * 0.56] as const);
  const px = new Uint8Array(n * n * 4);
  const byte = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * 255);
  const steep = Math.sqrt(TILE_WAVES / 2);
  const tall = Math.sqrt(power);
  for (let at = 0; at < n * n; at++) {
    const [x, z] = [(at % n) / n, Math.floor(at / n) / n];
    const u = x * LACE + 0.28 * Math.sin(z * Math.PI * 8);
    const v = z * LACE + 0.28 * Math.sin(x * Math.PI * 6);
    let hole = 9;
    for (let k = 0; k < 25; k++) {
      const ci = Math.floor(u) + (k % 5) - 2;
      const cj = Math.floor(v) + Math.floor(k / 5) - 2;
      const [ox, oz, size] = dots[((cj + LACE) % LACE) * LACE + ((ci + LACE) % LACE)]!;
      hole = Math.min(hole, ((ci + ox - u) ** 2 + (cj + oz - v) ** 2) / (size * size));
    }
    px.set([byte(0.5 + h[at]! / tall / 5), byte(0.5 + sx[at]! / steep / 5), byte(0.5 + sz[at]! / steep / 5), byte(1 - Math.sqrt(hole))], at * 4);
  }
  const t = new DataTexture(px, n, n);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = low ? LinearMipmapNearestFilter : LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = low ? 1 : 4;
  t.needsUpdate = true;
  return t;
}
