import { describe, expect, it, vi } from 'vitest';
import { EKey, HOLD_MS } from '../../src/ui/e-key';

/** A key target that hands back its keydown and keyup listeners. */
function target(): { add: Pick<Window, 'addEventListener'>; press: (code: string, repeat?: boolean) => void; release: (code: string) => void } {
  const listeners: Record<string, (e: unknown) => void> = {};
  const fire = (type: string, code: string, repeat = false) => listeners[type]?.({ code, repeat, target: null, preventDefault: () => {} });
  return {
    add: { addEventListener: ((type: string, fn: (e: unknown) => void) => (listeners[type] = fn)) as Window['addEventListener'] },
    press: (code, repeat = false) => fire('keydown', code, repeat),
    release: (code) => fire('keyup', code),
  };
}

describe('the E key', () => {
  it('runs only the nearest action on offer, never two at once', () => {
    vi.stubGlobal('HTMLInputElement', class {});
    try {
      const t = target();
      const keys = new EKey(t.add);
      const lift = vi.fn();
      const guide = vi.fn();
      const hidden = vi.fn();
      let liftD: number | null = 2;
      keys.add({ distance: () => liftD, run: lift });
      keys.add({ distance: () => 3, run: guide });
      keys.add({ distance: () => null, run: hidden });
      t.press('KeyE');
      expect([lift.mock.calls.length, guide.mock.calls.length, hidden.mock.calls.length]).toEqual([1, 0, 0]);
      liftD = null;
      t.press('KeyE');
      expect([lift.mock.calls.length, guide.mock.calls.length]).toEqual([1, 1]);
      t.press('KeyE', true);
      t.press('KeyQ');
      expect([lift.mock.calls.length, guide.mock.calls.length]).toEqual([1, 1]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('leaves only the button of what E would run on screen', () => {
    const keys = new EKey(target().add);
    const [near, far] = [{ aside: vi.fn() }, { aside: vi.fn() }];
    let d: number | null = 1;
    keys.add({ distance: () => d, run: () => {}, prompt: near });
    keys.add({ distance: () => 5, run: () => {}, prompt: far });
    keys.settle();
    expect([near.aside.mock.lastCall, far.aside.mock.lastCall]).toEqual([[false], [true]]);
    d = null;
    keys.settle();
    expect(far.aside.mock.lastCall).toEqual([false]);
  });

  it('stops offering a removed action', () => {
    const keys = new EKey(target().add);
    const remove = keys.add({ distance: () => 1, run: () => {} });
    expect(keys.pick()).not.toBeNull();
    remove();
    expect(keys.pick()).toBeNull();
  });

  it('an action that can be held: a tap runs it on release, a hold of HOLD_MS marks instead', () => {
    vi.stubGlobal('HTMLInputElement', class {});
    vi.useFakeTimers();
    try {
      const t = target();
      const keys = new EKey(t.add);
      const run = vi.fn();
      const hold = vi.fn();
      keys.add({ distance: () => 1, run, hold });
      t.press('KeyE');
      expect(run).not.toHaveBeenCalled();
      t.release('KeyE');
      expect([run.mock.calls.length, hold.mock.calls.length]).toEqual([1, 0]);
      t.press('KeyE');
      t.press('KeyE', true);
      vi.advanceTimersByTime(HOLD_MS);
      t.release('KeyE');
      expect([run.mock.calls.length, hold.mock.calls.length]).toEqual([1, 1]);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('an action with no hold still runs on the press', () => {
    vi.stubGlobal('HTMLInputElement', class {});
    try {
      const t = target();
      const run = vi.fn();
      new EKey(t.add).add({ distance: () => 1, run, hold: null });
      t.press('KeyE');
      expect(run).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
