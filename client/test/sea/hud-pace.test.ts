import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/get_world_demo.json';
import { FakeGateway } from '../../src/moodle/fake-gateway';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { chartFrame, chartRoute, placeLabels, trackPush } from '../../src/sea/chart-plan';
import { Logbook, STICKERS } from '../../src/sea/logbook';
import { markPlace } from '../../src/sea/next-mark';
import { Pacer, PACE } from '../../src/sea/pacer';
import { FINDS_PER_LANE, laneLength, layFinds, type Lane } from '../../src/sea/pickups';
import { harbours, seaRoute } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';

const sea = async () => {
  const world = await new FakeGateway(fixture).getWorld(30);
  const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
  return { layout, all: [...layout.hubs, ...layout.zones], ports: harbours(layout) };
};

describe('sea moments are sparse and spaced (FLAWS4 #4)', () => {
  /** A crossing of `metres` at 9 m/s: two systems ask for the stage every frame, each moment lasts 8 s; quiet within 45 m of either port. */
  const cross = (p: Pacer, metres: number): { at: number; t: number }[] => {
    const starts: { at: number; t: number }[] = [];
    let left = 0;
    let who = '';
    p.step(0.1, 0, false);
    for (let s = 0, t = 0; s < metres; s += 0.9, t += 0.1) {
      p.step(0.1, 0.9, true);
      if (left > 0 && (left -= 0.1) <= 0) p.end(who);
      for (const name of ['Dolphins', 'Whale']) {
        if (left <= 0 && p.may(s < 45 || metres - s < 45)) {
          p.begin(name);
          who = name;
          left = 8;
          starts.push({ at: p.sailed, t: p.time });
        }
      }
    }
    return starts;
  };

  for (const tier of ['low', 'medium', 'high', 'xhigh'] as const) {
    it(`caps and spaces moments per crossing on ${tier}`, () => {
      const pace = PACE[tier];
      const p = new Pacer(pace);
      for (const metres of [260, 420, 900]) {
        const starts = cross(p, metres);
        expect(starts.length).toBeLessThanOrEqual(pace.perCrossing);
        expect(starts.length).toBeGreaterThan(0);
        expect(starts[0]!.at).toBeGreaterThanOrEqual(Math.max(45, pace.firstM));
        for (let k = 1; k < starts.length; k++) {
          // The gap counts from the end of the last moment (8 s at 9 m/s = 72 m).
          expect(starts[k]!.at - starts[k - 1]!.at).toBeGreaterThanOrEqual(pace.gapM + 72 - 1);
          expect(starts[k]!.t - starts[k - 1]!.t).toBeGreaterThanOrEqual(pace.gapS + 8 - 0.2);
        }
      }
    });
  }

  it('lays at most six finds per lane and no more than three per 100 m of lane', async () => {
    const { layout, all, ports } = await sea();
    const lanes: Lane[] = layout.zones.map((_, k) => ({ points: seaRoute(ports[0]!.mouth, ports[layout.hubs.length + k]!.mouth, all), sectionId: k, cmid: k % 2 ? k : null }));
    const finds = layFinds(lanes, 7);
    lanes.forEach((l) => {
      const mine = finds.filter((f) => f.payload.sectionId === l.sectionId);
      expect(mine.length).toBeLessThanOrEqual(FINDS_PER_LANE);
      expect(mine.length / (laneLength(l) / 100)).toBeLessThanOrEqual(3);
    });
  });
});

