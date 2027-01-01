import type { Box } from './collect-toast';
import { injectStyle, UI_FONT } from './style';
import { UnlockQueue } from './unlocks';

const CSS = `
.mooblox-unlock { position: absolute; z-index: 12; left: max(12px, env(safe-area-inset-left)); top: max(14px, env(safe-area-inset-top));
  width: min(330px, calc(100% - 96px)); box-sizing: border-box; padding: 12px 14px 14px 12px; border-radius: 22px;
  background: #fff; color: #1c2b45; font: 800 15px ${UI_FONT}; box-shadow: 0 6px 16px rgba(28,43,69,.22);
  display: grid; grid-template-columns: 52px 1fr 30px; gap: 2px 10px; align-items: center; overflow: hidden;
  opacity: 0; transform: translateX(-24px) scale(.96); transition: opacity .25s, transform .35s cubic-bezier(.2, 1.4, .4, 1); pointer-events: none; }
.mooblox-unlock.is-on { opacity: 1; transform: none; }
.mooblox-unlock.is-on button { pointer-events: auto; }
.mooblox-unlock[hidden] { display: none; }
.mooblox-unlock .badge { grid-row: 1 / 3; width: 52px; height: 52px; border-radius: 50%; background: #ffc21a; display: grid; place-items: center;
  box-shadow: inset 0 -4px 0 rgba(0,0,0,.12); }
.mooblox-unlock .badge svg { width: 32px; height: 32px; overflow: visible; }
.mooblox-unlock.is-on .shackle { animation: mooblox-unlock-shackle .5s .25s cubic-bezier(.3, 1.6, .5, 1) both; }
@keyframes mooblox-unlock-shackle { from { transform: translateY(4px); } }
.mooblox-unlock.is-on .badge { animation: mooblox-unlock-pop .6s cubic-bezier(.3, 1.6, .5, 1) both; }
@keyframes mooblox-unlock-pop { 0% { transform: scale(.4); } 100% { transform: none; } }
.mooblox-unlock .kicker { font: 900 12px ${UI_FONT}; letter-spacing: .06em; text-transform: uppercase; color: #c77a00; align-self: end; }
.mooblox-unlock .name { grid-column: 2; font: 900 18px ${UI_FONT}; line-height: 1.15; align-self: start; overflow-wrap: anywhere; }
.mooblox-unlock .x { grid-column: 3; grid-row: 1; align-self: start; width: 30px; height: 30px; border: 0; border-radius: 50%; background: rgba(43,47,58,.08);
  color: #2b2f3a; font: 900 16px ${UI_FONT}; cursor: pointer; padding: 0; }
.mooblox-unlock .detail { grid-column: 2 / 4; font: 800 13px ${UI_FONT}; color: #5a5f6e; display: grid; gap: 4px; }
.mooblox-unlock .detail[hidden] { display: none; }
.mooblox-unlock .bar { height: 8px; border-radius: 4px; background: rgba(43,47,58,.12); overflow: hidden; }
.mooblox-unlock .bar i { display: block; height: 100%; border-radius: 4px; background: #2fa39a; transform-origin: left; }
.mooblox-unlock.is-on .bar i { animation: mooblox-unlock-fill .9s .3s cubic-bezier(.2, .8, .3, 1) both; }
@keyframes mooblox-unlock-fill { from { transform: scaleX(0); } }
.mooblox-unlock .next { color: #c25e00; }
.mooblox-unlock.arrive .badge { background: #8fd6f0; }
.mooblox-unlock .acts { grid-column: 1 / 4; display: flex; gap: 8px; margin-top: 8px; }
.mooblox-unlock .acts button { flex: 1; min-height: 40px; border-radius: 14px; border: 3px solid #fff; font: 900 15px ${UI_FONT}; cursor: pointer;
  box-shadow: 0 3px 0 rgba(0,0,0,.2); display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.mooblox-unlock .go { background: #2fa39a; color: #fff; }
.mooblox-unlock .map { background: #1e88e5; color: #fff; }
.mooblox-unlock .acts button[hidden] { display: none; }
.mooblox-unlock kbd { font: inherit; background: rgba(255,255,255,.25); border-radius: 6px; padding: 0 6px; }
@media (pointer: coarse) { .mooblox-unlock kbd { display: none; } }
.mooblox-unlock .time { position: absolute; left: 0; bottom: 0; height: 4px; width: 100%; background: #ffc21a; transform-origin: left; }
.mooblox-unlock.is-on .time { animation: mooblox-unlock-time linear both; }
@keyframes mooblox-unlock-time { from { transform: scaleX(1); } to { transform: scaleX(0); } }
.mooblox-unlock .more { position: absolute; right: 50px; top: 16px; font: 900 11px ${UI_FONT}; color: #8a8478; }
@media (max-width: 480px) { .mooblox-unlock { width: calc(100% - 88px); } }
@media (prefers-reduced-motion: reduce) { .mooblox-unlock, .mooblox-unlock.is-on .badge, .mooblox-unlock.is-on .shackle { transition: opacity .2s; animation: none; } }
`;

