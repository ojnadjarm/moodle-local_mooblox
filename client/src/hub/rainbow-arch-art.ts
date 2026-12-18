import { BufferAttribute, BufferGeometry, Color, CustomBlending, Float32BufferAttribute, OneFactor, OneMinusSrcAlphaFactor, type IUniform, type Material } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { litCloud, type Puff } from '../sea/weather-art';
import { CAMPUS } from '../world/look';
import { SKY_GLSL, SKY_UNIFORMS } from '../world/sky';
import { trophyModel } from '../world/trophy-cup';
import { ARCH, INNER_R } from './rainbow-arch-plan';

/** The look of a course's rainbow arch: glass bands, the cloud bank on its crest, gold cups (the name: arch-name.ts). */

/** Band colours, outside in (the sea squall's rainbow). */
export const BANDS = [0xff4b4b, 0xff9a3c, 0xffe14d, 0x5fd35f, 0x4ba3ff, 0xa774f0] as const;
/** Arc segments over the half circle: low-poly, still round at a glance. */
const SEGMENTS = 22;
/** Height of the crest over the water (m), and the cloud bank's floor and top round it. */
export const CREST = ARCH.r - ARCH.sink;
const CLOUD = { base: CREST - 3.0, top: CREST + 5.0 } as const;
/** The cloud bank's puffs, resting on the crest, about 24 m wide, wrapping the arch's thickness. */
export const CLOUD_PUFFS: readonly Puff[] = [
  [0, CREST + 1.5, 0, 4.4, 1.25, 0.74, 0.9],
  [-5.3, CREST + 0.5, 0.4, 3.5, 1.2, 0.72, 0.95],
  [5.2, CREST + 0.6, -0.3, 3.6, 1.2, 0.72, 0.95],
  [-9.2, CREST - 1.1, 0.1, 2.6, 1.25, 0.7, 0.95],
  [9.3, CREST - 1.0, 0.2, 2.7, 1.25, 0.7, 0.95],
  [2.1, CREST + 3.0, -0.7, 2.8, 1.15, 0.78, 0.9],
  [-2.6, CREST + 2.6, 0.9, 2.6, 1.15, 0.78, 0.9],
];
/** Gold cups of a finished course, standing on the bank's end puffs either side, under the name; their model is 0.86 wide and 0.805 tall. */
export const CUPS = 2;
export const CUP = { scale: 4.8, x: 10.5, y: CREST - 0.2, z: 2.2 } as const;
const CUP_SIZE = { w: 0.86 * CUP.scale, h: 0.805 * CUP.scale } as const;

/** Highest point of the cloud bank and its cups over x (m across the arch), -Infinity past them. */
export function bankTop(x: number): number {
  let top = Math.abs(Math.abs(x) - CUP.x) < CUP_SIZE.w / 2 ? CUP.y + CUP_SIZE.h : -Infinity;
  for (const [px, py, , r, sx = 1, sy = 1] of CLOUD_PUFFS) {
    const t = 1 - ((x - px) / (r * sx)) ** 2;
    if (t > 0) top = Math.max(top, py + r * sy * Math.sqrt(t));
  }
  return top;
}

/** How see-through the arch is (alpha 0-1): the band faces, the thin rims that catch the light, and the soft halo either side. */
export const GLASS = { face: 0.5, rim: 0.7, halo: 0.24, haloOut: 1.3, haloIn: 1.0 } as const;
/** Light each band adds over what shows through it (premultiplied): a rainbow is light, it brightens the sky behind it. */
export const GLASS_LIGHT = 0.16;
/** Render order of glass bands: first of the see-through things (they stand far out, behind smoke, beams and sparks), never over opaque ones. */
export const GLASS_ORDER = -1;

/** Tags every vertex of `g` with `part` (0 band, 1 cup), keeping only position, normal and an rgba colour (a cup opaque). */
function tag(g: BufferGeometry, part: number): BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  for (const key of Object.keys(flat.attributes)) if (key !== 'position' && key !== 'normal' && key !== 'color') flat.deleteAttribute(key);
  const n = flat.getAttribute('position').count;
  const col = flat.getAttribute('color');
  if (!col || col.itemSize === 3) {
    const rgba = new Float32Array(n * 4).fill(1);
    if (col) for (let i = 0; i < n; i++) rgba.set([col.getX(i), col.getY(i), col.getZ(i)], i * 4);
    flat.setAttribute('color', new BufferAttribute(rgba, 4));
  }
  flat.setAttribute('part', new BufferAttribute(new Float32Array(n).fill(part), 1));
  return flat;
}

/**
 * The arch facing +z, its feet in the water: six see-through bands round a half circle centred `ARCH.sink` m under the water
 * line (y 0), the red rim outside and the violet rim inside, a soft halo fading out beyond each rim; plus, with `cups`, two
 * gold cups on the crest (`part` 1, shown when finished). Colours are rgba: the bands are glass (`GLASS`), the cups opaque.
 * The halo comes last, so the bands are drawn before it.
 */
