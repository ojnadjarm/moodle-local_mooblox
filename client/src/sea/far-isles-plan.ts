import type { FarKind } from './far-shapes';

/** The horizon: what stands on it, where, and how it leaves the rainbow arches free. Pure. */

const DEG = Math.PI / 180;

export interface Spot {
  readonly x: number;
  readonly z: number;
}

/** One thing on the horizon: its yaw (rad) and distance (m) from the ring's centre, its size, its turn towards the eye, its height when it flies. */
export interface Far {
  readonly kind: FarKind;
  readonly yaw: number;
  readonly distance: number;
  readonly scale: number;
  readonly turn: number;
  readonly y?: number;
}

/** Yaws an arch takes up. */
export interface Sector {
  readonly yaw: number;
  readonly half: number;
}

/** Half the width (m) of each kind. */
export const HALF: Readonly<Record<FarKind, number>> = { reader: 44, volcano: 60, tree: 42, floating: 52, turtle: 72, citadel: 38, crystals: 36, stacks: 44, range: 172, balloon: 7 };
/** The height (m) none of them passes. */
export const TALL = 104;

/** Sights in front, one every 22.5 degrees, no kind twice within a view; ridges behind them, balloons between. */
const SIGHTS: readonly FarKind[] = ['crystals', 'stacks', 'volcano', 'floating', 'turtle', 'tree', 'citadel', 'reader'];
export const HORIZON: readonly Far[] = [
  ...Array.from({ length: 16 }, (_, i): Far => ({
    kind: SIGHTS[(i * 3 + (i > 7 ? 1 : 0)) % 8]!, yaw: (((i + 8) % 16) * 22.5 + ((i * 7) % 5) - 5) * DEG, distance: 380 + ((i * 53) % 90), scale: 0.86 + ((i * 37) % 30) / 100, turn: 0.35 - ((i * 29) % 14) / 20,
  })),
  ...Array.from({ length: 7 }, (_, i): Far => ({ kind: 'range', yaw: (i * 51.4 + 12) * DEG, distance: 640, scale: 0.95 + (i % 3) * 0.18, turn: ((i % 2) - 0.5) * 0.3 })),
  ...Array.from({ length: 6 }, (_, i): Far => ({ kind: 'balloon', yaw: (i * 60 + 34 - (i % 2) * 16) * DEG, distance: 300 + (i % 3) * 30, scale: 0.9 + (i % 3) * 0.2, turn: i, y: 44 + (i % 3) * 13 })),
];

/** Half an arch with its clouds (m), the water left each side of it and between two sights, and how far (m) behind the mouth the town looks out from. */
const ARCH_HALF = 20;
const ROOM = 1 * DEG;
const TOWN = 40;
/** How far a sight may slide into a gap, and the sizes it tries. */
const SLIDE = 11;
const SIZES = [1, 0.75, 0.55] as const;
/** Metres the ring stays behind the boat in a place with a home. */
const LEASH = 60;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const yawTo = (from: Spot, to: Spot): number => Math.atan2(to.x - from.x, to.z - from.z);

/** The ring's middle: the boat, or in a place with a home that home until the boat is 60 m out, so nothing on the horizon stirs in town. */
export function centre(home: Spot | null, from: Spot): Spot {
  if (!home) return from;
  const d = Math.hypot(from.x - home.x, from.z - home.z);
  const k = Math.max(0, d - LEASH) / (d || 1);
  return { x: home.x + (from.x - home.x) * k, z: home.z + (from.z - home.z) * k };
}

/** The yaws an arch covers as seen from `at`. */
export function sectorOf(arch: Spot, at: Spot): Sector {
  return { yaw: yawTo(at, arch), half: Math.atan2(ARCH_HALF, Math.hypot(arch.x - at.x, arch.z - at.z)) };
}

/** Whether a thing stands behind an arch. Ridges are pale enough to, balloons fly over it. */
export function covers(far: Far, arches: readonly Sector[]): boolean {
  if (far.kind === 'range' || far.kind === 'balloon') return false;
  const half = Math.atan2(HALF[far.kind] * far.scale, far.distance);
  return arches.some((s) => Math.abs(wrap(far.yaw - s.yaw)) < s.half + half + ROOM);
}

/** The horizon of a harbour with arches for good: each sight slides to the nearest gap, seen from the mouth and from the town behind it, smaller if it must; one with no room stays away (null). */
export function settle(plan: readonly Far[], arches: readonly Spot[], mouth: Spot & { readonly yaw: number }): (Far | null)[] {
  if (!arches.length) return [...plan];
  const town = { x: mouth.x - Math.sin(mouth.yaw) * TOWN, z: mouth.z - Math.cos(mouth.yaw) * TOWN };
  const taken = arches.map((a): Sector => {
    const s = sectorOf(a, mouth);
    // Where the look from the town past this arch meets the ring.
    const yaw = yawTo(town, a);
    const seen = yawTo(mouth, { x: town.x + Math.sin(yaw) * 420, z: town.z + Math.cos(yaw) * 420 });
    const off = wrap(seen - s.yaw);
    return { yaw: s.yaw + off / 2, half: s.half + Math.abs(off) / 2 };
  });
  return plan.map((far) => {
    if (!covers(far, taken)) {
      if (far.y === undefined && far.kind !== 'range') taken.push({ yaw: far.yaw, half: Math.atan2(HALF[far.kind] * far.scale, far.distance) });
      return far;
    }
    for (const size of SIZES) {
      for (let d = 1; d <= SLIDE * 2; d++) {
        const moved: Far = { ...far, scale: far.scale * size, yaw: far.yaw + Math.ceil(d / 2) * (d % 2 ? 1 : -1) * DEG };
        if (covers(moved, taken)) continue;
        taken.push({ yaw: moved.yaw, half: Math.atan2(HALF[moved.kind] * moved.scale, moved.distance) });
        return moved;
      }
    }
    return null;
  });
}
