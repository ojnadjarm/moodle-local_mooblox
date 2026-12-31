import { BufferAttribute, BufferGeometry, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, RedFormat, ShaderMaterial, UniformsLib, UniformsUtils, Vector3, Vector4 } from 'three';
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
/** Side of the table of random numbers the facets' corners are thrown from (a power of two). */
const DICE = 64;
/** Low tier: cells a side of the facet grid, their size (m; the grid reaches past the haze), and segments of the plain disc round it. */
const GRID = 46;
const GRID_CELL = 4.6;
const RING = 48;
/** Radii (m) of that disc's rings: dense enough that the haze's colour can be told per corner. */
const RINGS = [GRID_CELL * GRID * 0.48, 180, 420, 1500];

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

/** Low tier's big waves until `liftSea` (sea/swell.ts) fills them in: their height (m) at a point, and the foam of a facet that high. */
export const NO_SWELL = 'float swellAt(vec2 p) { return 0.0; }\n      float whitecap(float lift, float luck) { return 0.0; }';

/** GLSL every tier shares: the random corners of the facets, and a facet's one colour from its depth, tilt, cloud and sun. */
const FACETS = /* glsl */ `
      uniform float uTime;
      uniform vec4 uShoreAt;
      uniform sampler2D uShore, uShade, uDice;
      uniform vec3 uShallow, uMid, uDeep, uFoam, uGlint, uSun, uShadowTint;
      vec3 hash(vec2 id) { return texelFetch(uDice, ivec2(id) & ${DICE - 1}, 0).rgb; }
      float shoreAt(vec2 p) { return texture2D(uShore, (p - uShoreAt.xy) * uShoreAt.z + 0.5).r; }
      /** Water round \`at\`, \`depth\` m out from a shore, tilted by \`slope\`; \`flash\`: how much it may catch the sun whole; \`whole\`: 0 to 1, less on a facet's edge. */
      vec3 facetColour(vec3 at, float depth, vec2 slope, float flash, float whole, float cloud, vec3 sky, vec3 mood) {
        vec3 col = mix(mix(uShallow, uMid, smoothstep(3.0, 15.0, depth)), uDeep, smoothstep(10.0, 28.0, depth));
        col = mix(col, uFoam, 0.32 * (1.0 - smoothstep(0.0, 4.5, depth)));
        float open = smoothstep(2.0, 14.0, depth);
        // Lit facets take the shallows' colour, turned ones the deep.
        float tone = -dot(slope, normalize(uSun.xz)) * whole;
        col = mix(col, tone > 0.0 ? mix(uMid, uShallow, 0.35) : uDeep * 0.66, min(abs(tone), 1.4) * mix(0.10, 0.24, open));
        float shade = cloud * smoothstep(5.0, 18.0, depth);
        col = mix(col, col * uShadowTint, shade * ${SHADOW_STRENGTH.toFixed(2)});
        vec3 view = normalize(cameraPosition - at);
        vec3 n = normalize(vec3(-slope.x * 0.09, 1.0, -slope.y * 0.09));
        float graze = 1.0 - max(dot(view, n), 0.0);
        graze *= graze;
        col = mix(col * mood, sky, graze * graze * 0.5);
        float lobe = pow(clamp(dot(n, normalize(view + uSun)), 0.0, 1.0), 90.0), l2 = lobe * lobe, l5 = l2 * l2 * lobe;
        return col + uGlint * (l5 * l5 * 0.42 * flash + lobe * 0.12) * whole * open * (1.0 - shade) * mood;
      }`;

/**
 * The sea of every tier but low, cut in facets like the islands' rock: a jittered triangle lattice (found per pixel, no
 * geometry) whose corners bob, so each facet tilts, takes the sun or the deep, and now and then flashes whole. Foam runs
 * straight across a facet too. Facets melt into a smooth sea before they get as small as a pixel, so nothing shimmers far away.
 */
