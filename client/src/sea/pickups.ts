import { WATER_Y } from '../world/dressing';
import type { WorldLayout } from '../world/layout';
import { collectibleGeometry } from '../world/collectible-models';
import { seededRandom } from '../world/random';
import { Sail } from './boat-motion';
import { bottleGeometry, chestGeometry } from './creatures';
import { Herd, type SeaContext, type SeaEnv, type SeaPayload, type SeaSystem } from './sea-life';

/** A sailing route between two port mouths (bent round the islands in the way) and the section waiting at its far end. */
export interface Lane {
  readonly points: readonly { readonly x: number; readonly z: number }[];
  readonly sectionId: number;
  /** The first open, unfinished activity of that section, if any (a chest's gem points at it). */
  readonly cmid: number | null;
}

/** One floating find. */
export interface Find {
  /** Lane index x FINDS_PER_LANE + place on the lane (what the sea memory keeps once taken). */
  readonly id: number;
  readonly what: 'star' | 'chest' | 'bottle';
  readonly x: number;
  readonly z: number;
  /** Height over the water: a raised star needs a hop. */
  readonly y: number;
  readonly payload: SeaPayload;
  taken: boolean;
}

const REACH = 2.6;
/** A raised star counts from half the hop's peak (v²/2g): the boat's hop never reached the old fixed 1.2 m. */
const HOP_REACH = (Sail.hop * Sail.hop) / (2 * Sail.gravity) / 2;

/** Whether a boat at (x, z), `hop` m up, takes find `f`: near enough, and hopping for a raised star. */
export function reaches(f: Pick<Find, 'x' | 'z' | 'y'>, b: { readonly x: number; readonly z: number; readonly hop: number }): boolean {
  return Math.hypot(f.x - b.x, f.z - b.z) < REACH && (f.y < 2 || b.hop > HOP_REACH);
}

/** The island pairs the sea lanes join: each section island from its plaza's port, then plaza to plaza. */
export function laneEnds(layout: Pick<WorldLayout, 'hubs' | 'zones' | 'links'>): [number, number][] {
  return [...layout.zones.map((z, k): [number, number] => [Math.max(0, layout.hubs.indexOf(z.anchor)), layout.hubs.length + k]), ...layout.links.map((l): [number, number] => [l.from, l.to])];
}

/** Length of a lane's route (m). */
export function laneLength(l: Lane): number {
  let len = 0;
  for (let i = 1; i < l.points.length; i++) len += Math.hypot(l.points[i]!.x - l.points[i - 1]!.x, l.points[i]!.z - l.points[i - 1]!.z);
  return len;
}

/** The point a fraction `u` along a lane's route, `side` m to the right of it, and the route's heading there. */
export function alongLane(l: Lane, u: number, side = 0): { x: number; z: number; yaw: number } {
  let want = laneLength(l) * Math.max(0, Math.min(1, u));
  for (let i = 1; i < l.points.length; i++) {
    const a = l.points[i - 1]!;
    const b = l.points[i]!;
    const seg = Math.hypot(b.x - a.x, b.z - a.z);
    if (want > seg && i < l.points.length - 1) {
      want -= seg;
      continue;
    }
    const fx = (b.x - a.x) / (seg || 1);
    const fz = (b.z - a.z) / (seg || 1);
    const t = Math.min(want, seg);
    return { x: a.x + fx * t + fz * side, z: a.z + fz * t - fx * side, yaw: Math.atan2(fx, fz) };
  }
  const p = l.points[0]!;
  return { x: p.x, z: p.z, yaw: 0 };
}

/** Most finds a lane carries: one star arc and one bottle or chest (FLAWS4 #4: sparse, each one a moment). */
export const FINDS_PER_LANE = 6;

/**
 * Seeded finds along each lane, few and spaced: one arc of five stars (four on a short lane) past the middle (raised
 * for a hop on every other lane), and one find further on: a gem chest off the route when the far section has an open step, else a bottle.
 * `first` is the first lane's number, for lanes that join a running sea.
 */
