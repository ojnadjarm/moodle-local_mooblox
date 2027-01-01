/** What the mouse turns. */
export interface Turnable {
  turn(dx: number, dy: number): void;
}

/** A single move beyond this (px) is Chrome on Windows losing count of a held pointer, not a hand. */
const SPIKE = 250;
/** How long (ms) a key or click goes on asking for the pointer: Chrome refuses for a second after Escape. */
const ASK = 2000;
/** How long (ms) after the pointer got away to look why: another window takes the focus a little later. */
const SETTLE = 80;

/** Whether the player has taken hold of the view, kept across places. */
let wants = false;

/** The mouse turns the view the moment it moves, as a drag does. A first key or click holds the pointer, so a turn never meets the window's edge; what opens over the world gives it back. */
export class MouseLook {
  /** The pointer is held: it is out of sight and the view's own mark aims. */
  held = false;
  /** The pointer was held or let go. */
  onHeld: ((held: boolean) => void) | null = null;
  /** The view turns by itself for a while: the mouse turns nothing, and a held pointer stays held. */
  still = false;
  private open = false;
  private asked = false;
  /** A mouse button is down: a pointer taken now would take the click with it. */
  private pressed = false;
  /** When a key or click last asked for the hold. */
  private since = 0;
  private letGo = false;
  /** When the page last heard Escape. */
  private escape = -Infinity;
  /** Where a pointer in sight was last over the world. */
  private x = NaN;
  private y = 0;

  constructor(private readonly canvas: HTMLElement, camera: Turnable, private readonly doc: Document = document, win: Window = window) {
    canvas.tabIndex = -1;
    canvas.style.outline = 'none';
    canvas.focus({ preventScroll: true });
    win.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      let dx = 0;
      let dy = 0;
      if (this.held) {
        for (const m of e.getCoalescedEvents?.() ?? []) if (Math.abs(m.movementX) < SPIKE && Math.abs(m.movementY) < SPIKE) (dx += m.movementX), (dy += m.movementY);
      } else {
        // With a button down the drag turns by itself; over a button of the screen the view holds still.
        const free = e.target === canvas && e.buttons === 0;
        if (free && !Number.isNaN(this.x)) (dx = e.clientX - this.x), (dy = e.clientY - this.y);
        this.x = free ? e.clientX : NaN;
        this.y = e.clientY;
      }
      if (!this.open && !this.still && (dx || dy)) camera.turn(dx, dy);
    });
    const press = (e: PointerEvent): void => {
      if (e.pointerType !== 'mouse') return;
      this.pressed = e.type === 'pointerdown';
      this.want();
    };
    for (const type of ['pointerdown', 'pointerup', 'pointercancel'] as const) win.addEventListener(type, press, true);
    win.addEventListener('contextmenu', (e) => !this.open && e.preventDefault());
    win.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape' && !e.altKey && !e.ctrlKey && !e.metaKey) this.want();
    });
    win.addEventListener('keydown', (e) => e.code === 'Escape' && (this.escape = performance.now()), true);
    const lost = (): void => void (this.x = NaN);
    doc.documentElement.addEventListener('pointerleave', lost);
    win.addEventListener('blur', lost);
    doc.addEventListener('pointerlockchange', () => this.changed());
    doc.addEventListener('pointerlockerror', () => this.refused());
  }

  /** Something opened or closed over the world: the view holds still and the pointer is back while it is open. */
  panel(open: boolean): void {
    this.open = open;
    this.x = NaN;
    if (open) this.release();
  }

  /** One frame. */
  step(): void {
    if (!wants || this.held || this.open || this.asked || this.pressed) return;
    this.asked = true;
    // Older browsers answer with an event only.
    (this.canvas.requestPointerLock() as Promise<void> | undefined)?.catch(() => this.refused());
  }

  private want(): void {
    wants = true;
    this.since = performance.now();
  }

  private release(): void {
    if (!this.held) return;
    this.letGo = true;
    this.doc.exitPointerLock();
  }

  private changed(): void {
    const was = this.held;
    this.held = this.doc.pointerLockElement === this.canvas;
    this.asked = false;
    // Escape, or another window: the pointer stays free until the next key or click.
    if (was && !this.held && !this.letGo) {
      wants = false;
      setTimeout(() => this.escaped(), SETTLE);
    }
    this.letGo = false;
    this.x = NaN;
    if (this.open) this.release();
    if (was !== this.held) this.onHeld?.(this.held);
  }

  /** The browser keeps the Escape that frees the pointer to itself: the page hears it from here, unless it was another window or the page did hear it. */
  private escaped(): void {
    if (!this.doc.hasFocus() || performance.now() - this.escape < 2 * SETTLE) return;
    this.canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
  }

  private refused(): void {
    this.asked = false;
    if (performance.now() - this.since > ASK) wants = false;
  }
}
