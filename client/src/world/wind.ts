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

/** `gustAt` of the shader for what the wind carries off, at its clock's time `t`. */
export function gustAt(x: number, z: number, t: number): number {
  const { x: wx, y: wz, z: strength } = WIND.value;
  const [a, b] = [x * wx + z * wz, z * wx - x * wz];
  const k = Math.min(1, Math.max(0, (Math.sin(a * 0.27 - t * 1.5 + Math.sin(b * 0.16 + t * 0.2) * 1.1 + Math.sin(b * 0.05) * 0.9) + 0.1) / 1.1));
  return strength * k * k * (3 - 2 * k);
}
