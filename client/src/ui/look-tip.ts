import type { LookMode } from '../player/look-mode';
import { injectStyle, UI_FONT } from './style';

const CSS = `
.mooblox-look-tip { position: absolute; z-index: 9; right: max(12px, env(safe-area-inset-right)); bottom: max(12px, env(safe-area-inset-bottom));
  box-sizing: border-box; max-width: min(320px, calc(100vw - 24px)); padding: 6px 12px; border-radius: 999px; background: rgba(255,255,255,.88);
  box-shadow: 0 3px 10px rgba(0, 40, 80, .2); font: 700 14px/1.3 ${UI_FONT}; color: #2b2f3a; pointer-events: none; }
.mooblox-look-tip[hidden] { display: none; }
.mooblox-look-tip kbd { display: inline-block; min-width: 1.6em; padding: 0 6px; margin: 0 2px; border-radius: 6px; background: #2b2f3a;
  color: #fff; font: inherit; font-size: 12px; text-align: center; }
@media (max-width: 1000px) { .mooblox-look-tip { right: auto; left: 50%; transform: translateX(-50%); width: max-content; }
  .mooblox-look-tip:not([hidden]) ~ .mooblox-prompt { --mooblox-prompt-lift: 44px; } }
.mooblox-look-tip.start { right: auto; left: 50%; transform: translateX(-50%); width: max-content; max-width: calc(100vw - 24px); padding: 9px 20px;
  background: #2b2f3a; color: #fff; font-size: 17px; text-align: center; }
.mooblox-look-tip.start:not([hidden]) ~ .mooblox-prompt { --mooblox-prompt-lift: 54px; }
@media (pointer: coarse) { .mooblox-look-tip.start { bottom: calc(max(16px, env(safe-area-inset-bottom)) + clamp(110px, 26vmin, 180px) + 12px); padding: 9px 12px; font-size: 14px; }
  .mooblox-look-tip.start:not([hidden]) ~ .mooblox-prompt { --mooblox-prompt-lift: calc(clamp(110px, 26vmin, 180px) + 64px); } }
`;

/** Tip texts; `{key}` becomes the mouse-look key's cap (Tab). */
export interface LookTipStrings {
  readonly point_click: string;
  readonly point_tap: string;
  readonly look_on: string;
  readonly look_off: string;
}

export const DEFAULT_LOOK_TIP_STRINGS: LookTipStrings = {
  point_click: 'Click where you want to go. Drag to look around.',
  point_tap: 'Tap where you want to go. Drag to look around.',
  look_on: 'Press {key} to look around with the mouse',
  look_off: 'Press {key} to get the mouse back',
};

/** How the player gets about: not yet, by pointing, or with the keys. Kept across places. */
let habit: 'none' | 'points' | 'keys' = 'none';

/** One small tip on the controls: how to walk until the first click, then the mouse-look key for those who play with the keys. */
export class LookTip {
  readonly root: HTMLElement;
  private mode: LookMode = 'off';

  constructor(host: HTMLElement, private readonly strings: LookTipStrings, private readonly touch: boolean) {
    injectStyle('mooblox-look-tip-style', CSS);
    this.root = document.createElement('div');
    this.root.className = 'mooblox-look-tip';
    this.root.setAttribute('aria-live', 'polite');
    host.appendChild(this.root);
    this.render();
  }

  show(mode: LookMode): void {
    this.mode = mode;
    this.render();
  }

  /** The player just moved by pointing, or with the keys. */
  used(by: 'points' | 'keys'): void {
    if (by === habit) return;
    habit = by;
    this.render();
  }

  private render(): void {
    const s = this.strings;
    const start = this.mode === 'off' && habit === 'none';
    const text = start ? (this.touch ? s.point_tap : s.point_click) : this.mode === 'locked' ? s.look_off : this.mode === 'off' && habit === 'keys' && !this.touch ? s.look_on : '';
    this.root.hidden = text === '';
    this.root.classList.toggle('start', start);
    const [before, after] = text.split('{key}');
    const kbd = document.createElement('kbd');
    kbd.textContent = 'Tab';
    this.root.replaceChildren(before ?? '', ...(after === undefined ? [] : [kbd, after]));
  }
}
