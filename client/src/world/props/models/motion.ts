import { BufferGeometry, Float32BufferAttribute, type Object3D } from 'three';
import type { Mover } from '../activity-prop';
import { carve, dot, tone } from '../craft';
import { Parts } from '../parts';
import { PropColour as C, rod, tick } from '../prop-shapes';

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

/** A star cut in facets, lit and shaded by turns. */
export function gem(r: number, d: number, colour: number = C.sun): BufferGeometry {
  const pos: number[] = [];
  const rim = Array.from({ length: 10 }, (_, i) => [Math.sin((i * Math.PI) / 5) * r * (i % 2 ? 0.47 : 1), Math.cos((i * Math.PI) / 5) * r * (i % 2 ? 0.47 : 1), 0]);
  rim.forEach((a, i) => pos.push(...rim[(i + 1) % 10]!, ...a, 0, 0, d / 2, ...a, ...rim[(i + 1) % 10]!, 0, 0, -d / 2));
  const g = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(pos, 3));
  return carve(g, (m) => tone(colour, Math.floor((Math.atan2(m.x, m.y) / Math.PI) * 5 + 10) % 2 ? 0.8 : 1.08));
}

export const goldStar = (r: number, d = r * 0.6) => (): Parts => new Parts().add(gem(r, d), null, 0, 0, 0);

/** A white tick on a green badge with a darker rim. */
export const tickBadge = (r: number) => (): Parts => new Parts().add(rod(r, 0.16, 12), tone(C.green, 0.72), 0, 0, 0, 0, Math.PI / 2).add(dot(r * 0.86, 12), C.green, 0, 0, 0.09).add(tick(r * 1.25, 0.08), C.page, 0, 0, 0.12);
