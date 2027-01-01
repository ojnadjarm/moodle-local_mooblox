import type { Climate } from '../world/climate';
import type { Circle } from '../world/layout';

/** The sky's moods, one at a time, only to look at. */
export type WeatherKind = 'shower' | 'fog' | 'thunderhead' | 'rays';
/** The sea's phenomena, one at a time, near the boat: big waves, a storm cell, a waterspout, a sea geyser. */
export type PhenomenonKind = 'swell' | 'storm' | 'spout' | 'geyser';
/** The kid's choice in the logbook: `lots` (default) or `calm` (reduce effects: rarer, gentler, no thunderhead, no sky tint). */
export type WeatherLevel = 'lots' | 'calm';

/** Per sky mood: distance from the boat (m), its own radius (m), how long it shows (s, fades included), drift (m/s), log name. */
export const FEATURES: Readonly<Record<WeatherKind, { near: number; far: number; radius: number; seconds: number; drift: number; name: string }>> = {
  shower: { near: 180, far: 230, radius: 30, seconds: 40, drift: 1.6, name: 'Rain shower' },
  fog: { near: 260, far: 320, radius: 60, seconds: 40, drift: 1.4, name: 'Fog bank' },
  thunderhead: { near: 230, far: 280, radius: 45, seconds: 42, drift: 0.6, name: 'Thunderhead' },
  rays: { near: 160, far: 210, radius: 28, seconds: 36, drift: 0.8, name: 'Sun rays' },
};

/** Per phenomenon: metres ahead of the bow, the most it stands off the line (m), its radius (m), seconds it lasts, log name. */
export const PHENOMENA: Readonly<Record<PhenomenonKind, { ahead: readonly [number, number]; side: number; radius: number; seconds: number; name: string }>> = {
  swell: { ahead: [0, 0], side: 0, radius: 0, seconds: 26, name: 'Big waves' },
  storm: { ahead: [75, 95], side: 26, radius: 46, seconds: 42, name: 'Storm cell' },
  spout: { ahead: [95, 125], side: 16, radius: 7, seconds: 34, name: 'Waterspout' },
  geyser: { ahead: [60, 78], side: 6, radius: 6, seconds: 22, name: 'Sea geyser' },
};

/**
 * Pacing in metres sailed (FLAWS4 #4, T2683): the sky's first mood and the gap between two; the sea's first phenomenon and the
 * gap after one; how far to sail before trying again when nothing fits; calm stretches every gap; clearances (m).
 */
export const WEATHER = {
  skyFirstM: 150,
  skyGapM: [300, 500],
  seaFirstM: 250,
  seaGapM: [350, 650],
  retryM: 40,
  calmGap: 2.5,
  islandGap: 12,
  portGap: 60,
  /** A target nearer than this is on screen: nothing may stand in front of it. */
  seen: 170,
  /** Radius (m) a port and its quay take on screen. */
  portR: 16,
} as const;

/** A sky mood or a phenomenon placed on the sea: where, which way it drifts, for how long. */
export interface WeatherSpot<K extends string = WeatherKind> {
  readonly kind: K;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly seconds: number;
}
export type PhenomenonSpot = WeatherSpot<PhenomenonKind>;

type Point = { readonly x: number; readonly z: number };
type Boat = Point & { readonly yaw: number };

/** Half the horizontal view (rad) of a camera with vertical `fov` (deg) and `aspect`: 43° at 1366x768, 15° at 400x800. */
export function halfView(fov: number, aspect: number): number {
  return Math.atan(Math.tan((fov * Math.PI) / 360) * aspect);
}

/** Whether something of `radius` at `at` stands in front of `target` as seen from `from` (only while the target is on screen). */
export function hides(at: Point, radius: number, from: Point, target: Point | null): boolean {
  if (!target) return false;
  const dt = Math.hypot(target.x - from.x, target.z - from.z);
  if (dt > WEATHER.seen) return false;
  const da = Math.hypot(at.x - from.x, at.z - from.z);
  // Past the port the opaque quay draws over it.
  if (da <= radius) return true;
  if (da - radius > dt + WEATHER.portR) return false;
  const span = Math.asin(Math.min(1, radius / da)) + Math.atan(WEATHER.portR / Math.max(1, dt)) + 0.05;
  const off = Math.atan2(at.x - from.x, at.z - from.z) - Math.atan2(target.x - from.x, target.z - from.z);
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < span;
}

