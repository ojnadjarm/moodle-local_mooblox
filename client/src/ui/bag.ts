import { injectStyle, UI_FONT } from './style';

/** What the bag holds, in order: each HUD button keeps its own work and only moves in here. */
const ITEMS = '.mooblox-hud-book, .mooblox-sea-hud .tools button, .mooblox-hud-avatar, .mooblox-hud-hub';
const STATUS = '.mooblox-hud-rewards, .mooblox-sea-hud .counts';

const CSS = `
:is(.mooblox-hud-book, .mooblox-hud-avatar, .mooblox-hud-hub, .mooblox-sound, .mooblox-hud-rewards):not(.mooblox-bag *), .mooblox-sea-hud .tools, .mooblox-sea-hud .counts, .mooblox-brand-mark { display: none !important; }
.mooblox-bag { position: absolute; z-index: 11; right: max(14px, env(safe-area-inset-right)); display: grid; justify-items: end; top: max(14px, env(safe-area-inset-top)); font: 800 15px ${UI_FONT}; color: #1c2b45; }
.mooblox-bag-button { width: 56px; height: 56px; padding: 0; border: 0; border-radius: 50%; background: #fff; color: #1c2b45; display: grid; place-items: center; cursor: pointer;
  box-shadow: 0 3px 0 rgba(28,43,69,.18), 0 6px 16px rgba(28,43,69,.22); }
.mooblox-bag-button svg { width: 32px; height: 32px; }
.mooblox-bag-sheet { margin-top: 10px; width: min(392px, calc(100vw - 28px)); box-sizing: border-box; padding: 16px; border-radius: 24px; background: #fff; box-shadow: 0 10px 30px rgba(28,43,69,.3); }
.mooblox-bag-sheet[hidden] { display: none; }
.mooblox-bag-items { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.mooblox-bag-items > button { position: static !important; width: 100% !important; height: 84px !important; margin: 0 !important; padding: 8px 4px !important; border: 0 !important; border-radius: 16px !important;
  background: #eef3f9 !important; color: #1c2b45 !important; box-shadow: none !important; display: flex !important; flex-direction: column; align-items: center; justify-content: center; gap: 6px; font: 800 14px ${UI_FONT} !important; cursor: pointer; }
.mooblox-bag-items > button[hidden] { display: none !important; }
.mooblox-bag-items > button:hover { background: #dfe8f3 !important; }
.mooblox-bag-items svg { width: 34px !important; height: 34px !important; }
.mooblox-bag-items kbd { display: none; }
.mooblox-bag-items span { display: inline !important; }
.mooblox-bag-items .mooblox-hud-book { order: -1; }
.mooblox-bag h3 { margin: 18px 0 8px; font: 800 15px/1 ${UI_FONT}; color: #5a6880; }
.mooblox-bag-moves { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.mooblox-bag-moves button { padding: 12px 10px; border: 3px solid #dfe8f3; border-radius: 16px; background: #fff; color: #1c2b45; text-align: center; font: 800 15px/1.2 ${UI_FONT}; cursor: pointer; }
.mooblox-bag-moves button[aria-pressed="true"] { border-color: #1c2b45; background: #eef3f9; }
.mooblox-bag-moves svg { display: block; height: 40px; margin: 0 auto 8px; }
.mooblox-bag-moves small { display: block; margin-top: 4px; font: 700 13px/1.25 ${UI_FONT}; color: #5a6880; }
@media (pointer: coarse) { .mooblox-bag-controls { display: none; } }
/* Sound sits open in the bag: on or off, and how loud. */
.mooblox-bag .mooblox-sound { position: static; transform: none; display: block; }
.mooblox-bag .mooblox-sound-button { display: none; }
.mooblox-bag .mooblox-sound-pop { margin: 0; padding: 0; width: 100%; box-shadow: none; display: grid !important; grid-template-columns: 130px 1fr; align-items: center; gap: 16px; }
.mooblox-bag .mooblox-sound-toggle { border-radius: 14px; background: #1c2b45; font: 800 15px ${UI_FONT}; }
.mooblox-bag .mooblox-sound-toggle[aria-pressed="false"] { background: #dfe8f3; color: #1c2b45; }
.mooblox-bag .mooblox-sound-pop label span { display: none; }
.mooblox-bag .mooblox-sound-pop input { accent-color: #1c2b45; }
.mooblox-bag-sheet .mooblox-hud-rewards { position: static; width: 100%; margin-bottom: 10px; border: 0; background: #eef3f9; box-shadow: none; }
.mooblox-bag button:focus-visible { outline: 3px solid #ffb224; outline-offset: 2px; }
`;

