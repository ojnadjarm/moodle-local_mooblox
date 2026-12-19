import { describe, expect, it, vi } from 'vitest';
import { decodeMark, encodeMark, legFor, MarkStore, type Destination, type Leg, type Where } from '../../src/domain/destination';

const HUB: Destination = { kind: 'hub' };
const COURSE: Destination = { kind: 'course', course: 7 };
const ISLAND: Destination = { kind: 'island', course: 7, section: 20 };
const ACTIVITY: Destination = { kind: 'activity', course: 7, section: 20, activity: 300 };
const OTHER: Destination = { kind: 'activity', course: 9, section: 40, activity: 500 };

const inHub: Where = { place: 'hub' };
const ashore = (section: number, at: number | null = null): Where => ({ place: 'course', course: 7, section, walking: true, at });
const afloat = (section: number): Where => ({ place: 'course', course: 7, section, walking: false });

describe('legFor: mark × where → leg', () => {
  const rows: [string, Destination | null, Where, Leg | null][] = [
    ['no mark, hub', null, inHub, null],
    ['no mark, course', null, ashore(20), null],
    ['hub, in the hub', HUB, inHub, { kind: 'arrived' }],
    ['hub, ashore in a course', HUB, ashore(20), { kind: 'gate', to: 'hub' }],
    ['hub, afloat in a course', HUB, afloat(21), { kind: 'gate', to: 'hub' }],
    ['course, from the hub', COURSE, inHub, { kind: 'gate', to: 7 }],
    ['course, from another course', COURSE, { place: 'course', course: 9, section: 40, walking: true }, { kind: 'gate', to: 7 }],
    ['course, in it ashore', COURSE, ashore(21), { kind: 'arrived' }],
    ['course, in it afloat', COURSE, afloat(21), { kind: 'arrived' }],
    ['island, from the hub', ISLAND, inHub, { kind: 'gate', to: 7 }],
    ['island, from another course', ISLAND, { place: 'course', course: 9, section: 40, walking: false }, { kind: 'gate', to: 7 }],
    ['island, ashore on another island', ISLAND, ashore(21), { kind: 'port', section: 20 }],
    ['island, afloat elsewhere', ISLAND, afloat(21), { kind: 'port', section: 20 }],
    ['island, afloat at its own port', ISLAND, afloat(20), { kind: 'port', section: 20 }],
    ['island, ashore on it', ISLAND, ashore(20), { kind: 'arrived' }],
    ['activity, from the hub', ACTIVITY, inHub, { kind: 'gate', to: 7 }],
    ['activity, from another course', OTHER, ashore(20), { kind: 'gate', to: 9 }],
    ['activity, ashore on another island', ACTIVITY, ashore(21), { kind: 'port', section: 20 }],
    ['activity, afloat at its island', ACTIVITY, afloat(20), { kind: 'port', section: 20 }],
    ['activity, ashore on its island', ACTIVITY, ashore(20), { kind: 'pad', section: 20, activity: 300 }],
    ['activity, at another pad there', ACTIVITY, ashore(20, 301), { kind: 'pad', section: 20, activity: 300 }],
    ['activity, at its pad', ACTIVITY, ashore(20, 300), { kind: 'arrived' }],
  ];
  it.each(rows)('%s', (_, dest, where, leg) => {
    expect(legFor(dest, where)).toEqual(leg);
  });
});

describe('mark preference', () => {
  it('round-trips every kind and empties to ""', () => {
    for (const d of [HUB, COURSE, ISLAND, ACTIVITY]) expect(decodeMark(encodeMark(d))).toEqual(d);
    expect(encodeMark(null)).toBe('');
    expect(decodeMark('')).toBeNull();
    expect(decodeMark(null)).toBeNull();
  });

  it('reads anything broken or partial as no mark', () => {
    for (const v of ['{', '[]', '7', '"hub"', '{"kind":"course"}', '{"kind":"course","course":-1}', '{"kind":"island","course":7}', '{"kind":"activity","course":7,"section":20}', '{"kind":"ship","course":7}', '{"kind":"course","course":1.5}']) {
      expect(decodeMark(v)).toBeNull();
    }
  });

  it('keeps only the fields of its kind', () => {
    expect(decodeMark('{"kind":"course","course":7,"section":20,"x":1}')).toEqual(COURSE);
  });
});

