import { injectStyle, UI_FONT } from '../ui/style';
import { iconSvg, type SeaIcon } from './sea-icons';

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
.mooblox-sea-hud .counts[hidden], .mooblox-sea-hud .finds[hidden], .mooblox-sea-hud .finds span[hidden] { display: none; }
.mooblox-sea-hud .tools button { display: inline-flex; align-items: center; gap: 6px; }
.mooblox-sea-hud .tools button[hidden] { display: none; }
.mooblox-sea-hud .finds { display: inline-flex; align-items: center; gap: 6px; padding: 0 6px 0 4px; border-radius: 999px; background: rgba(255, 252, 244, .96); color: #2b2f3a; font: 900 13px ${UI_FONT}; }
.mooblox-sea-hud .finds span { display: flex; align-items: center; gap: 2px; }
.mooblox-sea-hud .finds svg { width: 18px; height: 18px; }
.mooblox-sea-hud .finds.pop { animation: mooblox-finds-pop .45s cubic-bezier(.2, 1.6, .4, 1); }
@keyframes mooblox-finds-pop { 40% { transform: scale(1.25); } }
@media (prefers-reduced-motion: reduce) { .mooblox-sea-hud .finds.pop { animation: none; } }
.mooblox-sea-hud .flash { position: absolute; inset: 0; background: #fff; opacity: 0; }
.mooblox-at-sea .mooblox-sea-hud .tools { right: max(12px, env(safe-area-inset-right)); top: calc(max(12px, env(safe-area-inset-top)) + 136px); }
.mooblox-at-sea .mooblox-sea-hud .counts { left: max(12px, env(safe-area-inset-left)); top: calc(max(12px, env(safe-area-inset-top)) + 178px); }
.mooblox-at-sea .mooblox-sea-hud .toast { top: calc(max(12px, env(safe-area-inset-top)) + 150px); }
@media (max-width: 980px) {
  .mooblox-at-sea .mooblox-sea-hud .tools, .mooblox-at-sea .mooblox-sea-hud .counts { top: calc(max(12px, env(safe-area-inset-top)) + 244px); }
  .mooblox-at-sea .mooblox-sea-hud .counts { max-width: calc(100% - 270px); }
  .mooblox-at-sea .mooblox-sea-hud .toast { top: calc(max(12px, env(safe-area-inset-top)) + 300px); }
}
`;

const ICONS = { star: 'star', gem: 'gem', chest: 'chest', fish: 'fish', spot: 'dolphin' } as const satisfies Record<string, SeaIcon>;
export type CountId = keyof typeof ICONS;
/** The counters the course rewards own (star, gem, chest): with rewards off only the sea's own finds count. */
const FINDS: readonly CountId[] = ['fish', 'spot'];

/**
 * The counters to show: with rewards on the whole row, zeros included; with rewards off only the finds made so far (none before
 * the first); none while the course's rewards are not known yet (`null`).
 */
export function shownCounts(values: Readonly<Partial<Record<CountId, number>>>, rewards: boolean | null): { readonly id: CountId; readonly n: number }[] {
  if (rewards === null) return [];
  const ids = rewards ? (Object.keys(ICONS) as CountId[]) : FINDS;
  return ids.map((id) => ({ id, n: values[id] ?? 0 })).filter((c) => rewards || c.n > 0);
}
/** How long a toast shows, and the pause before the next one (ms); at most this many wait. */
const TOAST = { show: 2800, gap: 450, queue: 3 } as const;

/** A tool row button; `afloat` ones show only in the boat, `finds` carries the finds count (rewards off). */
export interface SeaTool {
  readonly label: string;
  readonly key: string;
  readonly afloat?: boolean;
  readonly finds?: boolean;
  run(): void;
}

/** The sea HUD: counters (a row, or with rewards off the finds on the Logbook button), the tool buttons, toasts one at a time, and the white flash. */
export class SeaHud {
  readonly element: HTMLElement;
  private readonly counts = new Map<CountId, HTMLElement>();
  private readonly row: HTMLElement;
  private readonly finds: HTMLElement;
  private readonly afloatOnly: HTMLButtonElement[] = [];
  private afloat: boolean | null = null;
  private readonly found = new Map<CountId, HTMLElement>();
  private readonly values: Partial<Record<CountId, number>> = {};
  private readonly toastEl: HTMLElement;
  private readonly flashEl: HTMLElement;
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
    this.finds = document.createElement('span');
    this.finds.className = 'finds';
    for (const id of FINDS) {
      const f = document.createElement('span');
      f.dataset['id'] = id;
      f.innerHTML = `${iconSvg(ICONS[id])}<b></b>`;
      this.finds.append(f);
      this.found.set(id, f);
    }
    this.finds.addEventListener('animationend', () => this.finds.classList.remove('pop'));
    const tools = div('tools');
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.innerHTML = `${b.label}<kbd>${b.key}</kbd>`;
      if (b.finds) btn.append(this.finds);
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
    el.append(this.flashEl, counts, tools, this.toastEl);
    host.append(el);
    this.render();
  }

  count(id: CountId, n: number): void {
    const more = n > (this.values[id] ?? 0);
    this.values[id] = n;
    this.counts.get(id)!.textContent = String(n);
    this.render();
    if (more && this.rewards === false && FINDS.includes(id)) {
      this.finds.classList.remove('pop');
      void this.finds.offsetWidth;
      this.finds.classList.add('pop');
    }
  }

  /** In the boat or ashore: the afloat-only buttons show or hide. */
  setAfloat(on: boolean): void {
    if (on === this.afloat) return;
    this.afloat = on;
    for (const b of this.afloatOnly) b.hidden = !on;
  }

  /** The course's rewards turned on or off: the counter row, or the finds pill. */
  setRewards(on: boolean): void {
    this.rewards = on;
    this.render();
  }

  private render(): void {
    const shown = shownCounts(this.values, this.rewards);
    this.row.hidden = this.rewards !== true;
    this.finds.hidden = this.rewards !== false || shown.length === 0;
    for (const [id, f] of this.found) {
      const c = shown.find((s) => s.id === id);
      f.hidden = !c;
      f.querySelector('b')!.textContent = c ? String(c.n) : '';
    }
    this.finds.setAttribute('aria-label', `${shown.map((c) => `${c.n} ${c.id === 'spot' ? 'spotted' : c.id}`).join(', ')}`);
  }

  /** Shows `text` once the one on screen has had its time; repeats and overflow are dropped. */
  toast(text: string): void {
    if (text === this.showing || this.waiting.includes(text)) return;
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
