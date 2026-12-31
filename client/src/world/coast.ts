import type { Circle, WorldLayout } from './layout';

/** An island's own outline: metres in from its coast (negative at sea) on a grid of a frame at (x, z) turned by `yaw` (u ahead, v to the right). */
export interface Coast {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly u0: number;
  readonly v0: number;
  readonly step: number;
  readonly w: number;
  readonly h: number;
  readonly inner: Float32Array;
}

/** An island: the circle all its land lies in and, where that is not its shape, its own coast and that coast's corners. */
export interface Island extends Circle {
  readonly coast?: Coast;
  readonly outline?: readonly { readonly x: number; readonly z: number }[] | undefined;
}

/** Metres (x, z) lies in from the coast, negative at sea. */
export function inland(c: Coast, x: number, z: number): number {
  const [dx, dz, s, k] = [x - c.x, z - c.z, Math.sin(c.yaw), Math.cos(c.yaw)];
  const [a, b] = [(dx * s + dz * k - c.u0) / c.step, (dx * k - dz * s - c.v0) / c.step];
  const [i, j] = [Math.max(0, Math.min(c.w - 1.001, a)), Math.max(0, Math.min(c.h - 1.001, b))];
  const [i0, j0] = [Math.floor(i), Math.floor(j)];
  const [f, g, n] = [i - i0, j - j0, j0 * c.w + i0];
  const near = (c.inner[n]! * (1 - f) + c.inner[n + 1]! * f) * (1 - g) + (c.inner[n + c.w]! * (1 - f) + c.inner[n + c.w + 1]! * f) * g;
  return near - Math.hypot(a - i, b - j) * c.step;
}

/** Metres (x, z) lies in from the rim of `c`: its own coast, else its circle. */
export const inFrom = (c: Island, x: number, z: number): number => (c.coast ? inland(c.coast, x, z) : c.radius - Math.hypot(x - c.x, z - c.z));

/** `l` with `home` for its main island. */
export const withHome = (l: WorldLayout, home: Island): WorldLayout => ({ ...l, hub: home, hubs: [home, ...l.hubs.slice(1)] });
