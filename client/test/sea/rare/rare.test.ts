import { describe, expect, it } from 'vitest';
import { Pacer, PACE } from '../../../src/sea/pacer';
import { countVisit, mayCome, metOnce, RARE, RareMoments, type RareMemory, type RareMoment, type RareNow } from '../../../src/sea/rare/rare';
import { LandPacer } from '../../../src/world/land-pacer';

const FREE: RareNow = { busy: false, port: false, taken: false };

class Fake implements RareMoment {
  cause = (): boolean => true;
  met = false;
  t = 0;
  left: boolean[] = [];
  dropped = false;
  constructor(readonly id: string, private readonly seconds = 10) {}
  begin(): void {
    this.t = 0;
    this.met = false;
  }
  step(dt: number, leave: boolean): boolean {
    this.t += dt;
    this.met = this.t > 2;
    this.left.push(leave);
    return !leave && this.t < this.seconds;
  }
  drop(): void {
    this.dropped = true;
  }
}

function stage(moments: RareMoment[], memory: RareMemory = { wait: 0, visit: 1, seen: {} }) {
  const box = { memory, had: false };
  const land = new LandPacer(() => 0);
  const sea = new Pacer(PACE.medium);
  const rare = new RareMoments(moments, { get: () => box.memory, set: (m) => (box.memory = m) }, { had: () => box.had, take: () => (box.had = true) }, land, sea, () => 0);
  const run = (s: number, now: RareNow = FREE): void => {
    for (let t = 0; t < s; t += 0.5) rare.step(0.5, now);
  };
  return { box, land, sea, rare, run };
}

describe('how rare', () => {
  it('waits for the second visit, and counts a visit once however often its page loads', () => {
    let m = countVisit(undefined, 10);
    expect(mayCome(m, 'a')).toBe(false);
    m = countVisit(countVisit(m, 10), 10);
    expect(mayCome(m, 'a')).toBe(false);
    expect(mayCome(countVisit(m, 11), 'a')).toBe(true);
  });

  it('leaves the first visits to what was met less often', () => {
    const m: RareMemory = { wait: 0, visit: 1, last: 'c', seen: { a: 5, b: 1, c: 1 } };
    const all = ['a', 'b', 'c'];
    expect([mayCome(m, 'a', all), mayCome(m, 'b', all)]).toEqual([false, true]);
    expect(mayCome({ ...m, wait: -RARE.often }, 'a', all)).toBe(true);
  });

  it('keeps visits between two, and more before the same one again', () => {
    let m = metOnce({ wait: 0, visit: 0, seen: {} }, 'a', () => 0.999);
    expect(m.wait).toBe(RARE.gap[1]);
    for (let v = 1; v <= RARE.gap[1]; v++) m = countVisit(m, v);
    expect([mayCome(m, 'b'), mayCome(m, 'a')]).toEqual([true, false]);
    for (let v = 100; v < 100 + RARE.again; v++) m = countVisit(m, v);
    expect(mayCome(m, 'a')).toBe(true);
  });
});

describe('the stage', () => {
  it('has one a visit, whichever it is', () => {
    const [a, b] = [new Fake('a'), new Fake('b')];
    const { run, box, rare } = stage([a, b]);
    run(60);
    expect(box.memory.seen).toEqual({ a: 1 });
    box.memory = { ...box.memory, wait: -9 };
    run(60);
    expect([b.t, rare.running]).toEqual([0, null]);
  });

  it('takes the one met least that has its cause', () => {
    const [a, b, c] = [new Fake('a'), new Fake('b'), new Fake('c')];
    c.cause = () => false;
    const { run, rare } = stage([a, b, c], { wait: 0, visit: 1, seen: { a: 1 } });
    run(6);
    expect(rare.running).toBe(b);
  });

  it('never starts in a menu, by a port or while something else has the stage', () => {
    for (const now of [{ ...FREE, busy: true }, { ...FREE, port: true }, { ...FREE, taken: true }]) {
      const { run, rare } = stage([new Fake('a')]);
      run(30, now);
      expect(rare.running).toBeNull();
    }
    const { run, rare, land } = stage([new Fake('a')]);
    land.begin('fox');
    run(30);
    expect(rare.running).toBeNull();
  });

  it('holds both pacers while it runs and lets go after', () => {
    const { run, land, sea } = stage([new Fake('a')]);
    run(6);
    expect([land.running, sea.running]).toEqual(['a', 'a']);
    run(20);
    expect([land.running, sea.running]).toEqual([null, null]);
  });

  it('forgives a short look in the bag, and leaves for a long one', () => {
    const a = new Fake('a', 100);
    const { run, rare } = stage([a]);
    run(6);
    run(RARE.menu - 1, { ...FREE, busy: true });
    run(1);
    expect(a.left).not.toContain(true);
    run(RARE.menu + 1, { ...FREE, busy: true });
    expect(a.left).toContain(true);
    expect(rare.running).toBeNull();
  });

  it('does not count one the child never saw', () => {
    const a = new Fake('a', 1);
    const { run, box } = stage([a]);
    run(6);
    expect([box.had, box.memory.seen]).toEqual([false, {}]);
  });

  it('puts everything back when the place is left', () => {
    const a = new Fake('a');
    const { run, rare } = stage([a]);
    run(6);
    rare.drop();
    expect([a.dropped, rare.running]).toEqual([true, null]);
  });
});

describe('a rare moment that is due', () => {
  it('keeps the sky: smaller moments at sea wait for it, and no longer once the visit had it', () => {
    let soon = true;
    const sea = new Pacer(PACE.medium);
    sea.step(1, 500, true);
    let had = false;
    const moment = { id: 'x', met: false, cause: () => false, soon: () => soon, begin: () => undefined, step: () => false, drop: () => undefined };
    const rare = new RareMoments([moment], { get: () => ({ wait: 0, visit: 1, seen: {} }), set: () => undefined }, { had: () => had, take: () => undefined }, new LandPacer(), sea);
    const free = { busy: false, port: false, taken: false };
    rare.step(0.1, free);
    expect(sea.may(false)).toBe(false);
    had = true;
    rare.step(0.1, free);
    expect(sea.may(false)).toBe(true);
    [had, soon] = [false, false];
    rare.step(0.1, free);
    expect(sea.may(false)).toBe(true);
  });
});

describe('coming back from an activity', () => {
  it('lets what ran go after a while away, not after a glance', () => {
    const left: boolean[] = [];
    const moment = { id: 'x', met: false, cause: () => true, begin: () => undefined, step: (_: number, leave: boolean) => (left.push(leave), true), drop: () => undefined };
    const rare = new RareMoments([moment], { get: () => ({ wait: 0, visit: 1, seen: {} }), set: () => undefined }, { had: () => false, take: () => undefined }, new LandPacer(), new Pacer(PACE.medium));
    const free = { busy: false, port: false, taken: false };
    rare.force('x');
    rare.back(1);
    rare.step(0.1, free);
    rare.back(60);
    rare.step(0.1, free);
    expect(left).toEqual([false, true]);
  });
});
