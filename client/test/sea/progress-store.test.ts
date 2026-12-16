import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Logbook } from '../../src/sea/logbook';
import { ProgressStore } from '../../src/sea/progress-store';
import { SeaSave } from '../../src/sea/sea-save';

describe('ProgressStore', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('saves the sea memory and the logbook once, after the last change', () => {
    const saved: string[] = [];
    const store = new ProgressStore('', async (v) => void saved.push(v), 800);
    const memory = new SeaSave(90, store);
    const log = new Logbook(90, store);
    memory.add('awake', 12);
    memory.add('lit', 12);
    log.arrive('Reading');
    log.note('spot', 'Dolphins');
    vi.advanceTimersByTime(799);
    expect(saved).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(saved).toHaveLength(1);
    expect(Object.keys(JSON.parse(saved[0]!))).toEqual(['mooblox-sea-90', 'mooblox-sea-log-90']);
  });

  it('brings the progress back on the next visit', () => {
    let saved = '';
    const first = new ProgressStore('', async (v) => void (saved = v));
    new SeaSave(90, first).add('awake', 12);
    const log = new Logbook(90, first);
    log.arrive('Reading');
    log.note('catch', 'Sunny Snapper', 0.4);
    first.flush();

    const again = new ProgressStore(saved, async () => undefined);
    expect(new SeaSave(90, again).has('awake', 12)).toBe(true);
    const back = new Logbook(90, again);
    expect(back.entries.map((e) => `${e.kind}:${e.name}`)).toEqual(['arrive:Reading', 'catch:Sunny Snapper']);
    expect(back.best).toEqual({ name: 'Sunny Snapper', size: 0.4 });
    expect(new SeaSave(91, again).has('awake', 12)).toBe(false);
  });

  it('starts fresh from a broken or foreign value and flushes nothing unchanged', () => {
    const save = vi.fn(async () => undefined);
    for (const stored of ['{', '[1,2]', 'null']) expect(new ProgressStore(stored, save).getItem('mooblox-sea-90')).toBeNull();
    new ProgressStore('{}', save).flush();
    expect(save).not.toHaveBeenCalled();
  });
});
