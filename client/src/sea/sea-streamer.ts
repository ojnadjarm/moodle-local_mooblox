import type { Circle } from '../world/layout';
import { POP_FOG } from '../world/hallway';

/** How far the boat sees and how far ahead islands are built (edge distances, m). */
export interface SeaPolicy {
  /** Clear radius of the haze bubble round the boat. */
  readonly view: number;
  /** Islands whose rim is within this of the focus get built (nearest first, in the background). */
  readonly keep: number;
  /** Built islands whose rim is past this are freed. */
  readonly drop: number;
  /** Margin past the rim that still counts as ashore. */
  readonly shore: number;
}

/** Per tier: low sees less and keeps less; keep - view leaves the build a few seconds of sailing before an island takes over from its shadow, some 95 m past the view. */
export const SEA_POLICY: Readonly<Record<string, SeaPolicy>> = {
  low: { view: 50, keep: 205, drop: 265, shore: 2 },
  medium: { view: 70, keep: 225, drop: 285, shore: 2 },
  high: { view: 90, keep: 245, drop: 305, shore: 2 },
  xhigh: { view: 110, keep: 265, drop: 325, shore: 2 },
};

/** What switched an island's real content on: its index and the fog at its nearest rim then (under POP_FOG = seen popping in). */
export interface Reveal {
  readonly island: number;
  readonly fog: number;
}

/**
 * Open-sea streaming, the bridge hallway (T1394) without bridges: the island the kid stands on is live; at sea every island
 * within `keep` of the boat builds in the background and frees past `drop`; an island draws once built and not fully
 * hazed, so one built ahead of time switches on deep in the haze and sails out of the mist. Pure.
 */
export class SeaStreamer {
  /** Island the kid stands on, or last stood on while afloat. */
  current = 0;
  afloat = false;
  /** A point ahead of the boat that also wants islands built (full sail), or none. */
  private lead: { x: number; z: number } | null = null;
  private shown: Uint8Array;

  constructor(
    readonly islands: readonly Circle[],
    readonly policy: SeaPolicy,
    /** A landmark island never freed or hidden (the hub's), or null. */
    readonly landmark: number | null = null,
  ) {
    this.shown = new Uint8Array(islands.length);
  }

  /** Rim distance from (x, z) to island i (negative inside). */
  edge(i: number, x: number, z: number): number {
    const c = this.islands[i]!;
    return Math.hypot(x - c.x, z - c.z) - c.radius;
  }

  /** Re-reads where the focus is; returns true when the island underfoot changed. */
  update(x: number, z: number, afloat: boolean): boolean {
    this.afloat = afloat;
    if (afloat) return false;
    const before = this.current;
    let best = Infinity;
    for (let i = 0; i < this.islands.length; i++) {
      const e = this.edge(i, x, z);
      if (e <= this.policy.shore && e < best) {
        best = e;
        this.current = i;
      }
    }
    return this.current !== before;
  }

  /** Islands also build round the point `metres` ahead of (x, z) along `yaw` (0: no lead). */
  ahead(x: number, z: number, yaw: number, metres: number): void {
    this.lead = metres > 0 ? { x: x + Math.sin(yaw) * metres, z: z + Math.cos(yaw) * metres } : null;
  }

  /** Stream metric for `DistrictStreamer`: the landmark and the current island 0, others their rim distance from the focus (or the lead, if nearer). */
  readonly metric = (_unit: unknown, i: number, x: number, z: number): number =>
    i === this.landmark || (i === this.current && !this.afloat) ? 0 : Math.max(0, Math.min(this.edge(i, x, z), this.lead ? this.edge(i, this.lead.x, this.lead.z) : Infinity));

  /** The haze bubble: the island underfoot ashore, a circle round the boat afloat. */
  hazeTarget(x: number, z: number): { x: number; z: number; r: number } {
    if (this.afloat) return { x, z, r: this.policy.view };
    const c = this.islands[this.current]!;
    return { x: c.x, z: c.z, r: c.radius };
  }

  /**
   * Whether island i draws now: built and not fully hazed (the landmark and the current island always once built). Returns the switch-on
   * when it just turned on (`snap`: the first frame, nothing seen yet).
   */
  shows(i: number, built: boolean, fog: number, snap = false): { on: boolean; reveal: Reveal | null } {
    const on = built && (fog < 1 || i === this.landmark || (i === this.current && !this.afloat));
    if (i >= this.shown.length) {
      const grown = new Uint8Array(this.islands.length);
      grown.set(this.shown);
      this.shown = grown;
    }
    const was = this.shown[i] === 1;
    this.shown[i] = on ? 1 : 0;
    return { on, reveal: on && !was && !snap ? { island: i, fog } : null };
  }
}

/** A switch-on seen by the kid: the island's rim was clearer than POP_FOG. */
export function isPop(r: Reveal): boolean {
  return r.fog < POP_FOG;
}
