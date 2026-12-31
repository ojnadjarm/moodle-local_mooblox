import { onLanding, onQuay, PORT, type Harbour } from '../sea/ports';
import { onDeck, type Deck } from '../world/dressing';
import type { Surface } from './sounds';

interface Segment {
  readonly ax: number;
  readonly az: number;
  readonly bx: number;
  readonly bz: number;
}

/** What the footstep picker reads of the world: walks, the paved plazas and the ports. */
export interface Ground {
  readonly paths: readonly Segment[];
  /** Paved plaza circles (the spawn plaza and the further plazas). */
  readonly plazas: readonly { readonly x: number; readonly z: number; readonly r: number }[];
  /** Wooden floors past the ground. */
  readonly decks?: readonly Deck[] | undefined;
  readonly ports: readonly Pick<Harbour, 'x' | 'z' | 'yaw' | 'radius' | 'big' | 'kind'>[];
}

/** Half width (m) of a walk, a little past its edge so a foot on the rim still counts. */
const WALK = 1.3;

/** Nothing to walk on lies further (m) from a port's rim point. */
const NEAR = 30;

/** Distance squared from (x, z) to a segment. */
function dist2(s: Segment, x: number, z: number): number {
  const dx = s.bx - s.ax;
  const dz = s.bz - s.az;
  const len = dx * dx + dz * dz;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / len));
  const px = s.ax + dx * t - x;
  const pz = s.az + dz * t - z;
  return px * px + pz * pz;
}

/** The ground under (x, z): walks, plazas, quays, their stairs and the rainbow's landing stone, stages and piers wood, the rest lawn. */
export function surfaceAt(g: Ground, x: number, z: number): Surface {
  if (onDeck(g.decks, x, z)) return 'wood';
  for (const p of g.plazas) if ((x - p.x) ** 2 + (z - p.z) ** 2 <= p.r * p.r) return 'stone';
  for (const s of g.paths) if (dist2(s, x, z) <= WALK * WALK) return 'stone';
  for (const h of g.ports) {
    const [dx, dz] = [x - h.x, z - h.z];
    if (dx * dx + dz * dz > NEAR * NEAR) continue;
    const [u, v] = [dx * Math.sin(h.yaw) + dz * Math.cos(h.yaw), dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw)];
    if (onLanding(h, u, v) === 'landing') return 'stone';
    if (u > PORT.stage) return 'wood';
    if (u > PORT.quay || onQuay(h, u, v)) return 'stone';
  }
  return 'grass';
}
