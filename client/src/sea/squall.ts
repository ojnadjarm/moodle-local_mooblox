import { BufferAttribute, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, IcosahedronGeometry, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WATER_Y } from '../world/dressing';
import { besideBoat, openWater, tierCount, type SeaContext, type SeaEnv } from './sea-life';
import type { Surprise } from './surprises';

/** Rain streaks per tier; the cloud's distance ahead, height and rain radius; seconds of rain and of rainbow. */
const DROPS = [120, 200, 300, 300] as const;
const AHEAD = 60;
const HIGH = 11;
const RAIN_R = 7;
const RAIN = 9;
const BOW = 12;
/** The rainbow: distance from the boat, outer radius and band width (m). */
const BOW_AT = 90;
const BOW_R = 32;
const BAND = 1.4;
const BANDS = [0xff4b4b, 0xff9a3c, 0xffe14d, 0x5fd35f, 0x4ba3ff, 0xa774f0] as const;
const STARS = 2;

/** A flat rainbow half-ring facing +z, its feet on y 0. */
export function rainbowGeometry(): BufferGeometry {
  const bands = BANDS.map((c, k) => {
    const g = new RingGeometry(BOW_R - (k + 1) * BAND, BOW_R - k * BAND, 32, 1, 0, Math.PI);
    const col = new Color(c);
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => col.toArray()[i % 3]!), 3));
    return g;
  });
  return mergeGeometries(bands)!;
}

/** A low-poly rain cloud about 14 m wide, pale on top and grey below (vertex colours, unlit like the sky's clouds). */
export function cloudGeometry(): BufferGeometry {
  const puffs = [[0, 0, 0, 5], [4.2, -0.6, 1, 3.6], [-4.4, -0.4, -0.6, 3.8], [0.8, 1.6, -1.2, 3.4], [-1.6, -1, 2.6, 3]] as const;
  const g = mergeGeometries(puffs.map(([x, y, z, r]) => new IcosahedronGeometry(r, 1).scale(1, 0.62, 1).translate(x, y, z)))!;
  const pos = g.getAttribute('position');
  const low = new Color(0x8e98aa);
  const high = new Color(0xeef1f6);
  const c = new Color();
  const colours: number[] = [];
  for (let i = 0; i < pos.count; i++) colours.push(...c.copy(low).lerp(high, Math.min(1, Math.max(0, (pos.getY(i) + 2.5) / 6))).toArray());
  return g.setAttribute('color', new Float32BufferAttribute(colours, 3));
}

/** Where the rainbow stands: `BOW_AT` m from the boat toward the next step (or straight ahead), facing the boat. */
export function bowPlace(boat: { readonly x: number; readonly z: number; readonly yaw: number }, next: { readonly x: number; readonly z: number } | null): { x: number; z: number; yaw: number } {
  const yaw = next ? Math.atan2(next.x - boat.x, next.z - boat.z) : boat.yaw;
  return { x: boat.x + Math.sin(yaw) * BOW_AT, z: boat.z + Math.cos(yaw) * BOW_AT, yaw };
}

/** A surprise: a rain squall on the route to sail round or through, then a rainbow toward the next step; sail under it for stars. */
export class Squall implements Surprise {
  readonly name = 'Rain squall';
  readonly weight = 1;
  private readonly cloud: Mesh;
  private readonly rain: LineSegments;
  private readonly bow: Mesh;
  private readonly drops: Float32Array;
  private readonly at = { x: 0, z: 0 };
  private readonly bowAt = { x: 0, z: 0, yaw: 0 };
  private t = 0;
  private bowT = -1;
  private wet = false;
  private side = 0;

  constructor(private readonly env: SeaEnv) {
    this.cloud = new Mesh(cloudGeometry(), new MeshBasicMaterial({ vertexColors: true, fog: false }));
    this.cloud.visible = false;
    this.drops = new Float32Array(tierCount(DROPS, env.tier) * 6);
    const lines = new BufferGeometry().setAttribute('position', new BufferAttribute(this.drops, 3));
    this.rain = new LineSegments(lines, new LineBasicMaterial({ color: 0xeef7ff, transparent: true, opacity: 0.8, fog: false }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    this.bow = new Mesh(rainbowGeometry(), new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: DoubleSide, fog: false }));
    this.bow.visible = false;
    env.add(this.cloud);
    env.add(this.rain);
    env.add(this.bow);
  }

  canStart(ctx: SeaContext): boolean {
    const p = besideBoat(ctx.boat, AHEAD, 0);
    return openWater(ctx.islands, p.x, p.z, 20);
  }

