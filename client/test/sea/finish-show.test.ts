import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Climate } from '../../src/world/climate';
import { dueShow, pickIslands, toldShow, type Part } from '../../src/sea/finish/memory';
import { FinishPlan, type Route } from '../../src/sea/finish/plan';
import { SeaSave } from '../../src/sea/sea-save';
import { UnlockCard, type UnlockNotice } from '../../src/ui/unlock-card';

const parts = (finished: number[], open: number[]): Part[] => [1, 2, 3, 4].map((id) => ({ id, finished: finished.includes(id), open: open.includes(id) }));
const store = (): Pick<Storage, 'getItem' | 'setItem'> => {
  const kept = new Map<string, string>();
  return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) };
};

describe('what the finish show remembers', () => {
  it('stays quiet about what was finished before its first look', () => {
    expect(dueShow(undefined, parts([1, 2], [1, 2, 3]))).toBeNull();
    const save = new SeaSave(7, store());
    expect(save.show(parts([1, 2], [1, 2, 3]))).toBeNull();
    expect(save.show(parts([1, 2], [1, 2, 3]))).toBeNull();
  });

  it('is due until it is told, over visits, and then never again', () => {
    const kept = store();
    new SeaSave(7, kept).show(parts([], [1]));
    const due = { done: [1], opened: [2] };
    expect(new SeaSave(7, kept).show(parts([1], [1, 2]))).toEqual(due);
    const save = new SeaSave(7, kept);
    expect(save.show(parts([1], [1, 2]))).toEqual(due);
    save.told(parts([1], [1, 2]));
    expect(save.show(parts([1], [1, 2]))).toBeNull();
    expect(new SeaSave(7, kept).show(parts([1], [1, 2]))).toBeNull();
  });

  it('makes one show of several sections finished and opened together', () => {
    const seen = toldShow(undefined, parts([], [1, 2]));
    const due = dueShow(seen, parts([1, 2], [1, 2, 3, 4]))!;
    expect(due).toEqual({ done: [1, 2], opened: [3, 4] });
    expect(dueShow(toldShow(seen, parts([1, 2], [1, 2, 3, 4])), parts([1, 2], [1, 2, 3, 4]))).toBeNull();
  });

  it('does not play for a section that only opened', () => {
    expect(dueShow(toldShow(undefined, parts([], [1])), parts([], [1, 2]))).toBeNull();
  });
});

describe('where the finish show goes', () => {
  const islandOf = (id: number): number => (id > 4 ? -1 : id);

  it('leaves the finished island the child is on, for the one the guide leads to', () => {
    expect(pickIslands({ done: [1, 2], opened: [3, 4] }, 1, 4, islandOf)).toEqual({ from: 1, to: 4 });
    expect(pickIslands({ done: [1, 2], opened: [3, 4] }, 0, null, islandOf)).toEqual({ from: 2, to: 3 });
  });

  it('stays over the finished island when nothing opened, and is off when it has no island', () => {
    expect(pickIslands({ done: [2], opened: [] }, 2, 3, islandOf)).toEqual({ from: 2, to: 2 });
    expect(pickIslands({ done: [9], opened: [3] }, 2, null, islandOf)).toBeNull();
  });
});

const from = { x: 0, z: 0, radius: 32 };
const route = (more: Partial<Route> = {}): Route => ({
  from, hill: { x: -20, z: 8 }, to: { x: 150, z: 60, radius: 30 }, dock: { x: 150, z: 90, yaw: 0 }, eye: new Vector3(4, 4, 6), look: new Vector3(4, 3, -5),
  clear: { x: 0, z: 0, r: 50 }, aspect: 1.78, still: false, ...more,
});
const own: Partial<Route> = { to: from, dock: { x: 0, z: 32, yaw: 0 } };
const ROUTES: [string, Partial<Route>][] = [
  ['to the next island', {}], ['to one behind the child', { to: { x: -140, z: -90, radius: 30 }, dock: { x: -170, z: -90, yaw: -Math.PI / 2 } }], ['over its own island', own],
  ['to a dock that faces it', { to: { x: 160, z: 10, radius: 30 }, dock: { x: 130, z: 10, yaw: -Math.PI / 2 } }],
  ['on a phone', { aspect: 0.5 }], ['over its own island on a phone', { ...own, aspect: 0.5 }], ['from the sea', { eye: new Vector3(70, 7, 60), look: new Vector3(80, 6, 60) }],
];

