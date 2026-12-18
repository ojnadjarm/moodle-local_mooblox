import type { Pose } from '../sea/ports';

/** Where the courses stand on the hub's horizon. Pure: bearings from the harbour mouth, 0 = straight out to sea, + to the right. */

const DEG = Math.PI / 180;
/** Distance of the first row from the harbour mouth (m) and the step out to each further row. */
export const ROW_DISTANCE = 160;
export const ROW_STEP = 30;
/** The arc every placeholder stands in, centred on the harbour mouth. */
export const ARC = 240 * DEG;
/** Pitch between neighbours: 150° spread over the row, kept between these. */
const SPREAD = 150 * DEG;
export const MIN_PITCH = 7.27 * DEG;
const MAX_PITCH = 30 * DEG;
/** A placeholder islet's radius (m). */
export const ISLET_R = 4;
/** Water (m) round the lane to a pick inside which a placeholder lowers to its mast top while the gate is up. */
export const LANE = 16;

/** One course's place on the horizon. */
export interface Slot {
  readonly course: number;
  /** Position in the site order (left to right). */
  readonly index: number;
  /** 0 = the first row. */
  readonly row: number;
  readonly bearing: number;
  readonly distance: number;
  readonly x: number;
  readonly z: number;
  /** The pitch of the plan, so a heading inside half of it aims at this slot. */
  readonly pitch: number;
}

/** The angular pitch for `n` courses. */
export function pitchFor(n: number): number {
  return n <= 1 ? MAX_PITCH : Math.min(MAX_PITCH, Math.max(MIN_PITCH, SPREAD / (n - 1)));
}

/**
 * One slot per course, in site order: one row while the pitch fits in 240°, further rows 30 m out each, every second row
 * on the half-pitch grid so its placeholders stand in the gaps of the row before.
 */
export function plan(courses: readonly { readonly id: number }[], mouth: Pose): Slot[] {
  const n = courses.length;
  const pitch = pitchFor(n);
  const half = ARC / 2 + 1e-9;
  const rows: number[][] = [];
  // The first row is centred (an even count on the half-integer grid); the next rows alternate grids.
  const first = Math.min(n, gridFor(pitch, 0.5, half).length) % 2 === 0 ? 0.5 : 0;
  let left = n;
  for (let r = 0; left > 0; r++) {
    const grid = gridFor(pitch, r % 2 === 0 ? first : 0.5 - first, half);
    const take = Math.min(left, grid.length);
    rows.push(grid.slice(0, take).sort((a, b) => a - b));
    left -= take;
  }
  const out: Slot[] = [];
  const fx = Math.sin(mouth.yaw);
  const fz = Math.cos(mouth.yaw);
  rows.forEach((row, r) => {
    const distance = ROW_DISTANCE + r * ROW_STEP;
    for (const k of row) {
      const bearing = k * pitch;
      const index = out.length;
      // Right of the bow on screen is (-cos yaw, sin yaw): three.js looking along +x has +z on its right.
      const along = Math.cos(bearing) * distance;
      const across = Math.sin(bearing) * distance;
      out.push({ course: courses[index]!.id, index, row: r, bearing, distance, x: mouth.x + fx * along - fz * across, z: mouth.z + fz * along + fx * across, pitch });
    }
  });
  return out;
}

/** Offsets (in pitches) k + phase with |k + phase|·pitch inside `half`, nearest the centre first (ties: left first). */
function gridFor(pitch: number, phase: number, half: number): number[] {
  const out: number[] = [];
  const m = Math.floor(half / pitch) + 1;
  for (let k = -m; k <= m; k++) {
    const g = k + phase;
    if (Math.abs(g) * pitch <= half) out.push(g);
  }
  return out.sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
}

/**
 * The slots to lower while the gate of `picked` is up: every other slot within `LANE` of the lane from the harbour mouth to
 * the picked placeholder, or of the picked placeholder itself (the arch stands beside it).
 */
export function laneClear(slots: readonly Slot[], picked: number, mouth: Pick<Pose, 'x' | 'z'>): number[] {
  const p = slots.find((s) => s.course === picked);
  if (!p) return [];
  return slots.filter((s) => s !== p && segmentDistance(s, mouth, p) < LANE).map((s) => s.course);
}

/** Distance from `q` to the segment a-b. */
export function segmentDistance(q: { x: number; z: number }, a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(q.x - a.x - t * dx, q.z - a.z - t * dz);
}
