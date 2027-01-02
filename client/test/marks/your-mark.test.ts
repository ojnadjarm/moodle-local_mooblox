import { BackSide } from 'three';
import { describe, expect, it, vi } from 'vitest';
import e2e from '../fixtures/get_world_e2e90.json';
import { toWorld } from '../../src/domain/mapper';
import { decodeMark, legFor, MarkStore, type Destination, type Where } from '../../src/domain/destination';
import { HERE, offerMark } from '../../src/marks/marks';
import { activityTarget, courseTarget, islandTarget, reachable } from '../../src/marks/mark-target';
import { MarkLight, markSpot } from '../../src/sea/mark-light';
import type { Plot } from '../../src/world/layout';

const world = toWorld(e2e);
const HUB: Destination = { kind: 'hub' };
const ACT: Destination = { kind: 'activity', course: 90, section: 420, activity: 915 };
const ISLAND: Destination = { kind: 'island', course: 90, section: 420 };
const OTHER: Destination = { kind: 'course', course: 7 };
const inHub: Where = { place: 'hub' };
const ashore = (section: number, at: number | null = null): Where => ({ place: 'course', course: 90, section, walking: true, at });
const nowhere = (): boolean => false;
const courses = [
  { id: 7, fullname: 'Voyage 2', state: 'open', reason: '' },
  { id: 8, fullname: 'Voyage 3', state: 'locked', reason: 'Finish Voyage 2 first' },
] as const;

/** A store whose preference is a plain string, as Moodle keeps it. */
function stored(initial = '') {
  const pref = { value: initial };
  const store = new MarkStore(pref.value, async (v) => void (pref.value = v));
  return { pref, store };
}

describe('one mark: marking anything replaces the older one everywhere', () => {
  it('activity, island, another course and the hub in turn leave exactly one mark, the newest, in the preference', () => {
    const { pref, store } = stored();
    const targets = [activityTarget(world, 915)!, islandTarget(world, 420)!, courseTarget(courses[0]), { dest: HUB, name: 'Harbour', locked: '' }];
    for (const t of targets) {
      expect(offerMark(store, t, nowhere)).toBe('');
      expect(store.mark).toEqual(t.dest);
      expect(decodeMark(pref.value)).toEqual(t.dest);
    }
  });
});

describe('a locked row refuses the mark with its reason', () => {
  it('keeps the older mark and says why (Path flow’s course lock, Moodle’s activity lock)', () => {
    const { pref, store } = stored();
    offerMark(store, islandTarget(world, 420)!, nowhere);
    const before = pref.value;
    expect(offerMark(store, courseTarget(courses[1]), nowhere)).toBe('Finish Voyage 2 first');
    expect(offerMark(store, activityTarget(world, 932)!, nowhere)).toMatch(/^Not available unless/);
    expect(store.mark).toEqual(ISLAND);
    expect(pref.value).toBe(before);
  });

  it('the course or hub the student is in is not a mark: “You are here”', () => {
    const { store } = stored();
    expect(offerMark(store, { dest: HUB, name: 'Harbour', locked: '' }, (d) => legFor(d, inHub)?.kind === 'arrived')).toBe(HERE);
    expect(store.mark).toBeNull();
  });
});

describe('arrival clears the mark and empties the preference, still empty after a reload', () => {
  const cases: [string, Destination, Where, Where][] = [
    ['the hub', HUB, ashore(421), inHub],
    ['another course', OTHER, inHub, { place: 'course', course: 7, section: 0, walking: false }],
    ['an island', ISLAND, ashore(421), ashore(420)],
    ['an activity', ACT, ashore(420), ashore(420, 915)],
  ];
  for (const [name, dest, away, there] of cases) {
    it(name, () => {
      const { pref, store } = stored();
      const arrived = vi.fn();
      store.onArrive(arrived);
      store.set(dest);
      expect(store.leg(away)?.kind).not.toBe('arrived');
      expect(store.mark).toEqual(dest);
      expect(store.leg(there)).toEqual({ kind: 'arrived' });
      expect(store.mark).toBeNull();
      expect(pref.value).toBe('');
      expect(arrived).toHaveBeenCalledExactlyOnceWith(dest);
      expect(new MarkStore(pref.value, async () => undefined).mark).toBeNull();
    });
  }

  it('a crossing into the marked course clears it on entering (the stored mark of the page before)', () => {
    const { pref, store } = stored(JSON.stringify(OTHER));
    store.leg({ place: 'course', course: 7, section: 0, walking: false });
    expect(pref.value).toBe('');
  });
});

