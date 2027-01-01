import type { EarnedPart, Look } from '../domain/rewards';
import { uncover } from '../player/attachments';
import type { AvatarFactory, AvatarLook } from '../player/avatar-kit';
import { colourOf, EARNED, labelOf, OPTIONS, type Field } from '../player/character/catalog';
import { DEFAULT_LOOK, isDrawnOn, putOn, randomLook, type CharacterLook } from '../player/character/look';
import { toCharacter } from '../player/look';
import { LookHistory } from './creator/history';
import { Portraits } from './creator/portraits';
import { CreatorPreview } from './creator/preview';
import { TABS, type FieldGroup } from './creator/tabs';
import { TileSheet, type TileGroup } from './creator/tiles';
import { fill } from './hud-model';
import { injectStyle, UI_FONT } from './style';

const CSS = `
.mooblox-creator button:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; }
.mooblox-creator { position: absolute; inset: 0; z-index: 29; box-sizing: border-box; display: grid; grid-template-rows: auto minmax(0, 1fr);
  grid-template-columns: minmax(0, 1fr);
  padding: max(10px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
  background: linear-gradient(#a9dcff, #e8f6ff 60%); font: 700 16px/1.3 ${UI_FONT}; color: #2b2f3a; overflow: hidden; }
.mooblox-creator[hidden] { visibility: hidden; }
.mooblox-creator * { box-sizing: border-box; }
.mooblox-creator-bar { width: min(1500px, 100%); margin: 0 auto 10px; display: flex; align-items: center; gap: 10px; }
.mooblox-creator-title { flex: 1; min-width: 0; margin: 0; font: 900 clamp(20px, 2.4vw, 32px) ${UI_FONT}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mooblox-creator-btn { min-height: 48px; padding: 0 18px; border-radius: 999px; border: 0; font: 800 17px ${UI_FONT}; cursor: pointer; flex: none;
  background: #fff; color: #2b2f3a; box-shadow: 0 3px 0 rgba(0, 40, 80, .18); touch-action: manipulation; }
.mooblox-creator-btn:disabled { opacity: .45; cursor: default; }
.mooblox-creator-save { background: #2fbf4a; color: #fff; }
.mooblox-creator-body { width: min(1500px, 100%); margin: 0 auto; min-height: 0; display: grid; gap: 14px;
  grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); }
.mooblox-creator-stage { position: relative; min-height: 0; border-radius: 24px; background: radial-gradient(circle at 50% 85%, #fff 0, #d7efff 45%, transparent 70%);
  touch-action: none; cursor: grab; overflow: hidden; }
.mooblox-creator-stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.mooblox-creator-tools { position: absolute; z-index: 1; left: 0; right: 0; bottom: 12px; display: flex; justify-content: center; gap: 10px; }
.mooblox-creator-panel { min-height: 0; display: grid; grid-template: auto minmax(0, 1fr) / minmax(0, 1fr); gap: 10px; background: #fff; border-radius: 24px;
  padding: 12px; box-shadow: 0 10px 30px rgba(0, 30, 70, .18); }
.mooblox-creator-tabs { display: flex; gap: 8px; }
.mooblox-creator-tab { flex: 1 1 0; min-width: max-content; min-height: 56px; border-radius: 16px; border: 0; background: #eef4fb; color: #2b2f3a; font: 900 clamp(15px, 1.4vw, 20px) ${UI_FONT};
  cursor: pointer; touch-action: manipulation; }
.mooblox-creator-tab[aria-selected="true"] { background: #1e88e5; color: #fff; }
.mooblox-creator-tabs, .mooblox-creator-groups { overflow-x: auto; padding: 4px; }
.mooblox-creator-options { min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 8px; }
.mooblox-creator-groups { display: flex; flex: none; gap: 8px; }
.mooblox-creator-group { flex: none; min-height: 48px; padding: 0 16px; border-radius: 999px; border: 0; background: none; color: #5b6475; font: 800 16px ${UI_FONT};
  cursor: pointer; touch-action: manipulation; }
.mooblox-creator-group[aria-pressed="true"] { background: #e3effb; color: #1566b0; }
.mooblox-creator .mooblox-tiles { flex: 1; }
.mooblox-creator .mooblox-swatches { flex: none; }
.mooblox-tile[aria-pressed="true"], .mooblox-swatch[aria-pressed="true"] { border-color: #1e88e5; box-shadow: 0 0 0 3px #1e88e5; }
@media (max-width: 760px), (max-aspect-ratio: 4/5) {
  .mooblox-creator-body { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(200px, 38%) minmax(0, 1fr); }
  .mooblox-creator-title { font-size: 20px; }
  .mooblox-creator-btn { padding: 0 14px; }
}
@media (max-width: 420px) {
  .mooblox-creator-title { font-size: 18px; }
  .mooblox-creator-tabs { gap: 4px; }
  .mooblox-creator-tab { min-height: 48px; padding: 0 2px; font-size: 14px; }
  .mooblox-creator-group { padding: 0 12px; font-size: 15px; }
}
`;

