import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  SRGBColorSpace,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WATER_Y } from '../world/dressing';
import type { Circle } from '../world/layout';
import { seededRandom } from '../world/random';
import { SKY_UNIFORMS } from '../world/sky';
import type { SeaContext, SeaEnv, SeaSystem } from './sea-life';
import { cloudGeometry, rainbowGeometry } from './squall';
import { blocks, FEATURES, skyTint, WeatherPlan, type WeatherKind, type WeatherLevel, type WeatherSpot } from './weather-plan';

/** Seconds a feature takes to fade in and out; the share of a shower's time it rains before the rainbow may follow. */
const FADE_S = 7;
const RAIN_SHARE = 0.55;
/** How strong the sky tint gets at its peak (0..1 of the way to the tint). */
const TINT_MAX = 0.35;
/** The tints, in sRGB: golden afternoon, rosy evening, fresh morning (horizon, glow, upper sky, horizon line, far sea). */
const TINTS = [
  { skyHorizon: 0xffd8a0, skyGlow: 0xffbf6e, skyUpper: 0x9cc6ea, skyLine: 0xffe2b6, skySeaHorizon: 0xc2d8e2 },
  { skyHorizon: 0xffc8c2, skyGlow: 0xffa99e, skyUpper: 0xa9bfee, skyLine: 0xffd6cf, skySeaHorizon: 0xc6d2ea },
  { skyHorizon: 0xe2f3ff, skyGlow: 0xfff0d0, skyUpper: 0x8cc4f4, skyLine: 0xe8f6ff, skySeaHorizon: 0xb2e0f0 },
] as const;
type TintKey = keyof (typeof TINTS)[number];

/** What the weather needs to keep off the way: islands, port mouths, the next target and whether another moment runs. */
export interface WeatherWorld {
  readonly islands: readonly Circle[];
  readonly ports: readonly { x: number; z: number }[];
  target(): { x: number; z: number } | null;
  busy(): boolean;
}

/** One feature's art: placed at a spot, shown at a fade level (0..1) `t` seconds in. */
interface Art {
  readonly group: Group;
  start(spot: WeatherSpot, boat: { x: number; z: number }): void;
  update(fade: number, t: number, spot: WeatherSpot, dt: number): void;
}

/**
 * Weather just for the views: far showers with a rainbow after, drifting fog banks, a silent thunderhead with soft
 * lightning, sun rays through a cloud gap, and a slow time-of-day tint of the sky. One feature at a time, rare, off to the
 * side of the way ahead, never touching control, sound or the HUD; `calm` (logbook toggle) makes it rarer and plainer.
 */
export class Weather implements SeaSystem {
  private readonly plan: WeatherPlan;
  private readonly arts: Record<WeatherKind, Art>;
  private readonly base = new Map<TintKey, { x: number; y: number; z: number }>();
  private spot: WeatherSpot | null = null;
  private t = 0;
  private out = 0;
  private forcedTint = -1;

  constructor(
    env: SeaEnv,
    private readonly world: WeatherWorld,
    level: WeatherLevel,
    seed: number,
  ) {
    this.plan = new WeatherPlan(seededRandom(seed * 7919 + 17), level);
    this.arts = { shower: new Shower(), fog: new FogBank(), thunderhead: new Thunderhead(), rays: new Rays() };
    for (const a of Object.values(this.arts)) {
      a.group.visible = false;
      env.add(a.group);
    }
    for (const k of Object.keys(TINTS[0]) as TintKey[]) this.base.set(k, { ...SKY_UNIFORMS[k].value });
  }

  get level(): WeatherLevel {
    return this.plan.level;
  }

  set level(l: WeatherLevel) {
    this.plan.level = l;
    if (l === 'calm' && this.spot) this.out = Math.max(this.out, 0.001);
  }

  /** Dev and shots: starts `kind` now off the boat (ignoring the timetable), or holds the sky tint `kind` = 'tint-0'..'tint-2'. */
  force(kind: string, ctx: SeaContext): void {
    if (kind.startsWith('tint-')) {
      this.forcedTint = Number(kind.slice(5));
      return;
    }
    const k = kind as WeatherKind;
    if (!FEATURES[k]) return;
    const b = ctx.boat;
    const a = b.yaw + 1.2;
    const d = (FEATURES[k].near + FEATURES[k].far) / 2;
    this.begin({ kind: k, x: b.x + Math.sin(a) * d, z: b.z + Math.cos(a) * d, yaw: a + Math.PI / 2, seconds: FEATURES[k].seconds }, ctx);
  }

