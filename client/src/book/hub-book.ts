import { legFor, MarkStore, type Leg } from '../domain/destination';
import type { WorldData } from '../domain/types';
import type { HubData } from '../hub/courses';
import type { HubStrings } from '../hub/hub-strings';
import type { PathOrder } from '../hub/path-order';
import { courseTarget, markName } from '../marks/mark-target';
import { Marks } from '../marks/marks';
import type { Bag } from '../ui/bag';
import { Panel } from '../ui/panel';
import { DEFAULT_GLOBAL_BOOK_STRINGS, renderGlobalBook } from './global-book';

/** What the hub's book needs from the hub. */
export interface HubBookDeps {
  readonly root: HTMLElement;
  readonly bag: Pick<Bag, 'add'>;
  /** The book's name in the bag. */
  readonly label: string;
  readonly hub: HubData;
  readonly strings: HubStrings;
  readonly store: MarkStore;
  readonly world: (course: number) => Promise<WorldData>;
  /** Pauses the world while the book is open; resolves the pause on close. */
  readonly pause: () => void;
  readonly resume: () => void;
  /** Whether another panel holds the screen. */
  readonly busy: () => boolean;
  /** Go there for a course: the book has closed and the course is the mark. */
  readonly go: (course: number) => void;
  /** The course paths' tags and Next courses. */
  readonly path?: Pick<PathOrder, 'tags' | 'next'>;
}

/** The hub's book (B or the bag): the student's courses, each with "Go there" (it marks the course and sails out to it). */
export class HubBook {
  readonly marks: Marks;
  private readonly panel: Panel;
  private readonly worlds = new Map<number, Promise<WorldData>>();
  private readonly loaded = new Map<number, WorldData>();

  constructor(private readonly d: HubBookDeps) {
    const names = new Map(d.hub.courses.map((c) => [c.id, c.fullname]));
    this.marks = new Marks(d.store, d.root, (dest) => markName(dest, (id) => names.get(id) ?? null, (id) => this.loaded.get(id) ?? null, d.strings.hub_port));
    this.panel = new Panel(d.root);
    d.bag.add('book', d.label, () => this.toggle());
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyB' && !e.repeat && !(e.target instanceof HTMLInputElement)) this.toggle();
    });
    // A mark on an island or activity is named once its course's world is in.
    const m = d.store.mark;
    if (m && (m.kind === 'island' || m.kind === 'activity')) void this.world(m.course).catch(() => undefined);
  }

  get isOpen(): boolean {
    return this.panel.isOpen;
  }

  /** The next leg to the mark from the hub (no clearing: arrival is the guide's). */
  leg(): Leg | null {
    return legFor(this.d.store.mark, { place: 'hub' });
  }

  toggle(): void {
    if (this.panel.isOpen) this.panel.close();
    else if (!this.d.busy()) void this.open();
  }

  /** Opens the book; a mark closes it. */
  async open(): Promise<void> {
    const words = { ...DEFAULT_GLOBAL_BOOK_STRINGS, search: this.d.strings.hub_search, none: this.d.strings.hub_search_none };
    let chosen: number | null = null;
    const content = renderGlobalBook(this.d.hub.courses, this.d.strings, {
      mark: () => this.d.store.mark,
      go: (id) => {
        chosen = id;
        this.panel.close();
      },
      ...(this.d.path ? { path: this.d.path } : {}),
    }, words);
    this.d.pause();
    try {
      await this.panel.open('Book', content);
    } finally {
      this.d.resume();
    }
    const course = this.d.hub.courses.find((c) => c.id === chosen);
    if (course && this.marks.offer(courseTarget(course))) this.d.go(course.id);
  }

  /** A course's world, fetched once. */
  private world(id: number): Promise<WorldData> {
    let w = this.worlds.get(id);
    if (!w) {
      w = this.d.world(id).then((world) => {
        this.loaded.set(id, world);
        this.marks.refresh();
        return world;
      });
      w.catch(() => this.worlds.delete(id));
      this.worlds.set(id, w);
    }
    return w;
  }
}
