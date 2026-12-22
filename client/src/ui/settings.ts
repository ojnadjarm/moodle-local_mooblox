import { TURN, type Controls } from '../player/controls';
import { art, WASD } from './key-art';
import { DEFAULT_SCREEN_STRINGS, type ScreenStrings } from './screen-strings';
import { Sheet, svg, type SheetDeps } from './sheet';
import { injectStyle, UI_FONT } from './style';

const CSS = `
.mooblox-settings { left: max(14px, env(safe-area-inset-left)); justify-items: start; }
.mooblox-settings-button { width: 48px; height: 48px; margin: 0 0 8px; }
.mooblox-settings-button svg { width: 28px; height: 28px; }
.mooblox-settings h3:first-child { margin-top: 4px; }
.mooblox-settings-turn { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; }
.mooblox-settings-turn svg { width: 34px; height: 34px; }
.mooblox-settings-turn input { width: 100%; min-height: 40px; margin: 0; accent-color: #1c2b45; }
.mooblox-settings-moves { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 8px; }
.mooblox-settings-moves button { padding: 12px 8px; border: 3px solid #dfe8f3; border-radius: 16px; background: #fff; color: #1c2b45; text-align: center; font: 800 15px/1.2 ${UI_FONT}; cursor: pointer; }
.mooblox-settings-moves button[aria-pressed="true"] { border-color: #1c2b45; background: #eef3f9; }
.mooblox-settings-moves svg { display: block; height: 40px; max-width: 100%; margin: 0 auto 8px; }
.mooblox-settings-moves small { display: block; margin-top: 4px; font: 700 13px/1.25 ${UI_FONT}; color: #5a6880; }
@media (hover: hover) { .mooblox-settings-moves button:hover { background: #dfe8f3; } }
`;

const teeth = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M12 4.700V2.400" transform="rotate(${a} 12 12)" stroke-width="4"/>`).join('');
const GEAR = svg(`${teeth}<circle cx="12" cy="12" r="6.200"/><circle cx="12" cy="12" r="1.900" stroke-width="2"/>`);
const TORTOISE = svg('<path d="M4 16a6.500 6.500 0 0 1 13 0zM17 14.500c.3-2.500 1.200-3.500 2.700-3.500a1.900 1.900 0 0 1 1.800 2c0 2-1.700 3-4.500 3M6.500 16v2.500M14.500 16v2.500M8.500 12.500l2 1.500 2-1.500"/>');
const HARE = svg('<path d="M14.500 10.500C12 8 10.500 5 11.500 3.500c1.500-.5 3.700 2 4.700 5.500M16.200 9c2.500 0 4.800 1.600 4.800 3.500s-1.800 2.500-3.700 2.500M14.500 10.500c-5-1-9.500 1.500-9.500 6 0 1.500.8 2.500 2.500 2.500h9M17.300 15c-.8 1.500-1.300 2.500-.8 4M5 15.500a1.700 1.700 0 1 0-.8 2.700"/><path d="M17.500 11.700h.01"/>');

const MOUSE = '<rect x="72" y="4" width="24" height="34" rx="12" fill="#fff" stroke="currentColor" stroke-width="2.4"/><path d="M84 11v6" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>';
const stick = (x: number): string => `<circle cx="${x}" cy="20" r="17" fill="#fff" stroke="currentColor" stroke-width="2.4"/><circle cx="${x + 5}" cy="15" r="8" fill="currentColor"/>`;
const tap = (x: number): string =>
  `<g transform="translate(${x} 3) scale(1.450)" fill="#fff" stroke="currentColor" stroke-width="1.700" stroke-linejoin="round"><path d="M9 2.500a1.800 1.800 0 0 1 3.600 0V10l5.600 1.200a2.600 2.600 0 0 1 2 3l-.8 4.600a4 4 0 0 1-4 3.200h-4.200a4 4 0 0 1-3-1.400L3.400 15a1.700 1.700 0 0 1 2.400-2.300L9 15z"/></g>`;
const MOVES = {
  mouse: art(98, WASD + MOUSE),
  keys: art(59, WASD),
  both: art(76, tap(0) + stick(56)),
  stick: art(40, stick(20)),
  tap: art(36, tap(0)),
} as const;

export interface SettingsDeps extends SheetDeps {
  readonly strings?: Readonly<Record<string, string>>;
  readonly controls: Controls;
  /** Shows the phone's choices instead of the PC's. */
  readonly touch: boolean;
}

/** The gear at the top left (Escape): how fast the view turns, how the player moves, and the sound. */
export class Settings extends Sheet {
  /** Where the sound control goes. */
  readonly sound: HTMLElement;

  constructor(host: HTMLElement, private readonly d: SettingsDeps) {
    const s: ScreenStrings & Readonly<Record<string, string>> = { ...DEFAULT_SCREEN_STRINGS, ...d.strings };
    super(host, 'settings', GEAR, s.settings, d);
    injectStyle('mooblox-settings-style', CSS);
    this.sheet.innerHTML = `<h3></h3><div class="mooblox-settings-turn">${TORTOISE}<input type="range" min="0" max="${TURN.max}">${HARE}</div>
      <h3></h3><div class="mooblox-settings-moves"></div><h3></h3><div class="mooblox-settings-sound"></div>`;
    this.sheet.querySelectorAll('h3').forEach((h, i) => (h.textContent = [s.settings_turn, s.controls, s['sound'] ?? 'Sound'][i]!));
    this.sound = this.sheet.querySelector('.mooblox-settings-sound')!;
    this.turn(this.sheet.querySelector('input')!, s.settings_turn);
    this.moves(this.sheet.querySelector('.mooblox-settings-moves')!, s);
  }

  private turn(slider: HTMLInputElement, label: string): void {
    const { controls: c, touch } = this.d;
    const pick = (keep: boolean): void => c.set({ [touch ? 'touchTurn' : 'pcTurn']: Number(slider.value) }, keep);
    slider.value = String(touch ? c.touchTurn : c.pcTurn);
    slider.setAttribute('aria-label', label);
    slider.addEventListener('input', () => pick(false));
    slider.addEventListener('change', () => pick(true));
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
}
