import { Mesh, type BufferGeometry } from 'three';
import { collectibleGeometry } from '../world/collectible-models';
import type { LandFind } from '../world/dressing';
import { bottleGeometry, chestGeometry } from './creatures';
import type { SeaContext, SeaEnv, SeaSystem } from './sea-life';

/** Metres from a find a kid on foot takes it, and from which it is drawn. */
const REACH = 1.5;
const SEEN = 60;
/** How big each stands. */
const SIZE = { star: 1.5, chest: 1.15, bottle: 1.6 } as const;

/** The sea's finds where a kid finds them on foot: a star and a bottle to take, a treasure chest that stays, counted once. */
export class LandFinds implements SeaSystem {
  private readonly meshes: { readonly f: LandFind; readonly mesh: Mesh; taken: boolean }[];

  /** `kid`: where the kid's feet are; `taken`: what was found on an earlier visit. */
  constructor(private readonly env: SeaEnv, finds: readonly LandFind[], private readonly kid: { readonly x: number; readonly y: number; readonly z: number }, taken: (id: number) => boolean) {
    const shape = (f: LandFind): BufferGeometry => (f.what === 'star' ? collectibleGeometry('star').translate(0, 0.34, 0) : f.what === 'chest' ? chestGeometry() : bottleGeometry());
    this.meshes = finds.map((f) => {
      const mesh = new Mesh(shape(f), f.what === 'star' ? env.kit.glow : env.kit.sceneryBare);
      mesh.name = 'land-find';
      mesh.position.set(f.x, f.y, f.z);
      mesh.rotation.y = f.yaw;
      mesh.scale.setScalar(SIZE[f.what]);
      mesh.receiveShadow = true;
      env.add(mesh);
      return { f, mesh, taken: taken(f.id) };
    });
  }

  update(ctx: SeaContext): void {
    const { x, y, z } = this.kid;
    for (const m of this.meshes) {
      const { f, mesh } = m;
      const d = Math.hypot(f.x - x, f.z - z);
      mesh.visible = d < SEEN && (!m.taken || f.what === 'chest');
      if (m.taken || !mesh.visible) continue;
      if (f.what === 'star') mesh.rotation.y = f.yaw + ctx.time;
      if (ctx.afloat || d > REACH || Math.abs(f.y - y) > 1.5) continue;
      m.taken = true;
      this.env.sparkle(f.x, f.y + 0.6, f.z);
      this.env.play(f.what === 'star' ? 'star' : f.what === 'chest' ? 'gem' : 'prompt');
      this.env.events.emit({ kind: 'pickup', what: f.what, x: f.x, z: f.z, payload: {}, find: f.id });
    }
  }

  dispose(): void {
    for (const { mesh } of this.meshes) mesh.geometry.dispose();
  }
}
