/** Seconds of play on foot: to the first moment after a landing, between two; how much rarer for a child who asked for calm. */
export const LAND_PACE = { first: [70, 110], gap: [180, 300], calm: 2.5 } as const;

/**
 * The land's one stage manager: when something may happen round a child on foot. Seconds count only while the child plays (no menu, no
 * activity), and nothing starts by the port. Who wants the stage asks `may`, then calls `begin` and, once over, `end`; what has its
 * own reason (a section just finished) may `begin` without asking and holds back the rest. Pure.
 */
export class LandPacer {
  /** What runs now. */
  running: string | null = null;
  private left = Infinity;
  private ashore = false;
  private held = true;
  private calm = false;

  constructor(private readonly rand: () => number = Math.random) {}

  /** Advances by `dt` s; `busy`: a menu, an activity or a page is open; `port`: the child is by the boat; `calm`: the logbook's calm. */
  step(dt: number, ashore: boolean, busy: boolean, port: boolean, calm: boolean): void {
    if (ashore && !this.ashore) this.left = this.draw(LAND_PACE.first, calm);
    this.ashore = ashore;
    this.held = busy || port || !ashore;
    this.calm = calm;
    if (busy || !ashore || this.running) return;
    this.left -= dt;
  }

  /** Whether the time for the next moment has come. */
  get may(): boolean {
    return !this.held && this.running === null && this.left <= 0;
  }

  begin(name: string): void {
    this.running = name;
  }

  /** The running moment `name` is over: the next one is drawn. */
  end(name: string): void {
    if (this.running !== name) return;
    this.running = null;
    this.left = this.draw(LAND_PACE.gap, this.calm);
  }

  private draw([a, b]: readonly [number, number], calm: boolean): number {
    return (a + this.rand() * (b - a)) * (calm ? LAND_PACE.calm : 1);
  }
}
