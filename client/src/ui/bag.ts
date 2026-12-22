import type { Controls } from '../player/controls';
import { DEFAULT_SCREEN_STRINGS, type ScreenStrings } from './screen-strings';
import { injectStyle, UI_FONT } from './style';

const CSS = `
.mooblox-bag { position: absolute; z-index: 13; right: max(14px, env(safe-area-inset-right)); top: max(14px, env(safe-area-inset-top)); display: grid; justify-items: end;
  pointer-events: none; font: 800 15px ${UI_FONT}; color: #1c2b45; }
.mooblox-bag > * { pointer-events: auto; }
.mooblox-bag-button { width: 56px; height: 56px; padding: 0; border: 0; border-radius: 50%; background: #fff; color: #1c2b45; display: grid; place-items: center; cursor: pointer;
  box-shadow: 0 3px 0 rgba(28,43,69,.18), 0 6px 16px rgba(28,43,69,.22); touch-action: manipulation; }
.mooblox-bag-button svg { width: 32px; height: 32px; }
.mooblox-bag-click { position: absolute; right: 66px; top: 14px; display: flex; align-items: center; gap: 6px; white-space: nowrap; pointer-events: none; font: 900 15px/1 ${UI_FONT}; color: #fff;
  -webkit-text-stroke: 4px rgba(28,43,69,.85); paint-order: stroke fill; }
.mooblox-bag-click[hidden] { display: none; }
.mooblox-bag-click svg { height: 28px; color: #1c2b45; }
.mooblox-bag-sheet { margin-top: 10px; width: min(392px, calc(100vw - 28px)); max-height: calc(100dvh - 94px); overflow-y: auto; box-sizing: border-box; padding: 16px; border-radius: 24px; background: #fff;
  box-shadow: 0 10px 30px rgba(28,43,69,.3); }
.mooblox-bag-sheet[hidden] { display: none; }
.mooblox-bag-status:not(:has(> :not([hidden]))) { display: none; }
.mooblox-bag-status { display: grid; gap: 8px; margin-bottom: 10px; }
.mooblox-bag-items { display: grid; grid-template-columns: repeat(auto-fit, minmax(76px, 1fr)); gap: 8px; }
.mooblox-bag-items button { height: 84px; padding: 8px 4px; border: 0; border-radius: 16px; background: #eef3f9; color: #1c2b45; display: flex; flex-direction: column; align-items: center;
  justify-content: center; gap: 6px; font: 800 14px ${UI_FONT}; cursor: pointer; touch-action: manipulation; }
.mooblox-bag-items button[hidden] { display: none; }
.mooblox-bag-items svg { width: 34px; height: 34px; }
.mooblox-bag h3 { margin: 18px 0 8px; font: 800 15px/1 ${UI_FONT}; color: #5a6880; }
.mooblox-bag-moves { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 8px; }
.mooblox-bag-moves button { padding: 12px 8px; border: 3px solid #dfe8f3; border-radius: 16px; background: #fff; color: #1c2b45; text-align: center; font: 800 15px/1.2 ${UI_FONT}; cursor: pointer; }
.mooblox-bag-moves button[aria-pressed="true"] { border-color: #1c2b45; background: #eef3f9; }
.mooblox-bag-moves svg { display: block; height: 40px; max-width: 100%; margin: 0 auto 8px; }
.mooblox-bag-moves small { display: block; margin-top: 4px; font: 700 13px/1.25 ${UI_FONT}; color: #5a6880; }
.mooblox-bag-tabs { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 4px; margin-bottom: 14px; padding: 4px; border-radius: 16px; background: #eef3f9; }
.mooblox-bag-tabs button { height: 38px; padding: 0; border: 0; border-radius: 12px; background: none; color: #5a6880; display: flex; align-items: center; justify-content: center; gap: 8px; font: 800 15px ${UI_FONT}; cursor: pointer; }
.mooblox-bag-tabs button[aria-pressed="true"] { background: #fff; color: #1c2b45; box-shadow: 0 1px 3px rgba(28,43,69,.2); }
.mooblox-bag-tabs svg { width: 22px; height: 22px; }
.mooblox-bag-keys dl { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 16px; margin: 0; }
.mooblox-bag-keys dl > div { display: flex; align-items: center; gap: 10px; }
.mooblox-bag-keys .wide { grid-column: 1 / -1; }
.mooblox-bag-keys dt { display: flex; gap: 10px; }
.mooblox-bag-keys dd { margin: 0; }
.mooblox-bag-keys svg { display: block; height: 30px; }
.mooblox-bag-keys .wide svg { height: 52px; }
@media (hover: hover) { .mooblox-bag-items button:hover, .mooblox-bag-moves button:hover { background: #dfe8f3; } }
.mooblox-bag :focus-visible { outline: 3px solid #ffb224; outline-offset: 2px; }
`;

