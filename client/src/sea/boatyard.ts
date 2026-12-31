import { Portraits } from '../ui/creator/portraits';
import { CreatorPreview } from '../ui/creator/preview';
import { TileSheet } from '../ui/creator/tiles';
import { injectStyle, UI_FONT } from '../ui/style';
import type { EarnedPart } from '../domain/rewards';
import type { Boat } from './boat';
import { FLAG_COLOURS, FLAG_H, FLAG_W, presetFlag, type BoatLook } from './boat-look';
import { BoatModel, BoatSitters, frameBoat, yardGroups, type YardStrings, type YardTab } from './boatyard-tiles';
import { BoatHistory, fillAt, paintLine, STAMPS, stampAt, type FlagStamp } from './flag-tools';

const CSS = `
.mooblox-yard { position: absolute; inset: 0; z-index: 30; box-sizing: border-box; display: grid; grid-template-rows: auto minmax(0, 1fr);
  padding: max(10px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
  background: linear-gradient(#a9dcff, #e8f6ff 60%); color: #2b2f3a; font: 700 16px/1.3 ${UI_FONT}; overflow: hidden; touch-action: none;
  user-select: none; -webkit-user-select: none; }
.mooblox-yard[hidden] { display: none; }
.mooblox-yard * { box-sizing: border-box; }
.mooblox-yard button { font: inherit; cursor: pointer; touch-action: manipulation; color: #2b2f3a; }
.mooblox-yard button:focus-visible { outline: 3px solid #ffc21a; outline-offset: 2px; }
.mooblox-yard .bar { width: min(1500px, 100%); margin: 0 auto 10px; display: flex; align-items: center; gap: 8px; }
.mooblox-yard h2 { flex: 1; min-width: 0; margin: 0; font: 900 clamp(20px, 2.4vw, 32px) ${UI_FONT}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mooblox-yard .pill { min-height: 48px; min-width: 48px; padding: 0 16px; border-radius: 999px; border: 0; background: #fff; font-weight: 800; font-size: 17px;
  box-shadow: 0 3px 0 rgba(0, 40, 80, .18); display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.mooblox-yard .pill:disabled { opacity: .45; cursor: default; }
.mooblox-yard .pill svg { width: 22px; height: 22px; flex: none; }
.mooblox-yard .done { background: #2fbf4a; color: #fff; padding: 0 22px; }
.mooblox-yard .body { width: min(1500px, 100%); margin: 0 auto; min-height: 0; display: grid; gap: 14px; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); }
.mooblox-yard .stage { position: relative; min-height: 0; border-radius: 24px; background: radial-gradient(circle at 50% 60%, #fff 0, #d7efff 55%, transparent 80%); touch-action: none; cursor: grab; overflow: hidden; }
.mooblox-yard .stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.mooblox-yard .board { min-height: 0; container-type: size; display: grid; place-items: center; border-radius: 24px;
  background: radial-gradient(circle at 50% 50%, #fff 0, #d7efff 70%); }
.mooblox-yard .board[hidden] { display: none; }
.mooblox-yard .body.drawing { grid-template-columns: minmax(0, 7fr) minmax(320px, 4fr); grid-template-rows: clamp(110px, 26vh, 300px) minmax(0, 1fr); }
.mooblox-yard .drawing .board { grid-row: 1 / 3; grid-column: 1; }
.mooblox-yard .drawing .stage { grid-column: 2; grid-row: 1; }
.mooblox-yard .flag { width: min(calc(100cqw - 24px), calc((100cqh - 24px) * ${FLAG_W / FLAG_H})); aspect-ratio: ${FLAG_W} / ${FLAG_H}; display: block;
  border-radius: 12px; border: 4px solid #2b2f3a; box-shadow: 0 8px 0 rgba(0, 40, 80, .15); background: #fff; touch-action: none; cursor: crosshair; }
.mooblox-yard .side { min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 8px; background: #fff; border-radius: 24px; padding: 12px;
  box-shadow: 0 10px 30px rgba(0, 30, 70, .18); }
.mooblox-yard .groups { display: flex; flex: none; gap: 8px; padding: 0 4px; }
.mooblox-yard .groups[hidden] { display: none; }
.mooblox-yard .groups button { min-height: 48px; padding: 0 16px; border-radius: 999px; border: 0; background: none; color: #5b6475; font-weight: 800; }
.mooblox-yard .groups button[aria-pressed="true"] { background: #e3effb; color: #1566b0; box-shadow: none; }
.mooblox-yard .mooblox-tiles { flex: 1; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); }
.mooblox-yard .mooblox-swatches { flex: none; }
.mooblox-yard .mooblox-tiles-action { color: #fff; }
.mooblox-yard .tabs { display: flex; flex: none; gap: 8px; padding: 4px; }
.mooblox-yard .tab { flex: 1 1 auto; min-width: max-content; min-height: 52px; padding: 0 8px; border-radius: 16px; border: 0; background: #eef4fb; font: 900 clamp(15px, 1.4vw, 20px) ${UI_FONT}; }
.mooblox-yard .tab[aria-selected="true"] { background: #1e88e5; color: #fff; }
.mooblox-yard .pane { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 4px; display: grid; gap: 12px; align-content: start; touch-action: pan-y; }
.mooblox-yard .label { font-size: 13px; color: #5b6475; text-transform: uppercase; letter-spacing: .05em; margin-bottom: 6px; }
.mooblox-yard .mooblox-yard-row { display: flex; flex-wrap: wrap; gap: 8px; }
.mooblox-yard .sw { width: 52px; height: 52px; padding: 0; border-radius: 50%; border: 4px solid #fff; box-shadow: 0 0 0 2px #dde6f0; }
.mooblox-yard .chip { min-height: 52px; min-width: 52px; padding: 0 14px; border-radius: 14px; border: 3px solid #dde6f0; background: #f7fafd; font-weight: 800;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
.mooblox-yard .chip svg { width: 24px; height: 24px; flex: none; }
.mooblox-yard .chip canvas { width: 32px; height: 24px; image-rendering: pixelated; border-radius: 4px; }
.mooblox-yard [aria-pressed="true"] { border-color: #1e88e5; box-shadow: 0 0 0 3px #1e88e5; }
.mooblox-yard .sw[aria-pressed="true"] { box-shadow: 0 0 0 3px #2b2f3a; }
.mooblox-yard .inks { display: grid; grid-template-columns: repeat(8, minmax(0, 52px)); }
.mooblox-yard .inks .sw { width: 100%; height: auto; aspect-ratio: 1; }
.mooblox-yard .clear { color: #b3261e; background: #fff0ed; border-color: #ffd2cb; }
@media (max-width: 760px), (max-aspect-ratio: 4/5) {
  .mooblox-yard .body { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(200px, 38%) minmax(0, 1fr); gap: 10px; }
  .mooblox-yard .body.drawing { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
  .mooblox-yard .drawing .board { grid-row: 1; container-type: inline-size; padding: 10px 0; }
  .mooblox-yard .drawing .stage { display: none; }
  .mooblox-yard .flag { width: min(calc(100cqw - 20px), 60vh); }
  .mooblox-yard .side { padding: 10px; }
  .mooblox-yard .mooblox-tiles { grid-template-columns: repeat(auto-fill, minmax(94px, 1fr)); }
  .mooblox-yard .pill .word { display: none; }
  .mooblox-yard .done .word { display: inline; }
  .mooblox-yard .sw { width: 46px; height: 46px; }
  .mooblox-yard .chip { min-height: 48px; min-width: 48px; padding: 0 10px; }
}
@media (max-width: 420px) {
  .mooblox-yard .tabs { gap: 4px; padding: 4px 0; }
  .mooblox-yard .tab { min-height: 48px; padding: 0 4px; font-size: 14px; }
}
`;