export function waterMaterial(look: Look, islands: readonly Circle[]): ShaderMaterial {
  return seaMaterial(look, islands, /* glsl */ `${SEA_VERTEX_PARS}
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        ${SEA_VERTEX}
      }`, /* glsl */ `
      #include <fog_pars_fragment>${FACETS}
      varying vec3 vWorld, vSky, vMood;
      varying vec2 vShade;
      /** A corner of the lattice: place (in cells) and phase of its bob. */
      vec3 corner(vec2 id) {
        vec3 h = hash(id);
        return vec3(id.x + id.y * 0.5 + (h.x - 0.5) * 0.44, id.y * 0.8660254 + (h.y - 0.5) * 0.44, h.z);
      }
      float cross2(vec2 a, vec2 b) { return a.x * b.y - a.y * b.x; }
      struct Facet { vec3 a, b, c, w; vec2 ga, gb, gc; };
      /** The facet round p (in cells): its corners, p's weights in it and their gradients. */
      Facet facetAt(vec2 p) {
        vec2 s = vec2(p.x - p.y * 0.57735027, p.y * 1.15470054);
        vec2 i = floor(s), f = s - i;
        vec2 ia = f.x + f.y > 1.0 ? i + 1.0 : i, ib = i + vec2(1.0, 0.0), ic = i + vec2(0.0, 1.0);
        Facet t;
        t.a = corner(ia); t.b = corner(ib); t.c = corner(ic);
        float side = f.x + f.y > 1.0 ? -1.0 : 1.0;
        for (int k = 0; k < 4; k++) {
          vec2 a = t.a.xy - p, b = t.b.xy - p, c = t.c.xy - p;
          t.w = vec3(cross2(b, c), cross2(c, a), cross2(a, b)) * side;
          // The jitter can put p in a neighbour: step over the edge it lies past.
          if (min(t.w.x, min(t.w.y, t.w.z)) >= 0.0 || k == 3) break;
          if (t.w.x < t.w.y && t.w.x < t.w.z) { ia = ib + ic - ia; t.a = corner(ia); }
          else if (t.w.y < t.w.z) { ib = ia + ic - ib; t.b = corner(ib); }
          else { ic = ia + ib - ic; t.c = corner(ic); }
          side = -side;
        }
        float inv = 1.0 / (t.w.x + t.w.y + t.w.z);
        t.w *= inv;
        inv *= side;
        t.ga = vec2(t.b.y - t.c.y, t.c.x - t.b.x) * inv; t.gb = vec2(t.c.y - t.a.y, t.a.x - t.c.x) * inv; t.gc = vec2(t.a.y - t.b.y, t.b.x - t.a.x) * inv;
        return t;
      }
      /** 1 inside a facet, softened over the pixel its edge runs through (px, py: the pixel's reach, in cells). */
      float solid(Facet t, vec2 px, vec2 py) {
        vec3 reach = vec3(abs(dot(t.ga, px)) + abs(dot(t.ga, py)), abs(dot(t.gb, px)) + abs(dot(t.gb, py)), abs(dot(t.gc, px)) + abs(dot(t.gc, py)));
        vec3 e = clamp(t.w / reach + 0.5, 0.0, 1.0);
        return min(e.x, min(e.y, e.z));
      }
      /** How high each corner stands, -1 to 1: waves running with the wind, each corner a little out of step. */
      vec3 bob(Facet t, vec2 wind, float loose, float speed) {
        return sin(vec3(dot(t.a.xy, wind), dot(t.b.xy, wind), dot(t.c.xy, wind)) + vec3(t.a.z, t.b.z, t.c.z) * loose - uTime * speed);
      }
      void main() {
        vec2 p = vWorld.xz;
        vec2 px = dFdx(p), py = dFdy(p);
        float grain = max(length(px), length(py));
        // Chop where a pixel can hold it, the same sea in bigger, slower facets further out, a plain one past those.
        const float CHOP = ${(1 / 2.2).toFixed(4)}, SWELL = ${(1 / 11).toFixed(4)};
        float near = 1.0 - smoothstep(0.35, 0.9, grain), far = (1.0 - near) * (1.0 - smoothstep(1.6, 4.5, grain));
        vec2 slope = vec2(0.0), at = p;
        float depth, foam = 0.0, whole = 1.0;
        // A facet's own luck, 0 to 1: the big waves break their crests by it (sea/swell.ts).
        float luck = 0.5;
        if (near > 0.0) {
          Facet t = facetAt(p * CHOP);
          float on = solid(t, px * CHOP, py * CHOP) * near;
          whole -= near - on;
          vec3 h = bob(t, vec2(1.15, 0.75), 2.6, 1.5);
          slope = (h.x * t.ga + h.y * t.gb + h.z * t.gc) * near;
          // One view per facet, so that the sky and the sun take it whole.
          at = mix(p, (t.a.xy + t.b.xy + t.c.xy) / (3.0 * CHOP), near);
          luck = (t.a.z + t.b.z + t.c.z) / 3.0;
          depth = shoreAt(at);
          if (depth < 12.0) {
            // A lip of foam that laps the beach, and a line that rolls in and breaks where its corners say so.
            vec3 d = vec3(shoreAt(t.a.xy / CHOP), shoreAt(t.b.xy / CHOP), shoreAt(t.c.xy / CHOP));
            float shore = dot(d, t.w), lift = dot(h, t.w);
            vec2 g = d.x * t.ga + d.y * t.gb + d.z * t.gc;
            float soft = (abs(dot(g, px)) + abs(dot(g, py))) * CHOP * 0.75 + 0.02;
            foam = 1.0 - smoothstep(-soft, soft, shore - 0.6 - lift * 0.35);
            float roll = fract(uTime * 0.07);
            float wide = dot(vec3(t.a.z, t.b.z, t.c.z), t.w) - 1.2 + 0.8 * smoothstep(0.0, 0.3, roll) * (1.0 - smoothstep(0.85, 1.0, roll));
            foam = max(foam, (1.0 - smoothstep(-soft, soft, abs(shore - mix(7.5, 0.6, roll) - lift * 0.5) - wide)) * 0.85);
          }
        } else {
          depth = shoreAt(p);
          foam = 1.0 - smoothstep(0.2, 1.2, depth);
        }
        if (far > 0.0) {
          Facet t = facetAt(p * SWELL + 7.3);
          vec3 h = bob(t, vec2(1.0, 1.4), 3.0, 0.7);
          slope += (h.x * t.ga + h.y * t.gb + h.z * t.gc) * far * 0.8;
          whole -= (1.0 - solid(t, px * SWELL, py * SWELL)) * far;
        }
        vec3 col = facetColour(vec3(at.x, vWorld.y, at.y), depth, slope, near, whole, texture2D(uShade, vShade).r, vSky, vMood);
        col = mix(col, uFoam * vMood, foam);
        col = min(col, vec3(${WATER_MAX.toFixed(2)}));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        float air = smoothstep(60.0, 700.0, length(cameraPosition - vWorld)) * 0.75;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(vSky, 1.0)).rgb, air);
      }`);
}

