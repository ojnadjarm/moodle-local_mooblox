import type { PerspectiveCamera } from 'three';
import { legFor, MarkStore, type Destination, type Leg, type Where } from '../domain/destination';
import type { Activity, WorldData } from '../domain/types';
import type { HubData } from '../hub/courses';
import type { SeaIsland } from '../sea/sea-life';
import type { OwnAim } from '../boot/sea';
import type { BookController } from '../ui/book-controller';
import { Spyglass, type SpyTarget } from '../ui/spyglass';
import type { MarkTarget } from './mark-target';
import { activityTarget, islandTarget, markName, reachable, whereInCourse } from './mark-target';
import { Marks } from './marks';
import { flagBeside } from '../travel/voyage-moments';

/** What marking needs from the running course. */
export interface CourseMarkingDeps {
  readonly root: HTMLElement;
  readonly course: number;
  readonly stored: string;
  readonly save: (value: string) => Promise<void>;
  readonly world: () => WorldData;
  readonly islands: () => readonly SeaIsland[];
  /** Whether island `index` is drawn now (not still hidden in the sea haze). */
  readonly drawn: (index: number) => boolean;
  readonly camera: PerspectiveCamera;
  readonly redraw: () => void;
  /** The kid's spot and the boat's, whether on foot, and the pad at hand. */
  readonly kid: () => { readonly x: number; readonly z: number };
  readonly boat: () => { readonly x: number; readonly z: number };
  readonly walking: () => boolean;
  readonly at: () => number | null;
  readonly interaction: { markHold: ((a: Activity) => void) | null };
  readonly book: BookController;
  /** The hub payload, to name a mark in another course. */
  readonly hub: () => Promise<HubData>;
  /** Hands the mark to the sea (null lets go). */
  readonly aim: (aim: OwnAim | null) => void;
  /** The student got to the mark (the "You made it" moment). */
  readonly arrived: (dest: Destination) => void;
  /** Where the arch to the marked course or the hub stands, while it does. */
  readonly gateAt?: () => { readonly x: number; readonly z: number; readonly yaw: number } | null;
}

/** How often (s) arrival at the mark is checked. */
const ARRIVAL_EVERY = 0.25;

/** A mark set underfoot, kept for the tab: a reload does not count as arriving there. */
const TAB_HELD = {
  get: (): string | null => sessionStorage.getItem('mooblox-mark-here'),
  set: (v: string | null): void => (v === null ? sessionStorage.removeItem('mooblox-mark-here') : sessionStorage.setItem('mooblox-mark-here', v)),
};

/** Marking in a course world: the book's Go there, hold E at pads and ports, the spyglass; the pin and the big button lead to it, arriving clears it. */
export class CourseMarking {
  readonly marks: Marks;
  readonly spyglass: Spyglass;
  private courseNames: Map<number, string> | null = null;
  private since = 0;
  private readonly offArrive: () => void;

  constructor(private readonly d: CourseMarkingDeps) {
    const store = new MarkStore(d.stored, d.save, TAB_HELD);
    const here = (dest: Destination): boolean => legFor(dest, this.where())?.kind === 'arrived';
    this.marks = new Marks(store, d.root, (dest) => markName(dest, (id) => this.courseName(id), (id) => (id === d.course ? d.world() : null)), here);
    this.offArrive = store.onArrive(d.arrived);
    const offer = (t: MarkTarget | null): boolean => !!t && this.marks.offer(t);
    d.interaction.markHold = (a) => offer(activityTarget(d.world(), a.id));
    d.book.marking = { mark: () => store.mark, offer };
    this.spyglass = new Spyglass(d.root, d.camera, () => spyTargets(d.world(), d.islands(), d.drawn), offer, d.redraw, () => !d.walking());
    d.aim({
      mark: () => {
        const m = store.mark;
        const at = m ? (d.gateAt?.() ?? null) : null;
        return m ? { dest: m, name: this.marks.name() ?? '', ...(at ? { at: { x: at.x, z: at.z, near: 12, flag: flagBeside(at) } } : {}) } : null;
      },
    });
  }

  /** Every frame: getting to the mark clears it (D25). */
  step(dt: number): void {
    this.since += dt;
    if (this.since < ARRIVAL_EVERY || !this.marks.mark) return;
    this.since = 0;
    this.marks.store.leg(this.where());
  }

  get mark(): Destination | null {
    return this.marks.mark;
  }

  /** Clears a mark that can no longer be reached: its island or activity closed or gone here, its course locked or gone (`hub`). */
  prune(hub: HubData | null): void {
    this.marks.store.prune((dest) => reachable(dest, this.d.world(), hub?.courses ?? null));
  }

  /** Marks island `index` of the sea (hold E on its Dock prompt). */
  island(index: number): void {
    const s = this.d.islands()[index]?.section;
    const t = s ? islandTarget(this.d.world(), s.id) : null;
    if (t) this.marks.offer(t);
  }

  /** Where the kid is, for `legFor`. */
  where(): Where {
    const walking = this.d.walking();
    const p = walking ? this.d.kid() : this.d.boat();
    return whereInCourse(this.d.course, this.d.islands(), p.x, p.z, walking, walking ? this.d.at() : null);
  }

  /** The next leg to the mark from here (no clearing: arrival is the guide's). */
  leg(): Leg | null {
    return legFor(this.marks.mark, this.where());
  }

  /** Q raises or lowers the spyglass, Escape lowers it. */
  key(e: KeyboardEvent): void {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.target instanceof HTMLInputElement) return;
    if (e.code === 'KeyQ') this.spyglass.toggle();
    else if (e.code === 'Escape') this.spyglass.toggle(false);
  }

  dispose(): void {
    this.offArrive();
    this.d.aim(null);
    this.d.interaction.markHold = null;
    this.d.book.marking = null;
    this.spyglass.dispose();
    this.marks.dispose();
  }

  /** Another course's name, read once from the hub payload when a mark needs it. */
  private courseName(id: number): string | null {
    if (this.courseNames) return this.courseNames.get(id) ?? null;
    this.courseNames = new Map();
    this.d.hub().then(
      (hub) => {
        for (const c of hub.courses) this.courseNames!.set(c.id, c.fullname);
        this.marks.refresh();
      },
      () => undefined,
    );
    return null;
  }
}

/** What the spyglass can name: every island with a section that is drawn now; one still hidden in the sea haze is not. */
export function spyTargets(world: WorldData, islands: readonly Pick<SeaIsland, 'index' | 'x' | 'z' | 'radius' | 'section'>[], drawn: (index: number) => boolean): SpyTarget[] {
  const out: SpyTarget[] = [];
  for (const i of islands) {
    const t = i.section && drawn(i.index) ? islandTarget(world, i.section.id) : null;
    if (t) out.push({ x: i.x, z: i.z, r: i.radius, target: t });
  }
  return out;
}