describe('sea chart plan (FLAWS4 #3)', () => {
  it('fits every island inside the frame at phone and desktop sizes, labels inside and not overlapping', async () => {
    const { all } = await sea();
    for (const [w, h] of [
      [376, 690],
      [1180, 860],
      [700, 400],
    ] as const) {
      const f = chartFrame(all, w, h, { x: 40, top: 90, bottom: 50 });
      for (const c of all) {
        expect(f.px(c.x - c.radius)).toBeGreaterThanOrEqual(40 - 1e-6);
        expect(f.px(c.x + c.radius)).toBeLessThanOrEqual(w - 40 + 1e-6);
        expect(f.py(c.z - c.radius)).toBeGreaterThanOrEqual(90 - 1e-6);
        expect(f.py(c.z + c.radius)).toBeLessThanOrEqual(h - 50 + 1e-6);
      }
      const bounds = { x: 10, y: 60, w: w - 20, h: h - 70 };
      const boxes = placeLabels(
        all.map((c) => ({ x: f.px(c.x), y: f.py(c.z), r: Math.max(c.radius * f.k, 26), w: 110, h: 30 })),
        bounds,
      );
      for (const b of boxes) {
        expect(b.x).toBeGreaterThanOrEqual(bounds.x);
        expect(b.y).toBeGreaterThanOrEqual(bounds.y);
        expect(b.x + b.w).toBeLessThanOrEqual(bounds.x + bounds.w + 1e-6);
        expect(b.y + b.h).toBeLessThanOrEqual(bounds.y + bounds.h + 1e-6);
      }
      if (w >= 700) {
        for (let i = 0; i < boxes.length; i++)
          for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i]!;
            const b = boxes[j]!;
            expect(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h).toBe(false);
          }
      }
    }
  });

  it('routes the boat round the islands in the way and into the next port, and keeps a thinned track', async () => {
    const { all, ports } = await sea();
    const to = ports[ports.length - 1]!;
    const from = ports[0]!.mouth;
    const r = chartRoute(from, to.mouth, to.berth, all);
    expect(r[0]).toEqual({ x: from.x, z: from.z });
    expect(r[r.length - 1]).toEqual({ x: to.berth.x, z: to.berth.z });
    const track: { x: number; z: number }[] = [];
    for (let i = 0; i < 2000; i++) trackPush(track, i * 0.5, 0);
    expect(track.length).toBeLessThanOrEqual(500);
    expect(Math.hypot(track[1]!.x - track[0]!.x, track[1]!.z - track[0]!.z)).toBeGreaterThanOrEqual(5);
  });
});

describe('Next mark (FLAWS4 #1)', () => {
  it('rides the ribbon at the bearing and pins to the near end with its side when behind', () => {
    expect(markPlace(0, Math.PI / 2, 400, 20)).toEqual({ x: 200, edge: 0 });
    expect(markPlace(Math.PI / 4, Math.PI / 2, 400, 20).x).toBeCloseTo(100);
    expect(markPlace(-Math.PI / 4, Math.PI / 2, 400, 20).x).toBeCloseTo(300);
    expect(markPlace(Math.PI * 0.9, Math.PI / 2, 400, 20)).toEqual({ x: 20, edge: -1 });
    expect(markPlace(-Math.PI * 0.9, Math.PI / 2, 400, 20)).toEqual({ x: 380, edge: 1 });
    for (let d = -10; d <= 10; d += 0.37) {
      const p = markPlace(d, Math.PI / 2, 400, 20);
      expect(p.x).toBeGreaterThanOrEqual(20);
      expect(p.x).toBeLessThanOrEqual(380);
    }
  });
});

describe('logbook (FLAWS4 #2)', () => {
  const memory = (): Pick<Storage, 'getItem' | 'setItem'> => {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
  };

  it('keeps voyages with their lines, runs as counts, stickers and the biggest catch, across a reload', () => {
    const store = memory();
    const log = new Logbook(30, store);
    log.setSail('Home');
    expect(log.note('spot', 'Dolphins')).toBe(true);
    expect(log.note('spot', 'Dolphins')).toBe(false);
    log.note('catch', 'Golden Guppy', 0.4);
    log.note('catch', 'Golden Guppy', 0.7);
    log.arrive('Arena');
    log.setSail('Arena');
    log.note('find', 'Message in a bottle');
    const again = new Logbook(30, store);
    expect(again.voyages.map((v) => [v.from, v.to])).toEqual([
      ['Home', 'Arena'],
      ['Arena', null],
    ]);
    expect(again.voyages[0]!.entries).toEqual([
      { kind: 'spot', name: 'Dolphins', n: 1 },
      { kind: 'catch', name: 'Golden Guppy', n: 2, size: 0.7 },
    ]);
    expect(again.seen('Dolphins')).toBe(1);
    expect(again.collected).toBe(3);
    expect(again.best).toEqual({ name: 'Golden Guppy', size: 0.7 });
    expect(STICKERS.length).toBeGreaterThanOrEqual(15);
    expect(new Logbook(30, store, true).voyages).toHaveLength(0);
  });

  it('keeps the last 20 voyages and survives junk in storage', () => {
    const store = memory();
    const log = new Logbook(5, store);
    for (let i = 0; i < 30; i++) log.setSail(`Port ${i}`);
    expect(log.voyages).toHaveLength(20);
    expect(log.voyages[0]!.from).toBe('Port 10');
    store.setItem('mooblox-sea-log-6', '{not json');
    expect(new Logbook(6, store).voyages).toHaveLength(0);
  });
});