describe.each(ROUTES)('a finish show %s', (_, more) => {
  const plan = new FinishPlan(route(more));
  const DT = 1 / 60;
  const frames: { t: number; eye: Vector3; way: Vector3; beast: Vector3 }[] = [];
  for (let t = 0; t <= plan.at.end; t += DT) {
    const [eye, look] = [new Vector3(), new Vector3()];
    plan.camera(t, eye, look);
    frames.push({ t, eye, way: look.sub(eye).normalize(), beast: plan.place(t - plan.at.leap, new Vector3()) });
  }

  it('takes the camera from the child and gives it back where it was', () => {
    for (const f of [frames[0]!, frames.at(-1)!]) {
      expect(f.eye.distanceTo(plan.route.eye)).toBeLessThan(0.1);
      expect(f.way.angleTo(new Vector3().subVectors(plan.route.look, plan.route.eye))).toBeLessThan(0.02);
    }
    expect(plan.away(0)).toBe(0);
    expect(plan.away(plan.at.end)).toBe(0);
  });

  it('moves the camera without a jump, over the water, and never through the animal', () => {
    for (const [i, f] of frames.entries()) {
      expect(f.eye.y).toBeGreaterThan(2);
      const b = frames[i - 1];
      if (b) {
        expect(f.eye.distanceTo(b.eye) / DT).toBeLessThan(130);
        expect(f.way.angleTo(b.way) / DT).toBeLessThan(3);
      }
      if (plan.light(f.t) > 0.1) expect(f.eye.distanceTo(f.beast)).toBeGreaterThan(30);
    }
  });

  it('runs the colour over the whole island after the animal is down, then turns home', () => {
    const { leap, touch, land, spread, home, end, over } = plan.at;
    expect([leap, touch, land, spread, home, end, over]).toEqual([leap, touch, land, spread, home, end, over].sort((a, b) => a - b));
    expect(plan.front(touch - 0.1)).toBeLessThan(0);
    expect(plan.front(spread)).toBeGreaterThanOrEqual(plan.route.to.radius * 2);
    for (const d of [5, 30, 55]) expect(plan.front(plan.reached(d))).toBeCloseTo(d, 3);
    expect(end).toBeLessThan(20);
  });
});

it('a finish show with reduced motion never takes the camera', () => {
  const plan = new FinishPlan(route({ still: true }));
  for (let t = 0; t < plan.at.over; t += 0.1) expect(plan.away(t)).toBe(0);
});

it('the sky of a finish show darkens and comes back without a flash, and is never kept', () => {
  const plan = new FinishPlan(route());
  let was = 0;
  let turns = 0;
  let up = true;
  for (let t = 0; t <= plan.at.over; t += 1 / 60) {
    const d = plan.dark(t);
    expect(Math.abs(d - was)).toBeLessThan(0.03);
    if (d !== was && d > was !== up) (up = !up), turns++;
    was = d;
  }
  expect(turns).toBe(1);
  expect(was).toBeLessThan(0.001);
  const kept = new Map<string, string>();
  const c = new Climate(() => 0.5);
  c.open({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v) }, 0);
  const day = { ...c.now };
  Object.assign(c.veil, { dark: 1, aurora: 1 });
  expect(c.seen).toMatchObject({ dark: 1, aurora: 1, rain: 0 });
  expect(c.now).toEqual(day);
  Object.assign(c.veil, { dark: 0, aurora: 0 });
  expect(c.seen).toEqual(day);
});

it('the unlock card waits for a finish show, and an arrival does not', () => {
  const told: string[] = [];
  const card = Object.assign(Object.create(UnlockCard.prototype) as object, {
    later: [], more: {}, held: () => true, queue: { add: (n: UnlockNotice) => (told.push(n.name), false), waiting: 0 },
  }) as unknown as UnlockCard;
  card.add({ key: 'a', kind: 'island', name: 'Reef' });
  card.add({ key: 'b', kind: 'arrive', name: 'Home' });
  card.step();
  expect(told).toEqual(['Home']);
  card.held = () => false;
  card.step();
  card.step();
  expect(told).toEqual(['Home', 'Reef']);
});