export function layFinds(lanes: readonly Lane[], seed: number, first = 0): Find[] {
  const rand = seededRandom(seed + first);
  const out: Find[] = [];
  lanes.forEach((l, i) => {
    const k = first + i;
    const id = (j: number): number => k * FINDS_PER_LANE + j;
    const len = laneLength(l);
    const u = 0.42 + rand() * 0.12;
    const side = (rand() - 0.5) * 16;
    const raised = k % 2 === 1;
    const stars = len < 200 ? 4 : 5;
    for (let i = 0; i < stars; i++) {
      const p = alongLane(l, u + (i - 2) * (3.2 / len), side + Math.sin((i / 4) * Math.PI) * 3);
      out.push({ id: id(i), what: 'star', x: p.x, z: p.z, y: raised ? 2.2 + Math.sin((i / 4) * Math.PI) * 0.8 : 0.9, payload: { sectionId: l.sectionId }, taken: false });
    }
    if (l.cmid) {
      const p = alongLane(l, 0.72, (rand() < 0.5 ? -1 : 1) * (22 + rand() * 8));
      out.push({ id: id(5), what: 'chest', x: p.x, z: p.z, y: 0, payload: { sectionId: l.sectionId, key: `gem:${l.sectionId}`, cmid: l.cmid }, taken: false });
    } else {
      const p = alongLane(l, 0.72, (rand() - 0.5) * 10);
      out.push({ id: id(5), what: 'bottle', x: p.x, z: p.z, y: 0, payload: { sectionId: l.sectionId }, taken: false });
    }
  });
  return out;
}

/** Floating finds: sail through to take them (a hop for the raised stars); stars spin, bottles glint, chests bob. */
export class Pickups implements SeaSystem {
  readonly finds: Find[];
  private readonly herds: Record<Find['what'], Herd>;
  private glint = 0;

  constructor(
    private readonly env: SeaEnv,
    lanes: readonly Lane[],
    seed: number,
    taken: (id: number) => boolean = () => false,
    first = 0,
  ) {
    this.finds = layFinds(lanes, seed, first);
    for (const f of this.finds) f.taken = taken(f.id);
    const count = (w: Find['what']) => this.finds.filter((f) => f.what === w).length;
    this.herds = {
      star: new Herd(collectibleGeometry('star'), env.kit.glowInstanced, count('star')),
      chest: new Herd(chestGeometry(), env.kit.sceneryInstanced, count('chest')),
      bottle: new Herd(bottleGeometry(), env.kit.sceneryInstanced, count('bottle')),
    };
    for (const h of Object.values(this.herds)) env.add(h.mesh);
  }

  /** The nearest find still floating within `r` m (the scout gull flies to it). */
  nearest(x: number, z: number, r = 80): Find | null {
    let best: Find | null = null;
    let d = r;
    for (const f of this.finds) {
      if (f.taken || f.what === 'star') continue;
      const e = Math.hypot(f.x - x, f.z - z);
      if (e < d) {
        d = e;
        best = f;
      }
    }
    return best;
  }

  update(ctx: SeaContext, dt: number): void {
    const b = ctx.boat;
    const t = ctx.time;
    const used = { star: 0, chest: 0, bottle: 0 };
    this.glint -= dt;
    for (const f of this.finds) {
      const h = this.herds[f.what];
      const slot = used[f.what]++;
      if (f.taken || !ctx.sees(f.x, f.z)) {
        h.hide(slot);
        continue;
      }
      const d = Math.hypot(f.x - b.x, f.z - b.z);
      if (ctx.afloat && reaches(f, b)) {
        f.taken = true;
        h.hide(slot);
        this.env.sparkle(f.x, WATER_Y + f.y + 0.6, f.z);
        this.env.play(f.what === 'star' ? 'star' : f.what === 'chest' ? 'gem' : 'prompt');
        this.env.events.emit({ kind: 'pickup', what: f.what, x: f.x, z: f.z, payload: f.payload, find: f.id });
        continue;
      }
      const bob = Math.sin(t * 1.8 + f.x) * 0.12;
      if (f.what === 'star') h.set(slot, f.x, WATER_Y + f.y + bob, f.z, t * 2 + f.z, 0, 0, 1.6);
      else if (f.what === 'chest') h.set(slot, f.x, WATER_Y - 0.25 + bob, f.z, f.x, Math.sin(t + f.z) * 0.08, Math.sin(t * 1.3) * 0.06, 1.3);
      else {
        h.set(slot, f.x, WATER_Y - 0.06 + bob, f.z, t * 0.2 + f.x, 0, Math.sin(t * 2) * 0.2, 1.8);
        if (this.glint <= 0 && d < 50) {
          this.glint = 1.6;
          this.env.sparkle(f.x, WATER_Y + 0.5, f.z);
        }
      }
    }
    for (const h of Object.values(this.herds)) h.commit();
  }

  dispose(): void {
    for (const h of Object.values(this.herds)) {
      h.dispose();
      h.mesh.geometry.dispose();
    }
  }
}
