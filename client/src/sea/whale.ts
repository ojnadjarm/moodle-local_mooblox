import { Mesh } from 'three';
import { WATER_Y } from '../world/dressing';
import { whaleGeometry } from './creatures';
import { besideBoat, openWater, type SeaContext, type SeaEnv } from './sea-life';
import type { Surprise } from './surprises';

/** How long one visit lasts, and where the whale surfaces: m ahead of the bow and to its right (negative = left). */
const VISIT = 13;
const AHEAD = 40;
const SIDE = -18;

/** The whale's height, pitch and spout at `u` seconds into a visit: rise, three blows while it swims along, a dive with its tail up. */
export function whalePose(u: number): { rise: number; pitch: number; blow: boolean } {
  if (u < 2) return { rise: u / 2, pitch: -0.12 * (1 - u / 2), blow: false };
  if (u < VISIT - 3) return { rise: 1, pitch: Math.sin(u * 0.9) * 0.03, blow: Math.floor(u * 10) % 30 === 0 };
  const d = (u - (VISIT - 3)) / 3;
  return { rise: 1 - d, pitch: 0.5 * Math.sin(d * Math.PI), blow: false };
}

/** A surprise: out on open water the whale surfaces beside the boat, blows and swims along a while, then dives. */
export class Whale implements Surprise {
  readonly name = 'Whale';
  readonly weight = 1;
  private readonly mesh: Mesh;
  private visit = 0;
  private readonly at = { x: 0, z: 0, yaw: 0 };

  constructor(private readonly env: SeaEnv) {
    this.mesh = new Mesh(whaleGeometry(), env.kit.sceneryBare);
    this.mesh.visible = false;
    env.add(this.mesh);
  }

  canStart(ctx: SeaContext): boolean {
    const p = besideBoat(ctx.boat, AHEAD, SIDE);
    return openWater(ctx.islands, p.x, p.z, 30);
  }

  start(ctx: SeaContext): void {
    const p = besideBoat(ctx.boat, AHEAD, SIDE);
    this.visit = 0;
    Object.assign(this.at, { x: p.x, z: p.z, yaw: ctx.boat.yaw });
    this.env.events.emit({ kind: 'spot', what: 'Whale', x: p.x, z: p.z });
    this.env.play('wave', p);
  }

  update(ctx: SeaContext, dt: number): boolean {
    const b = ctx.boat;
    this.visit += dt;
    if (this.visit > VISIT) {
      this.mesh.visible = false;
      return false;
    }
    const pose = whalePose(this.visit);
    const speed = Math.min(14, b.speed * 0.97);
    this.at.x += Math.sin(this.at.yaw) * speed * dt;
    this.at.z += Math.cos(this.at.yaw) * speed * dt;
    this.mesh.visible = true;
    this.mesh.position.set(this.at.x, WATER_Y - 2.6 + pose.rise * 1.9, this.at.z);
    this.mesh.rotation.set(pose.pitch, this.at.yaw, 0, 'YXZ');
    if (pose.blow) {
      const top = besideBoat({ ...b, x: this.at.x, z: this.at.z, yaw: this.at.yaw }, 3.6, 0);
      this.env.splash(top.x, WATER_Y + 1.5, top.z, 10, 0.9);
    }
    return true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}
