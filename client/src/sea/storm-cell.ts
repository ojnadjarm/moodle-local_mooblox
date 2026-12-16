import { BufferAttribute, BufferGeometry, Group, LineBasicMaterial, LineSegments, Mesh } from 'three';
import { WATER_Y } from '../world/dressing';
import { seededRandom } from '../world/random';
import { tierCount, type SeaContext } from './sea-life';
import { boltGeometry, curtains, litCloud, opacity, puffRing, unlit } from './weather-art';
import type { PhenomenonArt, PhenomenonDeps } from './phenomenon';
import { PHENOMENA, type PhenomenonSpot } from './weather-plan';

/** Rain streaks per tier, the rain's radius round the boat and its top (m), fall speed (m/s); the cell's drift (m/s); swell (m). */
const DROPS = [220, 420, 600, 600] as const;
const RAIN_R = 22;
const RAIN_TOP = 16;
const FALL = 26;
const DRIFT = 5;
const SWELL = { lots: 1.7, calm: 0.8 } as const;
/** Lightning: seconds between strikes, how long a bolt shows, its nearest distance from the boat (m). */
const STRIKE = [2.2, 4.5] as const;
const BOLT_S = 0.2;
const BOLT_NEAR = 34;

/**
 * A storm cell that passes: a dark low deck with grey rain curtains under it, drifting across the way. Coming near, the sky
 * darkens and the swell heavies; inside, rain streaks round the boat and lightning forks down to the sea at a safe distance.
 * It never floods or harms the boat and never takes the helm; calm makes it gentler (no bolts, soft flashes, lighter rain).
 */
export class StormCell implements PhenomenonArt {
  readonly group = new Group();
  private readonly cell = new Group();
  private readonly deck = new Mesh(litCloud([...puffRing(14, 22, 42, 15, 7, 0.5), ...puffRing(7, 26, 20, 14, 8, 0.6)], { base: 18, top: 34, low: 0x3f4758, high: 0x9aa3b4 }), unlit({ vertex: true }));
  private readonly veil = new Mesh(curtains(40, 40, 19, 13, [0.45, 0.5, 0.6]), unlit({ vertex: true }));
  private readonly rain: LineSegments;
  private readonly drops: Float32Array;
  private readonly bolts: Mesh[];
  private bolt = -1;
  private boltT = 0;
  private next = 1.5;
  private calm = false;
  private dir = 0;
  private told = false;
  private readonly rand = seededRandom(404);

