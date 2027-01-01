import { BufferGeometry, Color, SRGBColorSpace, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, type DirectionalLight, type HemisphereLight, type PerspectiveCamera } from 'three';
import { climate, smooth } from '../world/climate';
import { DAYLIGHT, discHeight, LIGHT_AT, UNLIT, paintSky, SKY_KEYS, srgb, type SkyNow } from '../world/climate-look';
import { WATER_Y } from '../world/dressing';
import type { Circle } from '../world/layout';
import { seededRandom } from '../world/random';
import { SKY_UNIFORMS } from '../world/sky';
import type { SeaContext, SeaEnv, SeaSystem } from './sea-life';
import { rainbowGeometry } from './squall';
import { boltGeometry, curtains, freeAll, litCloud, opacity, puffRing, shaftGeometry, unlit, type Puff } from './weather-art';
import { FEATURES, fitsClimate, halfView, hides, skyTint, WeatherPlan, type WeatherKind, type WeatherLevel, type WeatherSpot } from './weather-plan';

/** Seconds a mood takes to fade in and out; the share of a shower's time it rains; when its rainbow comes out (s). */
const FADE_S = 3.5;
const RAIN_SHARE = 0.5;
const BOW_AT = 4;
type Tint = Readonly<Partial<Record<(typeof SKY_KEYS)[number], number>>>;
/** How strong the sky tint gets at its peak (0..1 of the way to the tint), and how fast a held tint eases (1/s). */
const TINT_MAX = 0.6;
const TINT_EASE = 0.5;
/** The tints, in sRGB: golden afternoon, rosy evening, fresh morning (horizon, glow, upper sky, horizon line, far sea). */
const TINTS: readonly Tint[] = [
  { horizon: 0xffd8a0, glow: 0xffbf6e, upper: 0x9cc6ea, line: 0xffe2b6, seaHorizon: 0xc2d8e2 },
  { horizon: 0xffc8c2, glow: 0xffa99e, upper: 0xa9bfee, line: 0xffd6cf, seaHorizon: 0xc6d2ea },
  { horizon: 0xe2f3ff, glow: 0xfff0d0, upper: 0x8cc4f4, line: 0xe8f6ff, seaHorizon: 0xb2e0f0 },
];
/** A storm's sky: slate horizon and far sea, no warm glow. */
const STORM: Tint = { horizon: 0x8794a6, glow: 0x8f98a8, upper: 0x5d6b80, line: 0x9aa5b4, seaHorizon: 0x6f7f92 };
/** The darkest a storm takes the sun and the sky light (share kept), and a lightning flash's lift. */
const STORM_LIGHT = 0.5;
/** The sky's uniform of each colour. */
const UNIFORM = { zenith: 'skyZenith', upper: 'skyUpper', horizon: 'skyHorizon', glow: 'skyGlow', line: 'skyLine', seaHorizon: 'skySeaHorizon', sea: 'skySea' } as const;
export const TINT_NAMES = ['Golden afternoon', 'Rosy evening', 'Fresh morning'] as const;

/** What the weather needs to keep off the way: islands, port mouths, the next target and whether the sky is taken. */
export interface WeatherWorld {
  readonly islands: readonly Circle[];
  readonly ports: readonly { x: number; z: number }[];
  target(): { x: number; z: number } | null;
  busy(): boolean;
}

/** The scene's two lights: the climate colours them, a storm dims and a flash lifts them. */
export interface SkyLights {
  readonly sun: DirectionalLight;
  readonly hemi: HemisphereLight;
}

/** One mood's art: placed at a spot, shown at a fade level (0..1) `t` seconds in. */
interface Art {
  readonly group: Group;
  start(spot: WeatherSpot, boat: { x: number; z: number }, calm: boolean): void;
  update(fade: number, t: number, spot: WeatherSpot, dt: number): void;
}

/**
 * The sky: the climate's colours and light (`paintSky`), and out at sea one mood at a time (a shower with its rainbow, a fog bank, a thunderhead, sun rays) standing in the camera's view
 * but never in front of the next port, a slow time-of-day tint, and the storm's dark sky and flashes when the sea asks
 * (`darken`, `flash`). Never touches control or the HUD; `calm` (reduce effects) makes it rarer and plainer.
 */
export class Weather implements SeaSystem {
  readonly plan: WeatherPlan;
  /** The Demo runs: no journal lines. */
  silent = false;
  private readonly arts: Record<WeatherKind, Art>;
  private readonly now: SkyNow = new Float64Array(32);
  private spot: WeatherSpot | null = null;
  private t = 0;
  private out = 0;
  private forced = false;
  private held = -1;
  private heldW = 0;
  private storm = 0;
  private flashK = 0;
  private readonly was = { x: NaN, z: NaN };