  update(ctx: SeaContext, dt: number): void {
    this.tint(ctx.time);
    const target = this.world.target();
    const fresh = this.plan.step(dt, { afloat: ctx.afloat, busy: this.world.busy() || ctx.quiet, boat: ctx.boat, target, islands: this.world.islands, ports: this.world.ports });
    if (fresh) this.begin(fresh, ctx);
    const s = this.spot;
    if (!s) return;
    const art = this.arts[s.kind];
    this.t += dt;
    // Landing, the calm toggle, or the feature drifting across the way ahead: fade out early.
    if (this.out === 0 && (!ctx.afloat || blocks(art.group.position, FEATURES[s.kind].radius, ctx.boat, target) || this.t > s.seconds - FADE_S)) this.out = 0.001;
    if (this.out > 0) this.out += dt;
    const fade = Math.min(1, this.t / FADE_S, Math.max(0, 1 - this.out / FADE_S));
    const drift = FEATURES[s.kind].drift * dt;
    art.group.position.x += Math.sin(s.yaw) * drift;
    art.group.position.z += Math.cos(s.yaw) * drift;
    art.update(fade, this.t, s, dt);
    if (this.out >= FADE_S) {
      art.group.visible = false;
      this.spot = null;
      this.plan.end();
    }
  }

  dispose(): void {
    for (const [k, v] of this.base) Object.assign(SKY_UNIFORMS[k].value, v);
    for (const a of Object.values(this.arts)) {
      a.group.removeFromParent();
      a.group.traverse((o) => {
        if (o instanceof Mesh) {
          (o.geometry as BufferGeometry).dispose();
          (o.material as Material).dispose();
        }
      });
    }
  }

  private begin(spot: WeatherSpot, ctx: SeaContext): void {
    if (this.spot) this.arts[this.spot.kind].group.visible = false;
    this.plan.running = spot;
    this.spot = spot;
    this.t = 0;
    this.out = 0;
    const art = this.arts[spot.kind];
    art.group.position.set(spot.x, WATER_Y, spot.z);
    art.start(spot, ctx.boat);
    art.group.visible = true;
  }

  /** Eases the shared sky colours toward this moment's tint (the haze follows: it fades to the same uniforms). */
  private tint(time: number): void {
    const { weight, index } = this.forcedTint >= 0 ? { weight: 1, index: this.forcedTint } : skyTint(time, this.plan.level);
    const w = weight * TINT_MAX;
    const to = TINTS[index % TINTS.length]!;
    for (const [k, b] of this.base) {
      const c = srgb(to[k]);
      Object.assign(SKY_UNIFORMS[k].value, { x: b.x + (c.x - b.x) * w, y: b.y + (c.y - b.y) * w, z: b.z + (c.z - b.z) * w });
    }
  }
}

const srgbCache = new Map<number, { x: number; y: number; z: number }>();
function srgb(hex: number): { x: number; y: number; z: number } {
  let v = srgbCache.get(hex);
  if (!v) {
    const c = new Color(hex).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
    v = { x: c.r, y: c.g, z: c.b };
    srgbCache.set(hex, v);
  }
  return v;
}

const unlit = (opts: { colour?: number; vertex?: boolean; add?: boolean } = {}): MeshBasicMaterial =>
  new MeshBasicMaterial({
    color: opts.colour ?? 0xffffff,
    vertexColors: opts.vertex ?? false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    side: DoubleSide,
    ...(opts.add ? { blending: AdditiveBlending } : {}),
  });

const opacity = (m: Mesh, a: number): void => {
  (m.material as MeshBasicMaterial).opacity = a;
};

/** A far rain shower: a grey cloud trailing slanted curtains of rain to the sea, then a rainbow beside it. */
class Shower implements Art {
  readonly group = new Group();
  private readonly cloud = new Mesh(cloudGeometry().scale(2, 1.7, 2), unlit({ vertex: true }));
  private readonly rain = new Mesh(curtains(), unlit({ vertex: true }));
  private readonly bow = new Mesh(rainbowGeometry().scale(1.9, 1.9, 1.9), unlit({ vertex: true }));
  constructor() {
    this.cloud.position.y = 34;
    this.group.add(this.cloud, this.rain, this.bow);
  }

