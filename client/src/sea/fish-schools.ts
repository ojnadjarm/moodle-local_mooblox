import { WATER_Y } from '../world/dressing';
import { seededRandom } from '../world/random';
import { FISH, fishGeometry } from './creatures';
import { besideBoat, Herd, openWater, tierCount, type SeaContext, type SeaEnv, type SeaSystem, type TierCount } from './sea-life';

/** Schools near the boat and fish per school, per tier. */
const SCHOOLS: TierCount = [2, 3, 4, 5];
const PER_SCHOOL: TierCount = [6, 8, 10, 12];
/** A school farther than this from the boat swims off and comes back ahead. */
const RECYCLE = 110;

/** One school: centre, drift heading, species, how many of its fish swim (the island's bloom sets it). */
interface School {
  x: number;
  z: number;
  heading: number;
  species: number;
  live: number;
  seen: boolean;
}

/**
 * Schools of fish round the boat, one instanced draw per species: they circle under the surface and leap in turn, with a
 * splash going out and coming in. Denser near islands whose waters bloom (the sea wakes up as the course gets done).
 */
export class FishSchools implements SeaSystem {
  readonly schools: School[] = [];
  private readonly herds: Herd[];
  private readonly per: number;
  private readonly rand = seededRandom(31);

  constructor(private readonly env: SeaEnv) {
    const n = tierCount(SCHOOLS, env.tier);
    this.per = tierCount(PER_SCHOOL, env.tier);
    const species = env.tier === 'low' ? 1 : Math.min(FISH.length, n);
    this.herds = FISH.slice(0, species).map((f) => new Herd(fishGeometry(f), env.kit.sceneryInstanced, Math.ceil(n / species) * this.per));
    for (const h of this.herds) env.add(h.mesh);
    for (let i = 0; i < n; i++) this.schools.push({ x: 0, z: -1e5, heading: 0, species: i % species, live: this.per, seen: false });
  }

  /** The school within `r` m of (x, z), if any (fishing spots). */
  near(x: number, z: number, r: number): School | null {
    for (const s of this.schools) if (Math.hypot(s.x - x, s.z - z) < r) return s;
    return null;
  }

  update(ctx: SeaContext, dt: number): void {
    const b = ctx.boat;
    const t = ctx.time;
    for (const s of this.schools) {
      if (Math.hypot(s.x - b.x, s.z - b.z) > RECYCLE) this.place(s, ctx);
      s.x += Math.sin(s.heading) * 0.6 * dt;
      s.z += Math.cos(s.heading) * 0.6 * dt;
    }
    const used = this.herds.map(() => 0);
    this.schools.forEach((s, si) => {
      const herd = this.herds[s.species]!;
      const visible = ctx.sees(s.x, s.z);
      for (let k = 0; k < this.per; k++) {
        const slot = used[s.species]!++;
        if (k >= s.live || !visible) {
          herd.hide(slot);
          continue;
        }
        const a = t * 0.5 + (k / this.per) * Math.PI * 2 + si;
        const r = 1.6 + (k % 3) * 0.9;
        const x = s.x + Math.cos(a) * r;
        const z = s.z + Math.sin(a) * r;
        const period = 4.5 + ((k * 7 + si * 3) % 5) * 0.6;
        const phase = (t + k * 1.37 + si * 0.7) % period;
        const leap = phase < 0.9 ? Math.sin((phase / 0.9) * Math.PI) : 0;
        const y = WATER_Y - 0.28 + leap * 1.5;
        const pitch = phase < 0.9 ? -Math.cos((phase / 0.9) * Math.PI) * 0.9 : 0;
        if (phase < 0.9 && phase + dt >= 0.9 && Math.hypot(x - b.x, z - b.z) < 45) this.env.splash(x, WATER_Y, z, 3, 0.2);
        const size = FISH[s.species]!.size;
        herd.set(slot, x, y, z, a + Math.PI, pitch, 0, size);
      }
    });
    for (const h of this.herds) h.commit();
  }

  /** Puts a school ahead of the boat on open water, its size from the nearest island's bloom (level 0 still has fish). */
  private place(s: School, ctx: SeaContext): void {
    const b = ctx.boat;
    for (let tries = 0; tries < 8; tries++) {
      const p = besideBoat(b, 35 + this.rand() * 45, (this.rand() - 0.5) * 70);
      if (!openWater(ctx.islands, p.x, p.z, 6)) continue;
      s.x = p.x;
      s.z = p.z;
      s.heading = this.rand() * Math.PI * 2;
      let bloom = 2;
      let best = Infinity;
      for (const i of ctx.islands) {
        const d = Math.hypot(i.x - p.x, i.z - p.z) - i.radius;
        if (d < best) {
          best = d;
          bloom = i.bloom;
        }
      }
      s.live = Math.max(2, Math.round(this.per * (0.4 + 0.15 * bloom)));
      s.seen = false;
      return;
    }
  }

  dispose(): void {
    for (const h of this.herds) {
      h.dispose();
      h.mesh.geometry.dispose();
    }
  }
}
