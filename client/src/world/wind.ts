import { Vector3 } from 'three';

/** The one wind of the world, shared by trees and grass: its direction (x, z) and its strength (0 calm to 1). The weather may drive it. */
export const WIND = { value: new Vector3(0.8, 0.6, 0.4) };

/** `gustAt(ground)`: broad fronts that run with the wind, 0 between them to the wind's strength at the crest; needs `uTime`. */
export const GUST_GLSL = /* glsl */ `
uniform vec3 uWind;
float gustAt(vec2 p) {
  float a = dot(p, uWind.xy), b = dot(p, vec2(-uWind.y, uWind.x));
  return uWind.z * smoothstep(-0.1, 1.0, sin(a * 0.27 - uTime * 1.5 + sin(b * 0.16 + uTime * 0.2) * 1.1 + sin(b * 0.05) * 0.9));
}`;