/** Labels of the creator. */
export interface AvatarPickerStrings {
  readonly creator_title: string;
  readonly creator_hair: string;
  readonly creator_face: string;
  readonly creator_skin: string;
  readonly creator_clothes: string;
  readonly creator_back: string;
  readonly creator_draw: string;
  readonly creator_random: string;
  readonly creator_undo: string;
  readonly creator_save: string;
  readonly creator_cancel: string;
  readonly yard_locked: string;
  readonly yard_locked_one: string;
  readonly [field: `creator_field_${string}`]: string;
}

export const DEFAULT_AVATAR_PICKER_STRINGS: AvatarPickerStrings = {
  creator_title: 'Make your character',
  creator_hair: 'Hair',
  creator_face: 'Face',
  creator_skin: 'Body',
  creator_clothes: 'Clothes',
  creator_back: 'Back',
  creator_draw: 'Draw your own',
  creator_random: 'Surprise me',
  creator_undo: 'Undo',
  creator_save: 'Save',
  creator_cancel: 'Cancel',
  yard_locked: 'Level up {n} more times',
  yard_locked_one: 'Level up one more time',
  creator_field_hair: 'Hairstyle',
  creator_field_hairc: 'Hair colour',
  creator_field_tips: 'Second colour',
  creator_field_tipsc: 'Colour of tips, bands and beads',
  creator_field_eyes: 'Eyes',
  creator_field_eyec: 'Eye colour',
  creator_field_eyecb: 'Other eye',
  creator_field_brows: 'Eyebrows',
  creator_field_mouth: 'Mouth',
  creator_field_cheeks: 'Cheeks',
  creator_field_paint: 'Face paint',
  creator_field_paintc: 'Paint colour',
  creator_field_glasses: 'Glasses',
  creator_field_glassesc: 'Glasses colour',
  creator_field_hearing: 'Hearing aids',
  creator_field_hearingc: 'Hearing aid colour',
  creator_field_blade: 'Running blade',
  creator_field_bladec: 'Running blade colour',
  creator_field_skin: 'Skin tone',
  creator_field_suit: 'Animal suit',
  creator_field_suitc: 'Suit colour',
  creator_field_top: 'Top',
  creator_field_topc: 'Top colour',
  creator_field_print: 'Print and trim',
  creator_field_printc: 'Colour of print and trim',
  creator_field_bottom: 'Bottom',
  creator_field_bottomc: 'Bottom colour',
  creator_field_socks: 'Socks',
  creator_field_socksc: 'Socks colour',
  creator_field_shoes: 'Shoes',
  creator_field_shoesc: 'Shoes colour',
  creator_field_shoescb: 'Other shoe',
  creator_field_head: 'On your head',
  creator_field_headc: 'Colour of what is on your head',
  creator_field_back: 'On your back',
  creator_field_backc: 'Colour of what is on your back',
};

