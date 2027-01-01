import type { CharacterLook } from '../../player/character/look';
import { injectStyle, UI_FONT } from '../style';
import { PORTRAIT_PX, type Portrait, type Portraits, type View } from './portraits';

const CSS = `
.mooblox-tiles { min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 5px; display: grid; gap: 10px; align-content: start; grid-auto-rows: max-content;
  grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); }
.mooblox-tile { position: relative; min-width: 0; padding: 0; border: 0; border-radius: 18px; background: #e6f2fd; color: #2b2f3a; cursor: pointer;
  display: flex; flex-direction: column; overflow: hidden; touch-action: manipulation; }
.mooblox-tile canvas { display: block; width: 100%; aspect-ratio: 1; }
.mooblox-tile[aria-pressed="true"] { background: #cfe6fc; }
.mooblox-tile[aria-disabled="true"] { cursor: not-allowed; background: #eef0f4; }
.mooblox-tile[aria-disabled="true"] canvas { filter: grayscale(1); opacity: .5; }
.mooblox-tile small { padding: 0 8px 10px; width: 100%; font: 700 13px/1.25 ${UI_FONT}; color: #4a4e5a; text-align: center; }
.mooblox-tile .none { position: absolute; inset: 0 0 auto; width: 44%; margin: 28% auto 0; color: #a9b8c9; }
.mooblox-tile .lock { position: absolute; top: 8px; right: 8px; width: 22px; height: 22px; color: #5b6475; }
.mooblox-tile .pencil { color: #1e88e5; }
.mooblox-tile[aria-disabled="true"] .pencil { display: none; }
.mooblox-tiles-action { flex: none; min-height: 48px; margin: 0 5px; border: 0; border-radius: 999px; background: #1e88e5; color: #fff; font: 800 16px ${UI_FONT}; cursor: pointer;
  display: flex; align-items: center; justify-content: center; gap: 8px; touch-action: manipulation; }
.mooblox-tiles-action[hidden] { display: none; }
.mooblox-tiles-action svg { width: 20px; height: 20px; }
.mooblox-swatches { display: flex; flex-wrap: wrap; gap: 8px; padding: 5px; }
.mooblox-swatch { flex: none; width: 48px; height: 48px; padding: 0; border-radius: 50%; border: 3px solid #fff; cursor: pointer; box-shadow: 0 0 0 2px #dde6f0;
  touch-action: manipulation; }
@media (max-width: 760px), (max-aspect-ratio: 4/5), (max-height: 500px) {
  .mooblox-tiles { gap: 8px; grid-template-columns: repeat(auto-fill, minmax(76px, 1fr)); }
  .mooblox-tiles.worded { grid-template-columns: repeat(auto-fill, minmax(90px, 1fr)); }
  .mooblox-swatches { flex-wrap: nowrap; overflow-x: auto; overscroll-behavior: contain; }
}
`;

const NONE = '<svg class="none" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M6 18 18 6"/></svg>';
const PENCIL = '<svg class="lock pencil" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19z"/></svg>';
const LOCK = '<svg class="lock" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 10V8a5 5 0 0 1 10 0v2h1v11H6V10zm2 0h6V8a3 3 0 0 0-6 0z"/></svg>';

/** One thing to pick: a picture, or a colour. */
export interface Choice {
  readonly name: string;
  /** Whether the kid has it on now. */
  on(): boolean;
  pick(): void;
  /** `data-*` attributes of the button. */
  readonly data: Readonly<Record<string, string>>;
}

export interface Tile<L = CharacterLook> extends Choice {
  /** The picture for what is edited now; null for `empty`. */
  portrait(look: L): Portrait | null;
  /** Nothing to draw (no pet): a sign says so. */
  readonly empty?: boolean;
  /** How to earn it, while it is locked. */
  readonly locked?: string;
  /** A pencil on the picture: the child draws this one. */
  readonly drawn?: boolean;
}

export interface Swatch extends Choice {
  readonly colour: number;
}

/** A set of tiles that shows at once (with words under them when some are locked), with an optional row of colours below. */
export interface TileGroup<L = CharacterLook> {
  readonly id: string;
  readonly label: string;
  readonly tiles: readonly Tile<L>[];
  /** Each tile goes on and off on its own. */
  readonly several?: boolean;
  /** A button under the tiles, there while `shown`. */
  readonly action?: { readonly label: string; shown(look: L): boolean; run(): void };
  readonly colours?: { readonly label: string; readonly swatches: readonly Swatch[] };
}

