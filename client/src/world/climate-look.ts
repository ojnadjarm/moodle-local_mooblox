import { Color, Vector2, Vector4, type Material } from 'three';
import { smooth, type Climate, type Season } from './climate';
import { CAMPUS, type SkyScript } from './look';
import { WIND } from './wind';

/** The sky's colours (sRGB) and the two lights of one moment, each as r, g, b in a row; the strengths of sun and sky light last. */
export const SKY_KEYS = ['zenith', 'upper', 'horizon', 'glow', 'line', 'seaHorizon', 'sea'] as const satisfies readonly (keyof SkyScript)[];
const LIGHTS = ['sun', 'hemi', 'ground'] as const;
type Painted = Readonly<Record<(typeof SKY_KEYS)[number] | (typeof LIGHTS)[number], number>>;
/** Where each light's colour and strength stand in a `SkyNow`. */
export const LIGHT_AT = { sun: 21, hemi: 24, ground: 27, sunK: 30, hemiK: 31 } as const;
export type SkyNow = Float64Array;

/** An sRGB colour as r, g, b in 0..1. */
export function srgb(hex: number): readonly [number, number, number] {
  let c = known.get(hex);
  if (!c) known.set(hex, (c = [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]));
  return c;
}
const known = new Map<number, readonly [number, number, number]>();
const sky = (c: Painted, sunK: number, hemiK: number): SkyNow => Float64Array.from([...[...SKY_KEYS, ...LIGHTS].flatMap((k) => srgb(c[k])), sunK, hemiK]);

const { sky: day, sun, hemi } = CAMPUS;
const SUMMER: Painted = { ...day, sun: sun.color, hemi: hemi.sky, ground: hemi.ground };
/** The sky of a fair day, by season: an autumn's is golden, a winter's pale and clear. */
const FAIR: Readonly<Record<Season, SkyNow>> = {
  spring: sky({ ...SUMMER, upper: 0x86c6f0, horizon: 0xf6ecd6, glow: 0xffe2b0, sun: 0xffeccb }, sun.intensity, hemi.intensity),
  summer: sky(SUMMER, sun.intensity, hemi.intensity),
  autumn: sky({ zenith: 0x3f6fb4, upper: 0x7ba4d2, horizon: 0xffdca8, glow: 0xffb35c, line: 0xfff0cf, seaHorizon: 0xb9d6df, sea: 0x3c7fc0, sun: 0xffd79a, hemi: 0xdfe6fa, ground: 0x9a7a8c }, 3.2, 1.55),
  winter: sky({ zenith: 0x5a93d0, upper: 0x9cc3e6, horizon: 0xf3eee8, glow: 0xffe2c0, line: 0xf5f5f2, seaHorizon: 0xb6d5e6, sea: 0x4a82bd, sun: 0xfff0da, hemi: 0xdde9fa, ground: 0x8b8299 }, 2.6, 1.55),
};
/** The sky under a full cover of cloud, and with snow in it: soft light from everywhere, hardly any sun. */
const CLOUDED = sky({ zenith: 0x7f93ae, upper: 0x9db0c6, horizon: 0xd5dce3, glow: 0xe6e0d6, line: 0xdde3e8, seaHorizon: 0x9db8c9, sea: 0x4b7ba6, sun: 0xeef0f2, hemi: 0xdfe8f2, ground: 0x8d8b9c }, 1.1, 1.75);
const SNOWING = sky({ zenith: 0xa3b6d0, upper: 0xc3d0e0, horizon: 0xeff1f4, glow: 0xf4ece2, line: 0xeef1f4, seaHorizon: 0xb0c4d3, sea: 0x5783a8, sun: 0xfff8ec, hemi: 0xf1f4fa, ground: 0xb4b3bf }, 1.5, 2.05);

