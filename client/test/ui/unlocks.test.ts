import { describe, expect, it, vi } from 'vitest';
import { decodeSeen, diffUnlocks, UnlockQueue, UnlockWatch, type Lockable } from '../../src/ui/unlocks';
import { cardTop } from '../../src/ui/unlock-card';

const row = (id: number, locked: boolean): Lockable => ({ id, name: `S${id}`, locked });

describe('diffUnlocks', () => {
  it('fires a locked id that is open now', () => {
    const d = diffUnlocks([2, 3], [row(1, false), row(2, false), row(3, true)]);
    expect(d.opened.map((x) => x.id)).toEqual([2]);
    expect(d.locked).toEqual([3]);
  });

  it('fires nothing on a first look', () => {
    expect(diffUnlocks(null, [row(1, false), row(2, true)]).opened).toEqual([]);
  });

  it('fires nothing for an id never seen locked', () => {
    expect(diffUnlocks([], [row(5, false)]).opened).toEqual([]);
  });
});

describe('decodeSeen', () => {
  it('reads a JSON list of ids, null otherwise', () => {
    expect(decodeSeen('[3,1]')).toEqual([3, 1]);
    expect(decodeSeen('[]')).toEqual([]);
    expect(decodeSeen(null)).toBeNull();
    expect(decodeSeen('')).toBeNull();
    expect(decodeSeen('{"a":1}')).toBeNull();
  });
});

describe('UnlockWatch', () => {
  const watch = (stored: string | null) => {
    let value = stored;
    const fired: number[][] = [];
    const save = vi.fn(async (v: string) => void (value = v));
    const w = new UnlockWatch({ load: async () => value, save, fire: (o) => fired.push(o.map((x) => x.id)) });
    return { w, fired, save, value: () => value };
  };

  it('fires a locked → open change once, then not again', async () => {
    const t = watch('[2]');
    await t.w.check([row(1, false), row(2, false)]);
    await t.w.check([row(1, false), row(2, false)]);
    expect(t.fired).toEqual([[2]]);
    expect(t.value()).toBe('[]');
  });

  it('does not re-fire an unlock already seen on an earlier visit', async () => {
    const first = watch('[2]');
    await first.w.check([row(2, false)]);
    const again = watch(first.value());
    await again.w.check([row(2, false)]);
    expect(again.fired).toEqual([]);
  });

  it('keeps the first look silent and saves what is locked', async () => {
    const t = watch(null);
    await t.w.check([row(1, false), row(2, true), row(3, true)]);
    expect(t.fired).toEqual([]);
    expect(t.value()).toBe('[2,3]');
  });

  it('fires an unlock that happens while in the world', async () => {
    const t = watch(null);
    await t.w.check([row(1, false), row(2, true)]);
    await t.w.check([row(1, false), row(2, false)]);
    expect(t.fired).toEqual([[2]]);
  });

  it('saves only on a change', async () => {
    const t = watch('[2]');
    await t.w.check([row(2, true)]);
    expect(t.save).not.toHaveBeenCalled();
  });
});

describe('UnlockQueue', () => {
  it('shows two unlocks one after the other, not stacked', () => {
    const q = new UnlockQueue<{ key: string }>();
    q.add({ key: 'a' });
    q.add({ key: 'b' });
    expect(q.current?.key).toBe('a');
    expect(q.waiting).toBe(1);
    q.done();
    expect(q.current?.key).toBe('b');
    q.done();
    expect(q.current).toBeNull();
  });

  it('drops a repeat of one shown or waiting', () => {
    const q = new UnlockQueue<{ key: string }>();
    q.add({ key: 'a' });
    q.add({ key: 'a' });
    q.add({ key: 'b' });
    q.add({ key: 'b' });
    expect(q.waiting).toBe(1);
  });
});

describe('cardTop', () => {
  const card = { x: 12, w: 312, h: 130 };
  it('keeps its top with nothing in its column', () => {
    expect(cardTop(card, 76, [{ x: 336, y: 74, w: 52, h: 52 }])).toBe(76);
  });

  it('goes under the compass and then under the counters in its way', () => {
    const compass = { x: 12, y: 62, w: 376, h: 60 };
    const counts = { x: 12, y: 200, w: 150, h: 30 };
    expect(cardTop(card, 76, [compass, counts])).toBe(238);
  });
});