function clear(at: Point, radius: number, islands: readonly Circle[], ports: readonly Point[]): boolean {
  return !islands.some((c) => Math.hypot(at.x - c.x, at.z - c.z) < c.radius + radius + WEATHER.islandGap) && !ports.some((p) => Math.hypot(at.x - p.x, at.z - p.z) < radius + WEATHER.portGap);
}

/**
 * Where a sky mood of `kind` may show: in the camera's view (`half`: half the horizontal view, rad) but never dead ahead, far
 * off, never in front of the next port while it is on screen, clear of islands and ports. Null when no spot fits this time.
 */
export function placeFeature(kind: WeatherKind, boat: Boat, target: Point | null, islands: readonly Circle[], ports: readonly Point[], rand: () => number, half = 0.7): WeatherSpot | null {
  const f = FEATURES[kind];
  for (let tries = 0; tries < 16; tries++) {
    const side = rand() < 0.5 ? -1 : 1;
    const a = boat.yaw + side * (0.25 + rand() * 0.35) * half;
    const d = f.near + rand() * (f.far - f.near);
    const at = { x: boat.x + Math.sin(a) * d, z: boat.z + Math.cos(a) * d };
    if (hides(at, f.radius, boat, target) || !clear(at, f.radius, islands, ports)) continue;
    // Drifts slowly across the view, outward.
    return { kind, ...at, yaw: a + side * Math.PI * 0.5, seconds: f.seconds };
  }
  return null;
}

/**
 * Where a phenomenon of `kind` may happen: big waves round the boat, rolling the way it sails; the others ahead of the bow, a
 * little off the line and inside the view, never in front of the next port, clear of islands and ports. Null when none fits.
 */
export function placePhenomenon(kind: PhenomenonKind, boat: Boat, target: Point | null, islands: readonly Circle[], ports: readonly Point[], rand: () => number, half = 0.7): PhenomenonSpot | null {
  const p = PHENOMENA[kind];
  const side = rand() < 0.5 ? -1 : 1;
  if (kind === 'swell') return { kind, x: boat.x, z: boat.z, yaw: boat.yaw + side * (0.2 + rand() * 0.4), seconds: p.seconds };
  for (let tries = 0; tries < 16; tries++) {
    const s = tries % 2 ? -side : side;
    const ahead = p.ahead[0] + rand() * (p.ahead[1] - p.ahead[0]);
    const off = Math.min(p.side * (0.4 + rand() * 0.6), Math.tan(half * 0.75) * ahead);
    const c = Math.cos(boat.yaw);
    const n = Math.sin(boat.yaw);
    const at = { x: boat.x + n * ahead - c * off * s, z: boat.z + c * ahead + n * off * s };
    if (hides(at, p.radius, boat, target) || !clear(at, p.radius, islands, ports)) continue;
    // Drifts across the line, toward it.
    return { kind, ...at, yaw: boat.yaw - s * Math.PI * 0.5, seconds: p.seconds };
  }
  return null;
}

/** What the plan reads each frame. */
export interface PlanNow {
  readonly afloat: boolean;
  /** Something else holds the stage (another sea moment, a port's quiet, for the sky: the storm's own sky). */
  readonly busy: boolean;
  /** Metres sailed this frame. */
  readonly moved: number;
  readonly boat: Boat;
  readonly target: Point | null;
  readonly islands: readonly Circle[];
  readonly ports: readonly Point[];
  /** Half the horizontal view (rad). */
  readonly half?: number;
  /** What the world's weather allows out at sea; absent: everything. */
  readonly fits?: (kind: WeatherKind | PhenomenonKind) => boolean;
}

/** What the sea may show under the weather over the islands, so that they never say two things: no sun rays or warm showers in the cold, neither sun rays nor rainbows in the dark, no blue-sky moods under closed clouds. */
export function fitsClimate(kind: WeatherKind | PhenomenonKind, c: Pick<Climate, 'now' | 'cold' | 'season'>): boolean {
  const { cloud, wind, dark } = c.now;
  if (kind === 'rays') return !c.cold && cloud < 0.5 && dark < 0.2;
  if (kind === 'shower') return dark < 0.3 && c.season !== 'winter' && !c.cold && cloud < 0.6;
  if (kind === 'thunderhead') return c.season !== 'winter' && !c.cold && (cloud >= 0.2 || c.season === 'summer');
  if (kind === 'fog') return wind < 0.75;
  return kind !== 'storm' || (c.season !== 'winter' && !c.cold);
}

