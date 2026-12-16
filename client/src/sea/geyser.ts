import { Color, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry } from 'three';
import { WATER_Y } from '../world/dressing';
import { Herd, type SeaContext } from './sea-life';
import { aheadOf, type PhenomenonArt, type PhenomenonDeps } from './phenomenon';
import { freeAll, opacity, unlit } from './weather-art';
import type { PhenomenonSpot } from './weather-plan';

/** Bursts: when (s after it starts), the bubbling before each, rise, hold and fall (s), height (m), the vent's reach (m). */
export const BURSTS = [3.5, 8, 12.5] as const;
const BUBBLE_S = 3;
const RISE = 0.45;
const HOLD = 1.6;
const DROP = 1.1;
const HEIGHT = { lots: 17, calm: 9 } as const;
const VENT = 7;
const HOP = { lots: 8, calm: 4 } as const;
const DROPS = 48;
const BUBBLES = 22;

/** Height share (0..1) of the column `s` seconds after a burst began. */
export function columnAt(s: number): number {
  if (s < 0) return 0;
  if (s < RISE) return 1 - (1 - s / RISE) ** 3;
  if (s < RISE + HOLD) return 1 + Math.sin((s - RISE) * 9) * 0.03;
  const u = (s - RISE - HOLD) / DROP;
  return u < 1 ? (1 - u) ** 2 : 0;
}

/**
 * A sea geyser: the water boils with foam and popping bubbles, then a column of sea bursts up with a crown of falling spray,
 * three times, a few seconds apart. A boat on the vent when it fires is popped up in a harmless hop (lower when calm).
 */
export class Geyser implements PhenomenonArt {
  readonly group = new Group();
  /** The sea bulging over the vent: a low pale dome that swells before each burst. */
  private readonly boil = new Mesh(new SphereGeometry(VENT, 14, 4, 0, Math.PI * 2, 0, Math.PI / 2), unlit({ colour: 0xbff4f4 }));
  /** A foam ring that runs out from the vent with each burst. */
  private readonly ring = new Mesh(new RingGeometry(VENT - 0.6, VENT + 0.3, 28, 1).rotateX(-Math.PI / 2), unlit({ colour: 0xffffff }));
  private readonly column = new Group();
  private readonly tiers: Mesh[];
  private readonly bubbles: Herd;
  private readonly crown: Herd;
  private readonly drops = Array.from({ length: DROPS }, () => ({ x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0 }));
  private calm = false;
  private fired = -1;

  constructor(private readonly deps: PhenomenonDeps) {
    // A teal core, a pale see-through sheath round it, and a white frothy crown flaring at the top (all one unit tall).
    this.tiers = [tier(1.4, 0.9, 0x3fb8c8, 0xe8fbff, 0.95, 0), tier(2.6, 1.7, 0x9fe6ee, 0xffffff, 0.45, 1), crown()].map((g) => new Mesh(g, unlit({ vertex: true })));
    this.column.add(...this.tiers);
    this.bubbles = new Herd(new IcosahedronGeometry(0.3, 0), new MeshBasicMaterial({ color: 0xffffff }), BUBBLES);
    this.crown = new Herd(new IcosahedronGeometry(0.28, 0), new MeshBasicMaterial({ color: 0xd8f6ff }), DROPS);
    this.boil.position.y = -0.2;
    this.ring.position.y = 0.14;
    this.group.add(this.boil, this.ring, this.column, this.bubbles.mesh, this.crown.mesh);
  }

  start(spot: PhenomenonSpot, _ctx: SeaContext, calm: boolean): void {
    this.calm = calm;
    this.group.position.set(spot.x, WATER_Y, spot.z);
    this.fired = -1;
    for (const d of this.drops) d.y = -99;
  }

