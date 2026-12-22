import { PointerLook } from './pointer-look';

/** What the pointer turns. */
export interface Turnable {
  turn(dx: number, dy: number): void;
}

/** The mouse turns the view just by moving, the pointer in sight; the world has keyboard focus at load. */
export class MouseLook {
  private readonly look = new PointerLook();
  /** Whether something to click in the world is under the pointer; set by what knows. */
  aims: (() => boolean) | null = null;
  private onWorld = false;

  constructor(canvas: HTMLElement, private readonly camera: Turnable, doc: Document = document, win: Window = window) {
    canvas.tabIndex = -1;
    canvas.style.outline = 'none';
    canvas.focus({ preventScroll: true });
    const mouse = (e: PointerEvent): boolean => e.pointerType === 'mouse';
    win.addEventListener('pointermove', (e) => {
      if (!mouse(e)) return;
      this.onWorld = e.target === canvas;
      this.look.move(e.clientX, e.clientY, win.innerWidth, win.innerHeight, this.onWorld ? 'world' : 'button');
    });
    win.addEventListener('pointerdown', (e) => mouse(e) && this.look.press(true), true);
    win.addEventListener('pointerup', (e) => mouse(e) && this.look.press(false), true);
    win.addEventListener('pointercancel', (e) => mouse(e) && this.look.press(false), true);
    doc.documentElement.addEventListener('pointerleave', () => this.look.leave());
    win.addEventListener('blur', () => this.look.leave());
  }

  /** Something opened or closed over the world: the view holds still while it is open. */
  panel(open: boolean): void {
    this.look.held = open;
  }

  /** One frame. */
  step(dt: number): void {
    if (this.onWorld && this.aims) this.look.under = this.aims() ? 'target' : 'world';
    const t = this.look.step(dt);
    if (t.dx || t.dy) this.camera.turn(t.dx, t.dy);
  }
}
