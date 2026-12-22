/** What the mouse turns. */
export interface Turnable {
  turn(dx: number, dy: number): void;
}

/** A single move beyond this (px) is Chrome on Windows losing count of a held pointer, not a hand. */
const SPIKE = 250;
/** A right press that travels less (px) is a click. */
const TAP = 10;
/** How long (ms) a key or click goes on asking for the pointer: Chrome refuses for a second after Escape. */
const ASK = 2000;

/** Whether the player has taken hold of the view, kept across places. */
let wants = false;

/** The mouse turns the view the moment it moves, as a drag does. A first key or click holds the pointer, so a turn never meets the window's edge; what opens over the world gives it back. */
export class MouseLook {
  /** The pointer is held: it is out of sight and the view's own mark aims. */
  held = false;
  /** A right click with nothing open. */
  onMenu: (() => void) | null = null;
  /** The pointer was held or let go. */
  onHeld: ((held: boolean) => void) | null = null;
  private open = false;
  private asked = false;
  /** When a key or click last asked for the hold. */
  private since = 0;
  private letGo = false;
  /** Where a pointer in sight was last over the world. */
  private x = NaN;
  private y = 0;
  /** Where the right press began, or NaN; a held pointer stays put, so its travel moves this instead. */
  private pressX = NaN;
  private pressY = 0;

  constructor(private readonly canvas: HTMLElement, camera: Turnable, private readonly doc: Document = document, win: Window = window) {
    canvas.tabIndex = -1;
    canvas.style.outline = 'none';
    canvas.focus({ preventScroll: true });
    win.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      let dx = 0;
      let dy = 0;
      if (this.held) {
        this.pressX -= e.movementX;
        this.pressY -= e.movementY;
        for (const m of e.getCoalescedEvents?.() ?? []) if (Math.abs(m.movementX) < SPIKE && Math.abs(m.movementY) < SPIKE) (dx += m.movementX), (dy += m.movementY);
      } else {
        // With a button down the drag turns by itself; over a button of the screen the view holds still.
        const free = e.target === canvas && e.buttons === 0;
        if (free && !Number.isNaN(this.x)) (dx = e.clientX - this.x), (dy = e.clientY - this.y);
        this.x = free ? e.clientX : NaN;
        this.y = e.clientY;
      }
      if (!this.open && (dx || dy)) camera.turn(dx, dy);
    });
    win.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType !== 'mouse') return;
        this.want();
        this.pressX = e.button === 2 && !this.open ? e.clientX : NaN;
        this.pressY = e.clientY;
      },
      true,
    );
    win.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse' && e.button === 2 && Math.hypot(e.clientX - this.pressX, e.clientY - this.pressY) < TAP) this.onMenu?.();
    });
    win.addEventListener('contextmenu', (e) => !this.open && e.preventDefault());
    win.addEventListener('keydown', (e) => {
      if (e.code !== 'Escape' && !e.altKey && !e.ctrlKey && !e.metaKey) this.want();
    });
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
    if (!wants || this.held || this.open || this.asked) return;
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
    if (was && !this.held && !this.letGo) wants = false;
    this.letGo = false;
    this.x = NaN;
    if (this.open) this.release();
    if (was !== this.held) this.onHeld?.(this.held);
  }

  private refused(): void {
    this.asked = false;
    if (performance.now() - this.since > ASK) wants = false;
  }
}
