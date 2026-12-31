import type { MaterialTier } from '../world/material-kit';

export type QualityTier = 'low' | 'medium' | 'high' | 'xhigh';

export interface QualitySettings {
  /** Highest device pixel ratio the canvas renders at. */
  readonly maxDpr: number;
  readonly shadows: boolean;
  readonly shadowMapSize: number;
  readonly antialias: boolean;
  readonly materials: MaterialTier;
  /** Post chain (bloom, grade); off tiers get the grade's vignette as a CSS overlay. */
  readonly post: boolean;
  /** Districts further than this from the camera (edge, metres) are not drawn while playing. */
  readonly districtDistance: number;
  /** Triangles the district scenery may draw (nearest districts first); Infinity = no cap. */
  readonly sceneryTris: number;
}

export const QUALITY: Readonly<Record<QualityTier, QualitySettings>> = {
  low: { maxDpr: 1, shadows: false, shadowMapSize: 1024, antialias: false, materials: 'low', post: false, districtDistance: 110, sceneryTris: 55000 },
  medium: { maxDpr: 1.5, shadows: true, shadowMapSize: 1024, antialias: true, materials: 'standard', post: false, districtDistance: 110, sceneryTris: 90000 },
  high: { maxDpr: 2, shadows: true, shadowMapSize: 2048, antialias: true, materials: 'standard', post: true, districtDistance: 260, sceneryTris: Infinity },
  xhigh: { maxDpr: 2, shadows: true, shadowMapSize: 4096, antialias: true, materials: 'standard', post: true, districtDistance: Infinity, sceneryTris: Infinity },
};

export const TIERS = Object.keys(QUALITY) as QualityTier[];

/** Device facts the starting tier is picked from. */
export interface DeviceHints {
  readonly query: string | null;
  readonly memoryGb: number | undefined;
  readonly cores: number;
  readonly coarse: boolean;
  /** Unmasked WebGL renderer string, '' when the browser hides it. */
  readonly gpu?: string;
  /** Tier an earlier visit stepped down to because frames were slow. */
  readonly stored?: string | null;
  /** navigator.userAgent (Chromebooks start low). */
  readonly ua?: string;
}

const STRONG_GPU = /nvidia|geforce|rtx|quadro|radeon (rx|pro)|apple m\d+ (pro|max|ultra)|intel\(r\) arc|intel arc/i;
const WEAK_GPU = /iris|uhd|hd graphics|mali|adreno|powervr|llvmpipe|swiftshader|software|microsoft basic/i;
const PHONE_GPU = /mali|adreno|powervr|apple gpu|llvmpipe|swiftshader|software|microsoft basic|videocore/i;

/** Whether the GPU string names a discrete-class desktop GPU. */
export function strongGpu(gpu: string): boolean {
  return STRONG_GPU.test(gpu) && !WEAK_GPU.test(gpu);
}

const isTier = (t: string | null | undefined): t is QualityTier => !!t && (TIERS as string[]).includes(t);

/**
 * Starting tier: `?quality=` wins, then a tier an earlier visit stepped down to; phones, tablets, Chromebooks, small
 * devices and software or mobile GPUs start low, strong desktop GPUs high, every other laptop or desktop medium.
 * Xhigh only when asked for.
 */
export function pickTier(h: DeviceHints): QualityTier {
  if (isTier(h.query)) {
    return h.query;
  }
  if (isTier(h.stored)) {
    return h.stored;
  }
  const gpu = h.gpu ?? '';
  if ((h.memoryGb !== undefined && h.memoryGb <= 4) || h.cores <= 4 || h.coarse || PHONE_GPU.test(gpu) || /CrOS/.test(h.ua ?? '')) {
    return 'low';
  }
  return h.cores >= 8 && strongGpu(gpu) ? 'high' : 'medium';
}

/** Canvas pixel ratio for a tier. */
export function pixelRatio(tier: QualityTier, deviceDpr: number): number {
  return Math.max(0.5, Math.min(deviceDpr || 1, QUALITY[tier].maxDpr));
}