describe('arrival, not standing there (T2745: hold E on the pad underfoot)', () => {
  it('a mark set where the student stands stays until they leave and come back', () => {
    const { pref, store } = stored();
    const arrived = vi.fn();
    store.onArrive(arrived);
    const here = (d: Destination): boolean => legFor(d, ashore(420, 915))?.kind === 'arrived';
    expect(offerMark(store, activityTarget(world, 915)!, here)).toBe('');
    for (let k = 0; k < 5; k++) store.leg(ashore(420, 915));
    expect(store.mark).toEqual(ACT);
    expect(arrived).not.toHaveBeenCalled();
    store.leg(ashore(420));
    expect(store.mark).toEqual(ACT);
    store.leg(ashore(420, 915));
    expect(store.mark).toBeNull();
    expect(pref.value).toBe('');
    expect(arrived).toHaveBeenCalledOnce();
  });
});

describe('a mark that can no longer be reached is cleared', () => {
  it('an island or activity closed or gone, a course locked or gone; the hub always; unknown data keeps it', () => {
    const closed = { ...world, sections: world.sections.map((s) => (s.id === 420 ? { ...s, available: false, lock: 'Finish General first' } : s)) };
    expect(reachable(ACT, world, null)).toBe(true);
    expect(reachable(ACT, closed, null)).toBe(false);
    expect(reachable(ISLAND, closed, null)).toBe(false);
    expect(reachable({ kind: 'activity', course: 90, section: 420, activity: 1 }, world, null)).toBe(false);
    expect(reachable(OTHER, world, courses)).toBe(true);
    expect(reachable({ kind: 'course', course: 8 }, world, courses)).toBe(false);
    expect(reachable({ kind: 'island', course: 99, section: 1 }, world, courses)).toBe(false);
    expect(reachable(OTHER, world, null)).toBeNull();
    expect(reachable(HUB, null, null)).toBe(true);
    const { pref, store } = stored(JSON.stringify(ACT));
    store.prune((d) => reachable(d, closed, null));
    expect(store.mark).toBeNull();
    expect(pref.value).toBe('');
  });
});

describe('the light stands on the activity once ashore on its island, else on its island’s port', () => {
  const plot = { x: 110, z: 5, facing: 0, activityId: 915 } as Plot;
  const islandOf = (s: number) => (s === 420 ? 1 : -1);
  const plotOf = (a: number) => (a === 915 ? plot : null);
  const spot = (dest: Destination | null, walking: boolean, current: number) => markSpot(dest, 90, { walking, current }, islandOf, plotOf, 2);
  it('afloat or on another island: the port; ashore on it: the activity; beyond this sea: none', () => {
    expect(spot(ACT, false, 1)).toEqual({ island: 1, plot: null });
    expect(spot(ACT, true, 0)).toEqual({ island: 1, plot: null });
    expect(spot(ACT, true, 1)).toEqual({ island: 1, plot });
    expect(spot(ISLAND, false, 0)).toEqual({ island: 1, plot: null });
    expect(spot(ISLAND, true, 1)).toEqual({ island: 1, plot: null });
    for (const d of [OTHER, HUB, null]) expect(spot(d, true, 0)).toBeNull();
  });

  it('has no air in front of what it marks', () => expect(new MarkLight().mesh.material.side).toBe(BackSide));

  it('goes out before it comes up elsewhere, and leaves nothing behind', () => {
    const light = new MarkLight();
    const port = { x: 100, y: 0, z: 0, r: 7, h: 60 };
    const act = { x: 110, y: 0, z: 5, r: 3, h: 26 };
    const run = (to: typeof port | null, frames: number) => {
      for (let i = 0; i < frames; i++) light.update(1 / 60, to);
    };
    run(port, 60);
    const full = light.on.value;
    let most = 0;
    for (let i = 0; i < 90; i++) {
      const [was, x] = [light.on.value, light.spot?.x];
      light.update(1 / 60, act);
      most = Math.max(most, Math.abs(light.on.value - was));
      if (x !== undefined && light.spot && light.spot.x !== x) expect(was).toBe(0);
    }
    expect(full).toBeGreaterThan(0.8);
    expect(most).toBeLessThan(0.06);
    expect(light.spot).toBe(act);
    run(null, 60);
    expect(light.mesh.visible).toBe(false);
    expect(light.on.value).toBe(0);
    expect(light.spot).toBeNull();
  });
});
