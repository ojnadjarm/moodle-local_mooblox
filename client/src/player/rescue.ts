/** Seconds a kid may stay inside solid ground, stood off every island and port, or wedged mid-air before being set back. */
export const RESCUE = { buried: 0.5, lost: 2, wedged: 3 } as const;
/** Height change (m) under which an airborne kid counts as wedged, not falling or jumping. */
const STILL = 0.02;

/** Where the kid's feet are and what holds them. */
export interface Footing {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly onGround: boolean;
  /** Inside solid ground (a top seen from below). */
  readonly buried: boolean;
  /** Over an island or its port's walks, above the water. */
  readonly inBounds: boolean;
}

/** Watches the kid on foot and names the last safe spot once it has been trapped long enough; null while all is well. */
export class Rescue {
  private safe: { x: number; z: number } | null = null;
  private buried = 0;
  private lost = 0;
  private wedged = 0;
  private lastY = NaN;

  step(dt: number, f: Footing): { x: number; z: number } | 'lost' | null {
    this.buried = f.buried ? this.buried + dt : 0;
    this.lost = !f.buried && f.onGround && !f.inBounds ? this.lost + dt : 0;
    this.wedged = !f.onGround && Math.abs(f.y - this.lastY) < STILL ? this.wedged + dt : 0;
    this.lastY = f.y;
    if (this.buried >= RESCUE.buried || this.lost >= RESCUE.lost || this.wedged >= RESCUE.wedged) {
      this.clear();
      return this.safe ?? 'lost';
    }
    if (f.onGround && f.inBounds && !f.buried) this.safe = { x: f.x, z: f.z };
    return null;
  }

  /** Starts over after a teleport: the old safe spot may be on another island. */
  reset(): void {
    this.safe = null;
    this.clear();
  }

  private clear(): void {
    this.buried = this.lost = this.wedged = 0;
    this.lastY = NaN;
  }
}
