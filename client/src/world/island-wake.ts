import type { Material } from 'three';

/** Sleeping islands at once, at most. */
export const WAKE_SLOTS = 8;

/** Per slot: island centre x, z, radius (0 = empty, below 0 = awake already) and the colour wave's reach from its origin (m). */
export const WAKE = { value: new Float32Array(WAKE_SLOTS * 4) };
/** Per slot: where the colour wave starts (the dock). */
export const WAKE_FROM = { value: new Float32Array(WAKE_SLOTS * 2) };

/** One sleeping island: grey inside its circle except within `front` m of (fromX, fromZ). */
export interface Sleeper {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
  readonly fromX: number;
  readonly fromZ: number;
  readonly front: number;
  /** Awake already: only the warm band runs over it. */
  readonly awake?: boolean;
}

export function setWakes(list: readonly Sleeper[]): void {
  WAKE.value.fill(0);
  WAKE_FROM.value.fill(0);
  const n = Math.min(WAKE_SLOTS, list.length);
  for (let i = 0; i < n; i++) {
    const s = list[i]!;
    WAKE.value.set([s.x, s.z, s.awake ? -s.radius : s.radius, s.front], i * 4);
    WAKE_FROM.value.set([s.fromX, s.fromZ], i * 2);
  }
}

/**
 * Greys a lit material inside the sleeping islands' circles, with a warm band on the colour wave's front as it wakes. Opt-in
 * (the sea scene only); needs the scene fog, whose haze varying gives the world x, z.
 */
export function withWake(m: Material): void {
  const before = m.onBeforeCompile.bind(m);
  const key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    shader.uniforms['uWake'] = WAKE;
    shader.uniforms['uWakeFrom'] = WAKE_FROM;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec4 uWake[${WAKE_SLOTS}];\nuniform vec2 uWakeFrom[${WAKE_SLOTS}];`)
      .replace(
        '#include <fog_fragment>',
        `#ifdef USE_FOG
{
  float wakeG = 0.0;
  float wakeBand = 0.0;
  for (int i = 0; i < ${WAKE_SLOTS}; i++) {
    vec4 w = uWake[i];
    if (w.z != 0.0 && length(vHazeXZ - w.xy) < abs(w.z)) {
      float d = length(vHazeXZ - uWakeFrom[i]);
      wakeG = step(0.0, w.z) * smoothstep(w.w - 2.5, w.w + 2.5, d);
      wakeBand = max(0.0, 1.0 - abs(d - w.w) / 2.5) * step(0.0, w.w);
    }
  }
  float wakeL = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(wakeL * 0.8 + 0.12), wakeG * 0.9) + wakeBand * vec3(0.35, 0.3, 0.12);
}
#endif
#include <fog_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `${key()}-wake`;
}
