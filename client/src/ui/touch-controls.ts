import { Controls } from '../player/controls';
import type { InputSource, InputState, MutableInput } from '../player/input';
import { injectStyle } from './style';

const RUN_AT = 0.95;
/** The corner (share of the view) a thumb raises the stick in, how far (px) it slides first, and the stick's reach (px). */
const ZONE = 0.45;
const SLIDE = 10;
const REACH = 58;
const CSS = `
.mooblox-touch { position: absolute; inset: 0; z-index: 5; pointer-events: none; user-select: none; -webkit-user-select: none; }
.mooblox-touch[hidden] { display: none; }
.mooblox-stick, .mooblox-jump { position: absolute; box-sizing: border-box; border-radius: 50%; opacity: 0; transition: opacity .2s; }
.mooblox-stick { left: 0; top: 0; width: ${REACH * 2}px; height: ${REACH * 2}px; margin: -${REACH}px 0 0 -${REACH}px; background: rgba(255,255,255,.28); border: 4px solid rgba(255,255,255,.75); box-shadow: 0 4px 14px rgba(28,43,69,.25); }
.mooblox-knob { position: absolute; left: 50%; top: 50%; width: 44%; height: 44%; margin: -22% 0 0 -22%; border-radius: 50%; background: #fff; box-shadow: 0 3px 8px rgba(28,43,69,.35); }
.mooblox-jump { right: max(20px, env(safe-area-inset-right)); bottom: calc(max(24px, env(safe-area-inset-bottom)) + 84px); width: 68px; height: 68px; padding: 0; border: 0; background: #fff; color: #1c2b45; display: grid; place-items: center;
  box-shadow: 0 3px 0 rgba(28,43,69,.18), 0 6px 16px rgba(28,43,69,.22); touch-action: none; }
.mooblox-jump.active { transform: translateY(2px); background: #eef3f9; }
.mooblox-jump svg { width: 46%; height: 46%; }
.mooblox-touch.rest .mooblox-stick { opacity: .55; }
.mooblox-touch.rest .mooblox-jump { opacity: .8; }
.mooblox-touch.on .mooblox-stick, .mooblox-touch.on .mooblox-jump { opacity: 1; }
.mooblox-touch.rest .mooblox-jump, .mooblox-touch.on .mooblox-jump { pointer-events: auto; }
`;

/** The thumb stick, which comes up under a thumb sliding in the lower left corner, and jump beside it; a still tap there stays a tap on the world. */
export class TouchControls implements InputSource {
  readonly element: HTMLElement;
  /** The player just walked with the stick. */
  onUsed: (() => void) | null = null;
  private readonly stick: HTMLElement;
  private readonly knob: HTMLElement;
  /** The finger in the corner: where it came down, and whether it has raised the stick. */
  private thumb: { readonly id: number; readonly x: number; readonly y: number; up: boolean } | null = null;
  private x = 0;
  private z = 0;
  private jump = false;
  private readonly state: MutableInput = { x: 0, z: 0, run: false, jump: false };

  constructor(private readonly host: HTMLElement, private readonly shown: boolean, private readonly controls = new Controls()) {
    injectStyle('mooblox-touch-style', CSS);
    this.element = document.createElement('div');
    this.element.className = 'mooblox-touch';
    this.element.innerHTML = `
      <div class="mooblox-stick"><div class="mooblox-knob"></div></div>
      <button type="button" class="mooblox-jump" aria-label="Jump" tabindex="-1">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.500" stroke-linecap="round" stroke-linejoin="round">
          <path d="M5 15l7-7 7 7"/></svg></button>`;
    host.appendChild(this.element);
    this.stick = this.element.querySelector('.mooblox-stick')!;
    this.knob = this.element.querySelector('.mooblox-knob')!;
    host.addEventListener('pointerdown', (e) => this.down(e), true);
    host.addEventListener('pointermove', (e) => this.move(e), true);
    for (const type of ['pointerup', 'pointercancel'] as const) host.addEventListener(type, (e) => this.end(e), true);
    this.bindJump(this.element.querySelector('.mooblox-jump')!);
    window.addEventListener('resize', () => this.refresh());
    this.refresh();
  }

  /** The choice of controls changed: the stick alone is always in sight, since nothing else walks. */
  refresh(): void {
    this.element.classList.toggle('rest', this.shown && this.controls.touch === 'stick');
    if (!this.thumb?.up) this.place(REACH + 24, this.host.clientHeight - REACH - 24);
  }

  read(): InputState {
    const s = this.state;
    s.x = this.x;
    s.z = this.z;
    s.run = Math.sqrt(this.x * this.x + this.z * this.z) >= RUN_AT;
    s.jump = this.jump;
    return s;
  }

  private place(x: number, y: number): void {
    this.stick.style.transform = `translate(${x}px, ${y}px)`;
  }

  private down(e: PointerEvent): void {
    if (e.pointerType === 'mouse' || this.thumb || this.controls.touch === 'tap' || !(e.target instanceof HTMLCanvasElement)) return;
    const box = this.host.getBoundingClientRect();
    const [x, y] = [e.clientX - box.left, e.clientY - box.top];
    if (x < box.width * ZONE && y > box.height * (1 - ZONE)) this.thumb = { id: e.pointerId, x, y, up: false };
  }

  private move(e: PointerEvent): void {
    const t = this.thumb;
    if (e.pointerId !== t?.id) return;
    // The finger is the stick's: the view must not turn with it.
    e.stopPropagation();
    const box = this.host.getBoundingClientRect();
    let dx = (e.clientX - box.left - t.x) / REACH;
    let dy = (e.clientY - box.top - t.y) / REACH;
    const len = Math.hypot(dx, dy);
    if (!t.up) {
      if (len * REACH < SLIDE) return;
      t.up = true;
      this.place(t.x, t.y);
      this.element.classList.add('on');
      // What the world made of the press so far (a tap, a drag) is off.
      e.target?.dispatchEvent(new PointerEvent('pointercancel', { pointerId: t.id }));
      this.onUsed?.();
    }
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    this.x = dx;
    this.z = -dy;
    this.knob.style.transform = `translate(${dx * REACH * 0.6}px, ${dy * REACH * 0.6}px)`;
  }

  private end(e: PointerEvent): void {
    const t = this.thumb;
    if (e.pointerId !== t?.id || !e.isTrusted) return;
    this.thumb = null;
    if (!t.up) return;
    e.stopPropagation();
    this.x = this.z = 0;
    this.knob.style.transform = '';
    this.element.classList.remove('on');
    this.refresh();
  }

  private bindJump(button: HTMLElement): void {
    const set = (on: boolean) => (e: PointerEvent): void => {
      this.jump = on;
      button.classList.toggle('active', on);
      if (on) {
        button.setPointerCapture(e.pointerId);
        e.preventDefault();
      }
    };
    button.addEventListener('pointerdown', set(true));
    button.addEventListener('pointerup', set(false));
    button.addEventListener('pointercancel', set(false));
  }
}
