import { BODY, accent, block, box, mirrored, shade, type BoneName, type Part } from './parts';
import { bladeParts, SOCKET_TOP } from './aids';
import { CLOTH } from './catalog';
import { bands, drape } from './shapes';
import { TOPS } from './tops';

export const HAND_TOP = 0.96;
const SLEEVE_SHORT = 1.5;
const SHORTS_HEM = 0.6;
const SHOE_TOP: Readonly<Record<string, number>> = { sneakers: 0.16, boots: 0.34, sandals: 0.06 };
/** How much of the socks shows under rolled-up trousers or a long skirt (m). */
const ROLLED = 0.2;
/** Height of one stripe on socks and leggings (m). */
const STRIPE = 0.1;
/** Chamfers of the body blocks (metres). */
const BEVEL = { head: 0.08, torso: 0.07, arm: 0.06, leg: 0.05, shoe: 0.06, skirt: 0.08 } as const;
/** How far hems, cuffs and the hood stand proud of the cloth they trim. */
const PROUD = 0.012;

/** Head, torso and arms for a top style; `second` is the colour of its trim. */
export function upperBody(top: string, topColour: number, second: number, skin: number, printed: boolean): Part[] {
  const h = BODY.head;
  const head = block('head', h.min[0], h.max[0], h.min[1], h.max[1], h.min[2], h.max[2], skin, BEVEL.head);
  const made = TOPS[top];
  if (made) return [head, ...mirrored((s) => [arm(s, 0.8, made.sleeve, skin)]), ...made.draw(topColour, second)];
  const t = BODY.torso;
  const torso: Part[] =
    top === 'stripes'
      ? [0, 1, 2, 3].map((i) => block('torso', t.min[0], t.max[0], 1.0 + i * 0.225, 1.225 + i * 0.225, t.min[2], t.max[2], i % 2 ? shade(topColour, 1.6) : topColour, BEVEL.torso))
      : [block('torso', t.min[0], t.max[0], t.min[1], t.max[1], t.min[2], t.max[2], topColour, BEVEL.torso)];
  const hem = top === 'hoodie' ? 0.1 : 0.05;
  torso.push(block('torso', t.min[0] - PROUD, t.max[0] + PROUD, t.min[1], t.min[1] + hem, t.min[2] - PROUD, t.max[2] + PROUD, shade(topColour, 0.82), BEVEL.torso + PROUD));
  if (top === 'hoodie') {
    torso.push(box('torso', -0.24, 0.24, 1.14, 1.38, 0.3, 0.33, shade(topColour, 0.8)));
    torso.push(...mirrored((s) => [box('torso', s * 0.1 - 0.015, s * 0.1 + 0.015, printed ? 1.75 : 1.6, 1.86, 0.3, 0.32, CLOTH['white']!)]));
    torso.push(block('torso', -0.3, 0.3, 1.64, 1.98, t.min[2] - 0.1, t.min[2], shade(topColour, 0.9), 0.06));
  } else if (top === 'tank') {
    torso.push(box('torso', -0.2, 0.2, 1.78, 1.9, t.max[2], t.max[2] + 0.004, skin));
  } else {
    torso.push(box('torso', -0.17, 0.17, 1.85, 1.9, t.max[2], t.max[2] + PROUD, shade(topColour, 0.72)));
  }
  const sleeveFrom = sleeveOf(top);
  const arms = mirrored((s) => {
    const a = s > 0 ? BODY.armLeft : BODY.armRight;
    const bone = s > 0 ? 'arm-left' : 'arm-right';
    const out: Part[] = [arm(s, a.min[1], HAND_TOP, skin)];
    if (sleeveFrom > HAND_TOP) out.push(arm(s, HAND_TOP, sleeveFrom, skin));
    const sleeve = top === 'stripes' ? shade(topColour, 1.6) : topColour;
    if (sleeveFrom < a.max[1]) out.push(block(bone, a.min[0], a.max[0], sleeveFrom, a.max[1], a.min[2], a.max[2], sleeve, BEVEL.arm));
    if (top !== 'tank') {
      const cuff = sleeveFrom === HAND_TOP ? 0.08 : 0.06;
      out.push(block(bone, a.min[0] - PROUD, a.max[0] + PROUD, sleeveFrom, sleeveFrom + cuff, a.min[2] - PROUD, a.max[2] + PROUD, shade(sleeve, 0.82), BEVEL.arm + PROUD));
    }
    return out;
  });
  return [head, ...torso, ...arms];
}