const ICON = {
  undo: '<path d="M9 7 4 12l5 5M4 12h11a5 5 0 0 1 0 10h-3"/>',
  redo: '<path d="m15 7 5 5-5 5M20 12H9a5 5 0 0 0 0 10h3"/>',
  pen: '<path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"/>',
  fill: '<path d="M5 11 12 4l7 7-7 7zM19 15s2 2.5 2 4a2 2 0 0 1-4 0c0-1.5 2-4 2-4z"/>',
  mirror: '<path d="M12 3v18M9 6 3 18h6zM15 6l6 12h-6z"/>',
  clear: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
};

const icon = (name: keyof typeof ICON): string =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;

type Tool = 'pen' | 'fill' | FlagStamp;
const STARTERS = ['star', 'heart', 'wave', 'smile', 'stripes'] as const;

/** The boatyard: the child's boat on a turntable and picture tiles for each part of it, or the drawing board for the flag (pen, fill, stamps, mirror, starters); every change applies live, with undo. */
export class Boatyard {
  readonly element: HTMLElement;
  private look: BoatLook;
  private readonly flag: Uint8Array;
  private readonly history: BoatHistory;
  private pen = 2;
  private tool: Tool = 'pen';
  private mirror = false;
  private hover: [number, number] | null = null;
  private readonly canvas: HTMLCanvasElement;
  private readonly body: HTMLElement;
  private readonly board: HTMLElement;
  private readonly side: HTMLElement;
  private readonly groups: HTMLElement;
  private readonly flagPane: HTMLElement;
  private readonly stage: HTMLElement;
  /** The turntable and its boats, made when the boatyard first opens. */
  private show: { readonly preview: CreatorPreview<BoatLook>; readonly model: BoatModel; readonly sitters: BoatSitters } | null = null;
  private sheet: TileSheet<BoatLook> | null = null;
  private tab: YardTab = 'boat';
  private drawingFlag = false;
  private earned: readonly EarnedPart[] = [];
  private readonly refreshers: (() => void)[] = [];
  private readonly undoButton: HTMLButtonElement;
  private readonly redoButton: HTMLButtonElement;