  constructor(private readonly deps: PhenomenonDeps) {
    this.cell.add(this.deck, this.veil);
    this.drops = new Float32Array(tierCount(DROPS, deps.env.tier) * 6);
    this.rain = new LineSegments(new BufferGeometry().setAttribute('position', new BufferAttribute(this.drops, 3)), new LineBasicMaterial({ color: 0xdfe8f4, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.rain.frustumCulled = false;
    this.bolts = [0, 1, 2].map((k) => new Mesh(boltGeometry(seededRandom(k * 29 + 3), 27, 0.8), unlit({ colour: 0xfffbe0 })));
    this.group.add(this.cell, this.rain, ...this.bolts);
  }

  start(spot: PhenomenonSpot, ctx: SeaContext, calm: boolean): void {
    this.calm = calm;
    // Runs mostly the boat's way, a little across it, so a sailing boat stays under it a while before it passes.
    this.dir = ctx.boat.yaw + 0.25 * (spot.yaw - ctx.boat.yaw);
    this.cell.position.set(spot.x, WATER_Y, spot.z);
    this.next = 1.5;
    this.boltT = 0;
    this.told = false;
    this.deps.swell.yaw = ctx.boat.yaw + 0.35;
    for (let i = 0; i < this.drops.length / 6; i++) this.drop(i, ctx, Math.random() * RAIN_TOP);
  }

  update(ctx: SeaContext, dt: number, fade: number, t: number): boolean {
    const b = ctx.boat;
    this.cell.position.x += Math.sin(this.dir) * DRIFT * dt;
    this.cell.position.z += Math.cos(this.dir) * DRIFT * dt;
    this.cell.rotation.y += dt * 0.02;
    const d = Math.hypot(b.x - this.cell.position.x, b.z - this.cell.position.z);
    const r = PHENOMENA.storm.radius;
    const u = Math.min(1, Math.max(0, (r * 1.25 - d) / (r * 0.65)));
    const inside = u * u * (3 - 2 * u);
    const k = fade * (0.55 + 0.45 * inside);
    this.deps.sky.darken(k);
    this.deps.swell.want(k * (this.calm ? SWELL.calm : SWELL.lots));
    opacity(this.deck, 0.96 * fade);
    opacity(this.veil, 0.6 * fade * (1 - 0.6 * inside));
    if (inside > 0.5 && !this.told && ctx.afloat) {
      this.told = true;
      this.deps.env.events.emit({ kind: 'toast', text: 'Into the storm! Hold on, it will pass.' });
      this.deps.env.play('wave', b);
    }
    this.fall(ctx, dt, fade * inside * (this.calm ? 0.45 : 0.8));
    this.strike(ctx, dt, k);
    return !(t > 12 && d > r * 2.6);
  }

  dispose(): void {
    this.rain.geometry.dispose();
    (this.rain.material as LineBasicMaterial).dispose();
  }

  /** Rain round the boat: streaks fall and respawn above it. */
  private fall(ctx: SeaContext, dt: number, a: number): void {
    (this.rain.material as LineBasicMaterial).opacity = a;
    this.rain.visible = a > 0.01;
    if (!this.rain.visible) return;
    const d = this.drops;
    for (let i = 0; i < d.length; i += 6) {
      d[i + 1]! -= FALL * dt;
      d[i + 4]! -= FALL * dt;
      d[i]! -= 2.5 * dt;
      d[i + 3]! -= 2.5 * dt;
      if (d[i + 4]! < WATER_Y || Math.hypot(d[i]! - ctx.boat.x, d[i + 2]! - ctx.boat.z) > RAIN_R + 4) this.drop(i / 6, ctx, RAIN_TOP);
    }
    this.rain.geometry.getAttribute('position').needsUpdate = true;
  }

  private drop(i: number, ctx: SeaContext, y: number): void {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * RAIN_R;
    const x = ctx.boat.x + Math.cos(a) * r;
    const z = ctx.boat.z + Math.sin(a) * r;
    this.drops.set([x, WATER_Y + y + 1.6, z, x - 0.15, WATER_Y + y, z], i * 6);
  }

  /** Lightning in the cell, in front of the boat and never near it; calm keeps only a soft glow. */
  private strike(ctx: SeaContext, dt: number, k: number): void {
    this.boltT = Math.max(0, this.boltT - dt);
    this.next -= dt;
    if (this.next <= 0 && k > 0.45) {
      this.next = STRIKE[0] + this.rand() * (STRIKE[1] - STRIKE[0]);
      this.deps.sky.flash(this.calm ? 0.2 : 0.75);
      if (!this.calm) {
        const b = ctx.boat;
        const a = b.yaw + (this.rand() - 0.5) * 0.9;
        const dist = BOLT_NEAR + this.rand() * 40;
        this.bolt = Math.floor(this.rand() * this.bolts.length);
        const m = this.bolts[this.bolt]!;
        m.position.set(b.x + Math.sin(a) * dist, WATER_Y, b.z + Math.cos(a) * dist);
        m.rotation.y = a;
        this.boltT = BOLT_S;
      }
    }
    this.bolts.forEach((m, i) => {
      m.visible = this.boltT > 0 && i === this.bolt;
      opacity(m, Math.abs(Math.sin(this.boltT * 50)) * 0.6 + 0.4);
    });
  }
}
