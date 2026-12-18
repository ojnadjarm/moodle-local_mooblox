import type { AudioEngine } from '../audio/engine';
import type { WorldView } from '../boot/app';
import type { SeaView } from '../boot/sea';
import { renderGlobalBook, DEFAULT_GLOBAL_BOOK_STRINGS } from '../book/global-book';
import type { MarkStore } from '../domain/destination';
import { courseTarget } from '../marks/mark-target';
import type { Marks } from '../marks/marks';
import type { TravelTo } from '../shell/place';
import type { PlaceLoader } from '../shell/place-loader';
import type { BookController } from '../ui/book-controller';
import type { Circle } from '../world/layout';
import type { HubData } from './courses';
import { nextCourses } from '../travel/path-voyage';
import { pickable } from './course-pick';
import { nextCourseRow } from './departure-board';
import { pathOrder } from './path-order';
import { gateSpot, gateTo } from './course-gate-plan';
import type { HubStrings } from './hub-strings';
import { RainbowArches } from './rainbow-arch';
import { feet } from './rainbow-arch-plan';

/** The arch key the hub goes by (no course has id 0). */
const HUB = 0;
/** Where Go there hands the helm back: this far short of the arch, the arch just ahead (m), as the hub's book does. */
const GO_STOP = 30;
/** Metres past the arch an autopilot crossing heads for (probes). */
const THROUGH = 30;

/** What the gate needs from the course it stands in. */
export interface CourseGateDeps {
  readonly root: HTMLElement;
  readonly view: WorldView;
  readonly sea: SeaView;
  readonly course: number;
  readonly marks: Marks;
  readonly hub: () => Promise<HubData>;
  readonly strings: HubStrings;
  readonly book: BookController;
  readonly loader: PlaceLoader;
  readonly travel: (to: TravelTo) => void;
  readonly engine: () => AudioEngine | null;
  /** The boat's rocks list (read by the sea every frame): the arch's feet go in it. */
  readonly rocks: Circle[];
}

/**
 * In a course, the way out by boat (plan L6): a pick of the hub or another course raises its one arch (the name over the
 * clouds, the portal inside) off the port the student is at, or off the bow afloat; the picked course loads meanwhile;
 * sailing under crosses there. No pick, no arch; clearing the pick sinks it and drops the load.
 */
export class CourseGate {
  private arches: RainbowArches | null = null;
  private to: number | 'hub' | null = null;
  private hubData: HubData | null = null;
  private crossed = false;
  private readonly off: () => void;

  constructor(private readonly d: CourseGateDeps) {
    void d.hub().then(
      (hub) => {
        this.hubData = hub;
        this.arches?.repaint();
        this.sync();
      },
      () => undefined,
    );
    this.off = d.marks.store.onChange(() => this.sync());
    d.book.addPage({ id: 'courses', label: d.strings.hub_board_title, render: () => this.coursesPage() });
    this.sync();
  }

  /** The store the gate follows. */
  private get store(): MarkStore {
    return this.d.marks.store;
  }

  /** The HUD Hub button: the hub is the pick, and the boat takes the student out to its arch. */
  goHub(): void {
    this.store.set({ kind: 'hub' });
    this.sail();
  }

  /** An unlock's Go there: the course is the pick, and the boat takes the student out to its arch. */
  go(course: number): void {
    this.store.set({ kind: 'course', course });
    this.sail();
  }

  /** Fresh hub data (a course opened): the pick follows it, the arch repaints. */
  refresh(hub: HubData): void {
    this.hubData = hub;
    this.arches?.repaint();
    this.sync();
  }

  /** One frame: the arch's portal and crossing for the boat, its feet as rocks. */
  step(dt: number): void {
    const a = this.arches;
    if (!a) return;
    const sea = this.d.sea;
    const afloat = sea.mode === 'sail';
    if (a.update(dt, this.key, null, afloat ? sea.boat : null)) this.d.view.gate.invalidate();
  }

  /** Arches standing (0 or 1: the arch with its name is the pick's placeholder and gate in one), where to, the load, the crossing (probes). */
  get probe() {
    const a = this.arches;
    return {
      raised: a?.courses.length ?? 0,
      to: this.to,
      loading: this.d.loader.course,
      crossed: this.crossed,
      spot: a && this.key !== null ? a.spot(this.key) : null,
      autopilot: (): boolean => this.sail(THROUGH, 0),
    };
  }