/** The buttons of one group: the tiles scroll, the colours stay below. One Tab stop each, arrows move inside. */
export class TileSheet<L = CharacterLook> {
  readonly elements: readonly HTMLElement[];
  private readonly action: HTMLButtonElement | null = null;
  private readonly buttons: { readonly button: HTMLButtonElement; readonly choice: Choice; readonly row: HTMLElement }[] = [];
  private readonly pictures: { readonly canvas: HTMLCanvasElement; readonly tile: Tile<L> }[] = [];

  /** `picked` runs after a tile or colour was picked. */
  constructor(
    private readonly group: TileGroup<L>,
    private readonly portraits: Portraits,
    private readonly picked: () => void,
  ) {
    injectStyle('mooblox-tiles-style', CSS);
    portraits.clear();
    const tiles = this.row('mooblox-tiles', group.label);
    const worded = group.tiles.some((t) => t.locked);
    tiles.classList.toggle('worded', worded);
    for (const tile of group.tiles) {
      const button = this.button(tiles, 'mooblox-tile', tile, tile.locked);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = PORTRAIT_PX;
      button.append(canvas);
      this.pictures.push({ canvas, tile });
      if (worded) {
        const words = document.createElement('small');
        words.textContent = tile.locked || tile.name;
        button.append(words);
      }
      if (tile.empty) button.insertAdjacentHTML('beforeend', NONE);
      if (tile.drawn) button.insertAdjacentHTML('beforeend', PENCIL);
      if (tile.locked) button.insertAdjacentHTML('beforeend', LOCK);
    }
    const colours = group.colours ? this.row('mooblox-swatches', group.colours.label) : null;
    for (const swatch of group.colours?.swatches ?? []) {
      this.button(colours!, 'mooblox-swatch', swatch).style.background = `#${swatch.colour.toString(16).padStart(6, '0')}`;
    }
    if (group.action) {
      this.action = document.createElement('button');
      this.action.type = 'button';
      this.action.className = 'mooblox-tiles-action';
      this.action.innerHTML = PENCIL;
      this.action.append(group.action.label);
      this.action.addEventListener('click', () => group.action!.run());
    }
    this.elements = [tiles, ...(this.action ? [this.action] : []), ...(colours ? [colours] : [])];
  }

  /** Marks what `look` has on and asks for the pictures that changed. */
  mark(look: L): void {
    if (this.action) this.action.hidden = !this.group.action!.shown(look);
    for (const row of this.elements) {
      const own = this.buttons.filter((b) => b.row === row);
      const on = own.find((b) => b.choice.on());
      for (const b of own) {
        b.button.setAttribute('aria-pressed', String(this.group.several ? b.choice.on() : b === on));
        b.button.tabIndex = b === (on ?? own[0]) ? 0 : -1;
      }
    }
    for (const { canvas, tile } of this.pictures) {
      const portrait = tile.portrait(look);
      if (portrait) this.portraits.want(canvas, portrait);
    }
  }

  /** Where the picture of what `look` has on is seen from. */
  view(look: L): View | undefined {
    return this.group.tiles.find((t) => t.on())?.portrait(look)?.view;
  }

  /** Scrolls each row to what is on. */
  reveal(): void {
    for (const b of this.buttons) if (b.button.tabIndex === 0) b.button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  private row(className: string, label: string): HTMLElement {
    const row = document.createElement('div');
    row.className = className;
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);
    row.addEventListener('keydown', (e) => this.arrow(e, row));
    return row;
  }

  private button(row: HTMLElement, className: string, choice: Choice, locked?: string): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.title = locked ? `${choice.name}: ${locked}` : choice.name;
    button.setAttribute('aria-label', button.title);
    Object.assign(button.dataset, choice.data);
    if (locked) button.setAttribute('aria-disabled', 'true');
    else {
      button.addEventListener('click', () => {
        choice.pick();
        this.picked();
      });
    }
    row.append(button);
    this.buttons.push({ button, choice, row });
    return button;
  }

  /** Arrow keys move the focus along the row, up and down by the columns it has. */
  private arrow(e: KeyboardEvent, row: HTMLElement): void {
    const all = [...row.children] as HTMLElement[];
    const at = all.indexOf(e.target as HTMLElement);
    const columns = all.findIndex((b) => b.offsetTop > all[0]!.offsetTop);
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[e.key];
    if (at < 0 || step === undefined) return;
    e.preventDefault();
    const next = all[at + step];
    if (!next) return;
    for (const b of all) b.tabIndex = b === next ? 0 : -1;
    next.focus();
  }
}
