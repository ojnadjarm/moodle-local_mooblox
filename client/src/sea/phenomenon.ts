import type { Group } from 'three';
import type { BoatState } from './boat-motion';
import type { SeaContext, SeaEnv } from './sea-life';
import type { SwellField } from './swell';
import type { PhenomenonSpot } from './weather-plan';

/** What a phenomenon may do to the boat: a short hop or speed lift on `boat`, a whirl of its look. Never the heading. */
export interface BoatHooks {
  readonly boat: BoatState;
  spin(seconds: number): void;
}

/** What a phenomenon's art gets: the sea's effects and bus, the swell, the sky, the boat hooks. */
export interface PhenomenonDeps {
  readonly env: SeaEnv;
  readonly swell: SwellField;
  readonly sky: { darken(w: number): void; flash(k: number): void };
  readonly hooks: BoatHooks;
}

/** One phenomenon's art: starts at a spot, plays at a fade level (0..1) `t` seconds in, says when it is done. */
export interface PhenomenonArt {
  readonly group: Group;
  start(spot: PhenomenonSpot, ctx: SeaContext, calm: boolean): void;
  /** One step; false once it is over (passed far astern, or blown through). */
  update(ctx: SeaContext, dt: number, fade: number, t: number): boolean;
}

/** Metres along the bow from the boat to (x, z): negative once it lies astern. */
export function aheadOf(b: { readonly x: number; readonly z: number; readonly yaw: number }, x: number, z: number): number {
  return (x - b.x) * Math.sin(b.yaw) + (z - b.z) * Math.cos(b.yaw);
}
