import { WATER_Y } from '../world/dressing';
import { Sail } from './boat-motion';
import { flyingFishGeometry } from './creatures';
import { besideBoat, Herd, tierCount, type SeaContext, type SeaEnv } from './sea-life';
import type { Surprise } from './surprises';

/** Fish per tier and the pace they keep: a little over cruise, so a boost keeps the boat with them. */
const SCHOOL = [5, 7, 9, 9] as const;
const PACE = Sail.cruise * 1.2;
/** Seconds to keep up, the race's length, the lead that still counts as with them and the lead at which they get away (m). */
const KEEP_UP = 5;
const RACE = 14;
const CLOSE = 12;
const AWAY = 40;
const STARS = 3;

/** How far ahead of the bow the school leads after `dt` s, from `lead`, with the boat at `speed`: never more than 2 m behind. */
export function raceLead(lead: number, speed: number, dt: number): number {
  return Math.max(-2, lead + (PACE - speed) * dt);
}

/** A surprise: flying fish race along the bow; keep up with them for five seconds (a boost helps) for stars. */
export class FlyingFish implements Surprise {
  readonly name = 'Flying fish';
  readonly weight = 1;
  private readonly herd: Herd;
  private t = 0;
  private kept = 0;
  private lead = 0;
  private won = false;

  constructor(private readonly env: SeaEnv) {
    this.herd = new Herd(flyingFishGeometry(), env.kit.sceneryInstanced, tierCount(SCHOOL, env.tier));
    env.add(this.herd.mesh);
  }

  canStart(ctx: SeaContext): boolean {
    return ctx.boat.speed > Sail.cruise * 0.6;
  }

  start(ctx: SeaContext): void {
    this.t = 0;
    this.kept = 0;
    this.lead = 6;
    this.won = false;
    const p = besideBoat(ctx.boat, 8, 0);
    this.env.events.emit({ kind: 'spot', what: 'Flying fish', x: p.x, z: p.z });
    this.env.events.emit({ kind: 'toast', text: 'Flying fish! Boost to keep up with them!' });
    this.env.play('wave', p);
  }

  update(ctx: SeaContext, dt: number): boolean {
    const b = ctx.boat;
    this.t += dt;
    this.lead = raceLead(this.lead, b.speed, dt);
    if (this.lead < CLOSE) this.kept += dt;
    if (!this.won && this.kept >= KEEP_UP) {
      this.won = true;
      this.t = Math.max(this.t, RACE - 2.5);
      for (let i = 0; i < STARS; i++) {
        const p = besideBoat(b, 3 + i * 2, 0);
        this.env.events.emit({ kind: 'pickup', what: 'star', x: p.x, z: p.z, payload: { key: 'surprise:flying-fish' } });
        this.env.sparkle(p.x, WATER_Y + 2.5, p.z);
      }
      this.env.play('star');
      this.env.events.emit({ kind: 'toast', text: `You kept up with the flying fish! +${STARS} ★` });
    }
    const over = !ctx.afloat || this.t > RACE || this.lead > AWAY;
    if (over && !this.won && ctx.afloat) this.env.events.emit({ kind: 'toast', text: 'The flying fish got away! Boost next time.' });
    const n = this.herd.mesh.count;
    for (let i = 0; i < n; i++) {
      if (over) {
        this.herd.hide(i);
        continue;
      }
      const phase = this.t * 2.4 + i * 1.7;
      const arc = Math.sin(phase);
      const rise = Math.min(1, this.t / 1.2);
      const side = (i % 2 ? 1 : -1) * (4.5 + (i >> 1) * 1.1);
      const p = besideBoat(b, this.lead + (i % 3) * 1.8, side);
      this.herd.set(i, p.x, WATER_Y - 1.4 + rise * (1.2 + arc * 1.5), p.z, b.yaw, -Math.cos(phase) * 0.45, 0, 1.3);
    }
    this.herd.commit();
    return !over;
  }

  dispose(): void {
    this.herd.dispose();
    this.herd.mesh.geometry.dispose();
  }
}
