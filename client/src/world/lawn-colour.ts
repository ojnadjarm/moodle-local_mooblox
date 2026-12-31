import { Color } from 'three';

/** The island lawn's base colour at world (x, z): a soft swathe from the palette's grass towards grassLight. */
export function lawnColour(p: { readonly grass: number; readonly grassLight: number }, x: number, z: number, out = new Color()): Color {
  const t = 0.5 + 0.5 * Math.sin(x * 0.09 + z * 0.05) * Math.cos(z * 0.08 - x * 0.03);
  return out.set(p.grass).lerp(new Color(p.grassLight), t * 0.85);
}
