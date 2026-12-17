import type { PlayConfig } from '../boot/config';
import { AjaxGateway } from '../moodle/ajax-gateway';
import { keepSessionAlive } from '../moodle/session-keeper';
import { ProgressStore, SEA_PREFERENCE } from '../sea/progress-store';
import { modelIds } from '../world/dressing';
import { ModelLibrary } from '../world/model-library';
import { CoursePlace } from './course-place';
import type { Place, PlaceContext } from './place';
import { PlaceScope } from './place-scope';

const SESSION_TOUCH_MS = 5 * 60 * 1000;

/** The page's one runtime: owns what outlives a place (session, models, sea progress) and hosts one place at a time. */
export class WorldShell {
  readonly gateway: AjaxGateway;
  private current: Place | null = null;
  private scope: PlaceScope | null = null;
  private models: Promise<ModelLibrary> | null = null;
  private readonly stores = new Map<number, ProgressStore>();

  constructor(
    private readonly root: HTMLElement,
    private readonly config: PlayConfig,
    private readonly assets: string,
  ) {
    this.gateway = new AjaxGateway(config);
    keepSessionAlive(this.gateway, SESSION_TOUCH_MS, (e) => console.error('mooblox: session touch failed', e));
    window.addEventListener('pagehide', () => {
      for (const s of this.stores.values()) s.flush();
    });
  }

  /** The place the kid is in, null before the first or between two. */
  get place(): Place | null {
    return this.current;
  }

  /** Leaves the current place and enters `place`; a failed entry is disposed and rethrown. */
  async enter(place: Place): Promise<void> {
    this.leave();
    const scope = new PlaceScope([window, document, this.root], this.root);
    scope.start();
    this.scope = scope;
    this.current = place;
    try {
      await place.enter(this.context(scope));
    } catch (e) {
      this.leave();
      throw e;
    }
  }

  /** Enters course `courseid` on its central island. */
  enterCourse(courseid: number): Promise<void> {
    return this.enter(new CoursePlace(courseid));
  }

  /** Keeps `node`, added under the root while a place runs, when the place is left (the page's own marks). */
  keep(node: Node): void {
    this.scope?.spare(node);
  }

  /** Disposes the current place; its scope closes even when the place failed before taking it. */
  leave(): void {
    const place = this.current;
    const scope = this.scope;
    this.current = null;
    this.scope = null;
    place?.dispose();
    scope?.close();
  }

  private context(scope: PlaceScope): PlaceContext {
    return {
      root: this.root,
      config: this.config,
      assets: this.assets,
      gateway: this.gateway,
      scope,
      models: () =>
        (this.models ??= ModelLibrary.load(this.assets, modelIds()).catch((e: unknown) => {
          this.models = null;
          throw e;
        })),
      progress: (courseid) => this.progress(courseid),
    };
  }

  private progress(courseid: number): ProgressStore {
    let store = this.stores.get(courseid);
    if (!store) {
      const stored = courseid === this.config.courseid ? this.config.sea : '';
      store = new ProgressStore(stored, (value) => this.gateway.savePreference(SEA_PREFERENCE + courseid, value));
      this.stores.set(courseid, store);
    }
    return store;
  }
}
