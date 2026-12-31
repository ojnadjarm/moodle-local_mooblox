import { NO_LOOK, type Look } from '../domain/rewards';
import { withOutfit } from '../player/attachments';
import type { Wearable } from '../player/character/compose';
import { toCharacter } from '../player/look';
import type { CreatorTab } from './avatar-picker';
import { VIEWS, type Sitter } from './creator/portraits';
import type { Tile, TileGroup } from './creator/tiles';
import { toggle, WARDROBE_SLOTS, type WardrobeItem, type WardrobeSlot, type WardrobeStrings } from './wardrobe-model';

/** What the wardrobe needs from outside. */
export interface WardrobeSource {
  /** The items to show right now. */
  items(): readonly WardrobeItem[];
  /** What the player wears (kept). */
  readonly worn: Look;
  /** The draft to preview while editing. */
  preview(draft: Look): void;
  /** The model of a hat, to put on the kid of its tile. */
  hat(id: string | null): Wearable | null;
  /** A fresh model of a pet. */
  pet(id: string): Promise<Sitter>;
  /** Keeps the draft (sends it to Moodle). */
  keep(draft: Look): void;
}

/** The creator's Wardrobe tab: hats, outfits and pets; locked ones are grey, with their unlock sentence. */
export class WardrobeTab implements CreatorTab {
  readonly id = 'wardrobe';
  readonly label: string;
  private draft: Look = NO_LOOK;

  constructor(
    private readonly source: WardrobeSource,
    private readonly strings: WardrobeStrings,
  ) {
    this.label = strings.wardrobe_tab;
    this.draft = source.worn;
  }

  get current(): Look {
    return this.draft;
  }

  groups(): readonly TileGroup[] {
    const items = this.source.items();
    return WARDROBE_SLOTS.map((slot) => ({
      id: slot,
      label: this.strings[`wardrobe_${slot}`],
      tiles: [this.tile(null, slot, this.strings.wardrobe_none), ...items.filter((i) => i.slot === slot).map((i) => this.tile(i.id, slot, i.name, i.hint))],
    }));
  }

  commit(): boolean {
    const changed = JSON.stringify(this.draft) !== JSON.stringify(this.source.worn);
    if (changed) this.source.keep(this.draft);
    return changed;
  }

  revert(): void {
    this.draft = this.source.worn;
    this.source.preview(this.draft);
  }

  private tile(id: string | null, slot: WardrobeSlot, name: string, locked = ''): Tile {
    return {
      name,
      locked,
      empty: slot === 'pet' && id === null,
      data: { slot, item: id ?? '' },
      on: () => this.draft[slot] === id,
      pick: () => {
        this.draft = toggle(this.draft, slot, id);
        this.source.preview(this.draft);
      },
      portrait: (look) => {
        if (slot === 'pet') return id ? { view: VIEWS.pet, id, model: () => this.source.pet(id) } : null;
        if (slot === 'outfit') return { view: VIEWS.body, look: toCharacter(withOutfit(look, id)) };
        const hat = this.source.hat(id);
        return { view: VIEWS.hat, look, wearables: hat ? [hat] : [] };
      },
    };
  }
}
