import { BoxGeometry, CylinderGeometry } from 'three';
import { paintPlace, WATER_Y } from '../world/dressing';
import { seededRandom } from '../world/random';
import { mergeParts } from './creatures';
import { Herd, tierCount, type SeaContext, type SeaEnv, type SeaSystem, type TierCount } from './sea-life';

/** Reef clumps per bloom level per island, per tier. */
const PER_LEVEL: TierCount = [2, 4, 5, 6];

/** A reef clump breaking the surface: coral branches, a lily pad and a pink sea flower. */
function clumpGeometry() {
  const coral = 0xff7f6e;
  const coral2 = 0xffa64d;
  return mergeParts([
    paintPlace(new CylinderGeometry(1.1, 1.3, 0.08, 9), 0x4fb35a, 0.9, 0.02, 0.3, 0),
    paintPlace(new BoxGeometry(0.3, 0.2, 0.3), 0xff8ad8, 0.9, 0.14, 0.3, 0.6),
    paintPlace(new BoxGeometry(0.16, 0.3, 0.16), 0xfff3a0, 0.9, 0.22, 0.3, 0),
    paintPlace(new BoxGeometry(0.22, 1.4, 0.22), coral, -0.4, 0.1, 0, 0),
    paintPlace(new BoxGeometry(0.18, 0.7, 0.18).rotateZ(0.6), coral, -0.15, 0.55, 0, 0),
    paintPlace(new BoxGeometry(0.18, 0.6, 0.18).rotateZ(-0.7), coral2, -0.7, 0.45, 0.1, 0),
    paintPlace(new BoxGeometry(0.2, 0.9, 0.2), coral2, -0.3, -0.1, -0.5, 0.4),
  ]);
}

/**
 * The sea wakes up: reef clumps and sea flowers round each island's shore, more the more of its section is done (bloom
 * 0-4). Nothing ever leaves: a clump that showed stays for the visit. One instanced draw.
 */
export class SeaGarden implements SeaSystem {
  private readonly herd: Herd;
  private readonly spots: { x: number; z: number; yaw: number; island: number; level: number }[] = [];
  private readonly shown: number[];

  constructor(env: SeaEnv, islands: readonly { index: number; x: number; z: number; radius: number }[], keepClear: (x: number, z: number) => boolean) {
    const per = tierCount(PER_LEVEL, env.tier);
    const rand = seededRandom(77);
    for (const i of islands) {
      for (let level = 1; level <= 4; level++) {
        for (let k = 0; k < per; k++) {
          for (let tries = 0; tries < 6; tries++) {
            const a = rand() * Math.PI * 2;
            const r = i.radius + 4 + rand() * 9;
            const x = i.x + Math.cos(a) * r;
            const z = i.z + Math.sin(a) * r;
            if (!keepClear(x, z)) continue;
            this.spots.push({ x, z, yaw: rand() * 6.28, island: i.index, level });
            break;
          }
        }
      }
    }
    this.shown = islands.map(() => 0);
    this.herd = new Herd(clumpGeometry(), env.kit.sceneryInstanced, this.spots.length);
    env.add(this.herd.mesh);
  }

  update(ctx: SeaContext): void {
    for (const i of ctx.islands) this.shown[i.index] = Math.max(this.shown[i.index] ?? 0, i.bloom);
    this.spots.forEach((s, k) => {
      if (s.level > (this.shown[s.island] ?? 0) || !ctx.sees(s.x, s.z)) this.herd.hide(k);
      else this.herd.set(k, s.x, WATER_Y + Math.sin(ctx.time * 0.8 + k) * 0.04, s.z, s.yaw, 0, 0, 1.2);
    });
    this.herd.commit();
  }

  dispose(): void {
    this.herd.dispose();
    this.herd.mesh.geometry.dispose();
  }
}
