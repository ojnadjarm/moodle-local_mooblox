import { injectStyle, UI_FONT } from '../ui/style';
import { FISH } from './creatures';
import { STICKERS, type LogEntry, type Logbook, type Sticker } from './logbook';
import { iconOf, iconSvg, SEA_ICONS, type Facet } from './sea-icons';
import type { WeatherLevel } from './weather-plan';

const CSS = `
.mooblox-logbook { position: absolute; z-index: 18; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(94vw, 1040px);
  height: min(calc(100% - 110px), 720px); box-sizing: border-box; padding: 12px; border-radius: 22px; background: #8a5a32;
  border: 4px solid #fff; box-shadow: 0 10px 34px rgba(0,40,80,.4); font: 700 15px/1.3 ${UI_FONT}; color: #3a2e22; display: flex; flex-direction: column; }
.mooblox-logbook[hidden] { display: none; }
.mooblox-logbook .tabs { display: none; gap: 6px; margin: 0 0 8px; }
.mooblox-logbook .tabs button { flex: 1; min-height: 44px; border-radius: 14px; border: 3px solid #f3e4c0; background: transparent; color: #f3e4c0;
  font: 900 15px ${UI_FONT}; cursor: pointer; }
.mooblox-logbook .tabs button[aria-selected="true"] { background: #f3e4c0; color: #6b4424; }
.mooblox-logbook .spread { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 1fr; border-radius: 12px; overflow: hidden;
  outline: 2px dashed rgba(243,228,192,.45); outline-offset: 5px; }
.mooblox-logbook .page { min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 18px 20px 20px; background:
  repeating-linear-gradient(transparent 0 29px, rgba(70, 110, 160, .13) 29px 30px), #fbf1d8; }
.mooblox-logbook .page.left { box-shadow: inset -18px 0 22px -14px rgba(90, 60, 30, .45); }
.mooblox-logbook .page.right { box-shadow: inset 18px 0 22px -14px rgba(90, 60, 30, .45); }
.mooblox-logbook h2 { margin: 0 0 2px; font: 900 22px ${UI_FONT}; color: #6b4424; display: flex; align-items: center; gap: 8px; }
.mooblox-logbook h2 svg { width: 28px; height: 28px; }
.mooblox-logbook .sub { margin: 0 0 12px; color: #8a6a4a; font-weight: 700; font-size: 14px; }
.mooblox-logbook .voyage { margin: 0 0 14px; padding: 10px 12px; border-radius: 14px; background: rgba(255,255,255,.65); border: 2px solid #ead7ad; }
.mooblox-logbook .voyage header { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; font-weight: 900; }
.mooblox-logbook .voyage .no { background: #1e88e5; color: #fff; border-radius: 999px; padding: 1px 9px; font-size: 13px; }
.mooblox-logbook .voyage .route { color: #3a2e22; }
.mooblox-logbook .voyage .at-sea { color: #1e88e5; font-size: 13px; }
.mooblox-logbook .lines { display: flex; flex-wrap: wrap; gap: 6px; }
.mooblox-logbook .line { display: inline-flex; align-items: center; gap: 4px; padding: 2px 9px 2px 4px; border-radius: 999px; background: #fff;
  border: 2px solid #ead7ad; font-size: 14px; }
.mooblox-logbook .line svg { width: 22px; height: 22px; flex: none; }
.mooblox-logbook .line small { color: #8a6a4a; font-weight: 800; }
.mooblox-logbook .empty { color: #8a6a4a; font-weight: 700; padding: 12px 2px; }
.mooblox-logbook .bar { height: 12px; border-radius: 999px; background: #ead7ad; overflow: hidden; margin: 0 0 14px; }
.mooblox-logbook .bar span { display: block; height: 100%; background: linear-gradient(90deg, #f6c445, #ff9a2e); border-radius: inherit; }
.mooblox-logbook h3 { margin: 10px 0 6px; font: 900 15px ${UI_FONT}; color: #8a6a4a; text-transform: uppercase; letter-spacing: .06em; }
.mooblox-logbook .stickers { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 8px; }
.mooblox-logbook .sticker { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 4px 6px;
  border-radius: 16px; background: #fff; border: 3px solid #fff; box-shadow: 0 2px 0 #ead7ad, 0 3px 8px rgba(90,60,30,.15); text-align: center; font-size: 13px; }
.mooblox-logbook .sticker svg { width: 46px; height: 46px; }
.mooblox-logbook .sticker.seen { transform: rotate(var(--tilt, 0deg)); }
.mooblox-logbook .sticker.unseen { background: rgba(255,255,255,.45); border: 3px dashed #d8c39a; box-shadow: none; color: #a89270; }
.mooblox-logbook .sticker b { font-weight: 900; }
.mooblox-logbook .sticker .times { position: absolute; top: -6px; right: -4px; min-width: 22px; height: 22px; padding: 0 4px; box-sizing: border-box; border-radius: 999px;
  background: #2fbf4a; color: #fff; border: 2px solid #fff; font: 900 12px/18px ${UI_FONT}; }
.mooblox-logbook .close { position: absolute; right: -10px; top: -10px; width: 44px; height: 44px; border-radius: 50%; border: 3px solid #fff;
  background: #b3261e; color: #fff; font: 900 18px ${UI_FONT}; cursor: pointer; box-shadow: 0 3px 0 rgba(0,0,0,.25); z-index: 1; }
.mooblox-logbook button:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; }
.mooblox-logbook .foot { display: flex; justify-content: flex-end; margin: 10px 0 0; }
.mooblox-logbook .weather { min-height: 40px; padding: 0 14px 0 8px; border-radius: 999px; border: 3px solid #f3e4c0; background: transparent;
  color: #f3e4c0; font: 900 14px ${UI_FONT}; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; }
.mooblox-logbook .weather svg { width: 24px; height: 24px; }
.mooblox-logbook .weather[aria-pressed="true"] { background: #f3e4c0; color: #6b4424; }
@media (max-width: 640px) {
  .mooblox-logbook { padding: 10px; }
  .mooblox-logbook .tabs { display: flex; padding-right: 40px; }
  .mooblox-logbook .spread { grid-template-columns: 1fr; }
  .mooblox-logbook .page { box-shadow: none !important; padding: 14px; }
  .mooblox-logbook .page[data-off] { display: none; }
  .mooblox-logbook .stickers { grid-template-columns: repeat(auto-fill, minmax(78px, 1fr)); }
  .mooblox-logbook .sticker svg { width: 38px; height: 38px; }
}
`;

