export type FrameFn = (dt: number) => void;
type Raf = (cb: (t: number) => void) => number;
type Caf = (handle: number) => void;

const MAX_DT = 0.1;

/** Render loop that runs continuously while playing and only on demand while paused (0 GPU behind a panel). */
export class FrameGate {
  private handle: number | null = null;
  private running = false;
  private paused = false;
  private dirty = false;
  private last: number | null = null;
  private count = 0;
  /** The least time (ms) between two frames; 0 draws on every one of the screen's. */
  gap = 0;
  /** Time (ms) between this frame and the last, 0 after a pause. */
  interval = 0;
  private readonly pauseListeners: ((paused: boolean) => void)[] = [];

  constructor(
    private readonly frame: FrameFn,
    private readonly raf: Raf = (cb) => requestAnimationFrame(cb),
    private readonly caf: Caf = (h) => cancelAnimationFrame(h),
  ) {}

  /** Frames drawn so far. */
  get frames(): number {
    return this.count;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  start(): void {
    this.running = true;
    this.schedule();
  }

  stop(): void {
    this.running = false;
    if (this.handle !== null) {
      this.caf(this.handle);
      this.handle = null;
    }
  }

  /** Stops continuous rendering; `invalidate()` still draws single frames. */
  pause(): void {
    if (!this.paused) for (const fn of this.pauseListeners) fn(true);
    this.paused = true;
  }

  resume(): void {
    if (this.paused) for (const fn of this.pauseListeners) fn(false);
    this.paused = false;
    this.last = null;
    this.schedule();
  }

  /** Calls `fn` whenever the loop pauses (a panel opens) or resumes. */
  onPause(fn: (paused: boolean) => void): void {
    this.pauseListeners.push(fn);
  }

  /** Requests one frame, also while paused. */
  invalidate(): void {
    this.dirty = true;
    this.schedule();
  }

  private schedule(): void {
    if (this.handle === null && this.running && (!this.paused || this.dirty)) {
      this.handle = this.raf(this.onFrame);
    }
  }

  private readonly onFrame = (t: number): void => this.tick(t);

  private tick(t: number): void {
    this.handle = null;
    if (!this.paused && this.last !== null && t - this.last < this.gap) return this.schedule();
    this.interval = this.last === null || this.paused ? 0 : t - this.last;
    const dt = this.last === null || this.paused ? 0 : Math.min(MAX_DT, (t - this.last) / 1000);
    this.last = this.paused ? null : t;
    this.dirty = false;
    this.count++;
    this.frame(dt);
    this.schedule();
  }
}
