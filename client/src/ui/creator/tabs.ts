import type { Field } from '../../player/character/catalog';
import type { CharacterLook } from '../../player/character/look';
import { HAIRSTYLES, type Hairstyle } from '../../player/character/hair';
import { VIEWS, type View } from './portraits';

export type TabId = 'hair' | 'face' | 'skin' | 'clothes' | 'back';

/** One set of picture tiles: the options of `field`, seen from `view`, with the swatches of `colour` below. */
export interface FieldGroup {
  readonly field: Field;
  readonly view: View | ((look: CharacterLook) => View);
  readonly colour?: Field;
}

const tipsView = ({ tipsBehind, tipsLow, tall }: Hairstyle): View => ({ ...(tipsBehind ? VIEWS.hairBehind : tall ? VIEWS.hairTall : VIEWS.hair), ...(tipsLow && { y: 1.85, size: 2.5 }) });

/** The creator's tabs and their groups; one group shows at a time. */
export const TABS: readonly { readonly id: TabId; readonly groups: readonly FieldGroup[] }[] = [
  {
    id: 'hair',
    groups: [
      { field: 'hair', view: ({ hair }) => (HAIRSTYLES[hair]!.behind ? VIEWS.hairBehind : HAIRSTYLES[hair]!.tall ? VIEWS.hairTall : VIEWS.hair), colour: 'hairc' },
      { field: 'tips', view: ({ hair }) => tipsView(HAIRSTYLES[hair]!), colour: 'tipsc' },
      { field: 'head', view: ({ hair }) => (HAIRSTYLES[hair]!.tall ? VIEWS.hairTall : VIEWS.hair), colour: 'headc' },
    ],
  },
  {
    id: 'face',
    groups: [
      { field: 'eyes', view: VIEWS.face, colour: 'eyec' },
      { field: 'eyecb', view: VIEWS.face },
      { field: 'brows', view: VIEWS.face },
      { field: 'mouth', view: VIEWS.face },
      { field: 'cheeks', view: VIEWS.face },
      { field: 'paint', view: VIEWS.face, colour: 'paintc' },
      { field: 'glasses', view: VIEWS.glasses, colour: 'glassesc' },
    ],
  },
  {
    id: 'skin',
    groups: [
      { field: 'skin', view: VIEWS.skin },
      { field: 'hearing', view: VIEWS.ear, colour: 'hearingc' },
      { field: 'blade', view: VIEWS.blade, colour: 'bladec' },
    ],
  },
  {
    id: 'clothes',
    groups: [
      { field: 'suit', view: VIEWS.suit, colour: 'suitc' },
      { field: 'top', view: VIEWS.top, colour: 'topc' },
      { field: 'print', view: VIEWS.top, colour: 'printc' },
      { field: 'bottom', view: VIEWS.bottom, colour: 'bottomc' },
      { field: 'socks', view: VIEWS.socks, colour: 'socksc' },
      { field: 'shoes', view: VIEWS.shoes, colour: 'shoesc' },
      { field: 'shoescb', view: VIEWS.shoes },
    ],
  },
  { id: 'back', groups: [{ field: 'back', view: ({ back }) => (back === 'wings' ? VIEWS.wings : VIEWS.back), colour: 'backc' }] },
];
