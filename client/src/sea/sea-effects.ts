import type { Object3D } from 'three';
import type { QualityTier } from '../perf/quality';
import { Dust } from '../player/dust';
import { Fireworks } from '../world/fireworks';

/** The effects every part of the sea shares: splashes, sparkles and fireworks. */
export class SeaEffects {
  readonly splashes = new Dust(0xf4fbff, 1.4, 0.15);
  readonly sparkles = new Dust(0xffd65a, 2.4, 0.6);
  private readonly shows: Fireworks[] = [];

  constructor(private readonly add: (o: Object3D) => void, private readonly tier: QualityTier) {
    add(this.splashes.mesh);
    add(this.sparkles.mesh);
  }

  /** Five bursts over (x, z). */
  fireworks(x: number, z: number): void {
    const f = new Fireworks(this.tier === 'low' ? 300 : 700, [-1, 0, 1, 0.4, -0.4].map((s, i) => ({ x: x + s * 8, y: 14 + (i % 3) * 2.5, z: z + s * 4 })));
    this.add(f.points);
    this.shows.push(f);
  }

  update(dt: number): void {
    this.splashes.update(dt);
    this.sparkles.update(dt);
    for (let k = this.shows.length - 1; k >= 0; k--) {
      if (!this.shows[k]!.step(dt)) {
        this.shows[k]!.points.removeFromParent();
        this.shows[k]!.dispose();
        this.shows.splice(k, 1);
      }
    }
  }
}