  constructor(
    private readonly env: SeaEnv,
    private readonly world: WeatherWorld,
    level: WeatherLevel,
    seed: number,
    private readonly lights?: SkyLights,
  ) {
    this.plan = new WeatherPlan(seededRandom(seed * 7919 + 17), level);
    this.arts = { shower: new Shower(), fog: new FogBank(), thunderhead: new Thunderhead(), rays: new Rays() };
    for (const [k, a] of Object.entries(this.arts)) {
      a.group.visible = false;
      a.group.name = `weather-${k}`;
      env.add(a.group);
    }
  }

  get level(): WeatherLevel {
    return this.plan.level;
  }

  set level(l: WeatherLevel) {
    this.plan.level = l;
    if (l === 'calm' && this.spot) this.out = Math.max(this.out, 0.001);
  }

  /** The running mood, if any. */
  get running(): WeatherKind | null {
    return this.spot?.kind ?? null;
  }

  /** Holds sky tint `index` (eased in), or lets go of a held tint with null; the running mood is left alone. */
  hold(index: number | null): void {
    this.held = index ?? -1;
  }

  /** How dark a storm makes the sky this frame (0..1); the biggest ask wins. */
  darken(w: number): void {
    this.storm = Math.max(this.storm, w);
  }

  /** A lightning flash lighting sky and sea (`k` 0..1). */
  flash(k: number): void {
    this.flashK = Math.max(this.flashK, k);
  }

  /**
   * Starts `kind` now in view of the boat (ignoring the timetable); 'tint-0'..'tint-2' holds a sky tint, 'clear' lets go of a
   * held tint and fades the running mood.
   */
  force(kind: string, ctx: SeaContext): void {
    if (kind === 'clear') {
      this.held = -1;
      if (this.spot) this.out = Math.max(this.out, 0.001);
      return;
    }
    if (kind.startsWith('tint-')) {
      this.held = Number(kind.slice(5));
      return;
    }
    const k = kind as WeatherKind;
    const f = FEATURES[k];
    if (!f) return;
    const b = ctx.boat;
    const half = view(ctx);
    const a = b.yaw + half * 0.45;
    const d = (f.near + f.far) / 2;
    this.begin({ kind: k, x: b.x + Math.sin(a) * d, z: b.z + Math.cos(a) * d, yaw: a + Math.PI / 2, seconds: f.seconds }, ctx);
    this.forced = true;
  }

  update(ctx: SeaContext, dt: number): void {
    const moved = Number.isNaN(this.was.x) ? 0 : Math.hypot(ctx.boat.x - this.was.x, ctx.boat.z - this.was.z);
    this.was.x = ctx.boat.x;
    this.was.z = ctx.boat.z;
    this.sky(ctx.time, dt);
    const target = this.world.target();
    const fresh = this.plan.step(dt, { afloat: ctx.afloat, busy: this.world.busy() || ctx.quiet || this.storm > 0.05, moved, boat: ctx.boat, target, islands: this.world.islands, ports: this.world.ports, half: view(ctx), fits: (k) => fitsClimate(k, climate) });
    this.storm = 0;
    if (fresh) this.begin(fresh, ctx);
    const s = this.spot;
    if (!s) return;
    const art = this.arts[s.kind];
    this.t += dt;
    // Landing, a rare moment, the calm toggle, weather it has no place in, or the mood drifting in front of the next port: fade out early.
    if (this.out === 0 && (!ctx.afloat || this.world.busy() || (!this.forced && !fitsClimate(s.kind, climate)) || hides(art.group.position, FEATURES[s.kind].radius, ctx.boat, target) || this.t > s.seconds - FADE_S)) this.out = 0.001;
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
    for (const a of Object.values(this.arts)) {
      a.group.removeFromParent();
      freeAll(a.group);
    }
  }

  private begin(spot: WeatherSpot, ctx: SeaContext): void {
    if (this.spot) this.arts[this.spot.kind].group.visible = false;
    this.plan.running = spot;
    this.spot = spot;
    this.forced = false;
    this.t = 0;
    this.out = 0;
    const art = this.arts[spot.kind];
    art.group.position.set(spot.x, WATER_Y, spot.z);
    art.start(spot, ctx.boat, this.plan.level === 'calm');
    art.group.visible = true;
    if (!this.silent) this.env.events.emit({ kind: 'spot', what: FEATURES[spot.kind].name, x: spot.x, z: spot.z });
  }