/** A tab another module adds to the creator (the wardrobe): it edits a draft the preview shows, kept on Save. */
export interface CreatorTab {
  readonly id: string;
  readonly label: string;
  /** What the tab shows now; a picked tile edits the draft. */
  groups(): readonly TileGroup[];
  /** What the draft wears now, and putting on another (Undo, or clothes picked over an outfit). */
  readonly current: Look;
  wear(draft: Look): void;
  /** Keeps the draft on Save; true when it changed what the player wears. */
  commit(): boolean;
  /** Drops the draft (on open and Cancel). */
  revert(): void;
}

/** What the creator asks of its owner. */
export interface AvatarPickerActions {
  opened(): void;
  closed(): void;
  /** The look on Save, to wear now (also when only an added tab's draft changed). */
  picked(look: AvatarLook): void;
  /** Called on Save when the look differs from the one last kept. */
  kept(look: AvatarLook): void;
  /** Opens the drawing board over the creator; `done` runs when the child is back. */
  draw(done: () => void): void;
}

/** One step of the edit: the look, and what an added tab wears over it. */
interface Step {
  readonly look: CharacterLook;
  readonly worn?: Look | undefined;
}

/** The Tailor's full-screen character creator: tabs, live turntable, random, undo; Save keeps, Cancel or Esc drops. */
export class AvatarPicker {
  readonly element: HTMLElement;
  readonly preview: CreatorPreview;
  private readonly history: LookHistory<Step>;
  private readonly tabButtons = new Map<string, HTMLButtonElement>();
  private readonly options: HTMLElement;
  private readonly undoButton: HTMLButtonElement;
  private tab: string = 'hair';
  /** The built-in tab whose options are in the panel (laid out while hidden, so opening on it only repaints). */
  private rendered: string | null = null;
  private sheet: TileSheet | null = null;
  /** The group last open in each tab. */
  private readonly groupOf = new Map<string, string>();
  private readonly extra: CreatorTab[] = [];
  private readonly tabsElement: HTMLElement;
  private keptLook: CharacterLook;
  private earned: readonly EarnedPart[] = [];

