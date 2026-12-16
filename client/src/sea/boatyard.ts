import { injectStyle, UI_FONT } from '../ui/style';
import { FLAG_COLOURS, FLAG_H, FLAG_W, floodFill, HULLS, presetFlag, SAILS, TRIMS, type BoatLook } from './boat-look';

const CSS = `
.mooblox-yard { position: absolute; z-index: 20; right: max(10px, env(safe-area-inset-right)); top: 64px; width: min(360px, calc(100% - 20px));
  max-height: calc(100% - 140px); overflow: auto; box-sizing: border-box; padding: 12px 14px 14px; border-radius: 22px; border: 4px solid #fff;
  background: rgba(255, 252, 244, .97); color: #2b2f3a; font: 700 14px ${UI_FONT}; box-shadow: 0 6px 22px rgba(0, 40, 80, .3); }
.mooblox-yard[hidden] { display: none; }
.mooblox-yard h2 { margin: 0 0 6px; font-size: 20px; font-weight: 900; display: flex; justify-content: space-between; align-items: center; }
.mooblox-yard h3 { margin: 10px 0 4px; font-size: 13px; text-transform: uppercase; letter-spacing: .06em; color: #6b7280; }
.mooblox-yard .row { display: flex; flex-wrap: wrap; gap: 6px; }
.mooblox-yard button { font: inherit; cursor: pointer; border: 3px solid #fff; border-radius: 12px; box-shadow: 0 2px 0 rgba(0,0,0,.18); }
.mooblox-yard .sw { width: 30px; height: 30px; padding: 0; }
.mooblox-yard .sw.on { outline: 3px solid #2b2f3a; outline-offset: 1px; }
.mooblox-yard .tx { padding: 5px 10px; background: #e9f4ff; color: #1e3a5f; }
.mooblox-yard .tx.on { background: #1e88e5; color: #fff; }
.mooblox-yard .x { width: 34px; height: 34px; background: #ffe1dc; color: #b3261e; font-weight: 900; }
.mooblox-yard canvas { width: 100%; aspect-ratio: ${FLAG_W} / ${FLAG_H}; image-rendering: pixelated; border-radius: 10px; border: 3px solid #2b2f3a; touch-action: none; cursor: crosshair; display: block; }
`;

type Tool = 'pen' | 'fill';

/** The boatyard: hull, sail and trim colours, a sail pattern and a 16 x 12 pixel flag to draw; every change applies live. */
export class Boatyard {
  readonly element: HTMLElement;
  private look: BoatLook;
  private readonly flag: Uint8Array;
  private pen = 2;
  private tool: Tool = 'pen';
  private readonly canvas: HTMLCanvasElement;
  private readonly refreshers: (() => void)[] = [];

  constructor(host: HTMLElement, look: BoatLook, private readonly onChange: (look: BoatLook) => void) {
    injectStyle('mooblox-yard-style', CSS);
    this.look = look;
    this.flag = look.flag.slice();
    const el = document.createElement('div');
    el.className = 'mooblox-yard';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Boatyard');
    this.element = el;
    const title = document.createElement('h2');
    title.textContent = 'Boatyard';
    const close = this.button('x', '✕', () => this.toggle(false));
    close.setAttribute('aria-label', 'Close');
    title.append(close);
    el.append(title);
    this.swatches('Hull', HULLS, () => this.look.hull, (c) => this.set({ hull: c }));
    this.swatches('Sail', SAILS, () => this.look.sail, (c) => this.set({ sail: c }));
    this.swatches('Trim', TRIMS, () => this.look.trim, (c) => this.set({ trim: c }));
    this.choices('Sail pattern', ['plain', 'stripes', 'half'] as const, () => this.look.pattern, (p) => this.set({ pattern: p }));
    this.heading('Flag: draw it!');
    this.canvas = document.createElement('canvas');
    this.canvas.width = FLAG_W;
    this.canvas.height = FLAG_H;
    el.append(this.canvas);
    this.drawing();
    const ink = this.row();
    FLAG_COLOURS.forEach((c, i) => {
      const b = this.button('sw', '', () => {
        this.pen = i;
        this.refresh();
      });
      b.style.background = hex(c);
      b.setAttribute('aria-label', `Colour ${i + 1}`);
      ink.append(b);
      this.refreshers.push(() => b.classList.toggle('on', this.pen === i));
    });
    this.choices('Tool', ['pen', 'fill'] as const, () => this.tool, (t) => (this.tool = t));
    const presets = this.row();
    for (const p of ['star', 'heart', 'wave', 'smile', 'stripes', 'blank'] as const) {
      presets.append(this.button('tx', p === 'blank' ? 'clear' : p, () => {
        this.flag.set(presetFlag(p));
        this.set({});
      }));
    }
    host.append(el);
    this.paint();
    this.refresh();
  }

