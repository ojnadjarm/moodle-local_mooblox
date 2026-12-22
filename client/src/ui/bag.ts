import { ARROWS, art, cap, WASD } from './key-art';
import { DEFAULT_SCREEN_STRINGS, type ScreenStrings } from './screen-strings';
import { Sheet, svg, type SheetDeps } from './sheet';
import { injectStyle, UI_FONT } from './style';

const CSS = `
.mooblox-bag { right: max(14px, env(safe-area-inset-right)); justify-items: end; }
.mooblox-bag-enter { position: absolute; right: 66px; top: 14px; height: 28px; pointer-events: none; }
.mooblox-bag-enter[hidden] { display: none; }
.mooblox-bag-enter svg { height: 100%; }
.mooblox-bag-status:not(:has(> :not([hidden]))) { display: none; }
.mooblox-bag-status { display: grid; gap: 8px; margin-bottom: 10px; }
.mooblox-bag-items { display: grid; grid-template-columns: repeat(auto-fit, minmax(76px, 1fr)); gap: 8px; }
.mooblox-bag-items button { height: 84px; padding: 8px 4px; border: 0; border-radius: 16px; background: #eef3f9; color: #1c2b45; display: flex; flex-direction: column; align-items: center;
  justify-content: center; gap: 6px; font: 800 14px ${UI_FONT}; cursor: pointer; touch-action: manipulation; }
.mooblox-bag-items button[hidden] { display: none; }
.mooblox-bag-items svg { width: 34px; height: 34px; }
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
@media (hover: hover) { .mooblox-bag-items button:hover { background: #dfe8f3; } }
`;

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

const KEYBOARD = svg('<rect x="2" y="6" width="20" height="12.500" rx="2.500"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14.500h8"/>');
/** The keys and what each does, by where they work; one that does what a thing in the bag does shows only where the bag has it. */
const KEYS: readonly { readonly where?: keyof ScreenStrings; readonly keys: readonly (readonly [cap: string, does: keyof ScreenStrings, item?: BagItemId])[] }[] = [
  {
    keys: [
      ['Space', 'key_jump'],
      ['Shift', 'key_faster'],
      ['E', 'key_use'],
      ['Enter', 'bag'],
      ['B', 'bag_book', 'book'],
      ['M', 'bag_map', 'map'],
      ['J', 'bag_logbook', 'logbook'],
      ['Esc', 'key_close'],
    ],
  },
  { where: 'keys_boat', keys: [['F', 'fullsail'], ['Q', 'bag_spyglass', 'spyglass']] },
  { where: 'keys_land', keys: [['1', 'key_wave'], ['2', 'key_cheer'], ['3', 'key_yes'], ['4', 'key_no'], ['5', 'key_stretch']] },
];

export interface BagDeps extends SheetDeps {
  readonly strings?: Readonly<Record<string, string>>;
  /** A phone has no keys to show. */
  readonly touch: boolean;
}

/** The student's bag at the top right (Enter), with the book, the map and how they are doing; on a PC a second tab shows the keys. */
export class Bag extends Sheet {
  /** Where the course's progress goes. */
  readonly status: HTMLElement;
  private readonly items: HTMLElement;
  private readonly enter = document.createElement('div');
  /** Turns to the keys, or back to the bag's things. */
  private showTab: ((keys: boolean) => void) | null = null;

  constructor(host: HTMLElement, d: BagDeps) {
    const s: ScreenStrings = { ...DEFAULT_SCREEN_STRINGS, ...d.strings };
    super(host, 'bag', BACKPACK, s.bag, d);
    injectStyle('mooblox-bag-style', CSS);
    this.sheet.innerHTML = '<div class="mooblox-bag-main"><div class="mooblox-bag-status"></div><div class="mooblox-bag-items"></div></div>';
    this.items = this.sheet.querySelector('.mooblox-bag-items')!;
    this.status = this.sheet.querySelector('.mooblox-bag-status')!;
    this.enter.className = 'mooblox-bag-enter';
    this.enter.hidden = true;
    this.enter.innerHTML = cap('Enter');
    this.button.after(this.enter);
    if (!d.touch) this.showTab = this.tabs(this.sheet.querySelector('.mooblox-bag-main')!, s);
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

  /** Shows beside the bag the key that opens it, while no pointer is in sight. */
  hint(on: boolean): void {
    this.enter.hidden = !on;
  }

  override toggle(open = !this.isOpen): void {
    if (open && !this.isOpen) this.showTab?.(false);
    super.toggle(open);
  }

  /** Puts the focus on the first thing in the open bag. */
  focusFirst(): void {
    this.items.querySelector<HTMLElement>('button:not([hidden])')?.focus({ preventScroll: true });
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
    const move = row(art(59, WASD) + art(59, ARROWS), 'W A S D', s.key_move);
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
}
