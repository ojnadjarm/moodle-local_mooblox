import { injectStyle, UI_FONT } from '../../ui/style';

const CSS = `
.mooblox-show { position: absolute; inset: 0; z-index: 40; touch-action: none; cursor: default; -webkit-tap-highlight-color: transparent; }
.mooblox-show.is-over { pointer-events: none; }
.mooblox-show .night { position: absolute; inset: 0; background: #101a3c; opacity: 0; }
.mooblox-show button { position: absolute; right: max(14px, env(safe-area-inset-right)); bottom: max(24px, env(safe-area-inset-bottom)); display: inline-flex; align-items: center; gap: 8px;
  min-height: 48px; padding: 0 18px 0 12px; border: 0; border-radius: 999px; background: #fff; color: #1c2b45; font: 800 16px ${UI_FONT}; cursor: pointer; box-shadow: 0 6px 16px rgba(10,16,40,.4); animation: mooblox-show-in .6s 1s both; }
.mooblox-show.is-over button { display: none; }
.mooblox-show svg { width: 26px; height: 26px; }
.mooblox-show button:focus-visible { outline: 4px solid #fff; outline-offset: 2px; }
.mooblox-showing > :not(canvas, .mooblox-vignette, .mooblox-show) { opacity: 0 !important; transition: opacity .5s; }
@keyframes mooblox-show-in { from { opacity: 0; } to { opacity: 1; } }
`;
const SKIP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 6l6 6-6 6M13 6l6 6-6 6"/></svg>';
/** Keys the child may be walking with as it begins, or that belong to the browser: they skip nothing. */
const PASS = /^(Key[WASD]|Arrow.+|Shift.+|Control.+|Alt.+|Meta.+|Tab|CapsLock|F\d+)$/;

/** The screen during a show: the rest of the HUD away, one Skip button, and every tap, click or key ends the show. */
export class ShowScreen {
  private readonly element = document.createElement('div');
  private readonly nightEl = document.createElement('div');
  private on = false;

  constructor(private readonly host: HTMLElement, skip: string, onSkip: () => void) {
    injectStyle('mooblox-show-style', CSS);
    this.element.className = 'mooblox-show is-over';
    this.element.hidden = true;
    this.nightEl.className = 'night';
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `${SKIP}<span></span>`;
    b.querySelector('span')!.textContent = skip;
    this.element.append(this.nightEl, b);
    host.append(this.element);
    // Before anything else hears it: a held pointer clicks the world behind, and keys open the bag and the map.
    const end = (e: Event): void => {
      if (!this.on) return;
      e.stopImmediatePropagation();
      if (e.cancelable) e.preventDefault();
      onSkip();
    };
    window.addEventListener('pointerdown', end, true);
    window.addEventListener('keydown', (e) => {
      if (!this.on || PASS.test(e.code)) return;
      if (!e.repeat) end(e);
      else e.stopImmediatePropagation();
    }, true);
  }

  open(): void {
    this.on = true;
    this.element.hidden = false;
    this.element.classList.remove('is-over');
    this.host.classList.add('mooblox-showing');
  }

  close(): void {
    this.on = false;
    this.element.classList.add('is-over');
    this.host.classList.remove('mooblox-showing');
  }

  /** How far the night has closed over a skipped show (0..1). */
  night(k: number): void {
    this.nightEl.style.opacity = String(k);
    if (k === 0 && !this.on) this.element.hidden = true;
  }
}
