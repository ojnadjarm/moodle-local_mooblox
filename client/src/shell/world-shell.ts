import type { PlayConfig } from '../boot/config';
import { HubPlace } from '../hub/hub-place';
import { reducedMotion } from '../hub/portal';
import { AjaxGateway } from '../moodle/ajax-gateway';
import { keepSessionAlive } from '../moodle/session-keeper';
import { ProgressStore, SEA_PREFERENCE } from '../sea/progress-store';
import { modelIds } from '../world/dressing';
import { ModelLibrary } from '../world/model-library';
import { CoursePlace } from './course-place';
import { CALM_TIMES, Crossing, TIMES } from './crossing';
import { CrossingVeil } from './crossing-veil';
import type { Place, PlaceContext, TravelTo } from './place';
import { PlaceScope } from './place-scope';

const SESSION_TOUCH_MS = 5 * 60 * 1000;

/** The page's one runtime: owns what outlives a place (session, models, sea progress) and hosts one place at a time. */
export class WorldShell {
  private current: Place | null = null;
  private scope: PlaceScope | null = null;
  private models: Promise<ModelLibrary> | null = null;
  private readonly stores = new Map<number, ProgressStore>();
  private crossing: Crossing | null = null;
  private veil: CrossingVeil | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly config: PlayConfig,
    private readonly assets: string,
    readonly gateway: AjaxGateway = new AjaxGateway(config),
  ) {
    keepSessionAlive(this.gateway, SESSION_TOUCH_MS, (e) => console.error('mooblox: session touch failed', e));
    window.addEventListener('pagehide', () => {
      for (const s of this.stores.values()) s.flush();
    });
    // Back and Forward cross to the place the history entry stands for.
    window.addEventListener('popstate', (e) => {
      const to = (e.state as { mooblox?: TravelTo } | null)?.mooblox;
      if (!to) return;
      const from = this.current instanceof CoursePlace ? this.current.courseid : undefined;
      void this.travel(to.kind === 'hub' ? { kind: 'hub', ...(from !== undefined ? { from } : {}) } : { kind: 'course', course: to.course }, false);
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

  /** The crossing running now, if any (probes). */
  get travelling(): string {
    return this.crossing?.phase ?? 'idle';
  }

  /**
   * Crosses to `to` through the portal: the veil swallows the view, the place is swapped under it (a course waits there for
   * its entry), the veil opens onto the new place, which starts at its portal; `push` adds the history entry. A failed swap
   * emerges where the student was when nothing was left yet, else on the hub. False when a crossing already runs.
   */
  async travel(to: TravelTo, push = true): Promise<boolean> {
    if (!this.veil) {
      this.veil = new CrossingVeil(this.root, reducedMotion());
      this.keep(this.veil.element);
    }
    const veil = this.veil;
    this.crossing ??= new Crossing(
      {
        close: (s) => veil.close(s),
        open: (s) => veil.open(s),
        painted: () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
        now: () => performance.now(),
        wait: (ms) => new Promise((done) => setTimeout(done, ms)),
      },
      veil.calm ? CALM_TIMES : TIMES,
    );
    return this.crossing.run(async () => {
      const place = to.kind === 'hub' ? new HubPlace(to.from) : new CoursePlace(to.course, { entry: await (to.entry ?? this.gateway.enterCourse(to.course)), portal: true });
      try {
        await this.enter(place);
      } catch (e) {
        if (to.kind === 'course') await this.enter(new HubPlace(to.course));
        throw e;
      }
      if (push && location.pathname.includes('/local/mooblox/')) {
        const url = place instanceof CoursePlace ? place.playUrl : this.hubUrl;
        history.pushState({ mooblox: to.kind === 'hub' ? { kind: 'hub' } : { kind: 'course', course: to.course } }, '', url);
      }
    });
  }

  /** Marks the page's own history entry as the place it boots into, so Back from a crossing returns there. */
  markEntry(): void {
    const here: TravelTo = this.config.mode === 'hub' ? { kind: 'hub' } : { kind: 'course', course: this.config.courseid };
    history.replaceState({ ...(history.state as object | null), mooblox: here }, '');
  }

  private get hubUrl(): string {
    return this.config.huburl ? this.config.huburl.replace(/\?.*$/, '') : `${this.config.wwwroot}/local/mooblox/index.php`;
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
      hubUrl: this.hubUrl,
      travel: (to) => void this.travel(to).catch((e: unknown) => console.error('mooblox: crossing failed', e)),
      models: () =>
        (this.models ??= ModelLibrary.load(this.assets, modelIds()).catch((e: unknown) => {
          this.models = null;
          throw e;
        })),
      progress: (courseid, stored) => this.progress(courseid, stored),
    };
  }

  private progress(courseid: number, given?: string): ProgressStore {
    let store = this.stores.get(courseid);
    if (!store) {
      const stored = given ?? (courseid === this.config.courseid ? this.config.sea : '');
      store = new ProgressStore(stored, (value) => this.gateway.savePreference(SEA_PREFERENCE + courseid, value));
      this.stores.set(courseid, store);
    }
    return store;
  }
}
