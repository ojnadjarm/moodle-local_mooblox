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
import { RANK } from '../interaction/next-target';
import type { ScreenStrings } from '../ui/screen-strings';
import { nextCourseRow } from './departure-board';
import { pathOrder } from './path-order';
import { gateSpot, gateTo } from './course-gate-plan';
import { fill, type HubStrings } from './hub-strings';
import { RainbowArches } from './rainbow-arch';
import { ARCH, feet } from './rainbow-arch-plan';
import { MarkBeam } from './mark-beam';
import type { GateSkip } from '../boot/sea';
import { LIGHTHOUSE } from '../sea/light-art';
import { WATER_Y } from '../world/dressing';
import { FarBeam, farBeamSpot } from '../travel/far-beam';
import type { VoyageBeats } from '../travel/voyage-beats';
import { ARCH_CLEAR } from '../travel/voyage-moments';

/** The arch key the hub goes by (no course has id 0). */
const HUB = 0;
/** Where Go there hands the helm back: this far short of the arch, the arch just ahead (m), as the hub's book does. */
const GO_STOP = 30;
/** Metres past the arch a voyage under it heads for. */
const THROUGH = 30;

/** Metres within which the arch shows its tag. */
const TAG_RANGE = 500;

/** What the gate needs from the course it stands in. */
export interface CourseGateDeps {
  readonly root: HTMLElement;
  readonly view: WorldView;
  readonly sea: SeaView;
  readonly course: number;
  readonly marks: Marks;
  readonly hub: () => Promise<HubData>;
  readonly strings: HubStrings;
  readonly words: Pick<ScreenStrings, 'do_sail'>;
  readonly book: BookController;
  readonly loader: PlaceLoader;
  readonly travel: (to: TravelTo) => void;
  readonly engine: () => AudioEngine | null;
  /** The boat's rocks list (read by the sea every frame): the arch's feet go in it. */
  readonly rocks: Circle[];
  /** The voyage's beats (plan L11): a pick's reveal, the far lighthouse, Skip. */
  readonly beats: VoyageBeats;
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
  private readonly offTaps: () => void;
  private beam: MarkBeam | null = null;
  private readonly far = new FarBeam();
  private first = true;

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
    d.view.stage.add(this.far.group);
    // A click or tap on the raised arch sails under it.
    this.offTaps = d.sea.pointing.add(() => {
      const a = this.arches && this.key !== null ? this.arches.spot(this.key) : null;
      if (!a) return [];
      return [{ key: 'gate', name: fill(d.strings.hub_sail_to, { course: this.name }), x: a.x, y: ARCH.r, z: a.z, r: ARCH.r, tagY: ARCH.r * 0.7, range: TAG_RANGE, step: { rank: RANK.mark, verb: d.words.do_sail, name: this.name, picture: 'sail' }, hit: (ray) => this.arches?.hit(ray)?.distance ?? null, run: () => void this.sail(THROUGH, 0) }];
    });
    this.sync();
    this.first = false;
  }

  /** The store the gate follows. */
  private get store(): MarkStore {
    return this.d.marks.store;
  }

  /** The bag's Lobby: the hub is the pick, and the boat takes the student out to its arch. */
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

  /** One frame: the arch's portal and crossing for the boat, its feet as rocks; the far lighthouse and Skip asked for once the pick is ready. */
  step(dt: number): void {
    this.far.update(dt);
    const a = this.arches;
    if (!a) return;
    const sea = this.d.sea;
    const afloat = sea.mode === 'sail';
    if (a.update(dt, this.key, null, afloat ? sea.boat : null)) this.d.view.gate.invalidate();
    const spot = this.key === null ? null : a.spot(this.key);
    this.beam?.aim(spot ? { x: spot.x, y: ARCH.r * 0.55, z: spot.z } : null);
    this.beam?.update(dt);
    const b = this.d.beats;
    if (spot && b.leg === 'out' && b.to === this.voyage && (this.to === 'hub' || this.d.loader.ready(this.to!))) {
      b.request('beam', () => this.far.show(farBeamSpot(spot)));
      if (sea.autopilot) b.request('skip', () => undefined);
    }
  }

  /** Whether the boat is clear of the arch (no beat is told at it). */
  get clear(): boolean {
    const spot = this.arches && this.key !== null ? this.arches.spot(this.key) : null;
    return !spot || Math.hypot(this.d.sea.boat.x - spot.x, this.d.sea.boat.z - spot.z) > ARCH_CLEAR;
  }

  /** Skip for a Go there to the arch: offered once its beat is told, it crosses at once. */
  get skip(): GateSkip {
    const voyage = this.voyage;
    return { ready: () => this.d.beats.has('skip') && this.d.beats.to === voyage, run: () => this.cross() };
  }

  /** The far lighthouse's light (probes). */
  get farLit(): number {
    return this.far.lit;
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
    this.offTaps();
    this.drop();
    this.far.dispose();
    this.d.loader.want(null);
  }

  private get key(): number | null {
    return this.to === null ? null : this.to === 'hub' ? HUB : this.to;
  }

  /** The voyage the pick stands for ('hub' or 'course:<id>'). */
  private get voyage(): string | null {
    return this.to === null ? null : this.to === 'hub' ? 'hub' : `course:${this.to}`;
  }

  /** The pick's name. */
  private get name(): string {
    return this.to === 'hub' ? this.d.strings.hub_port : (this.hubData?.courses.find((c) => c.id === this.to)?.fullname ?? '');
  }

  /** Crosses to the pick now (under the arch, or Skip). */
  private cross(): void {
    if (this.crossed || this.to === null) return;
    this.crossed = true;
    this.d.engine()?.play('warp');
    this.d.beats.cross();
    // The hub by boat lands on its quay, the boat moored at the berth (plan LP).
    this.d.travel(this.to === 'hub' ? { kind: 'hub' } : { kind: 'course', course: this.to, entry: this.d.loader.take(this.to) });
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
    this.far.show(null);
    if (to === null) return this.d.beats.end();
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
      if (way === 1 && c === this.key) this.cross();
    };
    this.d.view.stage.add(arches.group);
    this.arches = arches;
    // The lighthouse of the port the arch rose off swings round to it: the pick's reveal, with its flag going up.
    const light = sea.ports[sea.current]?.light;
    if (light) {
      this.beam = new MarkBeam({ x: light.x, y: WATER_Y - 0.4 + LIGHTHOUSE.lampY, z: light.z });
      this.d.view.stage.add(this.beam.group);
    }
    this.d.beats.begin(this.voyage!, this.first);
    this.d.beats.request('reveal', () => {
      sea.hoist();
      this.beam?.swing();
    });
    this.d.rocks.push(...feet(arches.spot(key)!));
    void document.fonts?.ready.then(() => this.arches === arches && arches.repaint());
    this.d.view.gate.invalidate();
  }

  /** Sails out to `stop` m short of a point `past` m beyond the arch (Go there: short of it, the helm handed back). */
  private sail(past = 0, stop = GO_STOP): boolean {
    const a = this.arches && this.key !== null ? this.arches.spot(this.key) : null;
    if (!a) return false;
    return this.d.sea.sailTo(a.x - Math.sin(a.yaw) * past, a.z - Math.cos(a.yaw) * past, stop, this.name, this.skip);
  }

  private drop(): void {
    this.arches?.dispose();
    this.arches = null;
    this.beam?.dispose();
    this.beam = null;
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