const VERB: Record<LogEntry['kind'], string> = { spot: 'Spotted', catch: 'Caught', find: 'Found', arrive: 'Docked at', light: 'Lit', wake: 'Woke up' };

/** A fish sticker in its own colours. */
function fishSvg(name: string, ink?: string): string {
  const f = FISH.find((x) => x.name === name);
  const hex = (n: number): string => `#${n.toString(16).padStart(6, '0')}`;
  const tint: Record<string, string> = name === 'Golden Guppy' ? { '#ff9a2e': '#f6c445', '#ffb75e': '#ffe08a', '#e2741b': '#e0a92a' } : f ? { '#ff9a2e': hex(f.body), '#ffb75e': hex(f.stripe), '#e2741b': hex(f.fin) } : {};
  const facets = (SEA_ICONS.fish as readonly Facet[]).map((x) => `<path d="${x.d}" fill="${ink ?? tint[x.fill] ?? x.fill}"/>`).join('');
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${facets}</svg>`;
}

function art(name: string, ink?: string): string {
  const icon = iconOf(name);
  return icon === 'fish' ? fishSvg(name, ink) : iconSvg(icon, ink);
}

/** The logbook as a book: the captain's log (voyages, newest first) beside the sticker book; one page with tabs when narrow. */
export class JournalView {
  readonly element: HTMLElement;
  private readonly left: HTMLElement;
  private readonly right: HTMLElement;
  private readonly tabs: HTMLButtonElement[] = [];

  constructor(
    host: HTMLElement,
    private readonly log: Logbook,
    private readonly onOpen: (open: boolean) => void = () => undefined,
    weather?: { readonly level: () => WeatherLevel; readonly set: (level: WeatherLevel) => void },
  ) {
    injectStyle('mooblox-logbook-style', CSS);
    this.element = document.createElement('div');
    this.element.className = 'mooblox-logbook';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Logbook');
    const tabs = document.createElement('div');
    tabs.className = 'tabs';
    tabs.setAttribute('role', 'tablist');
    const spread = document.createElement('div');
    spread.className = 'spread';
    this.left = document.createElement('section');
    this.left.className = 'page left';
    this.right = document.createElement('section');
    this.right.className = 'page right';
    spread.append(this.left, this.right);
    ['Log', 'Stickers'].forEach((label, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.setAttribute('role', 'tab');
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.show(i);
      });
      this.tabs.push(b);
      tabs.append(b);
    });
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'close';
    close.textContent = '✕';
    close.setAttribute('aria-label', 'Close the logbook');
    close.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggle(false);
    });
    this.element.append(close, tabs, spread);
    if (weather) {
      // The weather is only for the views: kids who find it busy pick Calm (rarer, plainer skies).
      const foot = document.createElement('div');
      foot.className = 'foot';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'weather';
      const paint = (): void => {
        const lots = weather.level() === 'lots';
        b.setAttribute('aria-pressed', String(lots));
        b.innerHTML = `${iconSvg('rainbow')}Weather: ${lots ? 'Lots' : 'Calm'}`;
        b.title = lots ? 'Showers, fog banks and rainbows far out at sea. Tap for calmer skies.' : 'Calm skies. Tap for more weather far out at sea.';
      };
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        weather.set(weather.level() === 'lots' ? 'calm' : 'lots');
        paint();
      });
      paint();
      foot.append(b);
      this.element.append(foot);
    }
    host.append(this.element);
    this.show(0);
  }

  get open(): boolean {
    return !this.element.hidden;
  }

  toggle(open = !this.open): void {
    if (open) this.render();
    if (open === this.open) return;
    this.element.hidden = !open;
    this.onOpen(open);
  }

  /** Re-renders while open (a new line was logged). */
  refresh(): void {
    if (this.open) this.render();
  }

  private show(i: number): void {
    this.tabs.forEach((t, k) => t.setAttribute('aria-selected', String(k === i)));
    this.left.toggleAttribute('data-off', i !== 0);
    this.right.toggleAttribute('data-off', i !== 1);
  }

  private render(): void {
    const voyages = [...this.log.voyages].reverse();
    const best = this.log.best;
    this.left.innerHTML = `<h2>${iconSvg('anchor')}Captain's log</h2><p class="sub">${voyages.length ? `${voyages.length} ${voyages.length === 1 ? 'voyage' : 'voyages'}` : 'No voyages yet'}${best ? ` · Biggest catch: ${esc(best.name)}, ${Math.round(best.size * 100)} cm` : ''}</p>`;
    if (!voyages.length) this.left.insertAdjacentHTML('beforeend', '<p class="empty">Your log is empty. Walk down to the harbour, set sail and write your first voyage!</p>');
    for (const v of voyages) {
      const lines = v.entries
        .map((e) => {
          const extra = e.kind === 'catch' && e.size ? ` <small>${Math.round(e.size * 100)} cm</small>` : '';
          const times = e.n > 1 && e.kind !== 'spot' ? ` <small>×${e.n}</small>` : '';
          const pic = e.kind === 'arrive' ? iconSvg('anchor') : e.kind === 'light' ? iconSvg('lighthouse') : e.kind === 'wake' ? iconSvg('island') : art(e.name);
          return `<span class="line">${pic}${VERB[e.kind]} ${esc(e.name)}${extra}${times}</span>`;
        })
        .join('');
      const route = v.to ? `${esc(v.from)} → ${esc(v.to)}` : `${esc(v.from)} → `;
      this.left.insertAdjacentHTML(
        'beforeend',
        `<article class="voyage"><header><span class="no">Voyage ${v.n}</span><span class="route">${route}</span>${v.to ? '' : '<span class="at-sea">at sea</span>'}</header><div class="lines">${lines || '<span class="empty">Calm water, nothing in sight.</span>'}</div></article>`,
      );
    }
    const got = this.log.collected;
    this.right.innerHTML = `<h2>${iconSvg('star')}Sticker book</h2><p class="sub">${got} of ${STICKERS.length} collected</p><div class="bar"><span style="width:${(got / STICKERS.length) * 100}%"></span></div>`;
    const groups = new Map<Sticker['group'], Sticker[]>();
    for (const s of STICKERS) groups.set(s.group, [...(groups.get(s.group) ?? []), s]);
    groups.forEach((list, group) => {
      const tiles = list
        .map((s, i) => {
          const n = this.log.seen(s.name);
          if (!n) return `<div class="sticker unseen" title="Not found yet">${art(s.name, '#d8c39a')}<b>?</b></div>`;
          return `<div class="sticker seen" style="--tilt:${((i * 37) % 7) - 3}deg">${art(s.name)}<b>${esc(s.name)}</b>${n > 1 && group !== 'Sea life' && group !== 'Sights' ? `<span class="times">${n}</span>` : ''}</div>`;
        })
        .join('');
      this.right.insertAdjacentHTML('beforeend', `<h3>${group}</h3><div class="stickers">${tiles}</div>`);
    });
  }
}

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}
