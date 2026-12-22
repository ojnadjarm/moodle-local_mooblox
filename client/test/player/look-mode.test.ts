import { describe, expect, it } from 'vitest';
import { LookModel, type LookEvent } from '../../src/player/look-mode';

/** Feeds events, returning the actions asked for. */
const run = (m: LookModel, events: LookEvent[]) => events.map((e) => m.handle(e));

describe('LookModel', () => {
  it('a newcomer keeps the cursor: no key press asks for the lock', () => {
    const m = new LookModel();
    expect(run(m, ['key', 'key'])).toEqual([null, null]);
    expect(m.mode).toBe('off');
  });

  it('Tab turns mouse-look on and off', () => {
    const m = new LookModel();
    expect(run(m, ['toggle', 'locked'])).toEqual(['lock', null]);
    expect(m.mode).toBe('locked');
    expect(run(m, ['toggle', 'unlocked'])).toEqual(['unlock', null]);
    expect(m.mode).toBe('off');
    expect(m.chosen).toBe(false);
  });

  it('chosen in the place before, the first key press takes the lock again, once', () => {
    const m = new LookModel(true);
    expect(run(m, ['key', 'locked', 'unlocked', 'key'])).toEqual(['lock', null, null, null]);
    expect(m.mode).toBe('off');
  });

  it('Esc (the browser drops the lock) frees the cursor; Tab locks again', () => {
    const m = new LookModel();
    run(m, ['toggle', 'locked', 'unlocked']);
    expect(m.mode).toBe('off');
    expect(run(m, ['toggle'])).toEqual(['lock']);
  });

  it('a panel frees the cursor while open and locks again on close', () => {
    const m = new LookModel();
    run(m, ['toggle', 'locked']);
    expect(run(m, ['panel-open', 'unlocked', 'toggle'])).toEqual(['unlock', null, null]);
    expect(m.mode).toBe('held');
    expect(run(m, ['panel-close', 'locked'])).toEqual(['lock', null]);
    expect(m.mode).toBe('locked');
  });

  it('a panel opened with the cursor out leaves it out after it closes', () => {
    const m = new LookModel();
    expect(run(m, ['panel-open', 'panel-close'])).toEqual([null, null]);
    expect(m.mode).toBe('off');
  });

  it('a lock that lands while a panel is open is let go at once', () => {
    const m = new LookModel();
    run(m, ['toggle', 'panel-open']);
    expect(run(m, ['locked'])).toEqual(['unlock']);
  });
});