  start(spot: WeatherSpot, boat: { x: number; z: number }): void {
    // The bow stands a little past the shower, facing the boat.
    const away = Math.atan2(spot.x - boat.x, spot.z - boat.z);
    this.bow.position.set(Math.sin(away) * 25, -1, Math.cos(away) * 25);
    this.bow.rotation.set(0, away, 0);
  }

  update(fade: number, t: number, spot: WeatherSpot): void {
    const rainUntil = spot.seconds * RAIN_SHARE;
    const rain = fade * Math.min(1, Math.max(0, (rainUntil + 4 - t) / 4));
    opacity(this.cloud, Math.min(fade, 0.35 + 0.65 * rain));
    opacity(this.rain, 0.55 * rain);
    this.rain.rotation.y = Math.sin(t * 0.3) * 0.05;
    const bow = fade * Math.min(1, Math.max(0, (t - rainUntil) / 5));
    opacity(this.bow, 0.42 * bow);
    this.bow.visible = bow > 0;
  }
}

/** Slanted quads from the cloud's base to the sea, grey-blue fading out downwards (vertex alpha). */
function curtains(): BufferGeometry {
  const rand = seededRandom(91);
  const pos: number[] = [];
  const col: number[] = [];
  for (let k = 0; k < 16; k++) {
    const a = rand() * Math.PI * 2;
    const r = 3 + rand() * 13;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const w = 1.2 + rand() * 1.8;
    const top = 28 + rand() * 4;
    const lean = 3 + rand() * 2;
    const quad = [[x - w, top, z], [x + w, top, z], [x + w + lean, 0, z], [x - w, top, z], [x + w + lean, 0, z], [x - w + lean, 0, z]];
    for (const p of quad) {
      pos.push(...p);
      col.push(0.62, 0.68, 0.78, p[1]! > 0 ? 0.9 : 0.15);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 4));
  return g;
}

/** A low bank of fog rolling on the water: flattened pale puffs along a line. */
class FogBank implements Art {
  readonly group = new Group();
  private readonly bank: Mesh;

  constructor() {
    const rand = seededRandom(37);
    const puffs = Array.from({ length: 13 }, (_, k) => {
      const r = 6 + rand() * 5;
      return new IcosahedronGeometry(r, 1).scale(1.6, 0.42, 1).translate((k - 6) * 6.2 + (rand() - 0.5) * 3, r * 0.2, (rand() - 0.5) * 10);
    });
    this.bank = new Mesh(mergeGeometries(puffs)!, unlit({ colour: 0xf3f6fa }));
    this.group.add(this.bank);
  }

  start(spot: WeatherSpot): void {
    this.bank.rotation.y = spot.yaw;
  }

  update(fade: number, t: number): void {
    opacity(this.bank, 0.6 * fade);
    this.bank.scale.set(1, 1 + Math.sin(t * 0.25) * 0.06, 1);
  }
}

/** A far thunderhead: a tall dark-bottomed cloud with an anvil top; soft lightning flickers inside, a bolt now and then. Silent. */
class Thunderhead implements Art {
  readonly group = new Group();
  private readonly cloud: Mesh;
  private readonly bolts: Mesh[];
  private next = 3;
  private flash = 0;
  private bolt = -1;

  constructor() {
    const parts = [
      new IcosahedronGeometry(16, 1).scale(1.3, 0.7, 1.1).translate(0, 22, 0),
      new IcosahedronGeometry(13, 1).scale(1, 1, 0.9).translate(3, 36, -2),
      new IcosahedronGeometry(11, 1).translate(-6, 46, 2),
      new IcosahedronGeometry(9, 1).scale(1.3, 0.8, 1).translate(1, 54, 0),
      new IcosahedronGeometry(14, 1).scale(2.2, 0.38, 1.6).translate(5, 59, 0),
    ];
    const g = mergeGeometries(parts)!;
    const p = g.getAttribute('position');
    const low = new Color(0x6a7386);
    const high = new Color(0xe6e9ef);
    const c = new Color();
    const cols: number[] = [];
    for (let i = 0; i < p.count; i++) cols.push(...c.copy(low).lerp(high, Math.min(1, Math.max(0, (p.getY(i) - 12) / 48))).toArray());
    g.setAttribute('color', new Float32BufferAttribute(cols, 3));
    this.cloud = new Mesh(g, unlit({ vertex: true }));
    this.bolts = [0, 1, 2].map((k) => new Mesh(boltGeometry(seededRandom(k * 13 + 5)), unlit({ colour: 0xfff6c8 })));
    this.group.add(this.cloud, ...this.bolts);
  }

