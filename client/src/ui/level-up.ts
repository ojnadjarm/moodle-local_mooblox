import type { LevelUp } from '../rewards/level-up';
import { COSMETICS } from '../rewards/catalog';
import { itemName } from '../rewards/item-names';
import { playChime } from './chime';
import { confetti } from './confetti';
import { fill } from './hud-model';
import { injectStyle, UI_FONT } from './style';

/** Level-up texts; `{level}`, `{item}` and `{n}` are filled in. */
export interface LevelUpStrings {
  readonly levelup_title: string;
  readonly levelup_unlocked: string;
  readonly levelup_more: string;
  readonly levelup_tailor: string;
  readonly levelup_boatyard: string;
  readonly levelup_tailor_all: string;
  readonly levelup_boatyard_all: string;
  readonly levelup_skip: string;
}

export const DEFAULT_LEVELUP_STRINGS: LevelUpStrings = {
  levelup_title: 'Level {level}!',
  levelup_unlocked: 'You unlocked: {item}',
  levelup_more: '{item} and {n} more',
  levelup_tailor: 'It is waiting for you at the Tailor.',
  levelup_boatyard: 'It is waiting for you at the Boatyard.',
  levelup_tailor_all: 'They are waiting for you at the Tailor.',
  levelup_boatyard_all: 'They are waiting for you at the Boatyard.',
  levelup_skip: 'Tap or press any key to go on',
};

const CONFETTI_MS = 2500;
const SHOW_MS = 6000;
/** Names on one line of the card. */
const NAMED = 2;

const CSS = `
.mooblox-levelup { position: absolute; inset: 0; z-index: 25; display: grid; place-items: center; padding: 16px; box-sizing: border-box;
  background: radial-gradient(circle at 50% 45%, rgba(255, 246, 214, .55), rgba(43, 47, 58, .25) 70%); font-family: ${UI_FONT}; }
.mooblox-levelup canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
.mooblox-levelup-card { position: relative; box-sizing: border-box; width: min(360px, 100%); padding: 56px 22px 20px; border-radius: 28px;
  border: 5px solid #fff; background: #fffaf0; color: #2b2f3a; text-align: center; box-shadow: 0 10px 0 #d2bc9a, 0 18px 40px rgba(43, 47, 58, .35);
  animation: mooblox-levelup-pop .45s cubic-bezier(.2, 1.6, .4, 1) both; }
.mooblox-levelup-badge { position: absolute; left: 50%; top: -46px; width: 96px; height: 96px; transform: translateX(-50%);
  display: grid; place-items: center; color: #fff; font: 900 36px ${UI_FONT}; }
.mooblox-levelup-badge svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.mooblox-levelup-badge span { position: relative; margin-top: 6px; text-shadow: 0 3px 0 #b4583a, 0 0 6px rgba(180, 88, 58, .6); }
.mooblox-levelup-title { margin: 0; font: 900 32px ${UI_FONT}; color: #1f7a78; }
.mooblox-levelup-item { margin: 8px 0 0; font: 800 18px ${UI_FONT}; }
.mooblox-levelup-tailor { margin: 6px 0 0; font: 700 16px/1.3 ${UI_FONT}; }
.mooblox-levelup-skip { margin: 14px 0 0; font: 700 13px ${UI_FONT}; color: #6b6f7c; }
@keyframes mooblox-levelup-pop { from { transform: scale(.4); opacity: 0; } to { transform: none; opacity: 1; } }
.mooblox-levelup.is-calm .mooblox-levelup-card { animation: none; }
@media (min-width: 1800px) { .mooblox-levelup-card { width: 420px; } .mooblox-levelup-title { font-size: 38px; } }
`;

const STAR =
  '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M50 4l13 26 29 4-21 20 5 29-26-14-26 14 5-29L8 34l29-4z" fill="#d49a2a" transform="translate(0 4)"/><path d="M50 4l13 26 29 4-21 20 5 29-26-14-26 14 5-29L8 34l29-4z" fill="#f6c445" stroke="#fff" stroke-width="5" stroke-linejoin="round"/></svg>';

/** What the moment needs from outside. */
export interface LevelUpOptions {
  readonly strings?: Partial<LevelUpStrings> & Readonly<Record<string, string>>;
  readonly chime?: boolean;
  readonly reducedMotion?: () => boolean;
}

/** The level-up moment: confetti for 2.5 s, a chime and a card naming the unlock and where it waits; any key or tap skips it. */
export class LevelUpMoment {
  private element: HTMLElement | null = null;
  private timers: number[] = [];
  private stopConfetti: (() => void) | null = null;
  private readonly strings: LevelUpStrings & Readonly<Record<string, string>>;
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key !== 'Tab') this.close();
  };

  constructor(
    private readonly host: HTMLElement,
    private readonly options: LevelUpOptions = {},
  ) {
    injectStyle('mooblox-levelup-style', CSS);
    this.strings = { ...DEFAULT_LEVELUP_STRINGS, ...options.strings };
  }

  get isOpen(): boolean {
    return this.element !== null;
  }

  /** Shows the moment for `up`, replacing one still on screen. */
  play(up: LevelUp): void {
    this.close();
    const calm = this.options.reducedMotion?.() ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const s = this.strings;
    const el = document.createElement('div');
    el.className = `mooblox-levelup${calm ? ' is-calm' : ''}`;
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = `<div class="mooblox-levelup-card"><div class="mooblox-levelup-badge">${STAR}<span></span></div>
      <h2 class="mooblox-levelup-title"></h2><p class="mooblox-levelup-skip"></p></div>`;
    el.querySelector('.mooblox-levelup-badge span')!.textContent = String(up.level);
    el.querySelector('.mooblox-levelup-title')!.textContent = fill(s.levelup_title, { level: up.level });
    const skip = el.querySelector('.mooblox-levelup-skip')!;
    skip.textContent = s.levelup_skip;
    const line = (name: string, text: string): void => {
      const p = document.createElement('p');
      p.className = `mooblox-levelup-${name}`;
      p.textContent = text;
      skip.before(p);
    };
    // One line for each shop, the boatyard first and the showpieces before the prizes: they are the rare ones.
    const slot = (id: string): string | undefined => COSMETICS[id]?.slot;
    const boats = up.items.filter((id) => slot(id) === 'boat').reverse();
    const kids = up.items.filter((id) => slot(id) === 'kid').reverse();
    const prizes = up.items.filter((id) => slot(id) !== 'boat' && slot(id) !== 'kid');
    for (const [shop, items] of [['boatyard', boats], ['tailor', [...kids, ...prizes]]] as const) {
      if (!items.length) continue;
      const names = items.slice(0, NAMED).map((id) => itemName(id, s)).join(', ');
      const item = items.length > NAMED ? fill(s.levelup_more, { item: names, n: items.length - NAMED }) : names;
      line('item', fill(s.levelup_unlocked, { item }));
      line('tailor', items.length > 1 ? s[`levelup_${shop}_all`] : s[`levelup_${shop}`]);
    }
    el.addEventListener('pointerdown', () => this.close());
    this.host.appendChild(el);
    this.element = el;
    window.addEventListener('keydown', this.onKey, true);
    if (!calm) this.stopConfetti = confetti(el, CONFETTI_MS);
    if (this.options.chime ?? true) playChime();
    this.timers.push(window.setTimeout(() => this.close(), SHOW_MS));
  }

  /** Ends the moment at once. */
  close(): void {
    if (!this.element) {
      return;
    }
    this.element.remove();
    this.element = null;
    this.stopConfetti?.();
    this.stopConfetti = null;
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    window.removeEventListener('keydown', this.onKey, true);
  }
}