/** Where the sleeves of a top begin (m); the top of the arm when it has none. */
export function sleeveOf(top: string): number {
  return TOPS[top]?.sleeve ?? (top === 'tank' ? BODY.torso.max[1] : top === 'longsleeve' || top === 'hoodie' ? HAND_TOP : SLEEVE_SHORT);
}

function arm(s: 1 | -1, y0: number, y1: number, skin: number): Part {
  const a = s > 0 ? BODY.armLeft : BODY.armRight;
  return block(s > 0 ? 'arm-left' : 'arm-right', a.min[0], a.max[0], y0, y1, a.min[2], a.max[2], skin, BEVEL.arm);
}

/** What the legs wear; colours are sRGB. */
export interface Lower {
  readonly bottom: string;
  readonly colour: number;
  readonly socks: string;
  readonly socksColour: number;
  readonly shoes: string;
  readonly shoeColour: number;
  /** The kid's right shoe. */
  readonly otherShoe: number;
  readonly blade: string;
  readonly bladeColour: number;
  /** Under a tunic: a short skirt hangs out below it, and its waist is covered. */
  readonly under: boolean;
  /** The top hangs over the waist instead of being tucked in. */
  readonly loose: boolean;
}

/** Legs, socks, shoes and the skirt; a running blade takes the place of a lower leg and its shoe. */
export function lowerBody(w: Lower, skin: number): Part[] {
  const { bottom, colour, shoes } = w;
  const socks = w.socks !== 'none';
  const lining = shade(colour, 0.6);
  const longHem = (SHOE_TOP[shoes] ?? 0.16) + (socks ? ROLLED : 0.05);
  const legs = mirrored((s) => {
    const l = s > 0 ? BODY.legLeft : BODY.legRight;
    const bone = s > 0 ? 'leg-left' : 'leg-right';
    const x0 = l.min[0] - 0.015;
    const x1 = l.max[0] + 0.015;
    const out: Part[] = [];
    const running = w.blade === 'both' || w.blade === (s > 0 ? 'left' : 'right');
    const shoeTop = running ? SOCKET_TOP : (SHOE_TOP[shoes] ?? 0.16);
    const shoeColour = s > 0 ? w.shoeColour : w.otherShoe;
    if (running) out.push(...bladeParts(s, w.bladeColour));
    else if (shoes === 'sandals') {
      out.push(box(bone, x0, x1, 0, shoeTop, -0.215, 0.24, shoeColour));
      out.push(box(bone, l.min[0] - 0.005, l.max[0] + 0.005, shoeTop, 0.13, 0.04, 0.21, shoeColour));
    } else {
      out.push(block(bone, x0, x1, 0, 0.04, -0.215, 0.25, shoeColour === CLOTH['white'] ? CLOTH['grey']! : CLOTH['white']!, BEVEL.shoe));
      out.push(block(bone, x0, x1, 0.04, shoeTop, -0.215, 0.25, shoeColour, BEVEL.shoe));
    }
    const rolled = socks && !running && bottom === 'trousers';
    const hem = bottom === 'trousers' ? shoeTop + (rolled ? ROLLED : 0) : bottom === 'leggings' ? shoeTop : bottom === 'shorts' ? Math.max(SHORTS_HEM, shoeTop) : 1.0;
    if (hem > shoeTop) {
      if (socks) out.push(stocking(bone, shoeTop, hem, w.socks, w.socksColour));
      else out.push(block(bone, l.min[0], l.max[0], shoeTop, hem, l.min[2], l.max[2], skin, BEVEL.leg));
    }
    if (bottom === 'leggings') {
      out.push(stocking(bone, shoeTop, 1.0, 'striped', colour));
      if (socks && !running) out.push(stocking(bone, shoeTop, shoeTop + 0.24, w.socks, w.socksColour, PROUD), block(bone, l.min[0] - 0.02, l.max[0] + 0.02, shoeTop + 0.24, shoeTop + 0.28, l.min[2] - 0.02, l.max[2] + 0.02, shade(w.socksColour, 0.82), BEVEL.leg));
    } else if (hem < 1.0) out.push(block(bone, l.min[0], l.max[0], hem, 1.0, l.min[2], l.max[2], colour, BEVEL.leg));
    if (bottom === 'shorts' || (running && bottom === 'trousers')) out.push(block(bone, l.min[0] - PROUD, l.max[0] + PROUD, hem, hem + 0.05, l.min[2] - PROUD, l.max[2] + PROUD, shade(colour, 0.82), BEVEL.leg + PROUD));
    if (rolled) out.push(block(bone, l.min[0] - 0.02, l.max[0] + 0.02, hem, hem + 0.08, l.min[2] - 0.02, l.max[2] + 0.02, accent(colour), BEVEL.leg));
    if (bottom === 'pleats' || (w.under && (bottom === 'skirt' || bottom === 'starskirt'))) {
      const [hem, x, z] = w.under ? [0.36, 0.47, 0.38] : [0.66, 0.48, 0.4];
      const fold = bottom === 'pleats' ? 0.84 : undefined;
      out.push(drape(s, [[1.0, w.under ? 0.36 : 0.39, w.under ? 0.2 : 0.25], [hem, x, z]], colour, lining, fold && shade(colour, fold)));
      if (fold) out.push(drape(s, [[hem + 0.04, x + 0.005, z + 0.005], [hem - 0.005, x + 0.013, z + 0.013]], accent(colour), lining, shade(accent(colour), fold), 0.01));
    }
    if (bottom === 'starskirt' && !w.under) {
      out.push(drape(s, [[1.0, 0.39, 0.25], [0.64, 0.58, 0.48]], colour, lining));
      out.push(drape(s, [[0.69, 0.57, 0.47], [0.62, 0.6, 0.5]], accent(colour), lining, undefined, 0.01));
      for (const x of [0.11, 0.38]) for (const behind of [false, true]) out.push({ kind: 'quad', bone, centre: [s * x, 0.83 - x * 0.1, behind ? -0.375 : 0.375], width: 0.18, height: 0.18, tile: 'star', colour: 0xf6c445, behind, lean: behind ? -0.055 : 0.055 });
    }
    if (bottom === 'longskirt') {
      out.push(drape(s, [[1.0, 0.39, 0.25], [0.62, 0.45, 0.37], [longHem, 0.5, 0.42]], colour, lining));
      out.push(drape(s, [[longHem + 0.09, 0.5, 0.42], [longHem - 0.005, 0.512, 0.432]], accent(colour), lining, undefined, 0.01));
    }
    return out;
  });
  if (w.under) return legs;
  if (bottom === 'skirt') {
    legs.push(block('root', -0.42, 0.42, 0.86, 1.06, -0.33, 0.33, colour, BEVEL.skirt));
    legs.push(block('root', -0.46, 0.46, 0.68, 0.86, -0.38, 0.38, shade(colour, 0.92), BEVEL.skirt));
  }
  if (bottom === 'pleats' || bottom === 'longskirt' || bottom === 'starskirt') legs.push(w.loose ? block('root', -0.41, 0.41, 0.94, 0.98, -0.31, 0.31, shade(colour, 0.76), BEVEL.skirt) : block('root', -0.43, 0.43, 0.94, 1.07, -0.35, 0.35, shade(colour, 0.76), BEVEL.skirt));
  return legs;
}

/** A sock or legging round a leg from `y0` to `y1`, striped or plain. */
function stocking(bone: BoneName, y0: number, y1: number, style: string, colour: number, proud = 0): Part {
  const l = bone === 'leg-left' ? BODY.legLeft : BODY.legRight;
  const n = style === 'striped' ? Math.max(2, Math.round((y1 - y0) / STRIPE)) : 1;
  const tones = [colour, accent(colour)];
  return bands(bone, [l.min[0] - proud, l.max[0] + proud, l.min[2] - proud, l.max[2] + proud], BEVEL.leg, Array.from({ length: n + 1 }, (_, i) => y0 + ((y1 - y0) * i) / n), Array.from({ length: n }, (_, i) => tones[i % 2]!));
}