/**
 * Low-tier water, with `lowWaterGeometry`: the same facets as real triangles round the clear water in the haze. Colour, tone
 * mapping and haze are worked out per corner, for the screen (this tier has no post chain); a pixel only adds the foam's lip.
 */
export function lowWaterMaterial(look: Look, islands: readonly Circle[]): ShaderMaterial {
  return seaMaterial(look, islands, /* glsl */ `${FACETS}${SKY_NOW}
      #include <tonemapping_pars_fragment>
      ${SKY_GLSL.replace('skySeaHorizon, ', '')}
      uniform vec3 hazeCentre;
      uniform float fogNear, fogFar;
      attribute float corner;
      flat varying vec3 vPaint, vLip;
      varying vec4 vHaze;
      varying float vShore;
      const float CELL = ${GRID_CELL.toFixed(2)};
      vec3 screen(vec3 c) { return mix(1.055 * pow(c, vec3(0.41666)) - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
      ${NO_SWELL}
      /** A corner of the grid: place (m), its bob (-1 to 1) and how far big waves lift it (m). Odd rows stand half a cell over. */
      vec4 stand(vec2 id) {
        vec3 h = hash(id);
        vec2 p = vec2(id.x + (mod(id.y, 2.0) - 0.5) * 0.5, id.y) + (h.xy - 0.5) * 0.5;
        return vec4(p * CELL, sin(dot(p, vec2(1.0, 0.65)) + h.z * 2.6 - uTime * 1.2), swellAt(p * CELL));
      }
      void main() {
        vec2 centre = floor(hazeCentre.xz / CELL * 0.5 + 0.5) * 2.0;
        vec2 id = floor(position.xz / CELL + 0.5) + centre;
        vec4 a = stand(id);
        vec3 world = corner > 1.5 ? vec3(position.x + centre.x * CELL, position.y, position.z + centre.y * CELL) : vec3(a.x, position.y + a.w, a.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        float fog = smoothstep(fogNear, fogFar, length(world.xz - hazeCentre.xz));
        vHaze = vec4(fog > 0.0 ? screen(pow(skyColour(normalize(world - cameraPosition)), vec3(2.2))) : vec3(0.0), fog);
        vShore = ${SHORE_FAR.toFixed(1)};
        vPaint = vLip = vec3(0.0);
        // Facets wholly in the haze or out of the picture are never seen: no colour for them.
        vec2 slack = (vec2(projectionMatrix[0][0], projectionMatrix[1][1]) + 1.0) * CELL * 2.0;
        if (corner > 1.5 || fog >= 1.0 || any(greaterThan(abs(gl_Position.xy), gl_Position.ww + slack))) return;
        vShore = shoreAt(a.xy) - a.z * 0.35;
        // The facet this corner paints: one side of the cell after it, or of the cell before it.
        vec2 q = id - corner;
        float odd = mod(q.y, 2.0);
        vec4 b = stand(corner < 0.5 ? id + vec2(1.0, odd) : q + vec2(1.0, 0.0));
        vec4 c = stand(corner < 0.5 ? id + vec2(0.0, 1.0) : q + vec2(0.0, 1.0 - odd));
        vec2 ab = b.xy - a.xy, ac = c.xy - a.xy, mid = (a.xy + b.xy + c.xy) / 3.0;
        vec2 rise = vec2(b.z + b.w - a.z - a.w, c.z + c.w - a.z - a.w);
        vec2 slope = (rise.x * vec2(ac.y, -ac.x) + rise.y * vec2(-ab.y, ab.x)) / (ab.x * ac.y - ab.y * ac.x) * CELL;
        vec3 mood = moodNow();
        vec3 col = facetColour(vec3(mid.x, position.y, mid.y), shoreAt(mid), slope, 0.6, 1.0, texture2D(uShade, shadeSpot(mid)).r, skyNow(), mood);
        vPaint = screen(NeutralToneMapping(mix(col, uFoam * mood, whitecap((a.w + b.w + c.w) / 3.0, (a.z + b.z + c.z) / 6.0 + 0.5))));
        vLip = screen(NeutralToneMapping(uFoam * mood));
      }`, /* glsl */ `
      flat varying vec3 vPaint, vLip;
      varying vec4 vHaze;
      varying float vShore;
      void main() {
        gl_FragColor = vec4(mix(mix(vLip, vPaint, smoothstep(0.62, 0.72, vShore)), vHaze.rgb, vHaze.a), 1.0);
      }`);
}

