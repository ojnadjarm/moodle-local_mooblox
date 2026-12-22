import type { BufferGeometry } from 'three';
import { cat, dog, duck } from './animals';
import { sceneryGeometry } from './scenery';

/** Animal kinds that walk or paddle in the world. */
export type CritterKind = 'duck' | 'cat' | 'dog';

/** The animal of `kind`, facing +z, standing on y = 0. */
export function animalGeometry(kind: CritterKind): BufferGeometry {
  return sceneryGeometry(kind === 'duck' ? duck() : kind === 'cat' ? cat() : dog());
}
