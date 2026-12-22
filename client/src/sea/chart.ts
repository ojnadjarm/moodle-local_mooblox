import { TorusGeometry } from 'three';
import { CompletionTracking, isDone, type Section } from '../domain/types';
import { paintPlace, WATER_Y } from '../world/dressing';
import type { Circle } from '../world/layout';
import { seededRandom } from '../world/random';
import { chestGeometry } from './creatures';
import { flowAt, type Current } from './currents';
import { Herd, type SeaContext, type SeaEnv, type SeaSystem } from './sea-life';

/** An island's chart: one piece per tracked activity, revealed when done; `missing` names what is left. */
export interface ChartPieces {
  readonly total: number;
  readonly found: number;
  readonly missing: readonly string[];
}

export function chartPieces(s: Section): ChartPieces {
  const tracked = s.activities.filter((a) => a.completion.tracking !== CompletionTracking.None);
  const missing = tracked.filter((a) => !isDone(a.completion)).map((a) => a.name);
  return { total: tracked.length, found: tracked.length - missing.length, missing };
}

/** Clearance of a treasure spot from every island rim (m). */
export const X_CLEAR = 20;

/** Where an island's treasure lies: seeded per course and section, out on open water, off every current. */
export function treasureSpot(courseId: number, sectionId: number, home: Circle, islands: readonly Circle[], currents: readonly Current[]): { x: number; z: number } {
  const rand = seededRandom(courseId * 977 + sectionId);
  const flow = { x: 0, z: 0 };
  let last = { x: home.x, z: home.z + home.radius + 40 };
  for (let tries = 0; tries < 60; tries++) {
    const a = rand() * Math.PI * 2;
    const r = home.radius + X_CLEAR + 15 + rand() * 35;
    const p = { x: home.x + Math.cos(a) * r, z: home.z + Math.sin(a) * r };
    last = p;
    const clear = islands.every((c) => Math.hypot(p.x - c.x, p.z - c.z) > c.radius + X_CLEAR);
    flowAt(currents, p.x, p.z, flow);
    if (clear && flow.x === 0 && flow.z === 0) return p;
  }
  return last;
}

/** A buried treasure the chart points to. */
export interface Treasure {
  readonly sectionId: number;
  readonly island: number;
  readonly x: number;
  readonly z: number;
}

/** How near and how slow the boat must be over the X to haul (m, m/s). */
const HAUL = { near: 4.5, slow: 3.5 } as const;

/**
 * Treasure chart: a ring of light on the water over each finished island's X; stop on it and haul up the chest (it rises and
 * opens). The scene owns the prompt; `here` says which X the boat is over.
 */
export class TreasureRings implements SeaSystem {
  private readonly rings: Herd;
  private readonly chests: Herd;
  private hauling: { t: Treasure; age: number } | null = null;

  constructor(
    private readonly env: SeaEnv,
    readonly list: readonly Treasure[],
    private readonly claimed: (t: Treasure) => boolean,
  ) {
    this.rings = new Herd(paintPlace(new TorusGeometry(3, 0.16, 4, 24).rotateX(Math.PI / 2), 0xffe07a, 0, 0, 0, 0), env.kit.glowInstanced, list.length * 2);
    this.chests = new Herd(chestGeometry(), env.kit.sceneryInstanced, 1);
    env.add(this.rings.mesh);
    env.add(this.chests.mesh);
  }

  /** The unclaimed treasure the boat is stopped over, if any. */
  here(ctx: SeaContext): Treasure | null {
    if (!ctx.afloat || ctx.boat.speed > HAUL.slow || this.hauling) return null;
    return this.list.find((t) => !this.claimed(t) && Math.hypot(t.x - ctx.boat.x, t.z - ctx.boat.z) < HAUL.near) ?? null;
  }

  haul(t: Treasure): void {
    this.hauling = { t, age: 0 };
    this.env.play('fanfare');
  }

  update(ctx: SeaContext, dt: number): void {
    this.list.forEach((t, i) => {
      if (this.claimed(t) || !ctx.sees(t.x, t.z)) {
        this.rings.hide(i * 2);
        this.rings.hide(i * 2 + 1);
        return;
      }
      for (let k = 0; k < 2; k++) {
        const u = (ctx.time * 0.5 + k * 0.5) % 1;
        this.rings.set(i * 2 + k, t.x, WATER_Y + 0.08, t.z, 0, 0, 0, 0.5 + u * 0.8, 1, 0.5 + u * 0.8);
      }
    });
    this.rings.commit();
    const h = this.hauling;
    if (!h) return;
    h.age += dt;
    const up = Math.min(1, h.age / 1.6);
    this.chests.set(0, h.t.x, WATER_Y - 1.5 + up * 2.6, h.t.z, h.age * 1.5, 0, 0, 1.4);
    this.chests.commit();
    if (h.age > 0.8 && h.age - dt <= 0.8) this.env.sparkle(h.t.x, WATER_Y + 1.5, h.t.z);
    if (h.age > 2.6) {
      this.env.events.emit({ kind: 'pickup', what: 'chest', x: h.t.x, z: h.t.z, payload: { sectionId: h.t.sectionId, key: `chest:${h.t.sectionId}` } });
      this.env.sparkle(h.t.x, WATER_Y + 1.5, h.t.z);
      this.hauling = null;
      this.chests.hide(0);
      this.chests.commit();
    }
  }

  dispose(): void {
    for (const h of [this.rings, this.chests]) {
      h.dispose();
      h.mesh.geometry.dispose();
    }
  }
}
