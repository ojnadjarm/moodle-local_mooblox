/** Turn for a sweep across the whole window (px of camera travel, `FollowCamera.turn`): about 65 degrees, less than the view is wide, so what the pointer heads for comes to meet it. */
const SWEEP = 350;
/** Tilt between the pointer at the top and at the bottom, in the same px; it goes with the pointer's height, so it never adds up. */
const NOD = 120;
/** Window widths per second under which the pointer is aiming and turns nothing, and over which it turns in full. */
const AIM = { still: 0.12, full: 0.55 } as const;
/** How fast (1/s) a turn eases out. */
const EASE = 12;
/** The strip at each side where the view keeps turning: its share of the width and its limits (px). */
const SIDE = { share: 0.09, min: 40, max: 150 } as const;
/** Fastest steady turn at the very edge (px/s of camera travel, some 75 degrees a second), and seconds to get up to it. */
const SPIN = 400;
const SPIN_UP = 0.35;
/** A pointer left at the edge stops turning the view after this much (half a turn), until it moves again. */
const SPIN_MOST = 980;

/** What the pointer is over: the open world, something in the world to pick, or a button of the screen. */
export type Over = 'world' | 'target' | 'button';

/** The camera's turn from a pointer that stays on screen: sweeps turn, slow aiming does not, the side edges keep turning, anything to click holds it still. */
export class PointerLook {
  /** Something is open over the world. */
  held = false;
  private x = NaN;
  private y = 0;
  private dx = 0;
  /** The tilt given so far. */
  private tilt = 0;
  /** Sideways travel since the last frame. */
  private travel = 0;
  private w = 1;
  private h = 1;
  private down = false;
  private over: Over = 'world';
  private speed = 0;
  private spin = 0;
  private spun = 0;
  /** A click in the side strip was aimed there: no steady turn until the pointer has left the strip. */
  private spent = false;
  private readonly out = { dx: 0, dy: 0 };

  /** The pointer is at (x, y) in a window `w` by `h`. */
  move(x: number, y: number, w: number, h: number, over: Over): void {
    this.over = over;
    this.w = w;
    this.h = h;
    if (!Number.isNaN(this.x) && !this.down) {
      this.dx += x - this.x;
      this.travel += Math.abs(x - this.x);
      if (Math.abs(x - this.x) + Math.abs(y - this.y) > 1) this.spun = 0;
    }
    this.x = x;
    this.y = y;
    if (this.side() === 0) this.spent = false;
  }

  /** What stands under a pointer that has not moved. */
  set under(over: Over) {
    if (this.over !== 'button') this.over = over;
  }

  /** A mouse button went down or up: a press never turns the view (a drag turns it by itself). */
  press(down: boolean): void {
    this.down = down;
    this.dx = 0;
    if (down) this.spent = true;
  }

  /** The pointer left the window: nothing turns until it is back. */
  leave(): void {
    this.x = NaN;
    this.dx = 0;
    this.down = false;
  }

  /** The turn for a frame of `dt` seconds (px of camera travel); the object is reused. */
  step(dt: number): { readonly dx: number; readonly dy: number } {
    const o = this.out;
    o.dx = o.dy = 0;
    if (dt <= 0) return o;
    const swept = this.travel / this.w / dt;
    this.travel = 0;
    this.speed += (swept - this.speed) * (1 - Math.exp(-20 * dt));
    const fast = Math.min(1, Math.max(0, (this.speed - AIM.still) / (AIM.full - AIM.still)));
    if (this.held || this.down || Number.isNaN(this.x) || this.over === 'button' || (this.over === 'target' && fast < 1)) {
      this.dx = this.spin = 0;
      return o;
    }
    const k = 1 - Math.exp(-EASE * dt);
    o.dx = this.dx * k * fast * (SWEEP / this.w);
    o.dy = ((this.y / this.h - 0.5) * NOD - this.tilt) * k * fast;
    this.tilt += o.dy;
    this.dx -= this.dx * k;
    const side = this.spent || this.spun >= SPIN_MOST ? 0 : this.side();
    const want = side * Math.abs(side) * SPIN;
    this.spin += (want - this.spin) * Math.min(1, dt / SPIN_UP);
    if (side === 0 && Math.abs(this.spin) < 1) this.spin = 0;
    o.dx += this.spin * dt;
    this.spun += Math.abs(this.spin) * dt;
    return o;
  }

  /** How deep the pointer is in a side strip: -1 (left edge) to 1 (right edge), 0 outside. */
  private side(): number {
    const strip = Math.min(SIDE.max, Math.max(SIDE.min, this.w * SIDE.share));
    if (this.x < strip) return Math.max(0, this.x) / strip - 1;
    const right = this.w - 1 - this.x;
    return right < strip ? 1 - Math.max(0, right) / strip : 0;
  }
}
