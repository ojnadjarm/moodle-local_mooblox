import type { Field } from '../../player/character/catalog';
import type { CharacterLook } from '../../player/character/look';
import { HAIRSTYLES, type Hairstyle } from '../../player/character/hair';
import { VIEWS, type View } from './portraits';

export type TabId = 'hair' | 'face' | 'skin' | 'clothes';

/** One set of picture tiles: the options of `field`, seen from `view`, with the swatches of `colour` below. */
export interface FieldGroup {
  readonly field: Field;
  readonly view: View | ((look: CharacterLook) => View);
  readonly colour?: Field;
}

const tipsView = ({ tipsBehind, tipsLow }: Hairstyle): View => ({ ...(tipsBehind ? VIEWS.hairBehind : VIEWS.hair), ...(tipsLow && { y: 1.85, size: 2.5 }) });

/** The creator's tabs and their groups; one group shows at a time. */
export const TABS: readonly { readonly id: TabId; readonly groups: readonly FieldGroup[] }[] = [
  {
    id: 'hair',
    groups: [
      { field: 'hair', view: ({ hair }) => (HAIRSTYLES[hair]!.behind ? VIEWS.hairBehind : VIEWS.hair), colour: 'hairc' },
      { field: 'tips', view: ({ hair }) => tipsView(HAIRSTYLES[hair]!), colour: 'tipsc' },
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
      { field: 'top', view: VIEWS.top, colour: 'topc' },
      { field: 'bottom', view: VIEWS.bottom, colour: 'bottomc' },
      { field: 'shoes', view: VIEWS.shoes, colour: 'shoesc' },
    ],
  },
];
