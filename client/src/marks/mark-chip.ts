import { injectStyle, UI_FONT } from '../ui/style';

const CSS = `
.mooblox-mark { position: absolute; z-index: 10; left: max(12px, env(safe-area-inset-left)); top: calc(max(12px, env(safe-area-inset-top)) + 64px);
  max-width: min(360px, calc(100% - 24px)); box-sizing: border-box; display: flex; align-items: center; gap: 8px; padding: 4px 4px 4px 10px;
  border-radius: 999px; border: 3px solid #fff; background: #2fa39a; color: #fff; font: 800 15px/1.2 ${UI_FONT};
  box-shadow: 0 4px 14px rgba(0, 40, 80, .3); }
.mooblox-mark[hidden] { display: none; }
.mooblox-mark svg { width: 22px; height: 22px; flex: none; }
.mooblox-mark-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mooblox-mark-text small { display: block; font-weight: 700; font-size: 12px; opacity: .9; }
.mooblox-mark-clear { flex: none; width: 36px; height: 36px; border-radius: 50%; border: 0; background: rgba(255, 255, 255, .25); color: #fff;
  font: 900 18px ${UI_FONT}; cursor: pointer; }
.mooblox-mark-clear:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; }
.mooblox-mark.refused { background: #6e6d72; padding-right: 14px; }
.mooblox-mark.refused .mooblox-mark-text { white-space: normal; }
.mooblox-mark.refused .mooblox-mark-clear { display: none; }
`;

/** The student's own flag as an icon (teal, not the orange Next gem). */
export const MARK_FLAG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2v20" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><path d="M6 3h13l-3 4.5 3 4.5H6z" fill="#fff"/></svg>';

/** The mark's chip under the Book button: "Marked" and the name with a clear button; a refusal shows its reason for a moment. */
export class MarkChip {
  readonly element: HTMLElement;
  private readonly text: HTMLElement;
  private name: string | null = null;
  private timer = 0;

  constructor(host: HTMLElement, clear: () => void, private readonly labels = { marked: 'Marked', clear: 'Clear mark', cannot: 'Can’t mark this' }) {
    injectStyle('mooblox-mark-style', CSS);
    this.element = document.createElement('div');
    this.element.className = 'mooblox-mark';
    this.element.hidden = true;
    this.element.setAttribute('role', 'status');
    this.element.innerHTML = `${MARK_FLAG}<span class="mooblox-mark-text"></span><button type="button" class="mooblox-mark-clear">✕</button>`;
    this.text = this.element.querySelector('.mooblox-mark-text')!;
    const button = this.element.querySelector('button')!;
    button.setAttribute('aria-label', labels.clear);
    button.title = labels.clear;
    button.addEventListener('click', clear);
    host.appendChild(this.element);
  }

  /** Shows the mark's name (ending a refusal), or hides the chip with no mark. */
  show(name: string | null): void {
    this.name = name;
    window.clearTimeout(this.timer);
    this.timer = 0;
    this.render();
  }

  /** Says why a mark was refused for 3 s, then shows the mark again. */
  refuse(name: string, reason: string): void {
    window.clearTimeout(this.timer);
    this.element.hidden = false;
    this.element.classList.add('refused');
    this.element.dataset['refused'] = reason;
    this.text.replaceChildren(`${this.labels.cannot}: ${name}`, Object.assign(document.createElement('small'), { textContent: reason }));
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      this.render();
    }, 3000);
  }

  dispose(): void {
    window.clearTimeout(this.timer);
    this.element.remove();
  }

  private render(): void {
    this.element.classList.remove('refused');
    delete this.element.dataset['refused'];
    this.element.hidden = this.name === null;
    this.text.replaceChildren(Object.assign(document.createElement('small'), { textContent: this.labels.marked }), this.name ?? '');
  }
}