const svg = (d: string): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const BACKPACK = svg('<path d="M9.500 4.500V3.800a1.500 1.500 0 0 1 1.500-1.500h2a1.500 1.500 0 0 1 1.500 1.500v.7"/><path d="M5 11a6.500 6.500 0 0 1 6.500-6.500h1A6.500 6.500 0 0 1 19 11v8.500a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M5 13.500H3.800A1.300 1.300 0 0 0 2.500 14.800v3.400a1.300 1.300 0 0 0 1.300 1.300H5M19 13.500h1.200a1.300 1.300 0 0 1 1.300 1.300v3.400a1.300 1.300 0 0 1-1.300 1.300H19"/><path d="M5 11.500c4 2 10 2 14 0"/><path d="M8.500 21.500v-4a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v4M12 11.500v2.800"/>');

/** What the bag can hold, in order, and its pictures. */
const PICTURES = {
  book: svg('<path d="M12 6.500C10 4.800 6.500 4.300 3 4.800v13.700c3.500-.5 7 0 9 1.700 2-1.700 5.500-2.200 9-1.700V4.800c-3.500-.5-7 0-9 1.700zM12 6.500v13.700"/>'),
  map: svg('<path d="M3 6.500 9 4l6 2.500L21 4v13.500L15 20l-6-2.500L3 20zM9 4v13.500M15 6.500V20"/>'),
  logbook: svg('<path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6zM6 3v18M3.500 7.500H8M3.500 12H8M3.500 16.500H8M11.500 8.500h4"/>'),
  hub: svg('<path d="M5 21V10a7 7 0 0 1 14 0v11M3 21h18"/><ellipse cx="12" cy="13" rx="3.600" ry="5"/>'),
  spyglass: svg('<path d="m3.500 14.500 3 5 4-2.300-3-5zM7.500 12.200l3 5 5-2.900-3-5zM12.500 9.300l3 5 5.500-3.200-3-5z"/>'),
} as const;
export type BagItemId = keyof typeof PICTURES;
const ORDER = Object.keys(PICTURES) as BagItemId[];

const key = (x: number, y: number, c: string, w = 17): string =>
  `<rect x="${x}" y="${y}" width="${w}" height="17" rx="4" fill="#fff" stroke="currentColor" stroke-width="2.4"/><text x="${x + w / 2}" y="${y + 12.8}" text-anchor="middle" font-size="11" font-weight="900" fill="currentColor">${c}</text>`;
