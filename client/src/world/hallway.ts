/** Fog factor (0 clear, 1 fully hazed) from which an island's real content may switch on unseen. */
export const POP_FOG = 0.8;

/** One island-change event: a build that finished, a safety-net build inline, or real content switching on. */
export interface HallwayEvent {
  readonly kind: 'ready' | 'inline' | 'show';
  readonly island: number;
  /** Page time (ms). */
  readonly t: number;
  /** Build time (ms): first slice to done for `ready`, the inline frame's build for `inline`. */
  readonly ms?: number;
  /** Fog factor at the island's nearest rim when its content switched on (`show`). */
  readonly fog?: number;
}

/**
 * The island changes of one session: how long each neighbour island took to build in the background, which ones the safety
 * net had to finish inline (a long frame), and how deep in the haze each island's real content switched on (under POP_FOG it
 * is a visible pop). Read by the browser tools.
 */
export class HallwayLog {
  readonly events: HallwayEvent[] = [];
  private readonly started = new Map<number, number>();

  /** A background build slice ran for island i (the first one starts its build clock). */
  step(i: number, t: number): void {
    if (!this.started.has(i)) this.started.set(i, t);
  }

  /** Island i finished building in the background. */
  ready(i: number, t: number): void {
    const t0 = this.started.get(i) ?? t;
    this.started.delete(i);
    this.events.push({ kind: 'ready', island: i, t, ms: t - t0 });
  }

  /** The safety net built island i inline because the kid reached it first. */
  inline(i: number, t: number, ms: number): void {
    this.started.delete(i);
    this.events.push({ kind: 'inline', island: i, t, ms });
  }

  /** Island i's real content switched on at fog factor `fog` on its nearest rim. */
  show(i: number, t: number, fog: number): void {
    this.events.push({ kind: 'show', island: i, t, fog });
  }

  /** Worst background build (ms), safety-net builds and visible pops (inline builds plus switch-ons under POP_FOG). */
  summary(): { builds: number; worstBuildMs: number; inline: number; pops: number } {
    let worst = 0;
    let builds = 0;
    let inline = 0;
    let pops = 0;
    for (const e of this.events) {
      if (e.kind === 'ready') {
        builds++;
        worst = Math.max(worst, e.ms!);
      } else if (e.kind === 'inline') {
        inline++;
        pops++;
      } else if (e.fog! < POP_FOG) {
        pops++;
      }
    }
    return { builds, worstBuildMs: Math.round(worst), inline, pops };
  }
}

/** Haze band (m past the bubble edge): clear up to `near`, hazed at `far`. */
export const HAZE_BAND = { near: 10, far: 48 } as const;
