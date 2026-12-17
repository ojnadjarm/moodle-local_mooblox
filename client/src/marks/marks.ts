import type { Destination, MarkStore } from '../domain/destination';
import { htmlToText } from '../ui/style';
import { MarkChip } from './mark-chip';
import type { MarkTarget } from './mark-target';

/** Marking for a place: every way to mark goes through `offer`, which refuses a locked target with its reason on the chip; the compass shows the mark. */
export class Marks {
  private readonly chip: MarkChip;
  private readonly off: () => void;

  constructor(
    readonly store: MarkStore,
    host: HTMLElement,
    private readonly nameOf: (dest: Destination) => string,
  ) {
    this.chip = new MarkChip(host, () => store.clear());
    this.off = store.onChange(() => this.refresh());
    this.refresh();
  }

  get mark(): Destination | null {
    return this.store.mark;
  }

  /** Marks `target` (replacing any mark); a locked one is refused and says why. Returns whether it was marked. */
  offer(target: MarkTarget): boolean {
    if (target.locked) {
      this.chip.refuse(target.name, htmlToText(target.locked));
      return false;
    }
    this.store.set(target.dest);
    return true;
  }

  clear(): void {
    this.store.clear();
  }

  /** The mark's name, '…' while its course world is on its way; null with no mark. */
  name(): string | null {
    const m = this.store.mark;
    return m ? this.nameOf(m) || '…' : null;
  }

  /** Ends a refusal on show once the mark changes. */
  refresh(): void {
    this.chip.show(null);
  }

  /** The chip's element (probes). */
  get element(): HTMLElement {
    return this.chip.element;
  }

  dispose(): void {
    this.off();
    this.chip.dispose();
  }
}