  /** Paints the shared sky: the climate's, towards this moment's tint while it is clear, then towards the storm's slate; lights the scene to match. */
  private sky(time: number, dt: number): void {
    const now = paintSky(climate, this.now);
    const night = smooth(climate.seen.dark);
    const auto = skyTint(time, this.plan.level);
    this.heldW += ((this.held >= 0 ? 1 : 0) - this.heldW) * Math.min(1, dt * TINT_EASE * 2);
    const index = this.held >= 0 || this.heldW > 0.02 ? Math.max(0, this.held) : auto.index;
    const w = Math.max(auto.weight, this.heldW) * TINT_MAX * (1 - smooth(climate.seen.cloud)) * (1 - night);
    const to = TINTS[index % TINTS.length]!;
    const storm = this.storm * (this.plan.level === 'calm' ? 0.6 : 0.85);
    const flash = this.flashK;
    SKY_KEYS.forEach((key, i) => {
      const v = SKY_UNIFORMS[UNIFORM[key]].value;
      const [tint, slate] = [to[key], STORM[key]];
      const part = (k: 0 | 1 | 2): number => {
        let x = now[i * 3 + k]!;
        if (tint !== undefined) x += (srgb(tint)[k] - x) * w;
        if (slate !== undefined) x += (srgb(slate)[k] * (1 - 0.6 * night) - x) * storm;
        return Math.min(1, x + (slate !== undefined ? flash * (k === 2 ? 0.55 : 0.5) : 0));
      };
      v.x = part(0);
      v.y = part(1);
      v.z = part(2);
    });
    const keep = 1 - (1 - STORM_LIGHT) * storm;
    DAYLIGHT.value = keep * (1 - 0.1 * smooth(climate.seen.cloud)) * (1 - 0.5 * night);
    const up = discHeight(climate.seen.dark);
    const disc = SKY_UNIFORMS.skySun.value;
    const flat = Math.cos(up) / Math.hypot(disc.x, disc.z);
    Object.assign(disc, { x: disc.x * flat, y: Math.sin(up), z: disc.z * flat });
    if (this.lights) {
      const { sun, hemi } = this.lights;
      sun.color.setRGB(now[LIGHT_AT.sun]!, now[LIGHT_AT.sun + 1]!, now[LIGHT_AT.sun + 2]!, SRGBColorSpace);
      hemi.color.setRGB(now[LIGHT_AT.hemi]!, now[LIGHT_AT.hemi + 1]!, now[LIGHT_AT.hemi + 2]!, SRGBColorSpace);
      hemi.groundColor.setRGB(now[LIGHT_AT.ground]!, now[LIGHT_AT.ground + 1]!, now[LIGHT_AT.ground + 2]!, SRGBColorSpace);
      sun.intensity = now[LIGHT_AT.sunK]! * keep * (1 + flash * 0.6);
      hemi.intensity = now[LIGHT_AT.hemiK]! * keep * (1 + flash * 1.4);
    }
    this.flashK = Math.max(0, this.flashK - dt * 6);
  }
}

/** Half the camera's horizontal view (rad). */
export function view(ctx: SeaContext): number {
  const c = ctx.camera as PerspectiveCamera;
  return c.isPerspectiveCamera ? halfView(c.fov, c.aspect) : 0.7;
}

/** A rain shower: a big grey-bottomed cloud trailing slanted curtains of rain to the sea, then a rainbow arching beside it. */
class Shower implements Art {
  readonly group = new Group();
  private readonly cloud = new Mesh(litCloud([...puffRing(9, 27, 22, 11, 41), [0, 31, 0, 13, 1.3, 0.7, 1.2]], { base: 22, top: 39, low: 0x8a94a8, high: 0xf2f5fa }), unlit({ vertex: true }));
  private readonly rain = new Mesh(curtains(26, 22, 23, 91), unlit({ vertex: true }));
  private readonly bow = new Mesh(rainbowGeometry().scale(2.2, 2.2, 2.2), unlit({ vertex: true }));
  private calm = false;

  constructor() {
    this.group.add(this.cloud, this.rain, this.bow);
  }

  start(spot: WeatherSpot, boat: { x: number; z: number }, calm: boolean): void {
    this.calm = calm;
    // The bow stands beside the shower, nearer the boat's side, facing the boat.
    const to = Math.atan2(boat.x - spot.x, boat.z - spot.z);
    this.bow.position.set(Math.sin(to) * 20 + Math.cos(to) * 34, -1, Math.cos(to) * 20 - Math.sin(to) * 34);
    this.bow.rotation.set(0, to + Math.PI, 0);
  }

