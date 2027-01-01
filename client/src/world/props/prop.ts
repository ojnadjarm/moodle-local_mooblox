import type { Object3D, Texture } from 'three';
import type { Activity } from '../../domain/types';
import type { Plot } from '../layout';
import type { MaterialKit } from '../material-kit';

/** What a prop shows about its activity. `done` is null when completion is not tracked. */
export interface PropState {
  readonly locked: boolean;
  readonly done: boolean | null;
}

/** One activity's object in the world. */
export interface Prop {
  readonly activityId: number;
  readonly key: string;
  readonly root: Object3D;
  /** The near-only parts (padlock), hidden at a distance. */
  readonly detail: Object3D;
  /** Seams, nails, writing: too small to see from further than a few steps. */
  readonly fine?: Object3D;
  /** The name sign's texture, painted while the player is near. */
  readonly sign?: Texture;
  /** How much of the name sign shows over the plain one behind it (0-1). */
  showSign?(share: number): void;
  readonly state: PropState;
  /** Re-reads availability and completion from the activity. */
  update(a: Activity): void;
  /** Moves the prop: a small act while the player stands at it (`near`), its finish once its activity is done; `calm` skips both. */
  play(near: boolean, dt: number, calm: boolean): void;
  dispose(): void;
}

/** Paints an activity's name sign (icon + name) as a texture. */
export interface SignPainter {
  paint(a: Activity): Texture;
  /** The activity's icon in white on `colour`, one texture per icon (the coin of a plugin without a model). */
  coin(a: Activity, colour: number): Texture;
  /** Asks for a sign's pixels (painted soon, a few per frame). */
  want(texture: Texture): void;
  /** Frees a sign's pixels until it is wanted again. */
  release(texture: Texture): void;
  /** Frees a sign for good (its prop is gone). */
  forget(texture: Texture): void;
}

/** Shared services every prop is built with. */
export interface PropContext {
  readonly kit: MaterialKit;
  readonly signs: SignPainter;
}

/** Builds an activity's prop on its plot. */
export type CreateProp = (a: Activity, plot: Plot, ctx: PropContext) => Prop;
