/** Undo stack of what is being edited; the top is the current one. */
export class LookHistory<T> {
  private readonly stack: T[];

  constructor(initial: T) {
    this.stack = [initial];
  }

  get current(): T {
    return this.stack[this.stack.length - 1]!;
  }

  get canUndo(): boolean {
    return this.stack.length > 1;
  }

  /** Records a change; an identical one is ignored. */
  push(next: T): void {
    if (JSON.stringify(next) !== JSON.stringify(this.current)) {
      this.stack.push(next);
    }
  }

  undo(): T {
    if (this.canUndo) {
      this.stack.pop();
    }
    return this.current;
  }

  /** Starts over from `start`, forgetting the past. */
  reset(start: T): void {
    this.stack.length = 0;
    this.stack.push(start);
  }
}
