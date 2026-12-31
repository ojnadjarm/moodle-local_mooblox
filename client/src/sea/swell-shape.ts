/**
 * Swell sets: wave length and speed (m, m/s: a little faster than cruise, so crests overtake the boat and lift it from the
 * stern), the patch round the boat (radius, cells per side), its re-centring step, and the shore fade (m).
 */
export const SWELL = { length: 30, speed: 12, radius: 85, cells: 64, step: 10, shoreIn: 6, shoreOut: 24, ease: 0.6 } as const;

const K = (Math.PI * 2) / SWELL.length;

/** Raw swell shape at (x, z), time `t`, travelling along `yaw`: 0..1, sharp crests, wide troughs, in sets of three. */
export function swellShape(x: number, z: number, t: number, yaw: number): number {
  const along = x * Math.sin(yaw) + z * Math.cos(yaw);
  const across = x * Math.cos(yaw) - z * Math.sin(yaw);
  const phase = K * along - K * SWELL.speed * t;
  const crest = Math.pow(0.5 + 0.5 * Math.cos(phase), 1.6);
  const set = 0.72 + 0.28 * Math.cos(phase / 3 + across * 0.035);
  return crest * set;
}

/**
 * `swellShape` in a vertex shader, 0 where there is no swell (`uSwell`: the patch's centre, the crests' height, the yaw).
 * `vSurge` takes the ink of its crests to the pixels: the waves ahead of this point, and how much of the nearest one breaks.
 */
export const SWELL_GLSL = /* glsl */ `
      uniform vec4 uSwell;
      uniform float uSwellTime;
      varying vec2 vSurge;
      float surge(vec2 p) {
        vSurge = vec2(0.0);
        if (uSwell.z <= 0.0) return 0.0;
        vec2 d = vec2(sin(uSwell.w), cos(uSwell.w));
        float across = p.x * d.y - p.y * d.x;
        float phase = ${K.toFixed(6)} * (dot(p, d) - ${SWELL.speed.toFixed(1)} * uSwellTime);
        float set = 0.72 + 0.28 * cos(phase / 3.0 + across * 0.035);
        vSurge = vec2(phase / 6.283185 + 0.035 * sin(across * 0.11), smoothstep(0.70, 0.96, set) * smoothstep(0.1, 0.4, uSwell.z));
        return pow(0.5 + 0.5 * cos(phase), 1.6) * set;
      }`;
/** The front of a crest's ink, in waves ahead of its top. */
export const SURGE_FRONT = 0.05;
