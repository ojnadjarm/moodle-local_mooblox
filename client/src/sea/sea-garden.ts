import { WATER_Y } from '../world/dressing';
import { seededRandom } from '../world/random';
import { coralClump, coralFar, lilyClump, lilyFar } from './reef-art';
import { Herd, tierCount, type SeaContext, type SeaEnv, type SeaSystem, type TierCount } from './sea-life';

/** Reef clumps per bloom level per island, per tier. */
const PER_LEVEL: TierCount = [2, 4, 5, 6];
/** Metres kept between two clumps' middles, and a clump's own reach. */
const APART = 5.5;
export const CLUMP = 1.9;
/** From how far (m) a clump is drawn in few triangles, per tier. */
const FAR: TierCount = [16, 26, 40, 60];

/**
 * The sea wakes up: corals and water lilies round each island's shore, more the more of its section is done (bloom 0-4).
 * Nothing ever leaves: a clump that showed stays for the visit.
 */
export class SeaGarden implements SeaSystem {
  private readonly herds: readonly (readonly [near: Herd, far: Herd])[];
  readonly spots: { x: number; z: number; yaw: number; size: number; island: number; level: number }[] = [];
  private readonly shown: number[];
  private readonly far: number;

  constructor(env: SeaEnv, islands: readonly { index: number; x: number; z: number; radius: number }[], keepClear: (x: number, z: number) => boolean) {
    const per = tierCount(PER_LEVEL, env.tier);
    this.far = tierCount(FAR, env.tier);
    const rand = seededRandom(77);
    for (const i of islands) {
      for (let level = 1; level <= 4; level++) {
        for (let k = 0; k < per; k++) {
          for (let tries = 0; tries < 30; tries++) {
            const a = rand() * Math.PI * 2;
            const r = i.radius + 5 + rand() * 11;
            const x = i.x + Math.cos(a) * r;
            const z = i.z + Math.sin(a) * r;
            if (!keepClear(x, z) || this.spots.some((s) => Math.hypot(x - s.x, z - s.z) < APART)) continue;
            this.spots.push({ x, z, yaw: rand() * 6.28, size: 1.05 + rand() * 0.35, island: i.index, level });
            break;
          }
        }
      }
    }
    this.shown = islands.map(() => 0);
    this.herds = ([[coralClump, coralFar], [lilyClump, lilyFar]] as const).map(([near, far]) => [near, far].map((g) => new Herd(g(), env.kit.sceneryInstanced, this.spots.length)) as [Herd, Herd]);
    for (const { mesh } of this.herds.flat()) {
      mesh.name = 'reef';
      env.add(mesh);
    }
  }

  update(ctx: SeaContext): void {
    for (const i of ctx.islands) this.shown[i.index] = Math.max(this.shown[i.index] ?? 0, i.bloom);
    const eye = ctx.camera.position;
    this.spots.forEach((s, k) => {
      const at = s.level > (this.shown[s.island] ?? 0) || !ctx.sees(s.x, s.z) ? -1 : Math.hypot(s.x - eye.x, s.z - eye.z) < this.far ? 0 : 1;
      // A coral stands on its stone; a lily rides the swell.
      this.herds.forEach((herd, kind) => herd.forEach((h, lod) => {
        if (k % 2 !== kind || lod !== at) h.hide(k);
        else h.set(k, s.x, WATER_Y + (kind ? Math.sin(ctx.time * 0.8 + k) * 0.04 : 0), s.z, s.yaw, 0, 0, s.size);
      }));
    });
    for (const h of this.herds.flat()) h.commit();
  }

  dispose(): void {
    for (const h of this.herds.flat()) {
      h.dispose();
      h.mesh.geometry.dispose();
    }
  }
}
