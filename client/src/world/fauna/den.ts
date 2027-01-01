import type { BeastKind } from '../beasts';
import { beachAt, headland, zoneFrame, type Stream, type UV } from '../land-plan';
import type { Zone } from '../layout';

/** Where a section island's own animals live: open lawn of radius `r` round (x, z), or the whales' bay; `yaw` looks at who walks the avenue, their home stands at the back. */
export interface Den {
  readonly kind: BeastKind;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly r: number;
  /** The stream's near edge in the den's own frame, where the bears fish; null when it is far. */
  readonly bank: { readonly x: number; readonly z: number } | null;
}

/** How far behind a den's middle its home stands, as a share of `r`, and the ground it takes (m). */
export const HOME = { back: 0.62, r: { fox: 1.15, owl: 0.75, bear: 1.05, dragon: 1.1, whale: 0 } } as const;
/** The least and the most lawn a den takes (m). */
const ROOM = [2.3, 3.5] as const;
/** The whales' bay lies at this bearing from the port, this far (m) past the beach. */
const BAY = { at: 0.93, past: 4.6, r: 3.4 } as const;
/** A bear's den is at most this far (m) from the stream's edge. */
const FISHING = 2.2;

/** A point of a den's own frame in the world: +z to the avenue, +x to the left of who looks out of it. */
export function denPoint(d: Pick<Den, 'x' | 'z' | 'yaw'>, x: number, z: number): { x: number; z: number } {
  const [c, s] = [Math.cos(d.yaw), Math.sin(d.yaw)];
  return { x: d.x + x * c + z * s, z: d.z - x * s + z * c };
}

/**
 * The den of `z`'s animals. `room` is how far (m) a spot is from everything that stands, flows or is walked on; `hides`: something
 * tall there stands before an activity. Null when the island has no such lawn.
 */
export function findDen(z: Zone, kind: BeastKind, stream: Stream, room: (x: number, z: number) => number, hides: (x: number, z: number) => boolean): Den | null {
  const f = zoneFrame(z);
  const toward = (at: UV, to: UV): number => {
    const [a, b] = [f.at(...at), f.at(...to)];
    return Math.atan2(b.x - a.x, b.z - a.z);
  };
  if (kind === 'whale') {
    const r = z.radius + headland(BAY.at, z.radius) + beachAt(BAY.at) + BAY.past;
    const at: UV = [Math.cos(BAY.at) * r, Math.sin(BAY.at) * r];
    const p = f.at(...at);
    return { kind, x: p.x, z: p.z, yaw: toward(at, [z.radius * 0.5, 0]), r: BAY.r, bank: null };
  }
  const shore = (u: number, v: number): { d: number; at: UV } => {
    let best = { d: Infinity, at: [0, 0] as UV };
    for (const [a, b, w] of stream.line) {
      const d = Math.hypot(a - u, b - v) - w;
      if (d < best.d) best = { d, at: [u + ((a - u) * d) / (d + w), v + ((b - v) * d) / (d + w)] };
    }
    return best;
  };
  let best: Den | null = null;
  let most = -Infinity;
  const edge = z.radius - 3;
  for (let u = -edge; u <= edge; u += 0.6) {
    for (let v = -edge; v <= edge; v += 0.6) {
      if (Math.hypot(u, v) > edge || Math.abs(v) < 3) continue;
      const p = f.at(u, v);
      const r = Math.min(ROOM[1], room(p.x, p.z));
      if (r < ROOM[0]) continue;
      const water = shore(u, v);
      const yaw = toward([u, v], [Math.min(edge, u + 3), 0]);
      const home = denPoint({ x: p.x, z: p.z, yaw }, 0, -r * HOME.back);
      const score = r - 0.07 * Math.hypot(u - z.radius * 0.42, Math.abs(v) - 6.5) - (kind === 'bear' ? 0.5 * Math.max(0, water.d - r - 0.6) : 0) - (hides(home.x, home.z) ? 1.2 : 0);
      if (score <= most) continue;
      most = score;
      const w = f.at(...water.at);
      const [dx, dz, c, s] = [w.x - p.x, w.z - p.z, Math.cos(yaw), Math.sin(yaw)];
      best = { kind, x: p.x, z: p.z, yaw, r, bank: water.d < r + FISHING ? { x: dx * c - dz * s, z: dx * s + dz * c } : null };
    }
  }
  return best;
}
