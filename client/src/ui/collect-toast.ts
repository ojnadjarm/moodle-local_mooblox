import { injectStyle, UI_FONT } from './style';

const CSS = `
.mooblox-collect-toast { position: absolute; z-index: 12; left: 50%; top: max(14px, env(safe-area-inset-top)); transform: translate(-50%, -8px);
  width: max-content; max-width: calc(100% - 24px); box-sizing: border-box; padding: 8px 18px 9px 10px; border-radius: 999px; border: 4px solid #fff;
  background: rgba(255, 252, 244, .96); color: #2b2f3a; font: 800 16px ${UI_FONT}; box-shadow: 0 4px 14px rgba(0, 40, 80, .3);
  display: flex; align-items: center; gap: 8px; white-space: nowrap; pointer-events: none; opacity: 0;
  transition: opacity .25s, transform .25s cubic-bezier(.2, .8, .2, 1); }
.mooblox-collect-toast.is-on { opacity: 1; transform: translate(-50%, 0); }
.mooblox-collect-toast i { width: 28px; height: 28px; flex: none; border-radius: 50%; display: grid; place-items: center; font-style: normal; }
.mooblox-collect-toast b { color: #6a3fb0; }
.mooblox-collect-toast span { min-width: 0; white-space: normal; line-height: 1.2; text-wrap: balance; }
@media (prefers-reduced-motion: reduce) { .mooblox-collect-toast { transition: none; } }
`;

const ICON: Record<string, [string, string]> = { gem: ['#a774f0', '&#9670;'], crystal: ['#1fa4c9', '&#9650;'], star: ['#f6c445', '&#9733;'] };
const SHOW_MS = 2600;
/** The HUD the toast must never cover (T2704). */
const HUD = '.mooblox-hud-book, .mooblox-hud-avatar, .mooblox-sound, .mooblox-hud-rewards, .mooblox-next .strip, .mooblox-next .flag, .mooblox-sea-hud .tools button, .mooblox-sea-hud .count';
/** Gap kept under a HUD box (px). */
const GAP = 8;

/** A screen box (px). */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The toast's top, centred in a host `width` px wide: `top` unless a `hud` box is in its way, else just under the lowest one there. */
export function toastTop(width: number, size: { w: number; h: number }, top: number, hud: readonly Box[]): number {
  const left = (width - size.w) / 2;
  const blocker = (y: number): Box | undefined => hud.find((r) => left < r.x + r.w && r.x < left + size.w && y < r.y + r.h + GAP && r.y - GAP < y + size.h);
  let y = top;
  for (let r = blocker(y); r; r = blocker(y)) y = r.y + r.h + GAP;
  return y;
}

/** A short top-centre pill after a pick-up: "Gem found! 4 of 13 found". */
export class CollectToast {
  readonly element: HTMLElement;
  private timer = 0;

  constructor(host: HTMLElement) {
    injectStyle('mooblox-collect-toast-style', CSS);
    this.element = document.createElement('div');
    this.element.className = 'mooblox-collect-toast';
    this.element.setAttribute('role', 'status');
    this.element.setAttribute('aria-live', 'polite');
    host.appendChild(this.element);
  }

  show(kind: string, title: string, count: string): void {
    const [bg, glyph] = ICON[kind] ?? ICON['gem']!;
    this.element.replaceChildren();
    const icon = document.createElement('i');
    icon.style.background = bg;
    icon.style.color = '#fff';
    icon.innerHTML = glyph;
    const b = document.createElement('b');
    b.textContent = title;
    const span = document.createElement('span');
    span.append(b, ` ${count}`);
    this.element.append(icon, span);
    this.place();
    this.element.classList.add('is-on');
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.element.classList.remove('is-on'), SHOW_MS);
  }

  /** Moves the toast under the shown HUD boxes in its way. */
  private place(): void {
    const el = this.element;
    el.style.top = '';
    const host = el.offsetParent ?? document.body;
    const o = host.getBoundingClientRect();
    const hud: Box[] = [];
    for (const h of document.querySelectorAll(HUD)) {
      const r = h.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) hud.push({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });
    }
    el.style.top = `${toastTop(o.width, { w: el.offsetWidth, h: el.offsetHeight }, el.offsetTop, hud)}px`;
  }

  dispose(): void {
    window.clearTimeout(this.timer);
    this.element.remove();
  }
}
