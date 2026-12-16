import { WATER_Y } from '../world/dressing';
import { dolphinGeometry } from './creatures';
import { besideBoat, Herd, openWater, tierCount, type SeaContext, type SeaEnv, type SeaSystem, type TierCount } from './sea-life';

const COUNT: TierCount = [1, 2, 3, 3];
/** Boat speed (m/s) from which the dolphins come to play, how long a visit lasts, and how long they stay once it drops. */
const JOIN_SPEED = 6;
const VISIT = 13;
const LINGER = 4;
/** Where each dolphin swims relative to the bow: metres ahead, metres to the side. */
const SLOTS = [
  { ahead: 3.5, side: 4.2 },
  { ahead: 1.5, side: -4.6 },
  { ahead: 6.5, side: -3.2 },
];

/**
 * Dolphins that race the boat on open water once a crossing, when the pacer gives them the stage: they arrive from behind,
 * leap beside the bow for a while and peel away (sooner when the boat slows).
 */
export class Dolphins implements SeaSystem {
  private readonly herd: Herd;
  private readonly n: number;
  private readonly pos: { x: number; z: number; yaw: number; on: number }[] = [];
  private linger = 0;
  private visit = 0;
  private came = false;
  private greeted = false;

  constructor(private readonly env: SeaEnv) {
    this.n = tierCount(COUNT, env.tier);
    this.herd = new Herd(dolphinGeometry(), env.kit.sceneryInstanced, this.n);
    env.add(this.herd.mesh);
    for (let i = 0; i < this.n; i++) this.pos.push({ x: 0, z: 0, yaw: 0, on: 0 });
  }

  update(ctx: SeaContext, dt: number): void {
    const b = ctx.boat;
    const open = ctx.afloat && openWater(ctx.islands, b.x, b.z, 18);
    if (!ctx.afloat) {
      this.greeted = false;
      this.came = false;
    }
    if (open && !this.came && b.speed > JOIN_SPEED && this.env.pacer.may(ctx.quiet)) {
      this.came = true;
      this.visit = VISIT;
      this.env.pacer.begin('dolphins');
    }
    const was = this.visit > 0;
    this.visit = Math.max(0, this.visit - dt);
    if (was && this.visit === 0) this.env.pacer.end('dolphins');
    this.linger = this.visit > 0 && open && b.speed > JOIN_SPEED ? LINGER : Math.max(0, this.linger - dt);
    const playing = this.linger > 0;
    for (let i = 0; i < this.n; i++) {
      const p = this.pos[i]!;
      const slot = SLOTS[i]!;
      const want = besideBoat(b, slot.ahead, slot.side);
      if (p.on === 0 && playing) {
        const from = besideBoat(b, -25 - i * 6, slot.side * 2);
        p.x = from.x;
        p.z = from.z;
      }
      p.on = Math.max(0, Math.min(1, p.on + (playing ? dt / 1.5 : -dt / 2)));
      if (p.on === 0) {
        this.herd.hide(i);
        continue;
      }
      const k = 1 - Math.exp(-(playing ? 1.6 : 0.3) * dt);
      p.x += (want.x - p.x) * k;
      p.z += (want.z - p.z) * k;
      if (!playing) {
        p.x += Math.sin(b.yaw + (slot.side > 0 ? -0.6 : 0.6)) * 12 * dt;
        p.z += Math.cos(b.yaw + (slot.side > 0 ? -0.6 : 0.6)) * 12 * dt;
      }
      p.yaw = b.yaw;
      const period = 1.7 + i * 0.23;
      const phase = ((ctx.time + i * 0.61) % period) / period;
      const arc = Math.sin(phase * Math.PI * 2);
      const y = WATER_Y - 1.1 + p.on * 0.7 + Math.max(0, arc) * 1.9 * p.on;
      if (phase < 0.5 && ((ctx.time + dt + i * 0.61) % period) / period >= 0.5) this.env.splash(p.x, WATER_Y, p.z, 4, 0.35);
      this.herd.set(i, p.x, y, p.z, p.yaw, -Math.cos(phase * Math.PI * 2) * 0.55);
    }
    this.herd.commit();
    if (playing && !this.greeted && this.pos[0]!.on > 0.9) {
      this.greeted = true;
      this.env.events.emit({ kind: 'spot', what: 'Dolphins', x: b.x, z: b.z });
    }
  }

  dispose(): void {
    this.herd.dispose();
    this.herd.mesh.geometry.dispose();
  }
}
