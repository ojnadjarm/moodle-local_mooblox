/** How many places of a way are kept, and metres between two. */
export const TRAIL = { slots: 64, gap: 0.7, fade: 6 } as const;

/** The way a child has walked, newest last, in a ring of (x, y, z, weight): a place weighs nothing before it is walked and less again when it is the next to go. Pure. */
export class Trail {
  readonly at = new Float32Array(TRAIL.slots * 4);
  /** The slot that goes with the child. */
  head = 0;
  private many = 1;

  start(x: number, y: number, z: number): void {
    this.at.fill(0);
    this.head = 0;
    this.many = 1;
    this.at.set([x, y, z, 1]);
  }

  walk(x: number, y: number, z: number): void {
    const { at } = this;
    const last = ((this.head + TRAIL.slots - 1) % TRAIL.slots) * 4;
    at.set([x, y, z, 1], this.head * 4);
    if (this.many > 1 && Math.hypot(x - at[last]!, z - at[last + 2]!) < TRAIL.gap) return;
    this.head = (this.head + 1) % TRAIL.slots;
    this.many = Math.min(TRAIL.slots, this.many + 1);
    at.set([x, y, z, 1], this.head * 4);
    for (let i = 1; this.many === TRAIL.slots && i <= TRAIL.fade; i++) at[((this.head + i) % TRAIL.slots) * 4 + 3] = (i - 1) / TRAIL.fade;
  }
}
