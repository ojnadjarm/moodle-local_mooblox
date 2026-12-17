import type { PlayConfig } from '../boot/config';
import type { AjaxGateway } from '../moodle/ajax-gateway';
import type { ProgressStore } from '../sea/progress-store';
import type { SeaIsland } from '../sea/sea-life';
import type { Harbour } from '../sea/ports';
import type { ModelLibrary } from '../world/model-library';
import type { PlaceScope } from './place-scope';

/** What the shell lends the place it hosts. */
export interface PlaceContext {
  readonly root: HTMLElement;
  readonly config: PlayConfig;
  readonly assets: string;
  readonly gateway: AjaxGateway;
  /** The kit models, loaded once for the page. */
  models(): Promise<ModelLibrary>;
  /** A course's sea progress, kept for the page so a course entered again resumes it. */
  progress(courseid: number): ProgressStore;
  /** Undoes what the place leaves on the page when it is disposed. */
  readonly scope: PlaceScope;
}

/** A world the boat can reach: built by `enter`, freed by `dispose`. */
export interface Place {
  readonly id: string;
  /** The islands and their ports once entered (empty before). */
  readonly islands: readonly SeaIsland[];
  readonly ports: readonly Harbour[];
  enter(ctx: PlaceContext): Promise<void>;
  dispose(): void;
}
