import { injectStyle, UI_FONT } from '../ui/style';
import { iconSvg, type SeaIcon } from './sea-icons';
import { FULL_SAIL } from './full-sail';

const CSS = `
.mooblox-sea-hud { position: absolute; inset: 0; pointer-events: none; z-index: 12; font: 800 16px/1.3 ${UI_FONT}; color: #1c2b45; }
.mooblox-sea-counts { display: flex; flex-wrap: wrap; gap: 4px 12px; font: 800 15px ${UI_FONT}; }
.mooblox-sea-counts[hidden] { display: none; }
.mooblox-sea-counts .count { display: flex; gap: 5px; align-items: center; }
.mooblox-sea-counts i, .mooblox-sea-counts svg { width: 24px; height: 24px; display: block; }
.mooblox-sea-hud .toast { position: absolute; left: 50%; top: max(18px, env(safe-area-inset-top)); transform: translate(-50%, -8px); width: max-content; max-width: min(440px, calc(100% - 172px)); box-sizing: border-box; padding: 12px 18px;
  border-radius: 18px; background: #fff; box-shadow: 0 6px 16px rgba(28,43,69,.22); opacity: 0; transition: opacity .25s, transform .25s; text-align: center; }
.mooblox-sea-hud .toast.on { opacity: 1; transform: translate(-50%, 0); }
@media (max-width: 560px) { .mooblox-sea-hud .toast { left: 14px; max-width: calc(100% - 98px); transform: translateY(-8px); text-align: left; } .mooblox-sea-hud .toast.on { transform: none; } }
.mooblox-sea-hud .flash { position: absolute; inset: 0; background: #fff; opacity: 0; }
.mooblox-sea-hud .full-sail { position: absolute; right: max(14px, env(safe-area-inset-right)); bottom: max(32px, env(safe-area-inset-bottom)); pointer-events: auto; display: inline-flex; align-items: center; gap: 8px;
  min-height: 48px; padding: 0 16px 0 10px; border: 0; border-radius: 999px; background: #fff; color: #1c2b45; font: 800 16px ${UI_FONT}; cursor: pointer; box-shadow: 0 3px 0 rgba(28,43,69,.18), 0 6px 16px rgba(28,43,69,.22); touch-action: manipulation; }
.mooblox-sea-hud .full-sail svg { width: 28px; height: 28px; }
.mooblox-sea-hud .full-sail kbd { font: inherit; background: rgba(28,43,69,.1); color: inherit; border-radius: 6px; padding: 0 7px; }
.mooblox-sea-hud .full-sail[aria-pressed="true"] { background: #ffb224; }
.mooblox-sea-hud .full-sail[hidden] { display: none; }
.mooblox-sea-hud .full-sail:focus-visible { outline: 4px solid #fff; outline-offset: 2px; }
@media (pointer: coarse) { .mooblox-sea-hud .full-sail kbd { display: none; } }
@media (max-width: 820px) { .mooblox-sea-hud .full-sail { bottom: calc(max(24px, env(safe-area-inset-bottom)) + 84px); } }
`;

const ICONS = { star: 'star', gem: 'gem', chest: 'chest', fish: 'fish', spot: 'dolphin' } as const satisfies Record<string, SeaIcon>;
export type CountId = keyof typeof ICONS;
/** The counters to show: with rewards on the whole row, zeros included; none with rewards off or not known yet (`null`). */
export function shownCounts(values: Readonly<Partial<Record<CountId, number>>>, rewards: boolean | null): { readonly id: CountId; readonly n: number }[] {
  return rewards ? (Object.keys(ICONS) as CountId[]).map((id) => ({ id, n: values[id] ?? 0 })) : [];
}
/** How long a toast shows, and the pause before the next one (ms); at most this many wait. */
const TOAST = { show: 2800, gap: 450, queue: 3 } as const;

/** What the sea says over the world: toasts one at a time, Full sail and the white flash; the finds are counted in the bag. */
export class SeaHud {
  readonly element: HTMLElement;
  private readonly counts = new Map<CountId, HTMLElement>();
  private readonly row: HTMLElement;
  private readonly values: Partial<Record<CountId, number>> = {};
  private readonly toastEl: HTMLElement;
  private readonly flashEl: HTMLElement;
  private readonly sailBtn: HTMLButtonElement;
  /** What a tap on Full sail does. */
  onFullSail: (() => void) | null = null;
  private toastTimer = 0;
  private showing: string | null = null;
  private readonly waiting: string[] = [];

