import type { PlayConfig } from '../boot/config';
import type { AjaxGateway } from '../moodle/ajax-gateway';
import type { ProgressStore } from '../sea/progress-store';
import type { SeaIsland } from '../sea/sea-life';
import type { Harbour } from '../sea/ports';
import type { ModelLibrary } from '../world/model-library';
import type { Controls } from '../player/controls';
import type { PlaceScope } from './place-scope';
import type { CourseEntry } from './place-loader';
import type { VoyageBeats } from '../travel/voyage-beats';
import type { SeaStay } from '../boot/sea-rig';

/**
 * Where a crossing goes: a course (its entry loading or loaded), or the hub, back from course `from`. `foot`: a keeper's hop,
 * landing beside the destination island's keeper with the boat moored (else the boat sails out of a portal). `stay`: the
 * course the kid is in, built again (its islands changed) with the kid on the same spot, under the white-out, no history entry.
 */
export type TravelTo =
  | { readonly kind: 'course'; readonly course: number; readonly entry?: Promise<CourseEntry>; readonly foot?: boolean; readonly stay?: SeaStay }
  | { readonly kind: 'hub'; readonly from?: number; readonly foot?: boolean };

/** What the shell lends the place it hosts. */
export interface PlaceContext {
  readonly root: HTMLElement;
  readonly config: PlayConfig;
  readonly assets: string;
  readonly gateway: AjaxGateway;
  /** The kit models, loaded once for the page. */
  models(): Promise<ModelLibrary>;
  /** Undoes what the place leaves on the page when it is disposed. */
  readonly scope: PlaceScope;
  /** The student's mark (`local_mooblox_mark`) as last saved in this page, so the next place starts from it; null while unknown (the hub page reads it from `get_hub`). */
  readonly mark: { value: string | null };
  /** How the player gets about, kept across places. */
  readonly controls: Controls;
  /** Crosses through a portal to another place, without a page load. */
  travel(to: TravelTo): void;
  /** The voyage's beats, kept across the crossing (plan L11). */
  readonly beats: VoyageBeats;
  /** A course's sea progress, kept for the page so a course entered again resumes it (`stored`: its saved value when the page did not bring it). */
  progress(courseid: number, stored?: string): ProgressStore;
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