describe('MarkStore', () => {
  it('starts from the stored preference', () => {
    expect(new MarkStore(encodeMark(ISLAND), async () => undefined).mark).toEqual(ISLAND);
    expect(new MarkStore('', async () => undefined).mark).toBeNull();
  });

  it('holds one mark: a newer one replaces the older and is saved', () => {
    const save = vi.fn(async () => undefined);
    const store = new MarkStore('', save);
    const seen: (Destination | null)[] = [];
    store.onChange((m) => seen.push(m));
    store.set(ACTIVITY);
    store.set(HUB);
    expect(store.mark).toEqual(HUB);
    expect(seen).toEqual([ACTIVITY, HUB]);
    expect(save.mock.calls).toEqual([[encodeMark(ACTIVITY)], [encodeMark(HUB)]]);
  });

  it('marking the same again changes and saves nothing', () => {
    const save = vi.fn(async () => undefined);
    const store = new MarkStore(encodeMark(COURSE), save);
    store.set({ kind: 'course', course: 7 });
    expect(save).not.toHaveBeenCalled();
  });

  it('arriving clears the mark and empties the preference', () => {
    const save = vi.fn(async () => undefined);
    const store = new MarkStore(encodeMark(ACTIVITY), save);
    expect(store.leg(ashore(20))).toEqual({ kind: 'pad', section: 20, activity: 300 });
    expect(store.mark).toEqual(ACTIVITY);
    expect(store.leg(ashore(20, 300))).toEqual({ kind: 'arrived' });
    expect(store.mark).toBeNull();
    expect(save).toHaveBeenLastCalledWith('');
    expect(store.leg(ashore(20, 300))).toBeNull();
  });

  it('a mark set where the student stands still waits for leaving after a reload (T2777)', () => {
    let held: string | null = null;
    const tab = { get: () => held, set: (v: string | null) => void (held = v) };
    const first = new MarkStore('', async () => undefined, tab);
    first.set(ACTIVITY, true);
    const again = new MarkStore(encodeMark(ACTIVITY), async () => undefined, tab);
    expect(again.leg(ashore(20, 300))).toEqual({ kind: 'arrived' });
    expect(again.mark).toEqual(ACTIVITY);
    again.leg(ashore(20));
    expect(held).toBeNull();
    expect(again.leg(ashore(20, 300))).toEqual({ kind: 'arrived' });
    expect(again.mark).toBeNull();
  });

  it('a mark set elsewhere still clears on arrival after a reload', () => {
    let held: string | null = null;
    const tab = { get: () => held, set: (v: string | null) => void (held = v) };
    new MarkStore('', async () => undefined, tab).set(ACTIVITY);
    const again = new MarkStore(encodeMark(ACTIVITY), async () => undefined, tab);
    again.leg(ashore(20, 300));
    expect(again.mark).toBeNull();
  });

  it('clear empties it; unsubscribe stops the calls', () => {
    const store = new MarkStore(encodeMark(HUB), async () => undefined);
    const fn = vi.fn();
    const off = store.onChange(fn);
    store.clear();
    off();
    store.set(COURSE);
    expect(fn.mock.calls).toEqual([[null]]);
  });

  it('a failed save keeps the mark and only warns', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const store = new MarkStore('', () => Promise.reject(new Error('offline')));
    store.set(COURSE);
    await Promise.resolve();
    await Promise.resolve();
    expect(store.mark).toEqual(COURSE);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