const LOCK = '<svg viewBox="0 0 32 32" aria-hidden="true"><path class="shackle" d="M22 14V7.5a6 6 0 0 0-12 0" fill="none" stroke="#2b2f3a" stroke-width="3.4" stroke-linecap="round"/>'
  + '<rect x="6" y="14" width="20" height="15" rx="3.5" fill="#fffaf0" stroke="#2b2f3a" stroke-width="2.6"/><circle cx="16" cy="20.5" r="2.2" fill="#2b2f3a"/><path d="M16 21v4" stroke="#2b2f3a" stroke-width="2.4" stroke-linecap="round"/></svg>';

const SAIL = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4v18" stroke="#2b2f3a" stroke-width="2.4" stroke-linecap="round"/><path d="M17.5 6 26 21h-8.5z" fill="#fffaf0" stroke="#2b2f3a" stroke-width="2.2" stroke-linejoin="round"/>'
  + '<path d="M14.5 9 8 21h6.5z" fill="#2fa39a" stroke="#2b2f3a" stroke-width="2.2" stroke-linejoin="round"/><path d="M5 24h22l-3.5 4.5h-15z" fill="#e5484d" stroke="#2b2f3a" stroke-width="2.2" stroke-linejoin="round"/></svg>';

const PORT = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5v20" stroke="#2b2f3a" stroke-width="2.6" stroke-linecap="round"/><circle cx="16" cy="6.5" r="2.6" fill="#fffaf0" stroke="#2b2f3a" stroke-width="2.2"/>'
  + '<path d="M10 11h12" stroke="#2b2f3a" stroke-width="2.6" stroke-linecap="round"/><path d="M6 18c1 6 5 8.5 10 8.5S25 24 26 18" fill="none" stroke="#2b2f3a" stroke-width="2.6" stroke-linecap="round"/>'
  + '<path d="M4 19.5 6 16.5 8.5 19M23.5 19 26 16.5 28 19.5" fill="none" stroke="#2b2f3a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export interface UnlockCardStrings {
  readonly arrive_welcome: string;
  readonly unlock_island: string;
  readonly unlock_course: string;
  readonly unlock_sail: string;
  readonly unlock_go: string;
  readonly unlock_map: string;
  readonly unlock_close: string;
}

export const DEFAULT_UNLOCK_STRINGS: UnlockCardStrings = {
  arrive_welcome: 'Welcome to',
  unlock_island: 'New island unlocked!',
  unlock_course: 'New voyage unlocked!',
  unlock_sail: 'Course done! Sail on to',
  unlock_go: 'Go there',
  unlock_map: 'Map',
  unlock_close: 'Close',
};

/**
 * One notice to tell: an island (section) or a voyage (course) unlocked, the path's next course to sail on to, or a course
 * arrived at by boat (its progress, and Next only with a guide); what Go there and Map do, and what plays as it shows.
 */
export interface UnlockNotice {
  readonly key: string;
  readonly kind: 'island' | 'course' | 'sail' | 'arrive';
  readonly name: string;
  /** An arrival's progress: its words and its share done (0..1), and the guide's Next line. */
  readonly progress?: { readonly text: string; readonly share: number };
  readonly next?: string;
  go?(): void;
  map?(): void;
  shown?(): void;
}

/** The HUD the card keeps clear of, as shown when it comes up. */
const HUD = '.mooblox-corner-button, .mooblox-sea-note.is-on, .mooblox-mark, .mooblox-collect-toast.is-on';
const GAP = 8;

/** The card's top: `top` unless a HUD box overlaps its column there, else just under the lowest one in the way. */
export function cardTop(card: { readonly x: number; readonly w: number; readonly h: number }, top: number, hud: readonly Box[]): number {
  const blocker = (y: number): Box | undefined => hud.find((r) => card.x < r.x + r.w && r.x < card.x + card.w && y < r.y + r.h + GAP && r.y - GAP < y + card.h);
  let y = top;
  for (let r = blocker(y); r; r = blocker(y)) y = r.y + r.h + GAP;
  return y;
}

/** How long a notice stays (ms) unless closed, and the pause before the next. */
const TIME = { show: 9000, out: 300, gap: 350 } as const;

/** The unlock notice: a card at the top left, one at a time (more wait), with Go there and Map; it never takes the keys or the stick. */
export class UnlockCard {
  readonly element: HTMLElement;
  private readonly queue = new UnlockQueue<UnlockNotice>();
  private readonly kicker = document.createElement('span');
  private readonly name = document.createElement('span');
  private readonly go = document.createElement('button');
  private readonly map = document.createElement('button');
  private readonly more = document.createElement('span');
  private readonly badge = document.createElement('i');
  private readonly detail = document.createElement('div');
  private timer = 0;
  private readonly later: UnlockNotice[] = [];
  /** Whether something else has the screen: what opens meanwhile is told after it. */
  held: () => boolean = () => false;
  private readonly told: string[] = [];