const cross = (up: string, left: string, down: string, right: string): string => key(21, 1.5, up) + key(1.5, 21, left) + key(21, 21, down) + key(40.5, 21, right);
const WASD = cross('W', 'A', 'S', 'D');
const MOUSE = '<rect x="72" y="4" width="24" height="34" rx="12" fill="#fff" stroke="currentColor" stroke-width="2.4"/><path d="M84 11v6" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>';
const RIGHT_CLICK = '<svg viewBox="0 0 26 36" aria-hidden="true"><rect x="1.500" y="1.500" width="23" height="33" rx="11.500" fill="#fff"/><path d="M13 1.500a11.500 11.500 0 0 1 11.500 11.500v2H13z" fill="#ffb224"/><path d="M13 1.500V15M1.500 15h23" stroke="currentColor" stroke-width="2.200"/><rect x="1.500" y="1.500" width="23" height="33" rx="11.500" fill="none" stroke="currentColor" stroke-width="2.400"/></svg>';
const stick = (x: number): string => `<circle cx="${x}" cy="20" r="17" fill="#fff" stroke="currentColor" stroke-width="2.4"/><circle cx="${x + 5}" cy="15" r="8" fill="currentColor"/>`;
const tap = (x: number): string =>
  `<g transform="translate(${x} 3) scale(1.450)" fill="#fff" stroke="currentColor" stroke-width="1.700" stroke-linejoin="round"><path d="M9 2.500a1.800 1.800 0 0 1 3.600 0V10l5.600 1.200a2.600 2.600 0 0 1 2 3l-.8 4.600a4 4 0 0 1-4 3.200h-4.200a4 4 0 0 1-3-1.400L3.400 15a1.700 1.700 0 0 1 2.400-2.300L9 15z"/></g>`;
const art = (w: number, d: string): string => `<svg viewBox="0 0 ${w} 40" aria-hidden="true">${d}</svg>`;
const MOVES = {
  mouse: art(98, WASD + MOUSE),
  keys: art(59, WASD),
  both: art(76, tap(0) + stick(56)),
  stick: art(40, stick(20)),
  tap: art(36, tap(0)),
} as const;

const KEYBOARD = svg('<rect x="2" y="6" width="20" height="12.500" rx="2.500"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14.500h8"/>');
const cap = (c: string): string => {
  const w = c.length > 1 ? 10 + c.length * 7 : 17;
  return `<svg viewBox="0 0 ${w + 3} 20" aria-hidden="true">${key(1.5, 1.5, c, w)}</svg>`;
};
/** The keys and what each does, by where they work; one that does what a thing in the bag does shows only where the bag has it. */
const KEYS: readonly { readonly where?: keyof ScreenStrings; readonly keys: readonly (readonly [cap: string, does: keyof ScreenStrings, item?: BagItemId])[] }[] = [
  {
    keys: [
      ['Space', 'key_jump'],
      ['Shift', 'key_faster'],
      ['E', 'key_use'],
      ['Tab', 'bag'],
      ['B', 'bag_book', 'book'],
      ['M', 'bag_map', 'map'],
      ['J', 'bag_logbook', 'logbook'],
      ['Esc', 'key_close'],
    ],
  },
  { where: 'keys_boat', keys: [['F', 'fullsail'], ['Q', 'bag_spyglass', 'spyglass']] },
  { where: 'keys_land', keys: [['1', 'key_wave'], ['2', 'key_cheer'], ['3', 'key_yes'], ['4', 'key_no'], ['5', 'key_stretch']] },
];

/** Keys that still do their own work while the bag is open; they close it first. */
const PASS = /^Key[BMJQ]$/;

export interface BagDeps {
  readonly strings?: Readonly<Record<string, string>>;
  readonly controls: Controls;
  /** Shows the phone's choices instead of the PC's. */
  readonly touch: boolean;
  /** Whether something else holds the screen: the bag stays shut. */
  readonly busy: () => boolean;
  /** The bag opened or closed. */
  readonly opened: (open: boolean) => void;
}

/** The one button always on screen: the student's bag (Tab), with the book, the map, how they are doing, how they move, and the sound; on a PC a second tab shows the keys. */
export class Bag {
  readonly element = document.createElement('div');
  /** Where the course's progress and the sound control go. */
  readonly status: HTMLElement;
  readonly sound: HTMLElement;
  private readonly button: HTMLButtonElement;
  private readonly sheet: HTMLElement;
  private readonly items: HTMLElement;
  private readonly click: HTMLElement;
  private before: HTMLElement | null = null;
  /** Turns to the keys, or back to the bag's things; a phone has no keys to show. */
  private showTab: ((keys: boolean) => void) | null = null;

