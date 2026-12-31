import { injectStyle, UI_FONT } from '../ui/style';
import { iconSvg, type SeaIcon } from './sea-icons';
import { FULL_SAIL } from './full-sail';

const CSS = `
.mooblox-sea-hud { position: absolute; inset: 0; pointer-events: none; z-index: 12; font: 800 16px/1.3 ${UI_FONT}; color: #1c2b45; }
.mooblox-sea-counts { display: flex; flex-wrap: wrap; gap: 4px 12px; font: 800 15px ${UI_FONT}; }
.mooblox-sea-counts[hidden] { display: none; }
.mooblox-sea-counts .count { display: flex; gap: 5px; align-items: center; }
.mooblox-sea-counts i, .mooblox-sea-counts svg { width: 24px; height: 24px; display: block; }
.mooblox-sea-note { position: absolute; left: 50%; top: max(18px, env(safe-area-inset-top)); transform: translate(-50%, -8px); width: max-content; max-width: min(440px, calc(100% - 156px)); box-sizing: border-box; padding: 12px 18px 12px 14px;
  border-radius: 24px; background: #fff; box-shadow: 0 8px 22px rgba(28,43,69,.3); display: flex; align-items: center; gap: 12px; opacity: 0; transition: opacity .25s, transform .25s; }
.mooblox-sea-note.is-on { opacity: 1; transform: translate(-50%, 0); }
.mooblox-sea-note svg { display: block; flex: none; width: 38px; height: 38px; }
.mooblox-sea-note > span { min-width: 0; }
.mooblox-sea-note small { display: block; font: 700 15px/1.2 ${UI_FONT}; }
.mooblox-sea-note b { display: block; font: 900 20px/1.15 ${UI_FONT}; overflow-wrap: anywhere; }
@media (max-width: 500px) { .mooblox-sea-note { gap: 8px; padding: 10px 14px 10px 10px; } .mooblox-sea-note svg { width: 30px; height: 30px; } .mooblox-sea-note b { font-size: 18px; } }
@media (prefers-reduced-motion: reduce) { .mooblox-sea-note { transition: none; } }
.mooblox-sea-hud .flash { position: absolute; inset: 0; background: #fff; opacity: 0; }
.mooblox-sea-hud .helm { position: absolute; right: max(14px, env(safe-area-inset-right)); bottom: max(32px, env(safe-area-inset-bottom)); display: flex; align-items: flex-end; gap: 10px; }
.mooblox-sea-hud .helm button { pointer-events: auto; display: inline-flex; align-items: center; gap: 8px;
  min-height: 48px; padding: 0 16px 0 10px; border: 0; border-radius: 999px; background: #fff; color: #1c2b45; font: 800 16px ${UI_FONT}; cursor: pointer; box-shadow: 0 3px 0 rgba(28,43,69,.18), 0 6px 16px rgba(28,43,69,.22); touch-action: manipulation; }
.mooblox-sea-hud .helm svg { width: 28px; height: 28px; }
.mooblox-sea-hud .helm kbd { font: inherit; background: rgba(28,43,69,.1); color: inherit; border-radius: 6px; padding: 0 7px; }
.mooblox-sea-hud .full-sail[aria-pressed="true"] { background: #ffb224; }
.mooblox-sea-hud .helm button[hidden] { display: none; }
.mooblox-sea-hud .helm button:focus-visible { outline: 4px solid #fff; outline-offset: 2px; }
@media (pointer: coarse) { .mooblox-sea-hud .helm kbd { display: none; } }
@media (max-width: 820px) { .mooblox-sea-hud .helm { bottom: calc(max(24px, env(safe-area-inset-bottom)) + 112px); } }
@media (pointer: coarse) { .mooblox-sea-hud .helm { bottom: calc(max(24px, env(safe-area-inset-bottom)) + 164px); } }
@media (max-width: 500px) { .mooblox-sea-hud .helm { flex-direction: column; } }
`;

const ICONS = { star: 'star', gem: 'gem', chest: 'chest', fish: 'fish', spot: 'dolphin' } as const satisfies Record<string, SeaIcon>;
export type CountId = keyof typeof ICONS;
/** The counters to show: with rewards on the whole row, zeros included; none with rewards off or not known yet (`null`). */
export function shownCounts(values: Readonly<Partial<Record<CountId, number>>>, rewards: boolean | null): { readonly id: CountId; readonly n: number }[] {
  return rewards ? (Object.keys(ICONS) as CountId[]).map((id) => ({ id, n: values[id] ?? 0 })) : [];
}
/** A note stays this long, plus some for each word (ms), then a pause before the next one; at most this many wait. */
const NOTE = { show: 2200, word: 350, most: 10000, gap: 450, queue: 3 } as const;