  update(fade: number, t: number, spot: WeatherSpot): void {
    const rainUntil = spot.seconds * RAIN_SHARE;
    const rain = fade * Math.min(1, Math.max(0, (rainUntil + 4 - t) / 4));
    opacity(this.cloud, Math.min(fade, 0.55 + 0.45 * rain) * 0.95);
    opacity(this.rain, (this.calm ? 0.45 : 0.7) * rain);
    this.rain.rotation.y = Math.sin(t * 0.3) * 0.05;
    // A sun-shower: the bow comes out a few seconds in, while it still rains.
    const bow = fade * Math.min(1, Math.max(0, (t - BOW_AT) / 4));
    opacity(this.bow, 0.6 * bow);
    this.bow.visible = bow > 0;
  }
}

/**
 * A wall of mist `length` m long seen broadside: a low-poly ragged top, thick at the sea and fading to nothing upward and at
 * both ends (vertex alpha), bending a little along its length.
 */
function mistWall(length: number, height: number, seed: number, colour: readonly [number, number, number]): BufferGeometry {
  const rand = seededRandom(seed);
  const n = 18;
  const pos: number[] = [];
  const col: number[] = [];
  const rows = Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n;
    const end = Math.min(1, Math.min(u, 1 - u) / 0.22);
    const h = height * (0.55 + 0.45 * rand()) * (0.4 + 0.6 * end);
    return { x: (u - 0.5) * length, z: Math.sin(u * 4 + seed) * 5, h, a: end * end * (3 - 2 * end) };
  });
  const v = (r: (typeof rows)[number], y: number, a: number): void => {
    pos.push(r.x, y, r.z);
    col.push(...colour, a);
  };
  for (let i = 0; i < n; i++) {
    const p = rows[i]!;
    const q = rows[i + 1]!;
    // Two bands per column: sea to half height (thick), half height to the ragged top (fading out).
    for (const [lo, hi, alo, ahi] of [[0, 0.45, 0.95, 0.75], [0.45, 1, 0.75, 0]] as const) {
      v(p, p.h * lo, p.a * alo), v(q, q.h * lo, q.a * alo), v(q, q.h * hi, q.a * ahi);
      v(p, p.h * lo, p.a * alo), v(q, q.h * hi, q.a * ahi), v(p, p.h * hi, p.a * ahi);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 4));
  return g;
}

/** Mist colours, front wall to back. */
const MIST: readonly (readonly [number, number, number])[] = [[0.97, 0.98, 1], [0.9, 0.93, 0.96], [0.82, 0.87, 0.92]];

/** A fog bank rolling over the water: three walls of mist one behind the other, breathing and sliding past each other. */
class FogBank implements Art {
  readonly group = new Group();
  private readonly layers = [0, 1, 2].map(
    (l) => new Mesh(mistWall(120 - l * 15, 20 + l * 5, 37 + l * 11, MIST[l]!), unlit({ vertex: true })),
  );

  constructor() {
    this.layers.forEach((m, l) => (m.position.z = (l - 1) * 14));
    this.group.add(...this.layers);
  }

  start(spot: WeatherSpot): void {
    // Broadside to the boat: the walls run across the line of sight.
    this.group.rotation.y = spot.yaw + Math.PI / 2;
  }

  update(fade: number, t: number): void {
    this.layers.forEach((m, l) => {
      opacity(m, (0.85 - l * 0.15) * fade);
      m.position.x = Math.sin(t * 0.12 + l * 2) * 4;
      m.scale.set(1, 1 + Math.sin(t * 0.25 + l) * 0.1, 1);
    });
  }
}

/**
 * A thunderhead (cumulonimbus): a dark flat base over a grey rain shaft, a billowing sunlit tower that builds as it fades in,
 * and a wide anvil top spreading ahead of it; lightning lights it from inside and forks to the sea now and then. Silent.
 */
class Thunderhead implements Art {
  readonly group = new Group();
  private readonly tower = new Group();
  private readonly cloud: Mesh;
  /** Its own, for lightning lights it up from inside. */
  private readonly paint = new Color();
  private readonly shaft = new Mesh(curtains(18, 16, 20, 57, [0.42, 0.46, 0.55]), unlit({ vertex: true }));
  private readonly bolts: Mesh[];
  private next = 3;
  private glow = 0;
  private bolt = -1;
  private calm = false;