  constructor(private readonly host: HTMLElement, private readonly d: BagDeps) {
    injectStyle('mooblox-bag-style', CSS);
    const s: ScreenStrings & Readonly<Record<string, string>> = { ...DEFAULT_SCREEN_STRINGS, ...d.strings };
    this.element.className = 'mooblox-bag';
    this.element.innerHTML = `<button type="button" class="mooblox-bag-button" aria-expanded="false" aria-controls="mooblox-bag-sheet">${BACKPACK}</button><div class="mooblox-bag-click" hidden>${RIGHT_CLICK}<span></span></div>
      <div class="mooblox-bag-sheet" id="mooblox-bag-sheet" role="dialog" tabindex="-1" hidden><div class="mooblox-bag-main"><div class="mooblox-bag-status"></div><div class="mooblox-bag-items"></div>
      <h3></h3><div class="mooblox-bag-moves"></div><h3></h3><div class="mooblox-bag-sound"></div></div></div>`;
    const q = <T extends HTMLElement>(c: string): T => this.element.querySelector<T>(`.mooblox-bag-${c}`)!;
    this.button = q('button');
    this.sheet = q('sheet');
    this.items = q('items');
    this.status = q('status');
    this.sound = q('sound');
    this.button.title = s.bag;
    this.button.setAttribute('aria-label', s.bag);
    this.sheet.setAttribute('aria-label', s.bag);
    this.click = q('click');
    this.click.querySelector('span')!.textContent = s.bag_click;
    const [moves, sound] = this.element.querySelectorAll('h3');
    moves!.textContent = s.controls;
    sound!.textContent = s['sound'] ?? 'Sound';
    this.moves(q('moves'), s);
    if (!d.touch) this.showTab = this.tabs(q('main'), s);
    this.button.addEventListener('click', () => this.toggle());
    document.addEventListener('pointerdown', (e) => this.isOpen && !this.element.contains(e.target as Node) && this.toggle(false));
    this.element.addEventListener('keydown', (e) => this.isOpen && this.key(e));
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.isOpen) this.toggle(false);
      if (e.code !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey || this.isOpen || d.busy()) return;
      e.preventDefault();
      this.toggle(true);
    });
    host.append(this.element);
  }

  get isOpen(): boolean {
    return !this.sheet.hidden;
  }

  /** Puts a thing in the bag, picked with `run` after the bag has closed; `show` takes it out for a while. */
  add(id: BagItemId, label: string, run: () => void, about = label): { show(on: boolean): void } {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset['item'] = id;
    b.style.order = String(ORDER.indexOf(id));
    b.innerHTML = `${PICTURES[id]}<span></span>`;
    b.querySelector('span')!.textContent = label;
    b.setAttribute('aria-label', about);
    b.addEventListener('click', () => {
      this.toggle(false);
      run();
    });
    // In picture order, which is the order the focus walks them in.
    const after = [...this.items.children].find((e) => ORDER.indexOf((e as HTMLElement).dataset['item'] as BagItemId) > ORDER.indexOf(id));
    this.items.insertBefore(b, after ?? null);
    return { show: (on) => void (b.hidden = !on) };
  }

  /** Says beside the bag that a right click opens it, while no pointer is in sight. */
  hint(on: boolean): void {
    this.click.hidden = !on;
  }

  toggle(open = !this.isOpen): void {
    if (open === this.isOpen || (open && this.d.busy())) return;
    const focused = document.activeElement;
    this.sheet.hidden = !open;
    this.button.setAttribute('aria-expanded', String(open));
    this.d.opened(open);
    if (open) {
      this.before = focused instanceof HTMLElement && !this.element.contains(focused) ? focused : null;
      this.showTab?.(false);
      this.stops().find((e) => e !== this.button && !e.closest('.mooblox-bag-tabs'))?.focus({ preventScroll: true });
    } else (this.before?.isConnected ? this.before : this.host.querySelector('canvas'))?.focus({ preventScroll: true });
  }

  /** Puts the two tabs over `main`, the bag's things, with the keys beside them; returns what turns to one. */
  private tabs(main: HTMLElement, s: ScreenStrings): (keys: boolean) => void {
    const bar = document.createElement('div');
    bar.className = 'mooblox-bag-tabs';
    const page = document.createElement('div');
    page.className = 'mooblox-bag-keys';
    const show = (keys: boolean): void => {
      main.hidden = keys;
      page.hidden = !keys;
      [...bar.children].forEach((b, i) => b.setAttribute('aria-pressed', String(keys === (i === 1))));
      if (keys) page.replaceChildren(...this.keys(s));
    };
    for (const [picture, label, keys] of [[BACKPACK, s.bag, false], [KEYBOARD, s.keys, true]] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.innerHTML = `${picture}<span></span>`;
      b.querySelector('span')!.textContent = label;
      b.addEventListener('click', () => {
        show(keys);
        // What had the focus may be hidden now, and the bag hears keys only from inside.
        b.focus();
      });
      bar.append(b);
    }
    main.before(bar);
    main.after(page);
    show(false);
    return show;
  }

  /** The keys that work here, each drawn beside what it does. */
  private keys(s: ScreenStrings): HTMLElement[] {
    const row = (picture: string, name: string, does: string): HTMLElement => {
      const e = document.createElement('div');
      e.innerHTML = `<dt>${picture}</dt><dd></dd>`;
      e.querySelector('dt')!.setAttribute('aria-label', name);
      e.querySelector('dd')!.textContent = does;
      return e;
    };
    const move = row(art(59, WASD) + art(59, cross('↑', '←', '↓', '→')), 'W A S D', s.key_move);
    move.className = 'wide';
    return KEYS.flatMap(({ where, keys }) => {
      const list = document.createElement('dl');
      if (!where) list.append(move);
      for (const [name, does, item] of keys) if (!item || this.items.querySelector(`[data-item="${item}"]`)) list.append(row(cap(name), name, s[does]));
      if (!where) return [list];
      const title = document.createElement('h3');
      title.textContent = s[where];
      return [title, list];
    });
  }

  private moves(at: HTMLElement, s: Readonly<Record<string, string>>): void {
    const c = this.d.controls;
    const render = (): void => {
      for (const b of at.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset['choice'] === (this.d.touch ? c.touch : c.pc)));
    };
    const put = (id: keyof typeof MOVES, pick: () => void): void => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset['choice'] = id;
      b.innerHTML = `${MOVES[id]}<span></span><small></small>`;
      b.querySelector('span')!.textContent = s[`controls_${id}`]!;
      b.querySelector('small')!.textContent = s[`controls_${id}_help`]!;
      b.addEventListener('click', () => {
        pick();
        render();
      });
      at.append(b);
    };
    if (this.d.touch) for (const touch of ['both', 'stick', 'tap'] as const) put(touch, () => c.set({ touch }));
    else for (const pc of ['mouse', 'keys'] as const) put(pc, () => c.set({ pc }));
    render();
  }

  /** The buttons and the slider the focus walks, the bag's own button first. */
  private stops(): HTMLElement[] {
    return [...this.element.querySelectorAll<HTMLElement>('button, input')].filter((e) => e.offsetParent !== null);
  }

  private key(e: KeyboardEvent): void {
    if (PASS.test(e.code)) return this.toggle(false);
    // Nothing typed in the bag walks, jumps or opens what stands behind it.
    e.stopPropagation();
    if (e.code === 'Escape') this.toggle(false);
    if (e.code !== 'Tab') return;
    e.preventDefault();
    const stops = this.stops();
    const at = stops.indexOf(document.activeElement as HTMLElement);
    stops[(at + (e.shiftKey ? stops.length - 1 : 1)) % stops.length]?.focus();
  }
}
