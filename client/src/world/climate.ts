import { Color, Vector3, Vector4 } from 'three';

/** Rough: the island's climate, read by every scenery and plastic program: wind (direction x z, strength, seconds), leaf colours, cloud shade, lantern pools (x, z, radius, strength). */
export const POOLS = 10;
export const CLIMATE = {
  uWind: { value: new Vector4(1, 0, 0, 0) },
  uLeafA: { value: new Color(0xd9472b) },
  uLeafB: { value: new Color(0xf2a33a) },
  /** How far leaves (x) and lawn (y) go to the season's colours; how dark a passing cloud makes the land (z). */
  uSeason: { value: new Vector3() },
  uLawn: { value: new Color(0xc9b45a) },
  uPools: { value: Array.from({ length: POOLS }, () => new Vector4()) },
  uPoolTint: { value: new Color(0xffb45e) },
  /** Snow lying on whatever faces up, 0 to 1. */
  uSnow: { value: 0 },
  uCloudTint: { value: new Color(0xffffff) },
};

/** One gust for everything: broad fronts that run with the wind, 0 calm to 1 at the crest. */
export const GUST_GLSL = /* glsl */ `
uniform vec4 uWind;
float gustAt(vec2 p) {
  float a = dot(p, uWind.xy), b = dot(p, vec2(-uWind.y, uWind.x));
  float ph = a * 0.27 - uWind.w * 1.5 + sin(b * 0.16 + uWind.w * 0.2) * 1.1 + sin(b * 0.05) * 0.9;
  return uWind.z * smoothstep(-0.1, 1.0, sin(ph));
}`;
