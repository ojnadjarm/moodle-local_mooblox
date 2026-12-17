import { describe, expect, it } from 'vitest';
import { ARRIVE, NextBeam, NextMarker } from '../../src/travel/next-marker';

const guide = { source: 'sequence' };

describe('keeper Next marker', () => {
  it('marks an activity only with a guide', () => {
    const m = new NextMarker();
    expect(m.set(41, null)).toBe(false);
    expect(m.activity).toBeNull();
    expect(m.set(41, guide)).toBe(true);
    expect(m.activity).toBe(41);
  });

  it('holds one mark at a time: a new one replaces the old', () => {
    const m = new NextMarker();
    m.set(41, guide);
    m.set(44, { source: 'flow', next: 44 });
    expect(m.activity).toBe(44);
  });

  it('clears on arrival at the marked activity, not before and not at another one', () => {
    const m = new NextMarker();
    m.set(41, guide);
    expect(m.reach(41, ARRIVE + 0.5)).toBe(false);
    expect(m.reach(44, 0)).toBe(false);
    expect(m.activity).toBe(41);
    expect(m.reach(41, ARRIVE - 0.1)).toBe(true);
    expect(m.activity).toBeNull();
    expect(m.reach(41, 0)).toBe(false);
  });

  it('drops the mark when the guide goes away', () => {
    const m = new NextMarker();
    m.set(41, guide);
    m.sync(guide);
    expect(m.activity).toBe(41);
    m.sync(null);
    expect(m.activity).toBeNull();
  });

  it('stands the beam where placed and hides it with null', () => {
    const b = new NextBeam();
    expect(b.group.visible).toBe(false);
    b.place({ x: 3, y: 1, z: -4 });
    expect(b.group.visible).toBe(true);
    expect(b.group.position.toArray()).toEqual([3, 1, -4]);
    b.update(0.5);
    b.place(null);
    expect(b.group.visible).toBe(false);
    b.dispose();
  });
});
