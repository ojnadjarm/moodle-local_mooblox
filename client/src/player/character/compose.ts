import { hearingParts } from './aids';
import { CLOTH, EYE_COLOUR, HAIR_COLOUR, SKIN } from './catalog';
import { faceParts, glassesParts } from './face';
import { backParts, headParts } from './gear';
import { hairParts, HAIRSTYLES } from './hair';
import type { CharacterLook } from './look';
import { lowerBody, upperBody } from './outfit';
import { accent, shade, type Part } from './parts';
import { printParts, thickOf } from './print';
import { suitParts } from './suits';
import { TOPS } from './tops';

/** Attachment slots; each holds at most one wearable. */
export type Slot = 'hat' | 'face' | 'back' | 'hand';

/** Something worn on a slot (unlockable hats, capes, held items): parts on rig bones, merged into the character mesh. */
export interface Wearable {
  readonly id: string;
  readonly slot: Slot;
  parts(look: CharacterLook): Part[];
  /** Hair a hat replaces: `crown` drops the hair above the head top. */
  readonly hides?: readonly 'crown'[];
}

/** How far a suit's hood stands off the ears, and its belly off the body (m). */
const HOOD = 0.1;
const SUIT = 0.035;

/** A suit's hood goes down for anything else on the head. */
export const hoodUp = (look: CharacterLook, hat: boolean): boolean => look.suit !== 'none' && look.head === 'none' && !hat;

/** Every part of a character: body, outfit, face, hair, glasses, what is on the head and back, then wearables (one per slot, the last wins). */
export function composeParts(look: CharacterLook, wearables: readonly Wearable[] = []): Part[] {
  const bySlot = new Map<Slot, Wearable>();
  for (const w of wearables) bySlot.set(w.slot, w);
  const worn = [...bySlot.values()];
  const hidden = new Set(worn.flatMap((w) => w.hides ?? []));
  const skin = SKIN[look.skin]!;
  const hairColour = HAIR_COLOUR[look.hairc]!;
  const wrap = HAIRSTYLES[look.hair]!.wrap;
  const eyeColour = EYE_COLOUR[look.eyec]!;
  const cloth = CLOTH[look.topc]!;
  // A trim in the colour of its own cloth would not show.
  const second = look.printc === look.topc ? accent(cloth) : CLOTH[look.printc]!;
  const shoeColour = CLOTH[look.shoesc]!;
  const suited = look.suit !== 'none';
  const hooded = hoodUp(look, bySlot.has('hat'));
  const clothes = suited ? suitParts(look.suit, CLOTH[look.suitc]!, {
    skin,
    hair: hairColour,
    bald: look.hair === 'bald',
    wrapped: wrap !== undefined,
    blade: look.blade,
    bladeColour: CLOTH[look.bladec]!,
    hooded,
    back: look.back !== 'none' || bySlot.has('back'),
    tail: look.back !== 'cape' && look.back !== 'drawcape',
  }) : [
    ...upperBody(look.top, cloth, second, skin, look.print !== 'none'),
    ...printParts(look.print, look.top, cloth, second, look.back !== 'none' || bySlot.has('back')),
    ...lowerBody({
      bottom: look.bottom,
      colour: CLOTH[look.bottomc]!,
      socks: look.socks,
      socksColour: CLOTH[look.socksc]!,
      shoes: look.shoes,
      shoeColour,
      otherShoe: CLOTH[look.shoescb] ?? shoeColour,
      blade: look.blade,
      bladeColour: CLOTH[look.bladec]!,
      under: TOPS[look.top]?.skirted === true,
      loose: look.top in TOPS,
    }, skin),
  ];
  return [
    ...clothes,
    ...faceParts({
      skin,
      eyes: look.eyes,
      eyeColour,
      otherEye: EYE_COLOUR[look.eyecb] ?? eyeColour,
      brows: look.brows,
      browColour: wrap === undefined ? hairColour : shade(skin, 0.4),
      mouth: look.mouth,
      cheeks: look.cheeks,
      paint: look.paint,
      paintColour: CLOTH[look.paintc]!,
    }),
    ...(hooded ? [] : hairParts(look.hair, hairColour, HAIR_COLOUR[look.tipsc]!, look.tips, hidden.has('crown'))),
    ...hearingParts(look.hearing, CLOTH[look.hearingc]!, hooded ? HOOD : wrap),
    ...(bySlot.has('face') ? [] : glassesParts(look.glasses, CLOTH[look.glassesc]!)),
    ...(bySlot.has('hat') ? [] : headParts(look.head, CLOTH[look.headc]!, look.hair)),
    ...(bySlot.has('back') ? [] : backParts(look.back, CLOTH[look.backc]!, suited ? SUIT : thickOf(look.top))),
    ...worn.flatMap((w) => w.parts(look)),
  ];
}
