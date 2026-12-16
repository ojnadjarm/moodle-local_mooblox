import type { Circle } from '../world/layout';

/** The weather features, one at a time, all far off and only to look at. */
export type WeatherKind = 'shower' | 'fog' | 'thunderhead' | 'rays';
/** The kid's choice in the logbook: `lots` (default) or `calm` (rarer, no thunderhead, no sky tint). */
export type WeatherLevel = 'lots' | 'calm';

/** Per feature: distance from the boat (m), its own radius (m), how long it shows (s, fades included) and its drift (m/s). */
export const FEATURES: Readonly<Record<WeatherKind, { near: number; far: number; radius: number; seconds: number; drift: number }>> = {
  shower: { near: 170, far: 230, radius: 16, seconds: 46, drift: 1.6 },
  fog: { near: 120, far: 165, radius: 40, seconds: 55, drift: 1.1 },
  thunderhead: { near: 270, far: 330, radius: 24, seconds: 48, drift: 0.6 },
  rays: { near: 150, far: 210, radius: 18, seconds: 40, drift: 0.8 },
};

/** Seconds afloat before the first feature, the quiet between two (lots; calm multiplies it), and the clear angle (rad). */
export const WEATHER = { firstS: 30, gapS: [55, 95], calmGap: 2.5, clear: 0.42, islandGap: 12, portGap: 60 } as const;

/** A feature placed on the sea: where, which way it drifts, for how long. */
export interface WeatherSpot {
  readonly kind: WeatherKind;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly seconds: number;
}

type Point = { readonly x: number; readonly z: number };

/** Whether a feature of `radius` at `at` stands across the line from `from` to `target` (or within the clear angle of it). */
export function blocks(at: Point, radius: number, from: Point, target: Point | null): boolean {
  if (!target) return false;
  const d = Math.hypot(at.x - from.x, at.z - from.z);
  if (d <= radius) return true;
  const span = Math.asin(Math.min(1, radius / d)) + WEATHER.clear;
  const off = Math.atan2(at.x - from.x, at.z - from.z) - Math.atan2(target.x - from.x, target.z - from.z);
  return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < span;
}

/**
 * Where a feature of `kind` may show: off to the side of the way to `target` (the next port, else the bow), far off,
 * clear of every island and port. Null when no spot fits this time.
 */
export function placeFeature(kind: WeatherKind, boat: Point & { readonly yaw: number }, target: Point | null, islands: readonly Circle[], ports: readonly Point[], rand: () => number): WeatherSpot | null {
  const f = FEATURES[kind];
  const ahead = target ? Math.atan2(target.x - boat.x, target.z - boat.z) : boat.yaw;
  const aim = target ?? { x: boat.x + Math.sin(ahead) * 100, z: boat.z + Math.cos(ahead) * 100 };
  for (let tries = 0; tries < 16; tries++) {
    const side = rand() < 0.5 ? -1 : 1;
    const a = ahead + side * (1.0 + rand() * 1.6);
    const d = f.near + rand() * (f.far - f.near);
    const at = { x: boat.x + Math.sin(a) * d, z: boat.z + Math.cos(a) * d };
    if (blocks(at, f.radius, boat, aim)) continue;
    if (islands.some((c) => Math.hypot(at.x - c.x, at.z - c.z) < c.radius + f.radius + WEATHER.islandGap)) continue;
    if (ports.some((p) => Math.hypot(at.x - p.x, at.z - p.z) < f.radius + WEATHER.portGap)) continue;
    // Drifts across the view, away from the way ahead.
    return { kind, ...at, yaw: a + side * Math.PI * 0.5, seconds: f.seconds };
  }
  return null;
}

/**
 * The weather's timetable: one feature at a time after a quiet gap, only afloat, never while another sea moment runs or
 * near a port; `calm` waits longer and skips the thunderhead. Pure (the seeded `rand` picks kinds, gaps and spots).
 */
export class WeatherPlan {
  private wait: number = WEATHER.firstS;
  private last: WeatherKind | null = null;
  running: WeatherSpot | null = null;

  constructor(
    private readonly rand: () => number,
    public level: WeatherLevel = 'lots',
  ) {}

  /** Advances `dt` seconds; returns a feature to start now, or null. */
  step(dt: number, now: { afloat: boolean; busy: boolean; boat: Point & { readonly yaw: number }; target: Point | null; islands: readonly Circle[]; ports: readonly Point[] }): WeatherSpot | null {
    if (this.running || !now.afloat) return null;
    this.wait -= dt;
    if (this.wait > 0 || now.busy) return null;
    const kinds = (['shower', 'fog', 'rays', 'thunderhead'] as const).filter((k) => k !== this.last && (this.level === 'lots' || k !== 'thunderhead'));
    const kind = kinds[Math.floor(this.rand() * kinds.length)]!;
    const spot = placeFeature(kind, now.boat, now.target, now.islands, now.ports, this.rand);
    if (!spot) {
      this.wait = 5;
      return null;
    }
    this.running = spot;
    this.last = kind;
    return spot;
  }

  /** The running feature is over: the next waits a full gap. */
  end(): void {
    this.running = null;
    const [lo, hi] = WEATHER.gapS;
    this.wait = (lo + this.rand() * (hi - lo)) * (this.level === 'calm' ? WEATHER.calmGap : 1);
  }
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