  constructor(
    host: HTMLElement,
    factory: AvatarFactory,
    look: AvatarLook,
    private readonly strings: AvatarPickerStrings,
    private readonly actions: AvatarPickerActions,
  ) {
    injectStyle('mooblox-creator-style', CSS);
    this.keptLook = toCharacter(look);
    this.history = new LookHistory<Step>({ look: this.keptLook });
    this.element = document.createElement('section');
    this.element.className = 'mooblox-creator';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-modal', 'true');
    this.element.setAttribute('aria-labelledby', 'mooblox-creator-title');
    this.element.innerHTML = `<div class="mooblox-creator-bar"><h2 class="mooblox-creator-title" id="mooblox-creator-title"></h2></div>
      <div class="mooblox-creator-body"><div class="mooblox-creator-stage"><div class="mooblox-creator-tools"></div></div>
      <div class="mooblox-creator-panel"><div class="mooblox-creator-tabs" role="tablist"></div><div class="mooblox-creator-options" role="tabpanel"></div></div></div>`;
    this.element.querySelector('h2')!.textContent = strings.creator_title;
    const bar = this.element.querySelector('.mooblox-creator-bar')!;
    const cancel = this.button_('mooblox-creator-btn mooblox-creator-cancel', strings.creator_cancel, () => this.close(false));
    const save = this.button_('mooblox-creator-btn mooblox-creator-save', strings.creator_save, () => this.close(true));
    bar.append(cancel, save);
    const tools = this.element.querySelector('.mooblox-creator-tools')!;
    this.undoButton = this.button_('mooblox-creator-btn mooblox-creator-undo', strings.creator_undo, () => this.undo());
    tools.append(
      this.button_('mooblox-creator-btn mooblox-creator-random', strings.creator_random, () => this.surprise()),
      this.undoButton,
    );
    const stage = this.element.querySelector<HTMLElement>('.mooblox-creator-stage')!;
    this.preview = new CreatorPreview(stage, factory, new Portraits(() => factory.create(DEFAULT_LOOK)));
    this.tabsElement = this.element.querySelector<HTMLElement>('.mooblox-creator-tabs')!;
    for (const t of TABS) this.tabButton(t.id, strings[`creator_${t.id}`]);
    this.options = this.element.querySelector('.mooblox-creator-options')!;
    this.selectTab(this.tab);
    this.element.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close(false);
      }
    });
    host.append(this.element);
  }

  /** Adds a tab after the built-in ones. */
  addTab(tab: CreatorTab): void {
    this.extra.push(tab);
    this.tabButton(tab.id, tab.label);
  }

  /** The things to earn that are shown, the child's or with how far away they are. */
  setEarned(parts: readonly EarnedPart[]): void {
    if (JSON.stringify(parts) === JSON.stringify(this.earned)) return;
    this.earned = parts;
    this.selectTab(this.tab);
  }

  /** The look being edited (the saved one while closed). */
  get current(): CharacterLook {
    return this.history.current.look;
  }

  get isOpen(): boolean {
    return !this.element.hidden;
  }

  open(): void {
    if (this.isOpen) return;
    for (const t of this.extra) t.revert();
    this.history.reset(this.step(this.keptLook));
    this.element.hidden = false;
    this.actions.opened();
    this.preview.start();
    if (this.rendered === this.tab) this.mark();
    else this.selectTab(this.tab);
    void this.preview.show(this.current);
    this.tabButtons.get(this.tab)?.focus();
  }

  /** Closes; `save` wears and keeps the look, otherwise it is dropped. */
  close(save: boolean): void {
    if (!this.isOpen) return;
    const look = this.current;
    this.element.hidden = true;
    this.preview.stop();
    const dressed = save && this.extra.map((t) => t.commit()).some(Boolean);
    if (!save) for (const t of this.extra) t.revert();
    if (save && JSON.stringify(look) !== JSON.stringify(this.keptLook)) {
      this.keptLook = look;
      this.actions.picked(look);
      this.actions.kept(look);
    } else if (dressed) {
      this.actions.picked(look);
    }
    this.history.reset(this.step(this.keptLook));
    this.preview.warm(this.keptLook);
    this.actions.closed();
  }

  private step(look: CharacterLook): Step {
    return { look, worn: this.extra[0]?.current };
  }

  /** Puts on `look`, picked in `field`: an outfit or hat that would hide it comes off. */
  private dress(look: CharacterLook, field: Field): void {
    for (const t of this.extra) {
      const seen = uncover(t.current, field);
      if (seen !== t.current) t.wear(seen);
    }
    this.history.push(this.step(look));
    this.show(look);
  }

  private surprise(): void {
    const owned = this.earned.filter((e) => e.owned).map((e) => e.part);
    this.dress(randomLook(Math.random, this.current, owned), 'top');
  }

  private undo(): void {
    const { look, worn } = this.history.undo();
    if (worn) this.extra[0]!.wear(worn);
    this.show(look);
  }

  private show(look: CharacterLook): void {
    void this.preview.show(look);
    this.mark();
  }

  private tabButton(id: string, label: string): void {
    const b = this.button_('mooblox-creator-tab', label, () => this.selectTab(id));
    b.setAttribute('role', 'tab');
    b.dataset['tab'] = id;
    this.tabsElement.appendChild(b);
    this.tabButtons.set(id, b);
  }

  private selectTab(id: string): void {
    this.tab = id;
    for (const [t, b] of this.tabButtons) b.setAttribute('aria-selected', String(t === id));
    const extra = this.extra.find((t) => t.id === id);
    this.rendered = extra ? null : id;
    const groups = extra ? extra.groups() : TABS.find((t) => t.id === id)!.groups.map((g) => this.fieldGroup(g)).filter((g) => g.tiles.length > 1);
    this.showGroup(groups, this.groupOf.get(id) ?? groups[0]!.id);
  }

  /** Fills the panel with one of the tab's `groups`, under the names of all when there are more. */
  private showGroup(groups: readonly TileGroup[], id: string): void {
    this.groupOf.set(this.tab, id);
    this.sheet = new TileSheet(groups.find((g) => g.id === id)!, this.preview.portraits, () => {
      this.history.push(this.step(this.current));
      this.show(this.current);
      this.turn();
    });
    const names = document.createElement('div');
    names.className = 'mooblox-creator-groups';
    for (const g of groups) {
      const b = this.button_('mooblox-creator-group', g.label, () => {
        this.showGroup(groups, g.id);
        this.options.querySelector<HTMLElement>(`[data-group="${g.id}"]`)?.focus();
      });
      b.dataset['group'] = g.id;
      b.setAttribute('aria-pressed', String(g.id === id));
      names.append(b);
    }
    this.options.replaceChildren(...(groups.length > 1 ? [names] : []), ...this.sheet.elements);
    this.mark();
    names.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    this.sheet.reveal();
    this.turn();
  }

  /** Turns the kid so that the part on the panel is seen. */
  private turn(): void {
    const view = this.sheet?.view(this.current);
    if (view) this.preview.turnTo(view.yaw);
  }

  /** The options of a field that are free, worn or to be earned here; the rest stays away. */
  private shown(field: Field): readonly string[] {
    return OPTIONS[field].filter((id) => !EARNED[field]?.includes(id) || this.current[field] === id || this.earned.some((e) => e.part === id));
  }

  private locked(field: Field, id: string): string {
    const e = EARNED[field]?.includes(id) && this.current[field] !== id ? this.earned.find((p) => p.part === id) : undefined;
    if (!e || e.owned) return '';
    return e.left === 1 ? this.strings.yard_locked_one : fill(this.strings.yard_locked, { n: e.left });
  }

  /** The tiles of one field, each a picture of this kid with that option, and its colours. */
  private fieldGroup({ field, view, colour }: FieldGroup): TileGroup {
    const choice = (f: Field, id: string) => ({
      name: labelOf(id),
      data: { field: f, option: id },
      on: () => this.current[f] === id,
      pick: () => this.dress(putOn(this.current, f, id), f),
    });
    const label = (f: Field) => this.strings[`creator_field_${f}`] ?? f;
    return {
      id: field,
      label: label(field),
      tiles: this.shown(field).map((id) => ({ ...choice(field, id), locked: this.locked(field, id), drawn: isDrawnOn(id), portrait: (kid) => {
        const look = putOn(kid, field, id);
        return { view: typeof view === 'function' ? view(look) : view, look };
      } })),
      ...((field === 'print' || field === 'back') && { action: { label: this.strings.creator_draw, shown: (look: CharacterLook) => isDrawnOn(look[field]), run: () => this.actions.draw(() => this.redrawn()) } }),
      ...(colour && { colours: { label: label(colour), swatches: OPTIONS[colour].map((id) => ({ ...choice(colour, id), colour: colourOf(colour, id)! })) } }),
    };
  }

  private redrawn(): void {
    this.preview.portraits.redrawn();
    this.mark();
    this.options.querySelector<HTMLElement>('.mooblox-tiles-action')?.focus();
  }

  private mark(): void {
    this.sheet?.mark(this.current);
    this.undoButton.disabled = !this.history.canUndo;
  }

  private button_(className: string, label: string, onClick: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = className;
    b.textContent = label;
    b.title = label;
    b.addEventListener('click', onClick);
    return b;
  }
}