/** The sky as the sun goes down, and of a night: blue and light enough to read, its horizon still warm. */
const DUSK = sky({ zenith: 0x47567f, upper: 0x7484ad, horizon: 0xf0bfae, glow: 0xffa87c, line: 0xffd9c4, seaHorizon: 0x9fb0cc, sea: 0x4a6a98, sun: 0xffc4a0, hemi: 0xb4c2ee, ground: 0x6a6a98 }, 1.2, 1.4);
const NIGHT = sky({ zenith: 0x16224f, upper: 0x2b3d78, horizon: 0x8079ac, glow: 0xb891ab, line: 0x8f92c4, seaHorizon: 0x465f97, sea: 0x213f78, sun: 0xb9ccff, hemi: 0x8ba0e6, ground: 0x4a4a80 }, 0.9, 1.1);
const NIGHT_CLOSED = sky({ zenith: 0x1b2444, upper: 0x28335a, horizon: 0x4b557f, glow: 0x4f587f, line: 0x59638c, seaHorizon: 0x394c7b, sea: 0x1d3462, sun: 0xa9bbe8, hemi: 0x7e90cf, ground: 0x444672 }, 0.6, 1.25);
/** A still dawn full of mist: everything pale and close, warm where the sun is coming. */
const MIST = sky({ zenith: 0xa3b6d0, upper: 0xcdd6e2, horizon: 0xf6e6d8, glow: 0xffd2a0, line: 0xf0dccc, seaHorizon: 0xd6d3d8, sea: 0x8fb0c4, sun: 0xffdcb8, hemi: 0xdde4f4, ground: 0x9a8fa6 }, 2.2, 1.7);

/** Moves `out` towards `to` by `k`. */
function mix(out: SkyNow, to: SkyNow, k: number): void {
  for (let i = 0; i < out.length; i++) out[i]! += (to[i]! - out[i]!) * k;
}

/** The sky of this moment, painted over `out` in layers: the season's fair day, then its clouds, its snow, the dark over all of them, and mist. */
export function paintSky(c: Climate, out: SkyNow): SkyNow {
  const { from, k } = c.turning;
  out.set(FAIR[from]);
  mix(out, FAIR[c.season], k);
  const { cloud, snow, dark } = c.seen;
  mix(out, CLOUDED, smooth(cloud) * 0.94);
  mix(out, SNOWING, smooth(snow / 0.6) * 0.9);
  const closed = smooth(cloud);
  mix(out, DUSK, smooth(dark / 0.5) * (1 - 0.3 * closed));
  const night = smooth((dark - 0.35) / 0.65);
  mix(out, NIGHT, night);
  mix(out, NIGHT_CLOSED, night * closed * 0.85);
  // By night mist is only a little paler than the dark.
  if (c.veil.mist) mix(out, MIST, smooth(c.veil.mist) * (1 - 0.85 * night));
  return out;
}

/** The night in every shader: how dark it is (x), how far the lamps are on (y), how many stars show (z), and whether the disc in the sky is the moon (w). */
export const NIGHT_NOW = { value: new Vector4() };
/** What an unlit thing of the day (foam, spray, clouds) is multiplied by; materials share this one colour. */
export const UNLIT = new Color(1, 1, 1);
/** Has an unlit white or vertex-coloured material darken with the night. */
export const ofTheDay = <T extends Material & { color: Color }>(m: T): T => Object.assign(m, { color: UNLIT });
/** The same for a painted board that must stay readable: paper in lamplight. */
export const PAPER = new Color(1, 1, 1);
const PAPER_DIM = new Color(0.66, 0.6, 0.55);
const [WHITE, DIM] = [new Color(1, 1, 1), new Color(0.24, 0.3, 0.52)];

/** How high (rad) the sun or the moon stands: the sun goes down as it gets dark, then the moon comes up in its place, for the one light keeps its direction. */
export function discHeight(dark: number): number {
  return -0.07 + 0.74 * smooth(Math.abs(1 - 2 * dark));
}

/** What a season does to leaves and lawn: two leaf colours side by side, the lawn's, how far each goes, and how many leaves come down. */
interface Growth {
  readonly leaves: readonly [Color, Color];
  readonly lawn: Color;
  readonly turned: number;
  readonly dry: number;
  readonly shed: number;
}
const grows = (a: number, b: number, lawn: number, turned: number, dry: number, shed: number): Growth => ({ leaves: [new Color(a), new Color(b)], lawn: new Color(lawn), turned, dry, shed });
const GROWTH: Readonly<Record<Season, Growth>> = {
  spring: grows(0xf7b3c8, 0xa9dc62, 0xa6d86a, 0.8, 0.2, 0.55),
  summer: grows(0x8fd05c, 0x6fbf5a, 0xa1c270, 0, 0, 0.1),
  autumn: grows(0xd9472b, 0xf2a33a, 0xdcc870, 0.94, 0.34, 1),
  winter: grows(0xa8875f, 0x86a384, 0xc4c69a, 0.7, 0.3, 0.06),
};

