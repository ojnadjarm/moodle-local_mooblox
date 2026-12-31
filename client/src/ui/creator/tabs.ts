import type { Field } from '../../player/character/catalog';
import { hangs } from '../../player/character/hair';
import { VIEWS, type View } from './portraits';

export type TabId = 'hair' | 'face' | 'skin' | 'clothes';

/** One set of picture tiles: the options of `field`, seen from `view`, with the swatches of `colour` below. */
export interface FieldGroup {
  readonly field: Field;
  readonly view: View | ((id: string) => View);
  readonly colour?: Field;
}

/** The creator's tabs and their groups; one group shows at a time. */
export const TABS: readonly { readonly id: TabId; readonly groups: readonly FieldGroup[] }[] = [
  { id: 'hair', groups: [{ field: 'hair', view: (id) => (hangs(id) ? VIEWS.hairBehind : VIEWS.hair), colour: 'hairc' }] },
  {
    id: 'face',
    groups: [
      { field: 'eyes', view: VIEWS.face, colour: 'eyec' },
      { field: 'brows', view: VIEWS.face },
      { field: 'mouth', view: VIEWS.face },
      { field: 'glasses', view: VIEWS.glasses, colour: 'glassesc' },
    ],
  },
  { id: 'skin', groups: [{ field: 'skin', view: VIEWS.skin }] },
  {
    id: 'clothes',
    groups: [
      { field: 'top', view: VIEWS.top, colour: 'topc' },
      { field: 'bottom', view: VIEWS.bottom, colour: 'bottomc' },
      { field: 'shoes', view: VIEWS.shoes, colour: 'shoesc' },
    ],
  },
];
