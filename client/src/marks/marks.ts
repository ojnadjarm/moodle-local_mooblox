import type { Destination, MarkStore } from '../domain/destination';
import { htmlToText } from '../ui/style';
import { MarkChip } from './mark-chip';
import type { MarkTarget } from './mark-target';

/** Why a course or the hub the student is in cannot be marked. */
export const HERE = 'You are here';

/**
 * Marks `target` in `store`, replacing any mark: '' when marked, else why not (its lock as Moodle gives it, or `HERE` for the
 * place the student is in). An island or activity underfoot is marked and clears once the student leaves and comes back.
 */
export function offerMark(store: MarkStore, target: MarkTarget, here: (dest: Destination) => boolean): string {
  if (target.locked) return target.locked;
  const at = here(target.dest);
  if (at && (target.dest.kind === 'course' || target.dest.kind === 'hub')) return HERE;
  store.set(target.dest, at);
  return '';
}

/** Marking for a place: every way to mark goes through `offer`, which refuses a locked target with its reason on the chip; the compass shows the mark. */
export class Marks {
  private readonly chip: MarkChip;
  private readonly off: () => void;

  constructor(
    readonly store: MarkStore,
    host: HTMLElement,
    private readonly nameOf: (dest: Destination) => string,
    private readonly here: (dest: Destination) => boolean = () => false,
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
    const why = offerMark(this.store, target, this.here);
    if (why) this.chip.refuse(target.name, htmlToText(why));
    return !why;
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
