import { injectStyle, UI_FONT } from '../ui/style';
import { iconSvg, type SeaIcon } from './sea-icons';
import { FULL_SAIL } from './full-sail';

const CSS = `
.mooblox-sea-hud { position: absolute; inset: 0; pointer-events: none; z-index: 8; font: 800 15px ${UI_FONT}; color: #2b2f3a; }
.mooblox-sea-hud .counts { position: absolute; left: max(10px, env(safe-area-inset-left)); top: max(10px, env(safe-area-inset-top)); display: flex; flex-wrap: wrap; gap: 6px; max-width: 46%; }
.mooblox-sea-hud .count { background: rgba(255, 252, 244, .94); border: 3px solid #fff; border-radius: 999px; padding: 3px 10px 3px 6px; box-shadow: 0 3px 10px rgba(0,40,80,.25); display: flex; gap: 5px; align-items: center; }
.mooblox-sea-hud .count i { width: 24px; height: 24px; display: grid; place-items: center; }
.mooblox-sea-hud .count svg { width: 24px; height: 24px; }
.mooblox-sea-hud .tools { position: absolute; right: max(10px, env(safe-area-inset-right)); top: max(10px, env(safe-area-inset-top)); display: flex; gap: 6px; pointer-events: auto; }
.mooblox-sea-hud .tools button { font: 900 14px ${UI_FONT}; min-height: 40px; padding: 0 12px; border-radius: 14px; border: 3px solid #fff; background: #1e88e5; color: #fff; cursor: pointer; box-shadow: 0 3px 0 rgba(0,0,0,.2); }
.mooblox-sea-hud .tools kbd { font: inherit; opacity: .75; margin-left: 4px; }
@media (pointer: coarse) { .mooblox-sea-hud .tools kbd { display: none; } }
.mooblox-sea-hud .toast { position: absolute; left: 50%; top: calc(max(10px, env(safe-area-inset-top)) + 86px); transform: translate(-50%, -8px); max-width: calc(100% - 24px); box-sizing: border-box; padding: 8px 18px;
  border-radius: 999px; border: 4px solid #fff; background: rgba(255,252,244,.97); box-shadow: 0 4px 14px rgba(0,40,80,.3); opacity: 0; transition: opacity .25s, transform .25s; text-align: center; }
.mooblox-sea-hud .toast.on { opacity: 1; transform: translate(-50%, 0); }
@media (max-width: 980px) { .mooblox-sea-hud .toast { top: calc(max(10px, env(safe-area-inset-top)) + 132px); } }
@media (max-width: 560px) {
  .mooblox-sea-hud .count { padding: 2px 7px 2px 3px; gap: 3px; font-size: 13px; }
  .mooblox-sea-hud .count i, .mooblox-sea-hud .count svg { width: 18px; height: 18px; }
  .mooblox-sea-hud .counts { gap: 4px; }
  .mooblox-sea-hud .toast { top: calc(max(10px, env(safe-area-inset-top)) + 158px); }
}
.mooblox-sea-hud .counts[hidden] { display: none; }
.mooblox-sea-hud .tools button { display: inline-flex; align-items: center; gap: 6px; }
.mooblox-sea-hud .tools button[hidden] { display: none; }
.mooblox-sea-hud .flash { position: absolute; inset: 0; background: #fff; opacity: 0; }
.mooblox-at-sea .mooblox-sea-hud .tools { right: max(12px, env(safe-area-inset-right)); top: calc(max(12px, env(safe-area-inset-top)) + 136px); }
.mooblox-at-sea .mooblox-sea-hud .counts { left: max(12px, env(safe-area-inset-left)); top: calc(max(12px, env(safe-area-inset-top)) + 178px); }
.mooblox-at-sea .mooblox-sea-hud .toast { top: calc(max(12px, env(safe-area-inset-top)) + 150px); }
/* Full sail: a round pill over the voyage prompt, the sea HUD's blue; gold while on. */
.mooblox-sea-hud .full-sail { position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(max(16px, env(safe-area-inset-bottom)) + 84px); pointer-events: auto;
  display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 14px 0 8px; border-radius: 999px; border: 3px solid #fff; background: #1e88e5; color: #fff;
  font: 900 15px ${UI_FONT}; cursor: pointer; box-shadow: 0 3px 0 rgba(0,0,0,.2), 0 4px 12px rgba(0,40,80,.25); }
.mooblox-sea-hud .full-sail svg { width: 28px; height: 28px; }
.mooblox-sea-hud .full-sail kbd { font: inherit; background: rgba(255,255,255,.25); border-radius: 6px; padding: 0 6px; }
.mooblox-sea-hud .full-sail[aria-pressed="true"] { background: #ffc21a; color: #2b2f3a; }
.mooblox-sea-hud .full-sail[aria-pressed="true"] kbd { background: rgba(0,0,0,.12); }
.mooblox-sea-hud .full-sail[hidden] { display: none; }
@media (max-width: 1000px) { .mooblox-sea-hud:has(~ .mooblox-look-tip:not([hidden])) .full-sail { bottom: calc(max(16px, env(safe-area-inset-bottom)) + 128px); } }
@media (pointer: coarse) { .mooblox-sea-hud .full-sail { bottom: calc(max(16px, env(safe-area-inset-bottom)) + clamp(110px, 26vmin, 180px) + 96px); }
  .mooblox-sea-hud .full-sail kbd { display: none; } }
@media (max-width: 980px) {
  .mooblox-at-sea .mooblox-sea-hud .tools, .mooblox-at-sea .mooblox-sea-hud .counts { top: calc(max(12px, env(safe-area-inset-top)) + 244px); }
  .mooblox-at-sea .mooblox-sea-hud .counts { max-width: calc(100% - 270px); }
  .mooblox-at-sea .mooblox-sea-hud .toast { top: calc(max(12px, env(safe-area-inset-top)) + 300px); }
}
`;