  start(spot: WeatherSpot, boat: { x: number; z: number }): void {
    this.next = 3;
    this.flash = 0;
    const face = Math.atan2(boat.x - spot.x, boat.z - spot.z);
    for (const b of this.bolts) b.rotation.y = face;
  }

  update(fade: number, _t: number, _s: WeatherSpot, dt: number): void {
    this.next -= dt;
    if (this.next <= 0 && fade > 0.6) {
      this.flash = 0.22;
      this.bolt = Math.random() < 0.5 ? Math.floor(Math.random() * this.bolts.length) : -1;
      this.next = 3 + Math.random() * 5;
    }
    this.flash = Math.max(0, this.flash - dt);
    const lit = this.flash > 0 ? 1 + 0.5 * Math.abs(Math.sin(this.flash * 60)) : 1;
    (this.cloud.material as MeshBasicMaterial).color.setScalar(lit);
    opacity(this.cloud, 0.95 * fade);
    this.bolts.forEach((b, k) => {
      b.visible = this.flash > 0.08 && k === this.bolt;
      opacity(b, 0.9 * fade);
    });
  }
}

/** A thin zigzag bolt from a thunderhead's base (y 16) down to the sea. */
function boltGeometry(rand: () => number): BufferGeometry {
  const pts: [number, number][] = [[(rand() - 0.5) * 8, 16]];
  for (let y = 13; y > 0; y -= 2.6) pts.push([pts[pts.length - 1]![0] + (rand() - 0.5) * 4, Math.max(0, y)]);
  pts.push([pts[pts.length - 1]![0] + (rand() - 0.5) * 2, 0]);
  const pos: number[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i]!;
    const [bx, by] = pts[i + 1]!;
    const w = 0.35 * (1 - i / pts.length) + 0.12;
    pos.push(ax - w, ay, 0, ax + w, ay, 0, bx + w, by, 0, ax - w, ay, 0, bx + w, by, 0, bx - w, by, 0);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  return g;
}

/** Sun rays: a bright cloud with soft shafts of light slanting from its gap down to the sea. */
class Rays implements Art {
  readonly group = new Group();
  private readonly cloud = new Mesh(cloudGeometry().scale(1.8, 1.2, 1.8), unlit({ vertex: true }));
  private readonly shafts: Mesh[];

  constructor() {
    this.cloud.position.y = 40;
    const rand = seededRandom(23);
    this.shafts = Array.from({ length: 5 }, (_, k) => {
      const m = new Mesh(shaftGeometry(1.4 + rand(), 4 + rand() * 2.5), unlit({ vertex: true, add: true }));
      m.position.set((k - 2) * 5 + (rand() - 0.5) * 2, 38, (rand() - 0.5) * 6);
      m.rotation.set(0.12, rand() * Math.PI, 0.22);
      return m;
    });
    this.group.add(this.cloud, ...this.shafts);
  }

  start(spot: WeatherSpot): void {
    this.group.rotation.y = spot.yaw;
  }

  update(fade: number, t: number): void {
    opacity(this.cloud, 0.9 * fade);
    this.shafts.forEach((m, k) => opacity(m, fade * (0.05 + 0.03 * Math.sin(t * 0.5 + k * 1.7))));
  }
}

/** An open cone of light 40 m long hanging down from y 0, warm at the top and fading out before the sea (vertex alpha). */
function shaftGeometry(top: number, bottom: number): BufferGeometry {
  const g = new CylinderGeometry(top, bottom, 40, 6, 4, true).translate(0, -20, 0);
  const p = g.getAttribute('position');
  const cols: number[] = [];
  for (let i = 0; i < p.count; i++) cols.push(1, 0.95, 0.78, Math.max(0, 1 + p.getY(i) / 34));
  return g.setAttribute('color', new Float32BufferAttribute(cols, 4));
}