/** A closed padlock, for a locked island. */
export const PADLOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 11V8a4.5 4.5 0 0 1 9 0v3" fill="none" stroke="#7b8799" stroke-width="2.6"/><path d="M4.5 10.5h15v11h-15z" fill="#ffb224"/><path d="M4.5 17.5h15v4h-15z" fill="#e08c00"/><path d="M11 13.5h2v4h-2z" fill="#1c2b45"/></svg>';

const SKIP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 6l6 6-6 6M13 6l6 6-6 6"/></svg>';

/** What a note says: a picture (SVG), a small line and the words under it. */
export interface SeaNote {
  readonly picture: string;
  readonly line: string;
  readonly text: string;
}

/** What the sea says over the world: notes one at a time, Full sail, Skip and the white flash; the finds are counted in the bag. */
export class SeaHud {
  readonly element: HTMLElement;
  private readonly counts = new Map<CountId, HTMLElement>();
  private readonly row: HTMLElement;
  private readonly values: Partial<Record<CountId, number>> = {};
  private readonly noteEl: HTMLElement;
  private readonly flashEl: HTMLElement;
  private readonly sailBtn: HTMLButtonElement;
  private readonly skipBtn: HTMLButtonElement;
  /** What a tap on Full sail does. */
  onFullSail: (() => void) | null = null;
  /** What a tap on Skip does. */
  onSkip: (() => void) | null = null;
  private noteTimer = 0;
  private showing: SeaNote | null = null;
  private readonly waiting: SeaNote[] = [];

  /** `rewards`: whether the course's rewards are on, null until known (no counter shows). */
  constructor(
    host: HTMLElement,
    status: HTMLElement,
    words: { readonly full: string; readonly skip: string },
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
    this.noteEl = div('mooblox-sea-note');
    this.noteEl.setAttribute('role', 'status');
    this.flashEl = div('flash');
    this.skipBtn = helmButton('skip-trip', SKIP, words.skip, 'E', () => this.onSkip?.());
    this.sailBtn = helmButton('full-sail', iconSvg('sail'), words.full, FULL_SAIL.key.slice(3), () => this.onFullSail?.());
    this.sailBtn.setAttribute('aria-pressed', 'false');
    const helm = div('helm');
    helm.append(this.skipBtn, this.sailBtn);
    status.append(counts);
    el.append(this.flashEl, helm, this.noteEl);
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

  /** Skip shows while there is a trip to skip. */
  setSkip(offered: boolean): void {
    if (this.skipBtn.hidden === offered) this.skipBtn.hidden = !offered;
  }

  /** The course's rewards turned on or off: the counter row shows or hides. */
  setRewards(on: boolean): void {
    this.rewards = on;
    this.render();
  }

  private render(): void {
    this.row.hidden = shownCounts(this.values, this.rewards).length === 0;
  }

  /** Shows `n` once the one on screen has had its time (`now`: in its place); repeats and overflow are dropped. */
  note(n: SeaNote, now = false): void {
    const same = (o: SeaNote): boolean => o.line === n.line && o.text === n.text;
    if (this.showing && !now) {
      if (!same(this.showing) && !this.waiting.some(same) && this.waiting.length < NOTE.queue) this.waiting.push(n);
      return;
    }
    this.showing = n;
    const words = document.createElement('span');
    words.append(Object.assign(document.createElement('small'), { textContent: n.line }), Object.assign(document.createElement('b'), { textContent: n.text }));
    this.noteEl.innerHTML = n.picture;
    this.noteEl.append(words);
    this.noteEl.classList.add('is-on');
    window.clearTimeout(this.noteTimer);
    this.noteTimer = window.setTimeout(() => {
      this.noteEl.classList.remove('is-on');
      this.noteTimer = window.setTimeout(() => {
        this.showing = null;
        const next = this.waiting.shift();
        if (next) this.note(next);
      }, NOTE.gap);
    }, Math.min(NOTE.most, NOTE.show + NOTE.word * `${n.line} ${n.text}`.split(' ').length));
  }

  flash(a: number): void {
    this.flashEl.style.opacity = String(a);
  }
}

/** A white button by the helm, hidden until offered: a picture, its words and its key. */
function helmButton(cls: string, picture: string, text: string, key: string, run: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.hidden = true;
  b.innerHTML = `${picture}<span></span><kbd>${key}</kbd>`;
  b.querySelector('span')!.textContent = text;
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    run();
  });
  return b;
}

function div(cls: string): HTMLElement {
  const d = document.createElement('div');
  d.className = cls;
  return d;
}