  /** `rewards`: whether the course's rewards are on, null until known (no counter shows). */
  constructor(
    host: HTMLElement,
    status: HTMLElement,
    fullSail: string,
    private rewards: boolean | null = true,
  ) {
    injectStyle('mooblox-sea-hud-style', CSS);
    const el = document.createElement('div');
    el.className = 'mooblox-sea-hud';
    this.element = el;
    const counts = div('mooblox-sea-counts');
    for (const id of Object.keys(ICONS) as CountId[]) {
      const c = div('count');
      const i = document.createElement('i');
      i.innerHTML = iconSvg(ICONS[id]);
      const n = document.createElement('span');
      n.textContent = '0';
      c.append(i, n);
      c.title = id;
      counts.append(c);
      this.counts.set(id, n);
    }
    this.row = counts;
    this.toastEl = div('toast');
    this.toastEl.setAttribute('role', 'status');
    this.flashEl = div('flash');
    this.sailBtn = document.createElement('button');
    this.sailBtn.type = 'button';
    this.sailBtn.className = 'full-sail';
    this.sailBtn.hidden = true;
    this.sailBtn.setAttribute('aria-pressed', 'false');
    this.sailBtn.innerHTML = `${iconSvg('sail')}<span></span><kbd>${FULL_SAIL.key.slice(3)}</kbd>`;
    this.sailBtn.querySelector('span')!.textContent = fullSail;
    this.sailBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onFullSail?.();
    });
    status.append(counts);
    el.append(this.flashEl, this.sailBtn, this.toastEl);
    host.append(el);
    this.render();
  }

  count(id: CountId, n: number): void {
    this.values[id] = n;
    this.counts.get(id)!.textContent = String(n);
    this.render();
  }

  /** Full sail shows while a voyage sails (`offered`), amber while `on`. */
  setFullSail(offered: boolean, on: boolean): void {
    if (this.sailBtn.hidden === !offered && (this.sailBtn.getAttribute('aria-pressed') === 'true') === on) return;
    this.sailBtn.hidden = !offered;
    this.sailBtn.setAttribute('aria-pressed', String(on));
  }

  /** The course's rewards turned on or off: the counter row shows or hides. */
  setRewards(on: boolean): void {
    this.rewards = on;
    this.render();
  }

  private render(): void {
    this.row.hidden = shownCounts(this.values, this.rewards).length === 0;
  }

  /** Shows `text` once the one on screen has had its time (`now`: cuts it short and goes first); repeats and overflow are dropped. */
  toast(text: string, now = false): void {
    if (text === this.showing || this.waiting.includes(text)) return;
    if (now && this.showing !== null) {
      this.waiting.unshift(text);
      this.untoast(this.showing);
      return;
    }
    if (this.showing !== null) {
      if (this.waiting.length < TOAST.queue) this.waiting.push(text);
      return;
    }
    this.showing = text;
    this.toastEl.textContent = text;
    this.toastEl.classList.add('on');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('on');
      this.toastTimer = window.setTimeout(() => {
        this.showing = null;
        const next = this.waiting.shift();
        if (next) this.toast(next);
      }, TOAST.gap);
    }, TOAST.show);
  }

  /** Takes `text` off the screen now (or out of the queue). */
  untoast(text: string): void {
    const i = this.waiting.indexOf(text);
    if (i >= 0) this.waiting.splice(i, 1);
    if (this.showing !== text) return;
    window.clearTimeout(this.toastTimer);
    this.toastEl.classList.remove('on');
    this.toastTimer = window.setTimeout(() => {
      this.showing = null;
      const next = this.waiting.shift();
      if (next) this.toast(next);
    }, TOAST.gap);
  }

  flash(a: number): void {
    this.flashEl.style.opacity = String(a);
  }
}

function div(cls: string): HTMLElement {
  const d = document.createElement('div');
  d.className = cls;
  return d;
}
