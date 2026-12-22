import { PropRegistry } from './prop-registry';
import { RoughPropFactory } from './rough-props';

/** The registry of every prop kind; a new kind is one more `register`. */
export function createPropRegistry(): PropRegistry {
  return new PropRegistry(new RoughPropFactory());
}
