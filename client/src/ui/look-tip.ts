import type { Controls } from '../player/controls';
import { DEFAULT_SCREEN_STRINGS, type ScreenStrings } from './screen-strings';
import { injectStyle, UI_FONT } from './style';

const CSS = `
.mooblox-look-tip { position: absolute; z-index: 9; left: 50%; bottom: calc(max(24px, env(safe-area-inset-bottom)) + 84px); transform: translateX(-50%); box-sizing: border-box; width: max-content; max-width: min(420px, calc(100% - 32px));
  padding: 10px 18px; border-radius: 18px; background: #fff; color: #1c2b45; font: 800 16px/1.3 ${UI_FONT}; text-align: center; box-shadow: 0 6px 16px rgba(28,43,69,.22); pointer-events: none; }
.mooblox-look-tip[hidden] { display: none; }
`;

/** Seconds without moving after which the tip shows, and how long it stays. */
const LOST = 10;
const SHOWN = 10;

/** Whether the player has found out how to move, kept across places. */
let knows = false;

/** One tip on how to move, for a player who has not moved after a while; gone for good at the first step or once it has had its time. */
export class LookTip {
  readonly root: HTMLElement;
  private idle = 0;
  private readonly strings: ScreenStrings;

  constructor(host: HTMLElement, strings: Readonly<Record<string, string>>, private readonly touch: boolean, private readonly controls: Controls) {
    injectStyle('mooblox-look-tip-style', CSS);
    this.strings = { ...DEFAULT_SCREEN_STRINGS, ...strings };
    this.root = document.createElement('div');
    this.root.className = 'mooblox-look-tip';
    this.root.setAttribute('aria-live', 'polite');
    this.root.hidden = true;
    host.appendChild(this.root);
  }

  /** The player just moved, or had the time to read it. */
  used(): void {
    knows = true;
    this.root.hidden = true;
  }

  /** One frame. */
  step(dt: number): void {
    if (knows) return;
    this.idle += dt;
    if (this.idle < LOST) return;
    if (this.idle > LOST + SHOWN) return this.used();
    const text = this.strings[`tip_${this.touch ? this.controls.touch : this.controls.pc}`];
    if (this.root.textContent !== text) this.root.textContent = text;
    this.root.hidden = false;
  }
}
