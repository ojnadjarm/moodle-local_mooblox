import type { Object3D } from 'three';
import type { Mover } from '../activity-prop';
import { Parts } from '../parts';
import { PropColour as C, rod, star, tick } from '../prop-shapes';

/** 0 below `a`, 1 above `b`, smooth between. */
export const span = (k: number, a: number, b: number): number => {
  const u = Math.min(1, Math.max(0, (k - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/** Grows from 0 to 1 with a little overshoot. */
export const pop = (k: number): number => (k >= 1 ? 1 : k <= 0 ? 0 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2);

/** Small hops, `hz` a second. */
export const hop = (t: number, hz: number): number => Math.abs(Math.sin(t * Math.PI * hz));

export const at = (o: Object3D, x: number, y: number, z: number): Object3D => (o.position.set(x, y, z), o);

/** Scales a piece, never to nothing (its normals would be lost). */
export const size = (o: Object3D, k: number): void => void o.scale.setScalar(Math.max(0.001, k));

/** A piece that pops up at (x, y, z) when the activity is finished. */
export const prize = (build: () => Parts, x: number, y: number, z: number, tilt = 0): Mover => ({
  build,
  pose: (o, { done }) => {
    const k = span(done, 0.35, 1);
    at(o, x, y, z).rotation.set(tilt, (1 - k) * 4, 0);
    size(o, pop(k));
  },
});

export const goldStar = (r: number, d = 0.16) => (): Parts => new Parts().add(star(r, d), C.sun, 0, 0, 0);

/** A white tick on a green badge. */
export const tickBadge = (r: number) => (): Parts => new Parts().add(rod(r, 0.16, 16), C.green, 0, 0, 0, 0, Math.PI / 2).add(tick(r * 1.25, 0.1), C.page, 0, 0, 0.1);