/** Grid of the low tier's sea at height y: every corner twice (`corner` 0 and 1: which of its facets it paints), and a plain disc (2) to the horizon. */
export function lowWaterGeometry(y: number): BufferGeometry {
  const side = GRID + 1;
  const n = side * side;
  const pos = new Float32Array((n * 2 + RINGS.length * RING) * 3);
  const corner = new Float32Array(n * 2 + RINGS.length * RING);
  const index: number[] = [];
  for (let k = 0; k < n; k++) {
    const spot = [((k % side) - GRID / 2) * GRID_CELL, y, (Math.floor(k / side) - GRID / 2) * GRID_CELL];
    pos.set(spot, k * 3);
    pos.set(spot, (k + n) * 3);
    corner[k + n] = 1;
  }
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      // A facet takes its flat colour from its last corner.
      const a = j * side + i;
      const d = a + side + 1 + n;
      if (j % 2) index.push(a + side, d, a, a + 1, a, d);
      else index.push(a + side, a + 1, a, a + 1, a + side, d);
    }
  }
  const at = (r: number, k: number): number => n * 2 + r * RING + (k % RING);
  for (const [r, radius] of RINGS.entries()) {
    for (let k = 0; k < RING; k++) {
      const a = (k / RING) * Math.PI * 2;
      pos.set([Math.cos(a) * radius, y, Math.sin(a) * radius], at(r, k) * 3);
      corner[at(r, k)] = 2;
      if (r) index.push(at(r - 1, k), at(r - 1, k + 1), at(r, k + 1), at(r - 1, k), at(r, k + 1), at(r, k));
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('corner', new BufferAttribute(corner, 1));
  g.setIndex(index);
  return g;
}

function seaMaterial(look: Look, islands: readonly Circle[], vertexShader: string, fragmentShader: string): ShaderMaterial {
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
  const rand = seededRandom(0x3272);
  const dice = new DataTexture(Uint8Array.from({ length: DICE * DICE * 4 }, () => rand() * 256), DICE, DICE);
  dice.needsUpdate = true;
  m.uniforms['uDice'] = { value: dice };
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
