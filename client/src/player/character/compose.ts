import { hearingParts } from './aids';
import { CLOTH, EYE_COLOUR, HAIR_COLOUR, SKIN } from './catalog';
import { faceParts, glassesParts } from './face';
import { hairParts, HAIRSTYLES } from './hair';
import type { CharacterLook } from './look';
import { lowerBody, upperBody } from './outfit';
import { shade, type Part } from './parts';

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

/** Every part of a character: body, outfit, face, hair, glasses, then wearables (one per slot, the last wins). */
export function composeParts(look: CharacterLook, wearables: readonly Wearable[] = []): Part[] {
  const bySlot = new Map<Slot, Wearable>();
  for (const w of wearables) bySlot.set(w.slot, w);
  const worn = [...bySlot.values()];
  const hidden = new Set(worn.flatMap((w) => w.hides ?? []));
  const skin = SKIN[look.skin]!;
  const hairColour = HAIR_COLOUR[look.hairc]!;
  const wrap = HAIRSTYLES[look.hair]!.wrap;
  const eyeColour = EYE_COLOUR[look.eyec]!;
  return [
    ...upperBody(look.top, CLOTH[look.topc]!, skin),
    ...lowerBody(look.bottom, CLOTH[look.bottomc]!, look.shoes, CLOTH[look.shoesc]!, skin, look.blade, CLOTH[look.bladec]!),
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
    ...hairParts(look.hair, hairColour, HAIR_COLOUR[look.tipsc]!, look.tips, hidden.has('crown')),
    ...hearingParts(look.hearing, CLOTH[look.hearingc]!, wrap),
    ...(bySlot.has('face') ? [] : glassesParts(look.glasses, CLOTH[look.glassesc]!)),
    ...worn.flatMap((w) => w.parts(look)),
  ];
}
