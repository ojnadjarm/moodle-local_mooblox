import { box, mirrored, shade, type Part } from './parts';

const FRONT = 0.4;
const EYE_X = 0.19;
const EYE_Y = 2.24;
const EYE = 0.2;

const ROSE = 0xff7f8f;

/** The skin tone pulled towards rose: cheeks that stay warm on every skin. */
export function blush(skin: number): number {
  const mix = (sh: number) => Math.round(((skin >> sh) & 255) * 0.55 + ((ROSE >> sh) & 255) * 0.45);
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}

/** What a face shows; colours are sRGB. */
export interface Face {
  readonly skin: number;
  readonly eyes: string;
  readonly eyeColour: number;
  /** The kid's right eye. */
  readonly otherEye: number;
  readonly brows: string;
  readonly browColour: number;
  readonly mouth: string;
  readonly cheeks: string;
  readonly paint: string;
  readonly paintColour: number;
}

const WINK = 'wink';

/** Eyes (iris tinted by eye colour, white highlight), brows in a darker hair colour, cheeks, paint under all of it, mouth. */
export function faceParts(f: Face): Part[] {
  const painted = f.paint !== 'none';
  return [
    ...(painted ? [across(`paint-${f.paint}`, f.paint === 'mask' ? 2.23 : 2.12, f.paintColour, 0.0014)] : []),
    ...(f.cheeks === 'freckles' ? [across('freckles', 2.12, freckle(f.skin), 0.0007)] : []),
    ...mirrored((s): Part[] => {
      const eyes = f.eyes === WINK && s < 0 ? 'round' : f.eyes;
      return [
        ...(f.cheeks === 'plain' || painted ? [] : [{ kind: 'quad', bone: 'head', centre: [s * 0.25, 2.1, FRONT + 0.002], width: 0.13, height: 0.065, tile: 'blush', colour: blush(f.skin) } as const]),
        { kind: 'quad', bone: 'head', centre: [s * EYE_X, EYE_Y, FRONT + 0.002], width: EYE, height: EYE, tile: `eye-${eyes}`, colour: s < 0 ? f.otherEye : f.eyeColour, mirror: s < 0 },
        { kind: 'quad', bone: 'head', centre: [s * EYE_X, EYE_Y, FRONT + 0.004], width: EYE, height: EYE, tile: `hl-${eyes}`, colour: 0xffffff },
        { kind: 'quad', bone: 'head', centre: [s * EYE_X, 2.37, FRONT + 0.002], width: 0.2, height: 0.08125, tile: `brow-${f.brows}`, colour: shade(f.browColour, 0.8), mirror: s < 0 },
      ];
    }),
    { kind: 'quad', bone: 'head', centre: [0, 2.05, FRONT + 0.002], width: 0.26, height: 0.13, tile: `mouth-${f.mouth}`, colour: 0xffffff },
  ];
}

/** A tile over the whole width of the face, `lift` metres off the skin. */
function across(tile: string, y: number, colour: number, lift: number): Part {
  return { kind: 'quad', bone: 'head', centre: [0, y, FRONT + lift], width: 0.64, height: 0.267, tile, colour };
}

/** Freckles: the skin tone, darker and warmer. */
function freckle(skin: number): number {
  return (Math.round(((skin >> 16) & 255) * 0.74) << 16) | (Math.round(((skin >> 8) & 255) * 0.58) << 8) | Math.round((skin & 255) * 0.5);
}

/** Glasses slot: a frame quad in front of the eyes plus short temples that end before any hair panel. */
export function glassesParts(style: string, colour: number): Part[] {
  if (style === 'none') {
    return [];
  }
  return [
    { kind: 'quad', bone: 'head', centre: [0, EYE_Y, FRONT + 0.03], width: 0.84, height: 0.315, tile: `glasses-${style}`, colour },
    ...mirrored((s) => [box('head', s > 0 ? 0.4 : -0.42, s > 0 ? 0.42 : -0.4, 2.227, 2.253, 0.16, FRONT + 0.03, colour)]),
  ];
}