  dispose(): void {
    this.off();
    this.drop();
    this.d.loader.want(null);
  }

  private get key(): number | null {
    return this.to === null ? null : this.to === 'hub' ? HUB : this.to;
  }

  /** Follows the mark: raises the arch to a new pick, sinks it with none, and loads the picked course. */
  private sync(): void {
    const want = gateTo(this.store.mark, this.d.course);
    const row = typeof want === 'number' ? this.hubData?.courses.find((c) => c.id === want) : undefined;
    const to = typeof want === 'number' && (!this.hubData || (row && pickable(row.state))) ? want : want === 'hub' ? 'hub' : null;
    this.d.loader.want(typeof to === 'number' ? to : null);
    if (to === this.to) return;
    this.drop();
    this.to = to;
    if (to === null) return;
    const sea = this.d.sea;
    const afloat = sea.mode === 'sail';
    const port = afloat ? null : (sea.ports[sea.current] ?? null);
    const from = port ? port.mouth : { x: sea.boat.x, z: sea.boat.z, yaw: sea.boat.yaw };
    const at = gateSpot(from, sea.islands);
    const key = this.key!;
    const arches = new RainbowArches([{ course: key, index: 0, row: 0, bearing: 0, distance: 0, x: at.x, z: at.z, pitch: 0 }], from, {
      name: (c) => (c === HUB ? this.d.strings.hub_port : (this.hubData?.courses.find((x) => x.id === c)?.fullname ?? '')),
      state: (c) => (c === HUB ? 'open' : (this.hubData?.courses.find((x) => x.id === c)?.state ?? 'open')),
    });
    arches.onCross = (c, way) => {
      if (way !== 1 || this.crossed || c !== this.key) return;
      this.crossed = true;
      this.d.engine()?.play('warp');
      // The hub by boat lands on its quay, the boat moored at the berth (plan LP).
      this.d.travel(this.to === 'hub' ? { kind: 'hub' } : { kind: 'course', course: c, entry: this.d.loader.take(c) });
    };
    this.d.view.stage.add(arches.group);
    this.arches = arches;
    this.d.rocks.push(...feet(arches.spot(key)!));
    void document.fonts?.ready.then(() => this.arches === arches && arches.repaint());
    this.d.view.gate.invalidate();
  }

  /** Sails out to `stop` m short of a point `past` m beyond the arch (Go there: short of it, the helm handed back). */
  private sail(past = 0, stop = GO_STOP): boolean {
    const a = this.arches && this.key !== null ? this.arches.spot(this.key) : null;
    if (!a) return false;
    const name = this.to === 'hub' ? this.d.strings.hub_port : (this.hubData?.courses.find((c) => c.id === this.to)?.fullname ?? '');
    return this.d.sea.sailTo(a.x - Math.sin(a.yaw) * past, a.z - Math.cos(a.yaw) * past, stop, name);
  }

  private drop(): void {
    this.arches?.dispose();
    this.arches = null;
    this.to = null;
    this.d.rocks.length = 0;
    this.d.view.gate.invalidate();
  }

  /** The book's other courses (a path's in path order), each with Go there: the course is the pick, the boat takes the student out to its arch; a path's Next course on top. */
  private coursesPage(): HTMLElement {
    const courses = (this.hubData ? pathOrder(this.hubData).courses : []).filter((c) => c.id !== this.d.course);
    const words = { ...DEFAULT_GLOBAL_BOOK_STRINGS, search: this.d.strings.hub_search, none: this.d.strings.hub_search_none };
    const go = (id: number): void => {
      const row = courses.find((c) => c.id === id);
      this.d.book.toggle();
      if (row && this.d.marks.offer(courseTarget(row))) this.sail();
    };
    const page = renderGlobalBook(courses, this.d.strings, { mark: () => this.store.mark, go }, words);
    const next = nextCourses(this.hubData?.paths ?? [], this.d.course).map((stop) => nextCourseRow(this.d.strings, stop, () => go(stop.course)));
    page.querySelector('.mooblox-gbook-inner')?.prepend(...next);
    return page;
  }
}