  constructor(
    host: HTMLElement,
    look: BoatLook,
    private readonly words: YardStrings,
    /** Another boat of the child's, for the turntable and the tiles. */
    private readonly makeBoat: () => Boat,
    private readonly onChange: (look: BoatLook) => void,
    private readonly onOpen: (open: boolean) => void = () => undefined,
  ) {
    injectStyle('mooblox-yard-style', CSS);
    this.look = look;
    this.flag = look.flag.slice();
    this.history = new BoatHistory(look);
    const el = document.createElement('div');
    el.className = 'mooblox-yard';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', words.yard_title);
    this.element = el;

    const bar = this.div('bar', el);
    const title = document.createElement('h2');
    title.textContent = words.yard_title;
    this.undoButton = this.button('pill', `${icon('undo')}<span class="word">${words.yard_undo}</span>`, () => this.step(-1), words.yard_undo);
    this.redoButton = this.button('pill', `${icon('redo')}<span class="word">${words.yard_redo}</span>`, () => this.step(1), words.yard_redo);
    bar.append(title, this.undoButton, this.redoButton, this.button('pill done', `<span class="word">${words.yard_done}</span>`, () => this.toggle(false), words.yard_done));

    this.body = this.div('body', el);
    this.stage = this.div('stage', this.body);
    this.board = this.div('board', this.body);
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'flag';
    this.canvas.setAttribute('aria-label', 'Your flag: draw on it');
    this.board.append(this.canvas);
    this.drawing();
    new ResizeObserver(() => this.paint()).observe(this.canvas);

    this.side = this.div('side', this.body);
    const tabs = this.div('tabs', this.side);
    tabs.setAttribute('role', 'tablist');
    for (const id of ['boat', 'sail', 'front', 'extras'] as const) {
      const t = this.button('tab', words[`yard_tab_${id}`], () => this.openTab(id));
      t.setAttribute('role', 'tab');
      t.dataset['tab'] = id;
      tabs.append(t);
      this.refreshers.push(() => t.setAttribute('aria-selected', String(this.tab === id)));
    }
    this.groups = this.div('groups', this.side);
    for (const flag of [false, true]) {
      const b = this.button('', flag ? words.yard_flag : words.yard_sail, () => this.openTab('sail', flag));
      b.dataset['group'] = flag ? 'flag' : 'sail';
      this.groups.append(b);
      this.refreshers.push(() => b.setAttribute('aria-pressed', String(this.drawingFlag === flag)));
    }
    const flagPane = (this.flagPane = this.div('pane', this.side));

    const inks = this.group(flagPane, 'Colour');
    inks.classList.add('inks');
    FLAG_COLOURS.forEach((c, i) => {
      const b = this.button('sw', '', () => {
        this.pen = i;
        this.refresh();
      }, `Colour ${i + 1}`);
      b.style.background = hex(c);
      inks.append(b);
      this.refreshers.push(() => b.setAttribute('aria-pressed', String(this.pen === i)));
    });
    const tools = this.group(flagPane, 'Tool');
    const tool = (t: Tool, html: string, label: string): void => {
      const b = this.button('chip', html, () => {
        this.tool = t;
        this.refresh();
      }, label);
      tools.append(b);
      this.refreshers.push(() => b.setAttribute('aria-pressed', String(this.tool === t)));
    };
    tool('pen', `${icon('pen')}Pen`, 'Pen');
    tool('fill', `${icon('fill')}Fill`, 'Fill');
    const mirror = this.button('chip', `${icon('mirror')}Mirror`, () => {
      this.mirror = !this.mirror;
      this.refresh();
    }, 'Mirror');
    tools.append(mirror);
    this.refreshers.push(() => mirror.setAttribute('aria-pressed', String(this.mirror)));
    const stamps = this.group(flagPane, 'Stamps');
    for (const s of Object.keys(STAMPS) as FlagStamp[]) {
      const b = this.button('chip', '', () => {
        this.tool = s;
        this.refresh();
      }, `${s} stamp`);
      const mini = stampIcon(s);
      b.append(mini.canvas);
      stamps.append(b);
      this.refreshers.push(() => {
        b.setAttribute('aria-pressed', String(this.tool === s));
        mini.paint(FLAG_COLOURS[this.pen]!);
      });
    }
    const starters = this.group(flagPane, 'Start from');
    for (const p of STARTERS) {
      const b = this.button('chip', '', () => this.replace(presetFlag(p)), `${p} flag`);
      b.append(thumb(presetFlag(p)));
      starters.append(b);
    }
    starters.append(this.button('chip clear', `${icon('clear')}Clear`, () => this.replace(presetFlag('blank')), 'Clear'));

    el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.code === 'Escape' || (e.code === 'KeyY' && !e.ctrlKey && !e.metaKey)) this.toggle(false);
      else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') this.step(e.shiftKey ? 1 : -1);
      else if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') this.step(1);
      else return;
      e.preventDefault();
    });
    host.append(el);
    this.paint();
    this.refresh();
  }

  get open(): boolean {
    return !this.element.hidden;
  }

  toggle(open = !this.open): void {
    if (open === this.open) return;
    this.element.hidden = !open;
    if (open) {
      const { preview } = (this.show ??= this.furnish());
      preview.start();
      void preview.show(this.look);
      this.openTab(this.tab, false);
      // Focus inside, so keys reach the boatyard and not the game.
      this.side.querySelector<HTMLElement>('[aria-selected="true"]')!.focus({ preventScroll: true });
    } else this.show!.preview.stop();
    this.onOpen(open);
  }

  /** The parts to earn it shows, from the next tab on. */
  setEarned(earned: readonly EarnedPart[]): void {
    this.earned = earned;
  }

  /** Opens on the drawing board. */
  draw(): void {
    this.tab = 'sail';
    this.toggle(true);
    this.openTab('sail', true);
  }

  /** Frees the turntable (the place is left). */
  dispose(): void {
    if (!this.show) return;
    this.show.preview.dispose();
    this.show.model.free();
    this.show.sitters.dispose();
    this.show = null;
  }

  private furnish(): NonNullable<Boatyard['show']> {
    const model = new BoatModel(this.makeBoat);
    const noKid = (): Promise<never> => Promise.reject(new Error('the boatyard has no kids'));
    return { model, sitters: new BoatSitters(this.makeBoat), preview: new CreatorPreview<BoatLook>(this.stage, model, new Portraits(noKid), frameBoat) };
  }

  /** Shows `tab`: its tiles, or the drawing board of the flag. */
  private openTab(tab: YardTab, flag = false): void {
    this.tab = tab;
    this.drawingFlag = flag;
    this.body.classList.toggle('drawing', flag);
    this.board.hidden = !flag;
    this.groups.hidden = tab !== 'sail';
    this.sheet = flag || !this.show ? null : new TileSheet<BoatLook>(this.tilesOf(tab), this.show.preview.portraits, () => this.turn());
    while (this.groups.nextSibling) this.groups.nextSibling.remove();
    this.side.append(...(this.sheet ? this.sheet.elements : [this.flagPane]));
    this.refresh();
    this.sheet?.reveal();
    this.turn();
  }

  private tilesOf(tab: YardTab): ReturnType<typeof yardGroups>[YardTab] {
    return yardGroups({ words: this.words, sitters: this.show!.sitters, earned: this.earned, look: () => this.look, keep: (change) => this.keep(change), draw: () => this.openTab('sail', true) })[tab];
  }

  /** Turns the boat so that the part on the panel is seen. */
  private turn(): void {
    const view = this.sheet?.view(this.look);
    if (view) this.show!.preview.turnTo(view.yaw);
  }

  /** Applies a change live without keeping an undo step (a stroke in progress). */
  private set(change: Partial<BoatLook>): void {
    this.look = { ...this.look, ...change, flag: this.flag.slice() };
    void this.show?.preview.show(this.look);
    this.paint();
    this.refresh();
    this.onChange(this.look);
  }

  /** Applies a change and keeps it as one undo step. */
  private keep(change: Partial<BoatLook> = {}): void {
    this.set(change);
    this.history.push(this.look);
    this.refresh();
  }

  private replace(flag: Uint8Array): void {
    this.flag.set(flag);
    this.keep();
  }

  private step(dir: -1 | 1): void {
    const l = dir < 0 ? this.history.undo() : this.history.redo();
    this.flag.set(l.flag);
    this.set(l);
  }

  private drawing(): void {
    let last: [number, number] | null = null;
    this.canvas.tabIndex = -1;
    const at = (e: PointerEvent): [number, number] => {
      const r = this.canvas.getBoundingClientRect();
      const cell = (v: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(v * n)));
      return [cell((e.clientX - r.left) / r.width, FLAG_W), cell((e.clientY - r.top) / r.height, FLAG_H)];
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.button > 0) return;
      const [x, y] = at(e);
      this.canvas.setPointerCapture(e.pointerId);
      if (this.tool === 'pen') {
        last = [x, y];
        if (paintLine(this.flag, x, y, x, y, this.pen, this.mirror)) this.set({});
        return;
      }
      const changed = this.tool === 'fill' ? fillAt(this.flag, x, y, this.pen, this.mirror) : stampAt(this.flag, this.tool, x, y, this.pen, this.mirror);
      if (changed) this.keep();
    });
    this.canvas.addEventListener('pointermove', (e) => {
      const [x, y] = at(e);
      if (last) {
        if (paintLine(this.flag, last[0], last[1], x, y, this.pen, this.mirror)) this.set({});
        last = [x, y];
      } else if (e.pointerType === 'mouse' && (this.hover?.[0] !== x || this.hover?.[1] !== y)) {
        this.hover = [x, y];
        this.paint();
      }
    });
    const end = (): void => {
      if (last) this.keep();
      last = null;
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
    this.canvas.addEventListener('pointerleave', () => {
      this.hover = null;
      this.paint();
    });
  }

  /** Draws the cells with a light grid at the canvas's own pixel size; the hovered cell is outlined. */
  private paint(): void {
    if (this.element.hidden || !this.drawingFlag) return;
    const c = this.canvas;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(FLAG_W, Math.round(c.clientWidth * dpr));
    const h = Math.max(FLAG_H, Math.round(c.clientHeight * dpr));
    if (c.width !== w || c.height !== h) Object.assign(c, { width: w, height: h });
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const cw = w / FLAG_W;
    const ch = h / FLAG_H;
    for (let i = 0; i < FLAG_W * FLAG_H; i++) {
      ctx.fillStyle = hex(FLAG_COLOURS[this.flag[i]!]!);
      const x = i % FLAG_W;
      const y = Math.floor(i / FLAG_W);
      ctx.fillRect(Math.floor(x * cw), Math.floor(y * ch), Math.ceil(cw), Math.ceil(ch));
    }
    ctx.strokeStyle = 'rgba(43, 47, 58, .14)';
    ctx.lineWidth = Math.max(1, dpr);
    ctx.beginPath();
    for (let x = 1; x < FLAG_W; x++) ctx.moveTo(Math.round(x * cw) + 0.5, 0), ctx.lineTo(Math.round(x * cw) + 0.5, h);
    for (let y = 1; y < FLAG_H; y++) ctx.moveTo(0, Math.round(y * ch) + 0.5), ctx.lineTo(w, Math.round(y * ch) + 0.5);
    ctx.stroke();
    if (this.mirror) {
      ctx.strokeStyle = 'rgba(30, 136, 229, .7)';
      ctx.setLineDash([cw / 3, cw / 4]);
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (this.hover) {
      ctx.strokeStyle = '#2b2f3a';
      ctx.lineWidth = 3 * dpr;
      ctx.strokeRect(this.hover[0] * cw + 1.5 * dpr, this.hover[1] * ch + 1.5 * dpr, cw - 3 * dpr, ch - 3 * dpr);
    }
  }

  private refresh(): void {
    this.sheet?.mark(this.look);
    for (const r of this.refreshers) r();
    this.undoButton.disabled = !this.history.canUndo;
    this.redoButton.disabled = !this.history.canRedo;
    this.paint();
  }

  private div(cls: string, parent: HTMLElement): HTMLElement {
    const d = document.createElement('div');
    d.className = cls;
    parent.append(d);
    return d;
  }

  private group(pane: HTMLElement, label: string): HTMLElement {
    const g = this.div('group', pane);
    this.div('label', g).textContent = label;
    return this.div('mooblox-yard-row', g);
  }

  private button(cls: string, html: string, run: () => void, label?: string): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.innerHTML = html;
    if (label) b.setAttribute('aria-label', label);
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      run();
    });
    return b;
  }
}

/** A starter flag as a tiny pixel canvas for its button. */
function thumb(flag: Uint8Array): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = FLAG_W;
  c.height = FLAG_H;
  const ctx = c.getContext('2d')!;
  for (let i = 0; i < FLAG_W * FLAG_H; i++) {
    ctx.fillStyle = hex(FLAG_COLOURS[flag[i]!]!);
    ctx.fillRect(i % FLAG_W, Math.floor(i / FLAG_W), 1, 1);
  }
  return c;
}

/** A stamp's shape in the pen colour, for its button. */
function stampIcon(name: FlagStamp): { canvas: HTMLCanvasElement; paint: (c: number) => void } {
  const art = STAMPS[name];
  const canvas = document.createElement('canvas');
  canvas.width = art[0]!.length + 2;
  canvas.height = art.length + 2;
  canvas.style.width = `${canvas.width * 4}px`;
  canvas.style.height = `${canvas.height * 4}px`;
  const paint = (c: number): void => {
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = c === 0xf8f8f8 ? '#d5dbe3' : hex(c);
    art.forEach((row, y) => [...row].forEach((ch, x) => ch === '#' && ctx.fillRect(x + 1, y + 1, 1, 1)));
  };
  return { canvas, paint };
}

function hex(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}
