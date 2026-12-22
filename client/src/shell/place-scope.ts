type Listen = EventTarget['addEventListener'];
type Unlisten = EventTarget['removeEventListener'];

interface Listener {
  readonly target: EventTarget;
  readonly type: string;
  readonly fn: EventListenerOrEventListenerObject;
  readonly capture: boolean;
}

const captureOf = (o: boolean | EventListenerOptions | undefined): boolean => (typeof o === 'boolean' ? o : !!o?.capture);

/** The path the client's code is served from (the bundle and its chunks; `src/` in dev and tests). */
const CLIENT = new URL('../', import.meta.url).pathname;

/** Whether the code adding a listener is the client's: frame 1 of `stack` is the scope's wrapper, frame 2 its caller. */
export function clientStack(stack: string, client = CLIENT): boolean {
  return stack.split('\n')[2]?.includes(client) ?? false;
}

/**
 * What a place leaves on the page while it runs: listeners the client's code adds to the targets that outlive it (window,
 * document and its root element, the shell's root; Moodle's own scripts keep theirs), the nodes it adds under the root, and its own teardown
 * steps. `close()` undoes them all.
 */
export class PlaceScope {
  private listeners: Listener[] = [];
  private readonly steps: (() => void)[] = [];
  private readonly spared = new Set<Node>();
  private before = new Set<Node>();
  private own: { target: EventTarget; add: PropertyDescriptor | undefined; remove: PropertyDescriptor | undefined }[] = [];
  private open = false;

  constructor(
    private readonly targets: readonly EventTarget[],
    private readonly host: Element,
    private readonly mine: (stack: string) => boolean = clientStack,
  ) {}

  /** Starts recording: every listener added to a target and every node added under the host belongs to the place. */
  start(): void {
    this.before = new Set(this.host.childNodes);
    this.own = this.targets.map((target) => ({ target, add: Object.getOwnPropertyDescriptor(target, 'addEventListener'), remove: Object.getOwnPropertyDescriptor(target, 'removeEventListener') }));
    for (const target of this.targets) {
      const add = target.addEventListener as Listen;
      const remove = target.removeEventListener as Unlisten;
      target.addEventListener = (type: string, fn: EventListenerOrEventListenerObject | null, o?: boolean | AddEventListenerOptions): void => {
        add.call(target, type, fn, o);
        if (fn && this.mine(new Error().stack ?? '')) this.listeners.push({ target, type, fn, capture: captureOf(o) });
      };
      target.removeEventListener = (type: string, fn: EventListenerOrEventListenerObject | null, o?: boolean | EventListenerOptions): void => {
        remove.call(target, type, fn, o);
        const capture = captureOf(o);
        this.listeners = this.listeners.filter((l) => !(l.target === target && l.type === type && l.fn === fn && l.capture === capture));
      };
    }
    this.open = true;
  }

  /** Runs `step` on close (steps run newest first). */
  defer(step: () => void): void {
    this.steps.push(step);
  }

  /** Leaves `node` under the host on close (the shell's own marks). */
  spare(node: Node): void {
    this.spared.add(node);
  }

  /** Runs the steps, removes the place's listeners and nodes and stops recording. */
  close(): void {
    if (!this.open) return;
    this.open = false;
    for (const step of this.steps.splice(0).reverse()) {
      try {
        step();
      } catch (e) {
        console.error('mooblox: leaving the place failed', e);
      }
    }
    for (const { target, add, remove } of this.own) {
      restore(target, 'addEventListener', add);
      restore(target, 'removeEventListener', remove);
    }
    for (const l of this.listeners) l.target.removeEventListener(l.type, l.fn, l.capture);
    this.listeners = [];
    for (const node of [...this.host.childNodes]) if (!this.before.has(node) && !this.spared.has(node)) node.remove();
  }

  /** Listeners the place holds now (probes). */
  get held(): number {
    return this.listeners.length;
  }
}

/** Puts back a target's own property as it was before `start` (absent: the prototype's method shows again). */
function restore(target: EventTarget, key: string, was: PropertyDescriptor | undefined): void {
  if (was) Object.defineProperty(target, key, was);
  else delete (target as unknown as Record<string, unknown>)[key];
}
