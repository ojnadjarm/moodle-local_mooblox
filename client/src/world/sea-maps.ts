import { DataUtils } from 'three';
import { shadeAt, cloudShadows } from './cloud-shadows';
import type { Circle } from './layout';
import { seededRandom } from './random';

/** How far past an island's circle its shore lies (m). */
export const SHORE_PAD = 1.6;
/** How far out from a shore (m) the shore map tells the distance, and the length (m) and count of its texels. */
export const SHORE_FAR = 30;
const SHORE_TEXEL = 3;
const SHORE_SIDES = [256, 512, 1024] as const;
/** Texels a side of the map of cloud shadows. */
const SHADE_SIDE = 192;
/** The wave tile: texels a side, how many waves make its swell and how many cells its foam's lace has a side. */
export const TILE = 256;
const TILE_WAVES = 18;
const LACE = 9;
/** What heights and slopes (whole waves a tile) the bytes of the tile span, and so how steep its height is where its slope byte is one above flat (per tile). */
const TILE_HEIGHT = 4.107;
const TILE_SLOPE = 15;
export const TILE_STEEP = (Math.PI * 2 * TILE_SLOPE) / TILE_HEIGHT;

/** What the sea reads instead of working it out per pixel: the distance (m) to the shore and the cover of the cloud shadows, both seen from above. */
export interface SeaMaps {
  /** Half floats, `side` a side, over a square of `size` m round (x, z). */
  readonly shore: { readonly px: Uint16Array<ArrayBuffer>; readonly side: number; readonly x: number; readonly z: number; readonly size: number };
  /** Bytes, `side` a side, over a square of `size` m round the origin. */
  readonly shade: { readonly px: Uint8Array<ArrayBuffer>; readonly side: number; readonly size: number };
}

/** The maps of the sea round `islands` (the build worker's job). */
export function seaMaps(islands: readonly Circle[]): SeaMaps {
  return { shore: shoreMap(islands), shade: shadeMap(islands) };
}

function shoreMap(islands: readonly Circle[]): SeaMaps['shore'] {
  const reach = (c: Circle): number => c.radius + SHORE_PAD + SHORE_FAR;
  const [x0, x1] = [Math.min(...islands.map((c) => c.x - reach(c))), Math.max(...islands.map((c) => c.x + reach(c)))];
  const [z0, z1] = [Math.min(...islands.map((c) => c.z - reach(c))), Math.max(...islands.map((c) => c.z + reach(c)))];
  const size = Math.max(x1 - x0, z1 - z0) + 4 * SHORE_TEXEL;
  const side = SHORE_SIDES.find((s) => size / s <= SHORE_TEXEL) ?? SHORE_SIDES.at(-1)!;
  const step = size / side;
  const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const d = new Float32Array(side * side).fill(SHORE_FAR);
  for (const c of islands) {
    const [cx, cz] = [(c.x - x) / step + side / 2, (c.z - z) / step + side / 2];
    const r = reach(c) / step;
    for (let j = Math.max(0, Math.floor(cz - r)); j < Math.min(side, cz + r); j++) {
      for (let i = Math.max(0, Math.floor(cx - r)); i < Math.min(side, cx + r); i++) {
        const [dx, dz] = [i + 0.5 - cx, j + 0.5 - cz];
        d[j * side + i] = Math.min(d[j * side + i]!, Math.sqrt(dx * dx + dz * dz) * step - c.radius - SHORE_PAD);
      }
    }
  }
  return { px: Uint16Array.from(d, DataUtils.toHalfFloat), side, x, z, size };
}

function shadeMap(islands: readonly Circle[]): SeaMaps['shade'] {
  const shadows = cloudShadows(islands);
  const side = SHADE_SIDE;
  const size = 2 * Math.max(...shadows.map((c) => Math.hypot(c.radius + c.across * 1.3, c.along * 1.3)));
  const at = (k: number): number => ((k + 0.5) / side - 0.5) * size;
  return { px: Uint8Array.from({ length: side * side }, (_, k) => shadeAt(shadows, at(k % side), at(Math.floor(k / side)), 0, 0.4) * 255), side, size };
}