const ICONS = { star: 'star', gem: 'gem', chest: 'chest', fish: 'fish', spot: 'dolphin' } as const satisfies Record<string, SeaIcon>;
export type CountId = keyof typeof ICONS;
/** The counters to show: with rewards on the whole row, zeros included; none with rewards off or not known yet (`null`). */
export function shownCounts(values: Readonly<Partial<Record<CountId, number>>>, rewards: boolean | null): { readonly id: CountId; readonly n: number }[] {
  return rewards ? (Object.keys(ICONS) as CountId[]).map((id) => ({ id, n: values[id] ?? 0 })) : [];
}
/** How long a toast shows, and the pause before the next one (ms); at most this many wait. */
const TOAST = { show: 2800, gap: 450, queue: 3 } as const;

/** A tool row button; `afloat` ones show only in the boat. */
export interface SeaTool {
  readonly label: string;
  readonly key: string;
  readonly afloat?: boolean;
  run(): void;
}

/** The sea HUD: the counter row (rewards on), the tool buttons, toasts one at a time, and the white flash. */
export class SeaHud {
  readonly element: HTMLElement;
  private readonly counts = new Map<CountId, HTMLElement>();
  private readonly row: HTMLElement;
  private readonly afloatOnly: HTMLButtonElement[] = [];
  private afloat: boolean | null = null;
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
    buttons: readonly SeaTool[],
    private rewards: boolean | null = true,
  ) {
    injectStyle('mooblox-sea-hud-style', CSS);
    const el = document.createElement('div');
    el.className = 'mooblox-sea-hud';
    this.element = el;
    const counts = div('counts');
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
    const tools = div('tools');
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.innerHTML = `${b.label}<kbd>${b.key}</kbd>`;
      if (b.afloat) this.afloatOnly.push(btn);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        b.run();
      });
      tools.append(btn);
    }
    this.toastEl = div('toast');
    this.toastEl.setAttribute('role', 'status');
    this.flashEl = div('flash');
    this.sailBtn = document.createElement('button');
    this.sailBtn.type = 'button';
    this.sailBtn.className = 'full-sail';
    this.sailBtn.hidden = true;
    this.sailBtn.setAttribute('aria-pressed', 'false');
    this.sailBtn.innerHTML = `${iconSvg('sail')}<span>Full sail</span><kbd>${FULL_SAIL.key.slice(3)}</kbd>`;
    this.sailBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onFullSail?.();
    });
    el.append(this.flashEl, counts, tools, this.sailBtn, this.toastEl);
    host.append(el);
    this.render();
  }

  count(id: CountId, n: number): void {
    this.values[id] = n;
    this.counts.get(id)!.textContent = String(n);
    this.render();
  }

  /** In the boat or ashore: the afloat-only buttons show or hide. */
  setAfloat(on: boolean): void {
    if (on === this.afloat) return;
    this.afloat = on;
    for (const b of this.afloatOnly) b.hidden = !on;
  }

  /** Full sail shows while a voyage sails (`offered`), gold while `on`. */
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
