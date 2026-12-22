import { injectStyle, UI_FONT } from './style';

const CSS = `
.mooblox-corner { position: absolute; z-index: 13; top: max(14px, env(safe-area-inset-top)); display: grid; pointer-events: none; font: 800 15px ${UI_FONT}; color: #1c2b45; }
.mooblox-corner > * { pointer-events: auto; }
.mooblox-corner-button { width: 56px; height: 56px; padding: 0; border: 0; border-radius: 50%; background: #fff; color: #1c2b45; display: grid; place-items: center; cursor: pointer;
  box-shadow: 0 3px 0 rgba(28,43,69,.18), 0 6px 16px rgba(28,43,69,.22); touch-action: manipulation; }
.mooblox-corner-button svg { width: 32px; height: 32px; }
.mooblox-corner-sheet { margin-top: 10px; width: min(392px, calc(100vw - 28px)); max-height: calc(100dvh - 94px); overflow-y: auto; box-sizing: border-box; padding: 16px; border-radius: 24px; background: #fff;
  box-shadow: 0 10px 30px rgba(28,43,69,.3); }
.mooblox-corner-sheet[hidden] { display: none; }
.mooblox-corner h3 { margin: 18px 0 8px; font: 800 15px/1 ${UI_FONT}; color: #5a6880; }
.mooblox-corner :focus-visible { outline: 3px solid #ffb224; outline-offset: 2px; }
.mooblox-corner-sheet:focus-visible { outline: none; }
`;

export const svg = (d: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

/** Keys that still do their own work while a sheet is open; they close it first. */
const PASS = /^Key[BMJQ]$/;

export interface SheetDeps {
  /** Whether something else holds the screen: the sheet stays shut. */
  readonly busy: () => boolean;
  /** The sheet opened or closed. */
  readonly opened: (open: boolean) => void;
}

/** A round button in a corner of the screen and the sheet it opens, which holds the keys while open. */
export class Sheet {
  readonly element = document.createElement('div');
  protected readonly button = document.createElement('button');
  protected readonly sheet = document.createElement('div');
  private before: HTMLElement | null = null;

  constructor(private readonly host: HTMLElement, name: string, picture: string, label: string, private readonly deps: SheetDeps) {
    injectStyle('mooblox-corner-style', CSS);
    this.element.className = `mooblox-corner mooblox-${name}`;
    const { button, sheet } = this;
    button.type = 'button';
    button.className = `mooblox-corner-button mooblox-${name}-button`;
    button.innerHTML = picture;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', `mooblox-${name}-sheet`);
    sheet.className = `mooblox-corner-sheet mooblox-${name}-sheet`;
    sheet.id = `mooblox-${name}-sheet`;
    sheet.tabIndex = -1;
    sheet.hidden = true;
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-label', label);
    this.element.append(button, sheet);
    button.addEventListener('click', () => this.toggle());
    document.addEventListener('pointerdown', (e) => this.isOpen && !this.element.contains(e.target as Node) && this.toggle(false));
    // The press that opened it has done its work.
    this.element.addEventListener('keydown', (e) => this.isOpen && !e.defaultPrevented && this.key(e));
    host.append(this.element);
  }

  get isOpen(): boolean {
    return !this.sheet.hidden;
  }

  toggle(open = !this.isOpen): void {
    if (open === this.isOpen || (open && this.deps.busy())) return;
    const focused = document.activeElement;
    this.sheet.hidden = !open;
    this.button.setAttribute('aria-expanded', String(open));
    this.deps.opened(open);
    if (open) {
      this.before = focused instanceof HTMLElement && !this.element.contains(focused) ? focused : null;
      this.sheet.focus({ preventScroll: true });
    } else (this.before?.isConnected ? this.before : this.host.querySelector('canvas'))?.focus({ preventScroll: true });
  }

  /** What the focus walks, the corner's own button first. */
  protected stops(): HTMLElement[] {
    return [...this.element.querySelectorAll<HTMLElement>('button, input')].filter((e) => e.offsetParent !== null);
  }

  private key(e: KeyboardEvent): void {
    if (PASS.test(e.code)) return this.toggle(false);
    // Nothing typed in the sheet walks, jumps or opens what stands behind it.
    e.stopPropagation();
    if (e.code !== 'Tab') return;
    e.preventDefault();
    const stops = this.stops();
    const at = Math.max(0, stops.indexOf(document.activeElement as HTMLElement));
    stops[(at + (e.shiftKey ? stops.length - 1 : 1)) % stops.length]?.focus();
  }
}
