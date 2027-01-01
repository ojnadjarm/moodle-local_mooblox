/** A voyage asked for while the boat is casting off or docking: kept until the kid can set out. */
export class HeldSail {
  private run: (() => void) | null = null;

  /** Keeps `run` if no voyage can start in `mode` (the newest one only); false when one can, and it is the caller's to start. */
  hold(mode: string, run: () => void): boolean {
    this.run = free(mode) ? null : run;
    return this.run !== null;
  }

  drop(): void {
    this.run = null;
  }

  /** Each frame: sets out once `mode` allows it. */
  step(mode: string): void {
    if (!this.run || !free(mode)) return;
    const { run } = this;
    this.run = null;
    run();
  }
}

const free = (mode: string): boolean => mode === 'walk' || mode === 'sail';
