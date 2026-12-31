import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  RGBAFormat,
  RepeatWrapping,
  type DataArrayTexture,
  type Material,
  type Texture,
} from 'three';
import { plantMaterial } from './planting';
import { surfaceAtlas } from './surface-atlas';
import { ATLAS_LAYERS, GRAIN, LAWN_TONE, Surface } from './surfaces';
import { BROOK_FRAGMENT, BROOK_VERTEX, WATER_CODE, WATER_FRAGMENT, WATER_PARS, WATER_VERTEX } from './water-motion';
import { GUST_GLSL, WIND } from './wind';

/** Rendering tier the kit builds its materials for. */
export type MaterialTier = 'standard' | 'low';

/** Flyweight: the few shared materials of the whole world; parts carry colour as vertex colours. */
export class MaterialKit {
  /** Smooth plastic for every part. */
  readonly plastic: Material;
  /** Plastic with the stud normal map, for baseplate tops (uv in studs). */
  readonly studs: Material;
  /** Unlit, over-bright vertex colour for lamps and lanterns (bloom source on the high tier). */
  readonly glow: Material;
  /** `glow` for instanced meshes: one material in both kinds changes program at every switch. */
  readonly glowInstanced: Material;
  /** Kit-model dressing: vertex colours plus a wind sway in the vertex shader, weighted by the `sway` attribute. */
  readonly scenery: Material;
  /** The scenery material for instanced meshes: its own program state, so draws do not switch programs every frame. */
  readonly sceneryInstanced: Material;
  /** Plastic for the moving parts of buildings (`clockwork.ts`), a program of its own: they are skinned. */
  readonly jointed: Material;
  /** Grass and flowers of the section islands (`planting.ts`): the same wind, and they bow where the kid walks. */
  readonly plants: Material;
  /** Seconds the sway runs on; the frame loop advances it. */
  readonly time = { value: 0 };
  /** The painted surface atlas every tier's plastic and scenery sample (`surface-atlas.ts`). */
  private readonly atlas: { value: DataArrayTexture | null };