  constructor(
    host: HTMLElement,
    private readonly s: UnlockCardStrings = DEFAULT_UNLOCK_STRINGS,
    private readonly sound: (kind: UnlockNotice['kind']) => void = () => undefined,
  ) {
    injectStyle('mooblox-unlock-style', CSS);
    const el = (this.element = document.createElement('div'));
    el.className = 'mooblox-unlock';
    el.hidden = true;
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    const badge = this.badge;
    badge.className = 'badge';
    this.kicker.className = 'kicker';
    this.name.className = 'name';
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'x';
    x.textContent = '✕';
    x.setAttribute('aria-label', s.unlock_close);
    x.addEventListener('click', () => this.close());
    const acts = document.createElement('div');
    acts.className = 'acts';
    this.go.type = this.map.type = 'button';
    this.go.className = 'go';
    this.map.className = 'map';
    this.go.textContent = s.unlock_go;
    this.map.innerHTML = `${s.unlock_map} <kbd>M</kbd>`;
    this.go.addEventListener('click', () => this.act('go'));
    this.map.addEventListener('click', () => this.act('map'));
    acts.append(this.go, this.map);
    const time = document.createElement('i');
    time.className = 'time';
    time.style.animationDuration = `${TIME.show}ms`;
    this.more.className = 'more';
    this.detail.className = 'detail';
    el.append(badge, this.kicker, x, this.name, this.detail, acts, time, this.more);
    for (const b of [x, this.go, this.map]) b.addEventListener('pointerdown', (e) => e.stopPropagation());
    host.append(el);
  }

  /** Queues `n`; it shows now when nothing else is on the card. */
  add(n: UnlockNotice): void {
    if (n.kind !== 'arrive' && this.held()) {
      this.later.push(n);
      return;
    }
    if (this.queue.add(n)) this.show();
    else this.more.textContent = `+${this.queue.waiting}`;
  }

  /** One frame: tells what waited once nothing holds it back. */
  step(): void {
    if (this.later.length && !this.held()) for (const n of this.later.splice(0)) this.add(n);
  }

  /** The card now: the one shown, how many wait, and those told so far (probes). */
  get probe(): { readonly shown: string | null; readonly kind: string | null; readonly waiting: number; readonly told: readonly string[]; go(): void; map(): void; close(): void } {
    const c = this.queue.current;
    return { shown: c?.name ?? null, kind: c?.kind ?? null, waiting: this.queue.waiting, told: this.told, go: () => this.act('go'), map: () => this.act('map'), close: () => this.close() };
  }

  dispose(): void {
    window.clearTimeout(this.timer);
    this.element.remove();
  }

  private show(): void {
    const n = this.queue.current;
    if (!n) return;
    this.told.push(n.name);
    this.kicker.textContent = n.kind === 'island' ? this.s.unlock_island : n.kind === 'sail' ? this.s.unlock_sail : n.kind === 'arrive' ? this.s.arrive_welcome : this.s.unlock_course;
    this.badge.innerHTML = n.kind === 'sail' ? SAIL : n.kind === 'arrive' ? PORT : LOCK;
    this.element.classList.toggle('arrive', n.kind === 'arrive');
    this.detail.replaceChildren();
    if (n.progress) {
      const bar = document.createElement('span');
      bar.className = 'bar';
      const fill = document.createElement('i');
      fill.style.width = `${Math.round(Math.max(0, Math.min(1, n.progress.share)) * 100)}%`;
      bar.append(fill);
      const words = document.createElement('span');
      words.textContent = n.progress.text;
      this.detail.append(words, bar);
    }
    if (n.next) {
      const next = document.createElement('span');
      next.className = 'next';
      next.textContent = n.next;
      this.detail.append(next);
    }
    this.detail.hidden = !this.detail.childElementCount;
    this.name.textContent = n.name;
    this.go.hidden = !n.go;
    this.map.hidden = !n.map;
    this.more.textContent = this.queue.waiting ? `+${this.queue.waiting}` : '';
    const el = this.element;
    el.hidden = false;
    this.place();
    el.classList.add('is-on');
    this.sound(n.kind);
    n.shown?.();
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.close(), TIME.show);
  }

  /** Moves the card under the shown HUD boxes in its column. */
  private place(): void {
    const el = this.element;
    el.style.top = '';
    const o = (el.offsetParent ?? document.body).getBoundingClientRect();
    const hud: Box[] = [];
    for (const h of document.querySelectorAll(HUD)) {
      const r = h.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) hud.push({ x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height });
    }
    const y = cardTop({ x: el.offsetLeft, w: el.offsetWidth, h: el.offsetHeight }, el.offsetTop, hud);
    el.style.top = `${Math.min(y, Math.max(el.offsetTop, o.height - el.offsetHeight - 12))}px`;
  }

  private act(what: 'go' | 'map'): void {
    const n = this.queue.current;
    this.close();
    n?.[what]?.();
  }

  /** Takes the card away; the next waiting one follows. */
  private close(): void {
    if (!this.queue.current) return;
    window.clearTimeout(this.timer);
    this.element.classList.remove('is-on');
    this.timer = window.setTimeout(() => {
      this.element.hidden = true;
      this.timer = window.setTimeout(() => {
        if (this.queue.done()) this.show();
      }, TIME.gap);
    }, TIME.out);
  }
}
