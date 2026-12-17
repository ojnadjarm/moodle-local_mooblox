import { Vector3 } from 'three';
import type { Collider } from './collider';

/** Clear height a ground needs over it to stand the kid on (m), and how high a search for one starts. */
const HEADROOM = 1.8;
const TOP = 40;
const DOWN = new Vector3(0, -1, 0);
const UP = new Vector3(0, 1, 0);
const from = new Vector3();

/** Height of the highest up-facing surface under (x, z) with headroom over it, or null where the collider has none. */
export function groundAt(collider: Collider, x: number, z: number, top = TOP): number | null {
  if (!collider.cast) return null;
  let above = Infinity;
  let y = top;
  for (let k = 0; k < 12; k++) {
    const hit = collider.cast(from.set(x, y, z), DOWN, y + 50);
    if (!hit) return null;
    const g = y - hit.distance;
    if (hit.up > 0.5 && above - g >= HEADROOM) return g;
    above = g;
    y = g - 0.01;
  }
  return null;
}

/** Whether (x, y, z) lies inside solid ground: the first surface straight up is a top seen from below. */
export function buried(collider: Collider, x: number, y: number, z: number): boolean {
  const hit = collider.cast?.(from.set(x, y, z), UP, TOP);
  return !!hit && hit.up > 0.5;
}