  constructor(private readonly tier: MaterialTier = 'standard') {
    this.atlas = { value: typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined' ? null : surfaceAtlas(tier === 'low' ? 256 : 512, tier === 'low') };
    this.plastic = plasticMaterial(tier, null);
    withAtlas(this.plastic, this.atlas, 'mooblox-plastic');
    this.studs = plasticMaterial(tier, studNormalMap());
    withAtlas(this.studs, this.atlas, 'mooblox-plastic');
    this.glow = new MeshBasicMaterial({ vertexColors: true, color: new Color().setScalar(tier === 'low' ? 1 : 2.5) });
    this.glowInstanced = this.glow.clone();
    this.scenery = swayMaterial(tier, this.time);
    withAtlas(this.scenery, this.atlas, 'mooblox-sway');
    this.sceneryInstanced = swayMaterial(tier, this.time);
    withAtlas(this.sceneryInstanced, this.atlas, 'mooblox-sway');
    this.jointed = plasticMaterial(tier, null);
    withAtlas(this.jointed, this.atlas, 'mooblox-plastic');
    this.plants = plantMaterial(this.time, tier === 'low');
  }

  /** A material for one painted texture (signs), lit like the plastic. */
  textured(map: Texture): Material {
    if (this.tier === 'low') {
      return new MeshLambertMaterial({ map });
    }
    return new MeshStandardMaterial({ map, roughness: 0.7, metalness: 0 });
  }

  /** Vertex-coloured plastic times one painted atlas (the trophy hall). */
  paintedPlastic(map: Texture): Material {
    if (this.tier === 'low') {
      return new MeshLambertMaterial({ map, vertexColors: true });
    }
    return new MeshStandardMaterial({ map, vertexColors: true, roughness: 0.6, metalness: 0 });
  }
}

/**
 * Cloth (negative `sway`, `flag-cloth.ts`): a wave travelling from the pole to the tip with a faster ripple on top, offset in z,
 * normals tilted by its slope for lighting only (the atlas keeps reading the model's normal).
 */
const CLOTH_GLSL = `float cloth = max(-sway, 0.0);
#ifdef USE_INSTANCING
vec2 clothSeed = instanceMatrix[3].xz;
#else
vec2 clothSeed = modelMatrix[3].xz;
#endif
float clothP = uTime * 5.5 - cloth * 6.0 + clothSeed.x * 0.37 + clothSeed.y * 0.11;
float clothQ = clothP * 2.1 + 1.7;
float clothZ = cloth * (0.09 * sin(clothP) + 0.02 * sin(clothQ));
vec3 clothN = objectNormal;
objectNormal.x += cloth * (0.8 * cos(clothP) + 0.37 * cos(clothQ)) * objectNormal.z;
objectNormal = normalize(objectNormal);`;

function swayMaterial(tier: MaterialTier, time: { value: number }): Material {
  const m = tier === 'low' ? new MeshLambertMaterial({ vertexColors: true }) : new MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
  const water = tier !== 'low';
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uTime: time, uWind: WIND });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float sway;\nuniform float uTime;\nvarying vec2 vWater;\n${GUST_GLSL}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
${CLOTH_GLSL}`)
      .replace('#include <normal_vertex>', '#include <normal_vertex>\nobjectNormal = clothN;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\nvec4 wp = modelMatrix * vec4(position, 1.0);\nfloat sw = sway < ${WATER_CODE.toFixed(2)} ? max(sway, 0.0) : 0.0;\nfloat ph = uTime * 1.7 + wp.x * 0.35 + wp.z * 0.27;\ntransformed.x += sin(ph) * sw * 0.12;\ntransformed.z += cos(ph * 0.8) * sw * 0.08 + clothZ;\nif (sw > 0.0) {\n  float gust = gustAt(wp.xz) * sw;\n  transformed.xz += uWind.xy * gust * 0.45;\n  transformed.y -= gust * 0.08;\n}\ntransformed.y += cloth * 0.02 * sin(clothP * 0.5 + 0.8);` + `\n${water ? WATER_VERTEX : BROOK_VERTEX}`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nvarying vec2 vWater;\n${WATER_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${water ? WATER_FRAGMENT : BROOK_FRAGMENT}`);
  };
  m.customProgramCacheKey = () => (water ? 'mooblox-sway-water' : 'mooblox-sway');
  return m;
}

function plasticMaterial(tier: MaterialTier, normalMap: DataTexture | null): Material {
  if (tier === 'low') {
    return new MeshLambertMaterial({ vertexColors: true });
  }
  return new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0, normalMap });
}

/** One stud per texel tile: a raised round bump as a tangent-space normal map. */
function studNormalMap(size = 32): DataTexture {
  const data = new Uint8Array(size * size * 4);
  const r = size * 0.3;
  const rim = size * 0.06;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - size / 2;
      const dy = y + 0.5 - size / 2;
      const d = Math.hypot(dx, dy);
      let nx = 0;
      let ny = 0;
      if (d > r - rim && d < r + rim) {
        const k = Math.cos(((d - r) / rim) * (Math.PI / 2)) * 0.8;
        nx = (dx / d) * k;
        ny = (dy / d) * k;
      }
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      data.set([(nx * 0.5 + 0.5) * 255, (-ny * 0.5 + 0.5) * 255, (nz * 0.5 + 0.5) * 255, 255], (y * size + x) * 4);
    }
  }
  const t = new DataTexture(data, size, size, RGBAFormat);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.colorSpace = NoColorSpace;
  t.needsUpdate = true;
  return t;
}

const glslFloats = (k: 'metres' | 'strength'): string =>
  ATLAS_LAYERS.map((l) => (k === 'metres' ? 1 / l.metres : l.strength).toFixed(4)).join(', ');

/**
 * The texture language on every tier: the vertex picks its atlas layer (the `surface` attribute where a builder tagged
 * it, else from its colour and slope; brick facing up is paving), maps it by the dominant axis of the object-space normal (`GRAIN` tops along
 * their tilted normal) and fades it with distance;
 * the fragment does one fetch that multiplies the vertex colour (alpha accents replace it), lawns a second for broad tone swathes and clumps. No extra draws.
 */
function withAtlas(m: Material, atlas: { value: DataArrayTexture | null }, key: string): void {
  if (!atlas.value) return;
  const before = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    shader.uniforms['uAtlas'] = atlas;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute float surface;
flat varying float vAtlasLayer;
varying vec2 vAtlasUv;
varying float vAtlasK;
varying float vAtlasFade;
varying vec2 vLawnUv;
const float ATLAS_SCALE[${ATLAS_LAYERS.length}] = float[${ATLAS_LAYERS.length}](${glslFloats('metres')});
const float ATLAS_STRENGTH[${ATLAS_LAYERS.length}] = float[${ATLAS_LAYERS.length}](${glslFloats('strength')});
float atlasLayer(vec3 lin, float ny) { // twin: colourLayer (surfaces.ts)
  vec3 c = sqrt(max(lin, vec3(0.0)));
  float mx = max(c.r, max(c.g, c.b));
  float mn = min(c.r, min(c.g, c.b));
  float sat = mx > 0.0 ? (mx - mn) / mx : 0.0;
  bool up = ny > 0.7;
  if (mx < 0.2) return 9.0;
  if (c.g > c.r * 1.05 && c.g > c.b) return ny > 0.25 && ny < 0.92 && c.b > c.g * 0.7 ? 5.0 : up ? 1.0 : 2.0;
  if (c.b >= c.r * 0.9 && sat < 0.35) return mx < 0.85 ? 4.0 : 9.0;
  if (ny > 0.25 && ny < 0.92 && sat > 0.3) return 5.0;
  if (c.b >= c.r) return sat < 0.2 && mx < 0.85 ? 4.0 : 9.0;
  if (sat < 0.22) return mx > 0.8 ? (up ? 11.0 : 6.0) : 4.0;
  if (mx > 0.8 && sat < 0.45) return up ? 10.0 : 6.0;
  float hue = (c.g - c.b) / max(mx - mn, 1e-3) / 6.0;
  if (hue < 0.075 && sat > 0.45 && mx > 0.75) return 7.0;
  return 3.0;
}`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
bool atlasGrain = surface > ${GRAIN - 0.5};
float atlasS = atlasGrain ? surface - ${GRAIN}.0 : surface;
vAtlasLayer = atlasS > 0.5 ? atlasS : atlasLayer(color.rgb, normalize(objectNormal).y);
if (abs(vAtlasLayer - ${Surface.brick}.0) < 0.5 && normalize(objectNormal).y > 0.7) vAtlasLayer = ${Surface.floor}.0;
int atlasI = int(vAtlasLayer + 0.5);
vec3 atlasN = abs(objectNormal);
vec2 atlasG = atlasGrain ? normalize(objectNormal.xz) : vec2(1.0, 0.0);
vec2 atlasTop = vec2(dot(position.xz, atlasG), dot(position.xz, vec2(-atlasG.y, atlasG.x)));
vAtlasUv = (atlasN.y >= max(atlasN.x, atlasN.z) ? atlasTop : (atlasN.x >= atlasN.z ? vec2(position.z, -position.y) : vec2(position.x, -position.y))) * ATLAS_SCALE[atlasI];
vAtlasK = ATLAS_STRENGTH[atlasI];
vec3 atlasW = (modelMatrix * vec4(position, 1.0)).xyz;
vLawnUv = mat2(0.8, 0.6, -0.6, 0.8) * atlasW.xz * ${(1 / LAWN_TONE.metres).toFixed(5)};
vColor.xyz *= 1.0 + 0.07 * sin(atlasW.x * 0.13 + atlasW.z * 0.07) * cos(atlasW.z * 0.11 - atlasW.x * 0.05);`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vAtlasFade = 1.0 - smoothstep(45.0, 130.0, -mvPosition.z);
vAtlasK *= vAtlasFade;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform highp sampler2DArray uAtlas;
flat varying float vAtlasLayer;
varying vec2 vAtlasUv;
varying float vAtlasK;
varying float vAtlasFade;
varying vec2 vLawnUv;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec4 atlasT = texture(uAtlas, vec3(vAtlasUv, vAtlasLayer));
float atlasK = vAtlasK;
if (abs(vAtlasLayer - ${Surface.grass}.0) < 0.5 || abs(vAtlasLayer - ${Surface.meadow}.0) < 0.5) {
  vec2 lawn = texture(uAtlas, vec3(vLawnUv, ${Surface.grass}.0)).gb - 0.5;
  diffuseColor.rgb *= 1.0 + lawn.x * vec3(${LAWN_TONE.gain.map((v) => v.toFixed(2)).join(', ')}) + lawn.y * vec3(${LAWN_TONE.clump.map((v) => v.toFixed(2)).join(', ')});
  atlasK *= mix(${LAWN_TONE.blades.map((v) => v.toFixed(2)).join(', ')}, lawn.y + 0.5);
}
diffuseColor.rgb *= 1.0 + (atlasT.r - 0.5) * 2.0 * atlasK;
diffuseColor.rgb = mix(diffuseColor.rgb, atlasT.rgb * atlasT.rgb, atlasT.a * vAtlasFade);`,
      );
  };
  const prior = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${key === 'mooblox-sway' ? prior() : key}-atlas`;
}
