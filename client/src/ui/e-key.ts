/** Something the E key can do: its distance from the kid while it is on offer (null when not), the action, its button, and what holding E does (marking). */
export interface EAction {
  distance(): number | null;
  run(): void;
  readonly prompt?: { aside(on: boolean): void };
  readonly hold?: (() => void) | null;
}

/** How long E is held (ms) before it marks instead of running. */
export const HOLD_MS = 600;

/** The one E key handler of a page: each press runs only the nearest action on offer. */
export class EKey {
  private readonly actions = new Set<EAction>();
  /** A press on an action that can be held: released early it runs, held HOLD_MS it holds. */
  private pressed: { action: EAction; timer: ReturnType<typeof setTimeout> } | null = null;

  constructor(target: Pick<Window, 'addEventListener'>) {
    target.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyE' || e.target instanceof HTMLInputElement) return;
      if (e.repeat) {
        if (this.pressed) e.preventDefault();
        return;
      }
      const a = this.pick();
      if (!a) return;
      e.preventDefault();
      const hold = a.hold;
      if (!hold) {
        a.run();
        return;
      }
      if (this.pressed) clearTimeout(this.pressed.timer);
      this.pressed = {
        action: a,
        timer: setTimeout(() => {
          this.pressed = null;
          hold();
        }, HOLD_MS),
      };
    });
    target.addEventListener('keyup', (e) => {
      if (e.code !== 'KeyE' || !this.pressed) return;
      const { action, timer } = this.pressed;
      clearTimeout(timer);
      this.pressed = null;
      action.run();
    });
  }

  /** Offers an action; returns its removal. */
  add(action: EAction): () => void {
    this.actions.add(action);
    return () => this.actions.delete(action);
  }

  /** The action a press would run now. */
  pick(): EAction | null {
    let best: EAction | null = null;
    let bestD = Infinity;
    for (const a of this.actions) {
      const d = a.distance();
      if (d !== null && d < bestD) {
        best = a;
        bestD = d;
      }
    }
    return best;
  }

  /** Leaves on screen only the button of the action E would run; call once per frame. */
  settle(): void {
    const best = this.pick();
    for (const a of this.actions) a.prompt?.aside(a !== best);
  }
}

let shared: EKey | null = null;

/** The page's E key handler (created on first use). */
export function eKey(): EKey {
  return (shared ??= new EKey(window));
}

/** Forgets the page's E key handler (a place left; its key listener went with it). */
export function dropEKey(): void {
  shared = null;
}
