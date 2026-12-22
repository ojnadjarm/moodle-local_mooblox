import type { BufferGeometry } from 'three';
import { sceneryGeometry } from './scenery';
import * as rough from '../rough/animals';

/** Animal kinds that walk or paddle in the world. */
export type CritterKind = 'duck' | 'cat' | 'dog';

/** Blocky animals built from boxes, facing +z, standing on y = 0, with faces in the kid avatars' style and their markings. */
export function animalGeometry(kind: CritterKind): BufferGeometry {
  return sceneryGeometry(kind === 'duck' ? rough.duck() : kind === 'cat' ? rough.cat() : rough.dog());
}