/**
 * What the climate does to every shared material (`material-kit.ts`, `planting.ts`): the leaves' two colours and the lawn's, how far they
 * go (leaves, lawn), lying snow and wet, and the one place a roof keeps dry (x, z, radius, height; radius 0: none).
 */
export const GROUND_UNIFORMS = {
  uLeafA: { value: new Color() },
  uLeafB: { value: new Color() },
  uLawn: { value: new Color() },
  uSeason: { value: new Vector2() },
  uLie: { value: new Vector2() },
  uDry: { value: new Vector4() },
};
/** The same for what no season touches: activities, boats, animals, moving parts. */
export const BARE_UNIFORMS = { ...GROUND_UNIFORMS, uSeason: { value: new Vector2() }, uLie: { value: new Vector2() } };
/** How far the clouds have closed (x) and how hard the wind drives the sea over a fair day's (y). */
export const AIR = { value: new Vector2() };
/** How bright what falls is, against a fair day. */
export const DAYLIGHT = { value: 1 };

/** Writes the climate into the wind and the materials' uniforms; returns how many leaves come loose (0..1). */
export function showClimate(c: Climate): number {
  const { from, k } = c.turning;
  const [a, b] = [GROWTH[from], GROWTH[c.season]];
  const u = GROUND_UNIFORMS;
  const { cloud, wind, lying, wet } = c.seen;
  u.uLeafA.value.lerpColors(a.leaves[0], b.leaves[0], k);
  u.uLeafB.value.lerpColors(a.leaves[1], b.leaves[1], k);
  u.uLawn.value.lerpColors(a.lawn, b.lawn, k);
  u.uSeason.value.set(a.turned + (b.turned - a.turned) * k, a.dry + (b.dry - a.dry) * k);
  u.uLie.value.set(smooth(lying), smooth(wet));
  WIND.value.z = wind;
  const { dark } = c.seen;
  NIGHT_NOW.value.set(smooth(dark), smooth((dark - 0.25) / 0.35), smooth((dark - 0.6) / 0.3) * (1 - smooth(cloud * 1.3)), dark > 0.5 ? 1 : 0);
  UNLIT.lerpColors(WHITE, DIM, smooth(dark));
  PAPER.lerpColors(WHITE, PAPER_DIM, smooth(dark));
  AIR.value.set(smooth(cloud), Math.max(0, wind - 0.4) / 0.6);
  return (a.shed + (b.shed - a.shed) * k) * Math.min(1, 0.12 + Math.max(0, wind - 0.4) * 1.9);
}

/** Vertex GLSL of the kit's materials: `climateLeaf(...)` and `climateLawn(...)` recolour a vertex, trees side by side in the season's two colours. */
export const SEASON_GLSL = /* glsl */ `
uniform vec3 uLeafA, uLeafB, uLawn;
uniform vec2 uSeason, uLie;
uniform vec4 uDry;
vec3 climateLeaf(vec3 c, vec2 at) {
  float side = smoothstep(0.3, 0.7, 0.5 + 0.5 * sin(at.x * 0.31 + 2.1 * sin(at.y * 0.17)) * cos(at.y * 0.27 - at.x * 0.06));
  return mix(c, mix(uLeafA, uLeafB, side) * (0.45 + 1.6 * dot(c, vec3(0.3, 0.6, 0.1))), uSeason.x);
}
vec3 climateLawn(vec3 c) { return mix(c, uLawn * (0.3 + 1.5 * c.g), uSeason.y); }
float openSky(vec3 p) { return uDry.z > 0.0 && p.y < uDry.w && distance(p.xz, uDry.xy) < uDry.z ? 0.0 : 1.0; }`;
/** Lying snow (linear). */
export const SNOW_RGB = 'vec3(0.94, 0.96, 1.0)';
