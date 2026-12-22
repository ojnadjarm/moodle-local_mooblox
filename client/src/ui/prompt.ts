import { HOLD_MS } from './e-key';
import { injectStyle, UI_FONT } from './style';

const CSS = `
.mooblox-prompt { position: absolute; z-index: 10; left: 50%; bottom: max(24px, env(safe-area-inset-bottom)); transform: translateX(-50%); box-sizing: border-box; width: max-content; max-width: min(440px, calc(100% - 32px)); }
.mooblox-prompt[hidden], .mooblox-prompt.aside { display: none; }
.mooblox-prompt-go { width: 100%; min-height: 68px; margin: 0; padding: 10px 26px 14px 18px; border: 0; border-radius: 24px; background: #ffb224; color: #1c2b45; display: flex; align-items: center; gap: 14px;
  text-align: left; cursor: pointer; box-shadow: inset 0 -5px 0 #e08c00, 0 8px 22px rgba(28,43,69,.3); touch-action: manipulation; }
.mooblox-prompt-go svg { flex: none; width: 38px; height: 38px; }
.mooblox-prompt-go > span { min-width: 0; }
.mooblox-prompt-go small { display: block; font: 700 15px/1.2 ${UI_FONT}; }
.mooblox-prompt-text { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; font: 900 20px/1.15 ${UI_FONT}; }
.mooblox-prompt-go kbd { flex: none; margin-left: auto; min-width: 30px; height: 30px; border-radius: 8px; background: rgba(28,43,69,.14); color: #1c2b45; box-shadow: none; display: grid; place-items: center; font: 800 16px ${UI_FONT}; }
.mooblox-prompt.locked .mooblox-prompt-go { background: #e6ebf2; box-shadow: inset 0 -5px 0 #c3cfdd, 0 8px 22px rgba(28,43,69,.3); cursor: default; }
.mooblox-prompt.locked .mooblox-prompt-text { -webkit-line-clamp: 3; font-size: 17px; }
.mooblox-prompt.locked kbd { display: none; }
@media (pointer: coarse) { .mooblox-prompt-go kbd { display: none; } }
@media (hover: hover) { .mooblox-prompt:not(.locked) .mooblox-prompt-go:hover { filter: brightness(1.05); } }
.mooblox-prompt:not(.locked) .mooblox-prompt-go:active { transform: translateY(2px); }
.mooblox-prompt-go:focus-visible { outline: 4px solid #fff; outline-offset: 2px; }
`;

const PICTURES = {
  sail: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11 2.500v11H4zM13 5.500l6 8h-6zM2.500 15.500h19L18.500 21h-13z"/></svg>',
  walk: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7zm0 4.200a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600z"/></svg>',
  none: '',
} as const;
export type PromptPicture = keyof typeof PICTURES;

/** What the button says: a small verb over the name of the thing. */
export interface PromptContent {
  readonly name: string;
  /** The verb, when it is not the prompt's own; '' for none. */
  readonly verb?: string;
  readonly picture?: PromptPicture;
  /** Why it is locked, or null when it is open. */
  readonly locked: string | null;
  readonly openable: boolean;
}

/** The one big button at the bottom of the screen (key E or a tap): the thing the player stands at, or the next step. */
export class ActivityPrompt {
  readonly element: HTMLElement;
  private readonly text: HTMLElement;
  private readonly verb: HTMLElement;
  private readonly picture: HTMLElement;
  private readonly go: HTMLButtonElement;
  /** What a long press on the button does (marking), null for none. */
  hold: (() => void) | null = null;
  /** What a press does while it is locked, null for nothing. */
  onLocked: (() => void) | null = null;

  constructor(host: HTMLElement, onOpen: () => void, private readonly label = 'Open', private readonly locked = 'Locked') {
    injectStyle('mooblox-prompt-style', CSS);
    this.element = document.createElement('div');
    this.element.className = 'mooblox-prompt';
    this.element.hidden = true;
    this.element.setAttribute('role', 'status');
    this.element.innerHTML = '<button type="button" class="mooblox-prompt-go"><i hidden></i><span><small></small><b class="mooblox-prompt-text"></b></span><kbd>E</kbd></button>';
    host.appendChild(this.element);
    this.text = this.element.querySelector('.mooblox-prompt-text')!;
    this.verb = this.element.querySelector('small')!;
    this.picture = this.element.querySelector('i')!;
    this.go = this.element.querySelector('.mooblox-prompt-go')!;
    let timer = 0;
    let held = false;
    const stop = (): void => window.clearTimeout(timer);
    this.go.addEventListener('pointerdown', () => {
      held = false;
      stop();
      const hold = this.hold;
      if (hold) timer = window.setTimeout(() => ((held = true), hold()), HOLD_MS);
    });
    for (const type of ['pointerup', 'pointerleave', 'pointercancel'] as const) this.go.addEventListener(type, stop);
    this.go.addEventListener('contextmenu', (e) => this.hold && e.preventDefault());
    this.go.addEventListener('click', () => {
      if (held) held = false;
      else if (this.element.classList.contains('locked')) this.onLocked?.();
      else onOpen();
    });
  }

  show(content: PromptContent | null): void {
    this.element.hidden = content === null;
    if (!content) {
      return;
    }
    const shut = content.locked !== null || !content.openable;
    this.element.classList.toggle('locked', shut);
    this.go.setAttribute('aria-disabled', String(shut));
    this.verb.textContent = content.locked !== null ? this.locked : (content.verb ?? this.label);
    this.verb.hidden = !this.verb.textContent;
    this.text.textContent = content.locked ? `${content.name}. ${content.locked}` : content.name;
    this.picture.innerHTML = PICTURES[content.picture ?? 'none'];
    this.picture.hidden = !content.picture;
  }

  /** Gives way to a nearer thing's button, or comes back. */
  aside(on: boolean): void {
    if (this.element.classList.contains('aside') !== on) this.element.classList.toggle('aside', on);
  }
}
