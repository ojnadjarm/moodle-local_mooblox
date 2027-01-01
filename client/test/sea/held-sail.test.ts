import { describe, expect, it, vi } from 'vitest';
import { HeldSail } from '../../src/sea/held-sail';

describe('a voyage asked for while the boat docks', () => {
  it('sets out once the kid is ashore, and only once', () => {
    const held = new HeldSail();
    const run = vi.fn();
    expect(held.hold('dock', run)).toBe(true);
    for (const mode of ['dock', 'land']) held.step(mode);
    expect(run).not.toHaveBeenCalled();
    for (const mode of ['walk', 'walk']) held.step(mode);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('is the caller\'s to start on land and at the helm', () => {
    expect(['walk', 'sail'].map((mode) => new HeldSail().hold(mode, () => undefined))).toEqual([false, false]);
  });

  it('gives way to what the kid asks for next', () => {
    const held = new HeldSail();
    const [first, second] = [vi.fn(), vi.fn()];
    held.hold('dock', first);
    held.hold('dock', second);
    held.step('walk');
    expect([first, second].map((f) => f.mock.calls.length)).toEqual([0, 1]);
    held.hold('dock', first);
    held.drop();
    held.step('walk');
    expect(first).not.toHaveBeenCalled();
  });
});