  start(ctx: SeaContext): void {
    Object.assign(this.at, besideBoat(ctx.boat, AHEAD, 0));
    this.t = 0;
    this.bowT = -1;
    this.wet = false;
    for (let i = 0; i < this.drops.length / 6; i++) this.drop(i, Math.random() * HIGH);
    this.env.events.emit({ kind: 'toast', text: 'A rain squall! Sail through it or around it.' });
  }

  update(ctx: SeaContext, dt: number): boolean {
    const b = ctx.boat;
    this.t += dt;
    const near = Math.hypot(b.x - this.at.x, b.z - this.at.z);
    if (!this.wet && near < RAIN_R + 2) {
      this.wet = true;
      this.env.events.emit({ kind: 'toast', text: 'Splash! Rain on the sails!' });
      this.env.play('wave', b);
    }
    const passed = (b.x - this.at.x) * Math.sin(b.yaw) + (b.z - this.at.z) * Math.cos(b.yaw) > 15;
    if (this.bowT < 0 && (this.t > RAIN || passed)) this.raiseBow(ctx);
    const fade = this.bowT < 0 ? Math.min(1, this.t) : Math.max(0, 1 - this.bowT / 1.5);
    this.cloud.visible = fade > 0;
    this.cloud.position.set(this.at.x, WATER_Y + HIGH + Math.sin(this.t * 0.7) * 0.3, this.at.z);
    this.cloud.scale.setScalar(Math.max(0.01, fade));
    this.rain.visible = this.cloud.visible;
    this.rain.position.set(this.at.x, WATER_Y, this.at.z);
    const d = this.drops;
    for (let k = 0; k < d.length; k += 6) {
      d[k + 1]! -= 16 * dt;
      d[k + 4]! -= 16 * dt;
      if (d[k + 4]! < 0) {
        if (this.bowT < 0) this.drop(k / 6, HIGH - 1);
        else d[k + 1] = d[k + 4] = -50;
      }
    }
    this.rain.geometry.getAttribute('position').needsUpdate = true;
    if (this.bowT < 0) return ctx.afloat;
    this.bowT += dt;
    const m = this.bow.material as MeshBasicMaterial;
    m.opacity = 0.62 * Math.min(1, this.bowT / 1.5, Math.max(0, (BOW - this.bowT) / 2));
    const dx = b.x - this.bowAt.x;
    const dz = b.z - this.bowAt.z;
    const along = dx * Math.sin(this.bowAt.yaw) + dz * Math.cos(this.bowAt.yaw);
    const across = Math.abs(dx * Math.cos(this.bowAt.yaw) - dz * Math.sin(this.bowAt.yaw));
    const side = Math.sign(along);
    if (this.side < 0 && side > 0 && across < BOW_R - BANDS.length * BAND) {
      for (let i = 0; i < STARS; i++) this.env.events.emit({ kind: 'pickup', what: 'star', x: b.x, z: b.z, payload: { key: 'surprise:rainbow' } });
      this.env.sparkle(b.x, WATER_Y + 4, b.z);
      this.env.play('star');
      this.env.events.emit({ kind: 'toast', text: `You sailed under the rainbow! +${STARS} ★` });
    }
    this.side = side;
    const over = !ctx.afloat || this.bowT > BOW;
    if (over) {
      this.bow.visible = false;
      this.cloud.visible = false;
      this.rain.visible = false;
    }
    return !over;
  }

  dispose(): void {
    for (const m of [this.cloud, this.bow, this.rain]) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    (this.bow.material as MeshBasicMaterial).dispose();
    (this.cloud.material as MeshBasicMaterial).dispose();
    (this.rain.material as LineBasicMaterial).dispose();
  }

  private raiseBow(ctx: SeaContext): void {
    const next = ctx.next !== null ? ctx.islands[ctx.next] : null;
    Object.assign(this.bowAt, bowPlace(ctx.boat, next ?? null));
    this.bowT = 0;
    this.side = -1;
    this.bow.visible = true;
    this.bow.position.set(this.bowAt.x, WATER_Y, this.bowAt.z);
    this.bow.rotation.set(0, this.bowAt.yaw, 0);
    this.env.events.emit({ kind: 'spot', what: 'Rainbow', x: this.bowAt.x, z: this.bowAt.z });
    this.env.events.emit({ kind: 'toast', text: next ? 'A rainbow! It points to your next island.' : 'A rainbow!' });
  }

  private drop(i: number, y: number): void {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * RAIN_R;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    this.drops.set([x, y + 1.3, z, x - 0.12, y, z], i * 6);
  }
}