  update(ctx: SeaContext, dt: number, fade: number, t: number): boolean {
    const next = BURSTS.findIndex((at) => t < at + RISE + HOLD + DROP);
    const at = next >= 0 ? BURSTS[next]! : Infinity;
    const boil = fade * Math.min(1, Math.max(0.25, 1 - (at - t) / BUBBLE_S));
    opacity(this.boil, 0.45 * boil);
    this.boil.scale.set(1, Math.max(0.01, 0.04 + 0.12 * boil + 0.02 * Math.sin(t * 9)), 1);
    const since = t - (BURSTS.filter((b) => b <= t).pop() ?? -9);
    const run = Math.min(1, since / 2.5);
    opacity(this.ring, since < 2.5 ? 0.8 * (1 - run) * fade : 0.35 * boil);
    this.ring.scale.setScalar(since < 2.5 ? 1 + run * 1.8 : 1 + 0.05 * Math.sin(t * 6));
    for (let i = 0; i < BUBBLES; i++) {
      const life = (t * 1.3 + i * 0.37) % 1;
      const a = i * 2.4 + Math.floor(t * 1.3 + i * 0.37) * 1.7;
      const r = (0.2 + ((i * 0.618) % 1) * 0.8) * (VENT - 1);
      const top = VENT * this.boil.scale.y * Math.sqrt(Math.max(0, 1 - (r / VENT) ** 2)) - 0.2;
      this.bubbles.set(i, Math.cos(a) * r, top, Math.sin(a) * r, 0, 0, 0, boil * Math.sin(life * Math.PI) * 1.2);
    }
    this.bubbles.commit();
    const h = (this.calm ? HEIGHT.calm : HEIGHT.lots) * columnAt(t - at) * fade;
    this.column.visible = h > 0.05;
    this.tiers[0]!.scale.set(1, Math.max(0.01, h), 1);
    this.tiers[1]!.scale.set(1 + Math.sin(t * 13) * 0.05, Math.max(0.01, h * 0.92), 1 + Math.cos(t * 11) * 0.05);
    this.tiers[2]!.position.y = h * 0.96;
    this.tiers[2]!.scale.setScalar(Math.min(1, h / 4) * (1 + Math.sin(t * 9) * 0.06));
    this.column.rotation.y += dt * 2.4;
    this.tiers.forEach((m) => opacity(m, 1));
    if (next >= 0 && t >= at && this.fired < next) {
      this.fired = next;
      this.burst(ctx);
    }
    this.spray(dt, h);
    return aheadOf(ctx.boat, this.group.position.x, this.group.position.z) > -60;
  }

  dispose(): void {
    freeAll(this.group);
  }

  private burst(ctx: SeaContext): void {
    const { env, hooks } = this.deps;
    const g = this.group.position;
    env.splash(g.x, WATER_Y, g.z, 16, 1);
    env.play('wave', g);
    const top = this.calm ? HEIGHT.calm : HEIGHT.lots;
    this.drops.forEach((d, i) => {
      const a = (i / DROPS) * Math.PI * 2 + Math.random() * 0.4;
      const v = 2.5 + Math.random() * 3;
      Object.assign(d, { x: 0, y: top * (0.6 + Math.random() * 0.4), z: 0, vx: Math.cos(a) * v, vy: 5 + Math.random() * 5, vz: Math.sin(a) * v });
    });
    const b = ctx.boat;
    if (ctx.afloat && Math.hypot(b.x - g.x, b.z - g.z) < VENT && hooks.boat.hop === 0 && hooks.boat.vy === 0) {
      hooks.boat.vy = this.calm ? HOP.calm : HOP.lots;
      env.splash(b.x, WATER_Y, b.z, 12, 0.8);
      env.play('jump');
      env.events.emit({ kind: 'toast', text: 'Whee! The sea geyser popped you up!' });
    }
  }

  /** The crown: chunks thrown out from the top, falling back to the sea. */
  private spray(dt: number, h: number): void {
    for (let i = 0; i < DROPS; i++) {
      const d = this.drops[i]!;
      if (d.y > -1) {
        d.vy -= 14 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
      }
      const s = d.y > 0 ? 1 + Math.min(1, h / 10) * 0.3 : 0;
      this.crown.set(i, d.x, d.y, d.z, i, i * 0.5, 0, s);
    }
    this.crown.commit();
  }
}

/** A tapered open tube one unit tall, `bottom` to `top` radius, coloured `low` to `high` up its height, at vertex alpha `alpha`. */
function tier(top: number, bottom: number, low: number, high: number, alpha: number, seed: number): CylinderGeometry {
  const g = new CylinderGeometry(top, bottom, 1, 9, 8, true).translate(0, 0.5, 0);
  const p = g.getAttribute('position');
  const a = new Color(low);
  const b = new Color(high);
  const c = new Color();
  const cols: number[] = [];
  for (let i = 0; i < p.count; i++) {
    // A ragged, twisting surface: each ring pushed in and out a little.
    const y = p.getY(i);
    const k = 1 + 0.12 * Math.sin(y * 17 + Math.atan2(p.getZ(i), p.getX(i)) * 3 + seed * 2);
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
    cols.push(...c.copy(a).lerp(b, y * y).toArray(), alpha * (0.75 + 0.25 * y));
  }
  g.setAttribute('color', new Float32BufferAttribute(cols, 4));
  return g as CylinderGeometry;
}

/** The burst's crown: a white flower of spray flaring out and down from the top of the column. */
function crown(): CylinderGeometry {
  const g = new CylinderGeometry(4.2, 1.2, 2.6, 12, 3, true).translate(0, 0.4, 0);
  const p = g.getAttribute('position');
  const cols: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    // Petals: the rim droops between them.
    if (p.getY(i) > 1) p.setY(i, p.getY(i) - 0.9 * Math.abs(Math.sin(a * 6)));
    cols.push(1, 1, 1, 0.85);
  }
  g.setAttribute('color', new Float32BufferAttribute(cols, 4));
  return g as CylinderGeometry;
}