const svg = (d: string): string => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const BACKPACK = svg('<path d="M9.500 4.500V3.800a1.500 1.500 0 0 1 1.500-1.500h2a1.500 1.500 0 0 1 1.500 1.500v.7"/><path d="M5 11a6.500 6.500 0 0 1 6.500-6.500h1A6.500 6.500 0 0 1 19 11v8.500a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z"/><path d="M5 13.500H3.800A1.300 1.300 0 0 0 2.500 14.800v3.400a1.300 1.300 0 0 0 1.300 1.300H5M19 13.500h1.200a1.300 1.300 0 0 1 1.300 1.300v3.400a1.300 1.300 0 0 1-1.300 1.300H19"/><path d="M5 11.500c4 2 10 2 14 0" /><path d="M8.500 21.500v-4a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v4M12 11.500v2.800"/>');
/** Pictures for the tools that only had a word, by their key. */
const PICTURES: Readonly<Record<string, string>> = {
  M: svg('<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20zM9 4v13.5M15 6.5V20"/>'),
  J: svg('<path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6zM6 3v18M3.5 7.5H8M3.5 12H8M3.5 16.500H8M11.500 8.500h4"/>'),
  Y: svg('<path d="M3 16h18l-2.500 4h-13zM11 13V3l-6 10zM14 13V6l4.500 7z"/>'),
};

const key = (x: number, y: number, c: string): string => `<rect x="${x}" y="${y}" width="17" height="17" rx="4" fill="#fff" stroke="currentColor" stroke-width="2.4"/><text x="${x + 8.5}" y="${y + 12.8}" text-anchor="middle" font-size="11" font-weight="900" fill="currentColor">${c}</text>`;
const WASD = key(21, 1.5, 'W') + key(1.5, 21, 'A') + key(21, 21, 'S') + key(40.5, 21, 'D');
const MOUSE = '<rect x="72" y="4" width="24" height="34" rx="12" fill="#fff" stroke="currentColor" stroke-width="2.4"/><path d="M84 11v6" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>';
const move = (on: boolean, art: string, w: number, name: string, what: string): string => `<button type="button" aria-pressed="${on}"><svg viewBox="0 0 ${w} 40" aria-hidden="true">${art}</svg>${name}<small>${what}</small></button>`;
/** The choice of controls, drawn only: the build makes it work and keeps it per student. */
const CONTROLS = `<div class="mooblox-bag-controls"><h3>How you move</h3><div class="mooblox-bag-moves">${move(true, WASD + MOUSE, 98, 'Mouse and keyboard', 'Click to walk. WASD works too.')}${move(false, WASD, 59, 'Only WASD', 'Walk with the keys, use things with E.')}</div></div>`;

/** The one button that is always on screen: the student's bag, with the Book, the map and everything else that is carried. */
export class Bag {
  readonly element = document.createElement('div');

  constructor(root: HTMLElement) {
    injectStyle('mooblox-bag-style', CSS);
    this.element.className = 'mooblox-bag';
    this.element.innerHTML = `<button type="button" class="mooblox-bag-button" aria-label="My bag" title="My bag" aria-expanded="false">${BACKPACK}</button>
      <div class="mooblox-bag-sheet" hidden><div class="mooblox-bag-status"></div><div class="mooblox-bag-items"></div>${CONTROLS}<h3>Sound</h3><div class="mooblox-bag-sound"></div></div>`;
    const [button, sheet, status, items, sounds] = ['-button', '-sheet', '-status', '-items', '-sound'].map((c) => this.element.querySelector<HTMLElement>(`.mooblox-bag${c}`)!) as [HTMLElement, HTMLElement, HTMLElement, HTMLElement, HTMLElement];
    const show = (on: boolean): void => {
      if (on) {
        for (const e of root.querySelectorAll<HTMLElement>(STATUS)) if (!this.element.contains(e)) status.append(e);
        sounds.append(...root.querySelectorAll('.mooblox-sound'));
        for (const e of root.querySelectorAll<HTMLElement>(ITEMS)) {
          if (this.element.contains(e)) continue;
          const key = e.querySelector('kbd')?.textContent ?? '';
          if (!e.querySelector('svg') && PICTURES[key]) e.insertAdjacentHTML('afterbegin', PICTURES[key]);
          items.append(e);
        }
      }
      sheet.hidden = !on;
      button.setAttribute('aria-expanded', String(on));
    };
    button.addEventListener('click', () => show(sheet.hidden !== false));
    items.addEventListener('click', () => show(false), true);
    document.addEventListener('pointerdown', (e) => !sheet.hidden && !this.element.contains(e.target as Node) && show(false));
    root.append(this.element);
  }
}