  constructor() {
    const rand = seededRandom(71);
    const puffs: Puff[] = [
      // The base: wide, low, dark below.
      ...puffRing(9, 24, 26, 15, 3, 0.55),
      // The tower: stacked, narrowing, a little lean.
      ...Array.from({ length: 7 }, (_, k) => [(rand() - 0.5) * 8 + k * 0.8, 34 + k * 8, (rand() - 0.5) * 8, 15 - k * 0.6, 1, 0.85, 1] as const),
      ...Array.from({ length: 6 }, (_, k) => [(rand() - 0.5) * 18, 40 + k * 7, (rand() - 0.5) * 14, 9 + rand() * 3, 1, 0.9, 1] as const),
      // The anvil: a flat wide shelf, overhanging forward (+x).
      ...Array.from({ length: 7 }, (_, k) => [-14 + k * 8 + (rand() - 0.5) * 4, 92 + (rand() - 0.5) * 3, (rand() - 0.5) * 18, 13 + rand() * 4, 1.7, 0.32, 1.3] as const),
    ];
    this.cloud = new Mesh(litCloud(puffs, { base: 18, top: 98, low: 0x4d5668, high: 0xf4f6fa }), unlit({ vertex: true }));
    (this.cloud.material as MeshBasicMaterial).color = this.paint;
    this.tower.add(this.cloud);
    this.bolts = [0, 1, 2].map((k) => new Mesh(boltGeometry(seededRandom(k * 13 + 5), 20, 0.7), unlit({ colour: 0xfff6c8 })));
    this.bolts.forEach((b, k) => b.position.set((k - 1) * 12, 0, 0));
    this.group.add(this.tower, this.shaft, ...this.bolts);
  }

  start(spot: WeatherSpot, boat: { x: number; z: number }, calm: boolean): void {
    this.calm = calm;
    this.next = 2;
    this.glow = 0;
    const face = Math.atan2(boat.x - spot.x, boat.z - spot.z);
    for (const b of this.bolts) b.rotation.y = face;
    // The anvil spreads across the view.
    this.tower.rotation.y = face + Math.PI / 2;
  }

  update(fade: number, t: number, _s: WeatherSpot, dt: number): void {
    this.next -= dt;
    if (this.next <= 0 && fade > 0.6) {
      this.glow = 0.35;
      this.bolt = !this.calm && Math.random() < 0.6 ? Math.floor(Math.random() * this.bolts.length) : -1;
      this.next = 2.5 + Math.random() * 4;
    }
    this.glow = Math.max(0, this.glow - dt);
    const flick = this.glow > 0 ? (this.calm ? 0.3 : 0.8) * Math.abs(Math.sin(this.glow * 40)) : 0;
    this.paint.copy(UNLIT).multiplyScalar(1 + flick);
    // It builds: the tower rises as it fades in.
    this.tower.scale.set(1, 0.7 + 0.3 * Math.min(1, t / 10), 1);
    opacity(this.cloud, 0.97 * fade);
    opacity(this.shaft, 0.55 * fade);
    this.bolts.forEach((b, k) => {
      b.visible = this.glow > 0.12 && k === this.bolt;
      opacity(b, 0.95 * fade);
    });
  }
}

/** Sun rays: a bright cloud with soft shafts of light slanting from its gap down to the sea. */
class Rays implements Art {
  readonly group = new Group();
  private readonly cloud = new Mesh(litCloud([...puffRing(8, 44, 20, 10, 23), [0, 47, 0, 11, 1.4, 0.6, 1.2]], { base: 40, top: 54, low: 0xc9d2e0, high: 0xffffff }), unlit({ vertex: true }));
  private readonly shafts: Mesh[];

  constructor() {
    const rand = seededRandom(23);
    this.shafts = Array.from({ length: 6 }, (_, k) => {
      const m = new Mesh(shaftGeometry(2 + rand() * 1.5, 6 + rand() * 3, 46), unlit({ vertex: true, add: true }));
      m.position.set((k - 2.5) * 6 + (rand() - 0.5) * 2, 42, (rand() - 0.5) * 8);
      m.rotation.set(0.12, rand() * Math.PI, 0.22);
      return m;
    });
    this.group.add(this.cloud, ...this.shafts);
  }

  start(spot: WeatherSpot): void {
    this.group.rotation.y = spot.yaw;
  }

  update(fade: number, t: number): void {
    opacity(this.cloud, 0.95 * fade);
    this.shafts.forEach((m, k) => opacity(m, fade * (0.14 + 0.06 * Math.sin(t * 0.5 + k * 1.7))));
  }
}
