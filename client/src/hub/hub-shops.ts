import { BufferAttribute, Quaternion, Vector3, type BufferGeometry } from 'three';
import { box } from '../world/landmarks/shapes';
import type { SurfaceId } from '../world/surfaces';

/** A shop's geometry in its own frame (front +z, ground y 0): what the kid and the camera bump into, and light trim (ropes, bunting, flowers) that blocks nothing. */
export interface ShopParts {
  readonly solid: BufferGeometry[];
  readonly trim: BufferGeometry[];
}

/** Where a shop's name card hangs on its front: centre height, out of the front, size. */
export interface NameBoard {
  readonly y: number;
  readonly z: number;
  readonly w: number;
  readonly h: number;
}

type P3 = readonly [number, number, number];

/** Tags every vertex with surface layer `s` (wood grain, roof tiles, plaster, cloth; metal = smooth paint). */
export function tag(g: BufferGeometry, s: SurfaceId): BufferGeometry {
  g.setAttribute('surface', new BufferAttribute(new Float32Array(g.getAttribute('position').count).fill(s), 1));
  return g;
}

const UP = new Vector3(0, 1, 0);

/** A square-section beam (t thick) from `a` to `b`. */
export function beam(a: P3, b: P3, t: number, colour: number): BufferGeometry {
  const d = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const g = box(t, d.length(), t, colour);
  g.applyQuaternion(new Quaternion().setFromUnitVectors(UP, d.normalize()));
  return g.translate(a[0], a[1], a[2]);
}