const SKY_KINDS: readonly WeatherKind[] = ['shower', 'fog', 'rays', 'thunderhead'];
const SEA_KINDS: readonly PhenomenonKind[] = ['swell', 'spout', 'geyser', 'storm'];

/**
 * The one timetable for the sky and the sea, paced by metres sailed: a sky mood now and then (it may overlap a phenomenon),
 * a sea phenomenon rarely (one at a time, after a long stretch of open water, never while another moment runs or near a
 * port); `calm` stretches every gap and skips the thunderhead; `demo` stops both (the Demo plays them itself). Pure.
 */
export class WeatherPlan {
  running: WeatherSpot | null = null;
  sea: PhenomenonSpot | null = null;
  demo = false;
  private wait: number = WEATHER.skyFirstM;
  private seaWait: number = WEATHER.seaFirstM;
  private last: WeatherKind | null = null;
  private bag: PhenomenonKind[] = [];

  constructor(
    private readonly rand: () => number,
    public level: WeatherLevel = 'lots',
  ) {}

  /** Sky: advances one frame; returns a mood to start now, or null. */
  step(_dt: number, now: PlanNow): WeatherSpot | null {
    if (this.demo || this.running || !now.afloat) return null;
    this.wait -= now.moved;
    if (this.wait > 0 || now.busy) return null;
    const kinds = SKY_KINDS.filter((k) => k !== this.last && (this.level === 'lots' || k !== 'thunderhead') && (now.fits?.(k) ?? true));
    const kind = kinds[Math.floor(this.rand() * kinds.length)];
    const spot = kind && placeFeature(kind, now.boat, now.target, now.islands, now.ports, this.rand, now.half);
    if (!spot) {
      this.wait = WEATHER.retryM;
      return null;
    }
    this.running = spot;
    this.last = kind;
    return spot;
  }

  /** The running sky mood is over: the next waits a full gap. */
  end(): void {
    this.running = null;
    this.wait = this.gap(WEATHER.skyGapM);
  }

  /** Sea: advances one frame; returns a phenomenon to start now, or null. Kinds come from a shuffled bag (no repeat till all showed). */
  stepSea(now: PlanNow): PhenomenonSpot | null {
    if (this.demo || this.sea || !now.afloat) return null;
    this.seaWait -= now.moved;
    if (this.seaWait > 0 || now.busy) return null;
    if (!this.bag.length) this.bag = shuffle([...SEA_KINDS], this.rand);
    const kind = this.bag[this.bag.length - 1]!;
    const spot = (now.fits?.(kind) ?? true) && placePhenomenon(kind, now.boat, now.target, now.islands, now.ports, this.rand, now.half);
    if (!spot) {
      this.seaWait = WEATHER.retryM;
      // One the weather has no room for lets the others go first.
      if (now.fits?.(kind) === false) this.bag.unshift(this.bag.pop()!);
      return null;
    }
    this.bag.pop();
    this.sea = spot;
    return spot;
  }

  /** The running phenomenon is over: the next waits a long stretch. */
  endSea(): void {
    this.sea = null;
    this.seaWait = this.gap(WEATHER.seaGapM);
  }

  private gap([lo, hi]: readonly [number, number] | readonly number[]): number {
    return (lo! + this.rand() * (hi! - lo!)) * (this.level === 'calm' ? WEATHER.calmGap : 1);
  }
}

function shuffle<T>(a: T[], rand: () => number): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** The sky's slow time-of-day tint: weight 0..1 of palette `index` at `t` seconds (lots); calm keeps the plain sky. */
export function skyTint(t: number, level: WeatherLevel): { weight: number; index: number } {
  if (level === 'calm') return { weight: 0, index: 0 };
  const period = 540;
  const phase = (t % period) / period;
  // Plain sky for half the cycle, then a soft rise and fall of one tint.
  const weight = phase < 0.5 ? 0 : Math.sin(((phase - 0.5) / 0.5) * Math.PI) ** 2;
  return { weight, index: Math.floor(t / period) % 3 };
}