  get open(): boolean {
    return !this.element.hidden;
  }

  toggle(open = this.element.hidden): void {
    this.element.hidden = !open;
  }

  private set(change: Partial<BoatLook>): void {
    this.look = { ...this.look, ...change, flag: this.flag.slice() };
    this.paint();
    this.refresh();
    this.onChange(this.look);
  }

  private drawing(): void {
    let down = false;
    const at = (e: PointerEvent): [number, number] => {
      const r = this.canvas.getBoundingClientRect();
      return [Math.min(FLAG_W - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * FLAG_W))), Math.min(FLAG_H - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * FLAG_H)))];
    };
    const draw = (e: PointerEvent): void => {
      const [x, y] = at(e);
      if (this.tool === 'fill') floodFill(this.flag, x, y, this.pen);
      else if (this.flag[y * FLAG_W + x] === this.pen) return;
      else this.flag[y * FLAG_W + x] = this.pen;
      this.set({});
    };
    this.canvas.addEventListener('pointerdown', (e) => {
      down = true;
      this.canvas.setPointerCapture(e.pointerId);
      draw(e);
      e.stopPropagation();
    });
    this.canvas.addEventListener('pointermove', (e) => down && this.tool === 'pen' && draw(e));
    for (const type of ['pointerup', 'pointercancel'] as const) this.canvas.addEventListener(type, () => (down = false));
  }

  private paint(): void {
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    for (let i = 0; i < FLAG_W * FLAG_H; i++) {
      ctx.fillStyle = hex(FLAG_COLOURS[this.flag[i]!]!);
      ctx.fillRect(i % FLAG_W, Math.floor(i / FLAG_W), 1, 1);
    }
  }

  private refresh(): void {
    for (const r of this.refreshers) r();
  }

  private heading(text: string): void {
    const h = document.createElement('h3');
    h.textContent = text;
    this.element.append(h);
  }

  private row(): HTMLElement {
    const r = document.createElement('div');
    r.className = 'row';
    this.element.append(r);
    return r;
  }

  private button(cls: string, text: string, run: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = text;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      run();
    });
    return b;
  }

  private swatches(label: string, colours: readonly number[], current: () => number, pick: (c: number) => void): void {
    this.heading(label);
    const row = this.row();
    for (const c of colours) {
      const b = this.button('sw', '', () => pick(c));
      b.style.background = hex(c);
      b.setAttribute('aria-label', `${label} ${hex(c)}`);
      row.append(b);
      this.refreshers.push(() => b.classList.toggle('on', current() === c));
    }
  }

  private choices<T extends string>(label: string, list: readonly T[], current: () => T, pick: (v: T) => void): void {
    this.heading(label);
    const row = this.row();
    for (const v of list) {
      const b = this.button('tx', v, () => {
        pick(v);
        this.refresh();
      });
      row.append(b);
      this.refreshers.push(() => b.classList.toggle('on', current() === v));
    }
  }
}

function hex(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`;
}
