import type { WorldData } from '../domain/types';
import type { FrameGate } from '../perf/frame-gate';
import { activityTarget } from '../marks/mark-target';
import type { Bag } from './bag';
import { bookTabs, renderBook, type BookMarking } from './book';
import type { Panel } from './panel';

/** An extra page of the book (rewards pages); rendered fresh each time it is shown. */
export interface BookPage {
  readonly id: string;
  readonly label: string;
  render(): HTMLElement;
}

/** Opens the course book from the bag or with key B; "Go there" closes it, marks the activity and hands it to `goTo`. */
export class BookController {
  private showing = false;
  private readonly pages: BookPage[] = [];
  private courseLabel = 'Course';
  /** The student's mark: Go there sets it on the activity. */
  marking: BookMarking | null = null;

  constructor(
    bag: Pick<Bag, 'add'> | null,
    label: string,
    private readonly panel: Panel,
    private readonly gate: FrameGate,
    private readonly world: () => WorldData,
    private readonly goTo: (activityId: number) => void,
    private readonly here: () => number | null = () => null,
  ) {
    bag?.add('book', label, () => this.toggle());
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyB' && !e.repeat && !(e.target instanceof HTMLInputElement)) {
        this.toggle();
      }
    });
  }

  /** Adds a page after the course list; with any page added the book shows tabs, the course list first. */
  addPage(page: BookPage, courseLabel?: string): void {
    if (this.pages.some((p) => p.id === page.id)) return;
    this.pages.push(page);
    if (courseLabel) this.courseLabel = courseLabel;
  }

  toggle(): void {
    if (this.showing) {
      this.panel.close();
    } else if (!this.panel.isOpen) {
      void this.open();
    }
  }

  /** Opens the book at a page id ('course' or an added page). */
  async open(pageId = 'course'): Promise<void> {
    const world = this.world();
    let chosen: number | null = null;
    const course: BookPage = {
      id: 'course',
      label: this.courseLabel,
      render: () =>
        renderBook(
          world,
          (id) => {
            chosen = id;
            this.panel.close();
          },
          this.here(),
        ),
    };
    const content = this.pages.length ? bookTabs([course, ...this.pages], pageId) : course.render();
    this.showing = true;
    this.gate.pause();
    try {
      await this.panel.open(world.courseName, content);
    } finally {
      this.showing = false;
      this.gate.resume();
    }
    if (chosen !== null) {
      goThere(world, chosen, this.marking, this.goTo);
    }
  }
}

/** Go there: the activity becomes the student's mark (a locked one is refused with its reason), then the trip starts. */
export function goThere(world: WorldData, activityId: number, marking: BookMarking | null, goTo: (activityId: number) => void): boolean {
  const target = activityTarget(world, activityId);
  if (target?.locked) {
    marking?.offer(target);
    return false;
  }
  if (target) marking?.offer(target);
  goTo(activityId);
  return true;
}