export function archGeometry(cups = true): BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const h = ARCH.depth / 2;
  const cy = -ARCH.sink;
  const at = (r: number, a: number, z: number): [number, number, number] => [Math.cos(a) * r, cy + Math.sin(a) * r, z];
  type P = [number, number, number];
  const quad = (a: P, b: P, c: P, d: P, colour: Color, alpha: readonly [number, number, number, number]): void => {
    const v = [a, b, c, a, c, d];
    const k = [0, 1, 2, 0, 2, 3];
    for (let i = 0; i < 6; i++) {
      pos.push(...v[i]!);
      col.push(colour.r, colour.g, colour.b, alpha[k[i]!]!);
    }
  };
  const c = new Color();
  const white = new Color(1, 1, 1);
  const face = [GLASS.face, GLASS.face, GLASS.face, GLASS.face] as const;
  const rim = [GLASS.rim, GLASS.rim, GLASS.rim, GLASS.rim] as const;
  const fade = [GLASS.halo, GLASS.halo, 0, 0] as const;
  const halos: (() => void)[] = [];
  for (let j = 0; j < SEGMENTS; j++) {
    const a0 = (j / SEGMENTS) * Math.PI;
    const a1 = ((j + 1) / SEGMENTS) * Math.PI;
    BANDS.forEach((hex, k) => {
      c.setHex(hex);
      const ro = ARCH.r - k * ARCH.band;
      const ri = ro - ARCH.band;
      quad(at(ro, a0, h), at(ro, a1, h), at(ri, a1, h), at(ri, a0, h), c, face);
      quad(at(ri, a0, -h), at(ri, a1, -h), at(ro, a1, -h), at(ro, a0, -h), c, face);
    });
    quad(at(ARCH.r, a0, h), at(ARCH.r, a0, -h), at(ARCH.r, a1, -h), at(ARCH.r, a1, h), c.setHex(BANDS[0]), rim);
    quad(at(INNER_R, a0, -h), at(INNER_R, a0, h), at(INNER_R, a1, h), at(INNER_R, a1, -h), c.setHex(BANDS[BANDS.length - 1]!), rim);
    // The halo: a flat ribbon in the arch's middle plane, both ways round, from each rim's colour out to nothing.
    halos.push(() => {
      const out = new Color(BANDS[0]).lerp(white, 0.25);
      const inn = new Color(BANDS[BANDS.length - 1]!).lerp(white, 0.25);
      const ro = ARCH.r + GLASS.haloOut;
      const ri = INNER_R - GLASS.haloIn;
      quad(at(ARCH.r, a0, 0), at(ARCH.r, a1, 0), at(ro, a1, 0), at(ro, a0, 0), out, fade);
      quad(at(ARCH.r, a1, 0), at(ARCH.r, a0, 0), at(ro, a0, 0), at(ro, a1, 0), out, fade);
      quad(at(INNER_R, a1, 0), at(INNER_R, a0, 0), at(ri, a0, 0), at(ri, a1, 0), inn, fade);
      quad(at(INNER_R, a0, 0), at(INNER_R, a1, 0), at(ri, a1, 0), at(ri, a0, 0), inn, fade);
    });
  }
  for (const halo of halos) halo();
  const bands = new BufferGeometry();
  bands.setAttribute('position', new Float32BufferAttribute(pos, 3));
  bands.setAttribute('color', new Float32BufferAttribute(col, 4));
  bands.computeVertexNormals();
  const gold = cups ? [-1, 1].flatMap((side) => trophyModel('gold').parts.map((g) => g.clone().scale(CUP.scale, CUP.scale, CUP.scale).translate(side * CUP.x, CUP.y, CUP.z))) : [];
  const parts = [...gold.map((g) => tag(g, 1)), tag(bands, 0)];
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return merged;
}

/** Makes a band material glass: see-through, blended premultiplied (its fragments close with `glassTail`). */
export function glass(material: Material): void {
  material.transparent = true;
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
}

/** The glsl closing a glass fragment (after the haze): premultiplied light; `part` is the cup flag (1 cup, 0 band). */
export const glassTail = (part: string): string => `gl_FragColor.rgb *= gl_FragColor.a + (1.0 - ${part}) * ${GLASS_LIGHT.toFixed(2)};`;

/** The cloud bank on the crest, lit once like the weather clouds. */
export function cloudBankGeometry(): BufferGeometry {
  const low = new Color(CAMPUS.sky.cloudShade).lerp(new Color(CAMPUS.sky.cloudLit), 0.75).getHex();
  return litCloud(CLOUD_PUFFS, { base: CLOUD.base, top: CLOUD.top, low, high: CAMPUS.sky.cloudLit });
}

/** Tints an instanced material towards the sky behind it by distance, up to `most` (horizon things stand past the clear bubble, unfogged). */
export function skyTint(shader: { uniforms: Record<string, IUniform>; vertexShader: string; fragmentShader: string }, most: number, tail = ''): void {
  Object.assign(shader.uniforms, SKY_UNIFORMS);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvSpot = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vSpot;\n${SKY_GLSL}`)
    .replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
vec3 toSpot = vSpot - cameraPosition;
float horizon = smoothstep(40.0, 420.0, length(toSpot.xz)) * ${most.toFixed(2)};
gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(pow(skyColour(normalize(toSpot)), vec3(2.2)), 1.0)).rgb, horizon);
${tail}`,
    );
}