/**
 * One tile of sea, `TILE` texels a side, that repeats without a seam: height (r), slope along x and z (g, b; 0.5 is flat) and
 * the lace of foam (a: 1 in the middle of its round holes, less on its threads, least where they meet).
 */
export function waveTile(): Uint8Array<ArrayBuffer> {
  const rand = seededRandom(0x3280);
  const n = TILE;
  const h = new Float32Array(n * n);
  const sx = new Float32Array(n * n);
  const sz = new Float32Array(n * n);
  for (let w = 0; w < TILE_WAVES; w++) {
    // Whole waves along each side, so that the tile closes and a wave takes only n different values.
    const a = (w * 2.399963) % (Math.PI * 2);
    const len = 2 + 4.6 * (w / TILE_WAVES);
    const kx = Math.round(Math.cos(a) * len);
    const kz = Math.round(Math.sin(a) * len);
    const amp = 1 / Math.hypot(kx, kz);
    const phase = rand() * Math.PI * 2;
    const sin = Float32Array.from({ length: n }, (_, i) => Math.sin((i * Math.PI * 2) / n + phase) * amp);
    const cos = Float32Array.from({ length: n }, (_, i) => Math.cos((i * Math.PI * 2) / n + phase) * amp);
    for (let at = 0; at < n * n; at++) {
      const step = (kx * (at % n) + kz * (at >> 8)) & (n - 1);
      h[at]! += sin[step]!;
      sx[at]! += cos[step]! * kx;
      sz[at]! += cos[step]! * kz;
    }
  }
  const lace = laceTile(rand);
  const px = new Uint8Array(n * n * 4);
  const byte = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * 255);
  for (let at = 0; at < n * n; at++) {
    px[at * 4] = byte(0.5 + h[at]! / TILE_HEIGHT);
    px[at * 4 + 1] = byte(0.5 + sx[at]! / TILE_SLOPE);
    px[at * 4 + 2] = byte(0.5 + sz[at]! / TILE_SLOPE);
    px[at * 4 + 3] = byte(lace[at]!);
  }
  return px;
}

/** The lace of foam over the tile: 1 in the middle of its holes, falling to its threads. */
function laceTile(rand: () => number): Float32Array {
  const n = TILE;
  const holes = new Float32Array(LACE * LACE * 3);
  for (let k = 0; k < holes.length; k += 3) holes.set([0.12 + rand() * 0.76, 0.12 + rand() * 0.76, (0.72 + rand() * 0.56) ** -2], k);
  // Bent, so that no row of holes shows.
  const bent = (waves: number): Float32Array => Float32Array.from({ length: n }, (_, k) => 0.28 * Math.sin((k * Math.PI * 2 * waves) / n));
  const [bendU, bendV] = [bent(4), bent(3)];
  const out = new Float32Array(n * n);
  for (let at = 0; at < n * n; at++) {
    const [i, j] = [at % n, Math.floor(at / n)];
    const u = (i * LACE) / n + bendU[j]!;
    const v = (j * LACE) / n + bendV[i]!;
    let near = 9;
    for (let cj = Math.floor(v) - 2; cj <= Math.floor(v) + 2; cj++) {
      for (let ci = Math.floor(u) - 2; ci <= Math.floor(u) + 2; ci++) {
        const k = (((cj + LACE) % LACE) * LACE + ((ci + LACE) % LACE)) * 3;
        near = Math.min(near, ((ci + holes[k]! - u) ** 2 + (cj + holes[k + 1]! - v) ** 2) * holes[k + 2]!);
      }
    }
    out[at] = 1 - Math.sqrt(near);
  }
  return out;
}
