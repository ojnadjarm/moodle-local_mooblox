import { WATER_Y } from '../world/dressing';
import type { Boat } from './boat';
import type { Masthead } from './boat-types';
import { gullBody, gullWing } from './creatures';
import { besideBoat, Herd, tierCount, type SeaContext, type SeaEnv, type SeaSystem, type TierCount } from './sea-life';

const FLOCK: TierCount = [3, 4, 5, 6];
/** One scout sortie: out to a find and back over this many seconds, once per find. */
const SORTIE = 9;
/** How far ahead of the boat the flock wheels on its way to the next step (m), and its height over the water. */
const AHEAD = 45;
const HEIGHT = 13;
/** Where the scout turns back, metres ahead of the bow. */
const SCOUT_AHEAD = 14;

/** Where the flock goes: over the next step's island, or towards it from the boat when it is far; null = perch on the mast. */
export function flockTarget(ctx: Pick<SeaContext, 'boat' | 'islands' | 'next'>): { x: number; z: number } | null {
  if (ctx.next === null) return null;
  const i = ctx.islands[ctx.next]!;
  const dx = i.x - ctx.boat.x;
  const dz = i.z - ctx.boat.z;
  const d = Math.hypot(dx, dz);
  if (d < AHEAD + i.radius) return { x: i.x, z: i.z };
  return { x: ctx.boat.x + (dx / d) * AHEAD, z: ctx.boat.z + (dz / d) * AHEAD };
}

/**
 * Gulls know the way: the flock wheels over the island that holds the next step (or ahead of the boat towards it); one gull
 * peels off and crosses the bow towards the nearest find; with nothing left to do, two of them sit on the mast.
 */
export class Gulls implements SeaSystem {
  private readonly body: Herd;
  private readonly left: Herd;
  private readonly right: Herd;
  private readonly n: number;
  private readonly centre = { x: 0, z: 0, ready: false };
  private readonly scout = { x: 0, z: 0 };
  private sortie: { find: { x: number; z: number }; t: number } | null = null;
  private readonly scouted = new Set<{ x: number; z: number }>();

  constructor(
    env: SeaEnv,
    private readonly lead: (x: number, z: number) => { x: number; z: number } | null,
    /** The perches of the boat: the tops of its mast and its bow. */
    private readonly boat: () => Pick<Boat, 'masthead' | 'crown'>,
  ) {
    this.n = tierCount(FLOCK, env.tier);
    this.body = new Herd(gullBody(), env.kit.sceneryInstanced, this.n);
    this.left = new Herd(gullWing(-1), env.kit.sceneryInstanced, this.n);
    this.right = new Herd(gullWing(1), env.kit.sceneryInstanced, this.n);
    for (const h of [this.body, this.left, this.right]) env.add(h.mesh);
  }

  update(ctx: SeaContext, dt: number): void {
    const t = ctx.time;
    const b = ctx.boat;
    const target = flockTarget(ctx);
    const c = this.centre;
    if (target) {
      if (!c.ready) Object.assign(c, { x: target.x, z: target.z, ready: true });
      const k = 1 - Math.exp(-dt / 1.5);
      c.x += (target.x - c.x) * k;
      c.z += (target.z - c.z) * k;
    }
    const near = ctx.afloat ? this.lead(b.x, b.z) : null;
    if (!this.sortie && near && !this.scouted.has(near)) {
      this.scouted.add(near);
      this.sortie = { find: near, t: 0 };
    }
    const sortie = this.sortie;
    if (sortie) {
      sortie.t += dt;
      if (sortie.t > SORTIE) this.sortie = null;
    }
    const find = sortie?.find ?? null;
    for (let i = 0; i < this.n; i++) {
      if (!target && i < 2) {
        // Perched on the masthead and the bow: nothing left to do here.
        const { masthead, crown } = this.boat();
        const top: Masthead = i === 0 ? masthead : crown;
        const p = besideBoat(b, top.z, top.x ?? 0);
        const y = WATER_Y + top.y + (i === 0 ? 0.4 : 0.25) + b.hop;
        this.pose(i, p.x, y, p.z, b.yaw + (i ? 0.4 : -0.3), 0, 0.15);
        continue;
      }
      if (!target) {
        this.hide(i);
        continue;
      }
      if (i === this.n - 1 && find && ctx.afloat) {
        // The scout: from the boat to the find and back, low over the water.
        // It turns back well ahead of the bow and high, never across the camera.
        const s = this.scout;
        const phase = sortie!.t / SORTIE;
        const u = phase < 0.5 ? phase * 2 : 2 - phase * 2;
        const from = besideBoat(b, SCOUT_AHEAD, 0);
        s.x = from.x + (find.x - from.x) * u;
        s.z = from.z + (find.z - from.z) * u;
        const yaw = Math.atan2(find.x - from.x, find.z - from.z) + (phase < 0.5 ? 0 : Math.PI);
        this.pose(i, s.x, WATER_Y + 7 + Math.sin(t * 2) * 0.4, s.z, yaw, Math.sin(t * 9) * 0.7, 1.3);
        continue;
      }
      const r = 7 + (i % 3) * 4;
      const dir = i % 4 === 3 ? -1 : 1;
      const a = dir * t * (0.35 + (i % 2) * 0.08) + (i * 2 * Math.PI) / this.n;
      const x = c.x + Math.cos(a) * r;
      const z = c.z + Math.sin(a) * r;
      const yaw = Math.atan2(-Math.sin(a) * dir, Math.cos(a) * dir);
      if (!ctx.sees(x, z) && Math.hypot(x - b.x, z - b.z) > 60) {
        this.hide(i);
        continue;
      }
      this.pose(i, x, WATER_Y + HEIGHT + (i % 4) * 1.6 + Math.sin(t + i) * 0.5, z, yaw, Math.sin(t * 7 + i) * 0.6, 1.3);
    }
    for (const h of [this.body, this.left, this.right]) h.commit();
  }

  private pose(i: number, x: number, y: number, z: number, yaw: number, flap: number, size: number): void {
    this.body.set(i, x, y, z, yaw, 0, 0, size);
    this.left.set(i, x, y + 0.06 * size, z, yaw, 0, flap, size);
    this.right.set(i, x, y + 0.06 * size, z, yaw, 0, -flap, size);
  }

  private hide(i: number): void {
    for (const h of [this.body, this.left, this.right]) h.hide(i);
  }

  dispose(): void {
    for (const h of [this.body, this.left, this.right]) {
      h.dispose();
      h.mesh.geometry.dispose();
    }
  }
}
