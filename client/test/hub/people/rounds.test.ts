import { describe, expect, it } from 'vitest';
import { hubIsland } from '../../../src/hub/hub-island';
import { HOUSES, HUB_ISLAND_R, HUB_WORLD, SHOPS, shopDoor } from '../../../src/hub/hub-layout';
import { coastIn } from '../../../src/hub/hub-island-plan';
import { FOLK, folkTriangles, TRADES } from '../../../src/hub/people/folk';
import { BEATS, burns, Round, type Body } from '../../../src/hub/people/rounds';
import { toPort } from '../../../src/sea/harbour';
import { harbours, portSites, WHARF } from '../../../src/sea/ports';
import { SeaLayout } from '../../../src/sea/sea-layout';
import { POST_R } from '../../../src/world/fittings';
import { IslandLayout } from '../../../src/world/island-layout';
import { CAMPUS } from '../../../src/world/look';

const layout = new SeaLayout(new IslandLayout({ ...CAMPUS.size, hubRadius: HUB_ISLAND_R })).layout(HUB_WORLD);
const port = harbours(layout, portSites(layout))[0]!;
const town = hubIsland().design(layout, port, CAMPUS.palette);
const things = town.obstacles.map((o) => ({ ...toPort(port, o.x, o.z), r: o.r }));
const gap = (u: number, v: number): number => Math.min(...things.map((o) => Math.hypot(o.u - u, o.v - v) - o.r));
const dist = (a: Body, b: Body): number => Math.hypot(a.u - b.u, a.v - b.v);

type Sky = readonly [number, number, number];
const SKIES: Readonly<Record<'day' | 'night' | 'rain' | 'snow' | 'white' | 'wetNight', Sky>> = { day: [0, 0, 0], night: [1, 0, 0], rain: [0, 1, 0], snow: [0, 1, 1], white: [0, 0, 1], wetNight: [1, 1, 0] };
const folk = (): Round[] => TRADES.map((t, i) => new Round(t, i / (TRADES.length - 1), things));
/** Plays `s` seconds, `each` after every frame. */
function play(people: Round[], sky: (t: number) => Sky, s: number, kid: Body | null, each: (t: number) => void = () => undefined): void {
  const dt = 1 / 30;
  for (let t = 0; t < s; t += dt) {
    const now = sky(t);
    for (const p of people) {
      p.feel(...now, 'summer');
      p.step(dt, [...people.filter((q) => q !== p), ...(kid ? [kid] : [])], 0);
    }
    each(t);
  }
}

describe('the people of the Lobby', () => {
  it('walks and works clear of everything that stands in the town, on land or wharf', () => {
    for (const t of TRADES) {
      const { nodes, ways, posts } = BEATS[t];
      // At the work itself they may stand close: to the lamp, the counter.
      const work = Object.values(posts).map((p) => nodes[p.node]!);
      for (const line of ways) for (let i = 0; i + 1 < line.length; i++) {
        const [a, b] = [nodes[line[i]!]!, nodes[line[i + 1]!]!];
        for (let k = 0; k <= 1; k += 0.05) {
          const [u, v] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
          expect(gap(u, v), `${t} ${line[i]}-${line[i + 1]} at ${u.toFixed(1)},${v.toFixed(1)}`).toBeGreaterThan(work.some((w) => Math.hypot(w[0] - u, w[1] - v) < 0.9) ? 0.2 : 0.45);
          expect(coastIn({ u, v }) > 1 || (Math.abs(v - WHARF.v) < WHARF.end.half && u > WHARF.from), `${t} on firm ground at ${u},${v}`).toBe(true);
        }
      }
    }
  });

  it('leaves the doors, the berth and the child\'s fishing stands free', () => {
    const doors = [...Object.values(SHOPS), ...Object.values(HOUSES)].map((s) => shopDoor(s));
    const stands = (town.fishing ?? []).map((s) => toPort(port, s.x, s.z));
    for (const t of TRADES) for (const [name, p] of Object.entries(BEATS[t].posts)) {
      const [u, v] = p.seat ?? BEATS[t].nodes[p.node]!;
      for (const d of doors) expect(dist({ u, v }, d), `${t} ${name} off a door`).toBeGreaterThan(1.4);
      for (const s of stands) expect(dist({ u, v }, s), `${t} ${name} off a fishing stand`).toBeGreaterThan(1.3);
      expect(Math.abs(v) < 5 && u > -6, `${t} ${name} off the quay`).toBe(false);
    }
  });

  it('has the lamplighter at a real lamp, facing it', () => {
    const lamps = things.filter((o) => o.r === POST_R);
    for (const [name, p] of Object.entries(BEATS.lamplighter.posts)) {
      const lamp = lamps.find((l) => Math.hypot(l.u - p.to[0], l.v - p.to[1]) < 0.05);
      expect(lamp, name).toBeDefined();
      const [u, v] = BEATS.lamplighter.nodes[p.node]!;
      expect(dist({ u, v }, lamp!)).toBeCloseTo(0.98, 1);
      // The turn the night gives this lamp.
      const w = { x: port.x + lamp!.u, z: port.z - lamp!.v };
      if (p.turn !== undefined) expect(p.turn).toBeCloseTo(0.5 + 0.5 * Math.sin(w.x * 0.21 + 2 * Math.sin(w.z * 0.17)), 1);
    }
  });

  it('goes where the hour and the sky ask, without ever running into each other', () => {
    for (const [from, to] of [['day', 'night'], ['night', 'day'], ['day', 'rain'], ['rain', 'night'], ['day', 'snow'], ['white', 'wetNight']] as const) {
      const people = folk();
      for (const p of people) p.feel(...SKIES[from], 'summer'), p.settle();
      let near = Infinity;
      play(people, (t) => (t < 20 ? SKIES[from] : SKIES[to]), 130, null, () => {
        for (const a of people) for (const b of people) if (a !== b) near = Math.min(near, dist(a, b));
      });
      expect(near, `${from} to ${to}`).toBeGreaterThan(0.95);
      for (const p of people) {
        const plan = p.beat.plan(p.air);
        expect(plan, `${p.trade} ${from} to ${to}`).toContain(p.post);
        if (plan.length === 1) expect(p.busy, `${p.trade} at work, ${from} to ${to}`).toBe(true);
      }
    }
  });

  it('comes to every lamp as it begins to burn, half a minute late at most', () => {
    const [p] = folk().filter((q) => q.trade === 'lamplighter');
    p!.feel(...SKIES.day, 'summer'), p!.settle();
    const late: Record<string, number> = {};
    play([p!], (t) => [Math.max(0, Math.min(1, (t - 5) / 200)), 0, 0], 210, null, (t) => {
      for (const [name, post] of Object.entries(p!.beat.posts)) {
        if (post.turn === undefined) continue;
        if (burns(post.turn, p!.air.dark) && late[name] === undefined) late[name] = -t;
        if (p!.busy && p!.post === name && (late[name] ?? -1) < 0) late[name] = late[name] === undefined ? 0 : t + late[name]!;
      }
    });
    for (const [name, s] of Object.entries(late)) expect(s, `${name} (s late)`).toBeLessThan(28), expect(s, name).toBeGreaterThanOrEqual(0);
    expect(Object.keys(late)).toHaveLength(6);
  });

  it('goes round a child who stands in the way, and never into one', () => {
    for (const t of TRADES) for (const at of [0.35, 0.6]) {
      const r = new Round(t, 0.5, things);
      const other = ({ cook: 'night', lamplighter: 'day', gardener: 'rain', keeper: 'rain', fisher: 'night' } as const)[t];
      r.feel(...SKIES.day, 'summer'), r.settle();
      if (t === 'keeper') r.step(99, [], 0);
      const start = { u: r.u, v: r.v };
      const plain: Body[] = [];
      const free = new Round(t, 0.5, things);
      free.feel(...SKIES.day, 'summer'), free.settle();
      play([free], () => SKIES[other], 60, null, () => plain.push({ u: free.u, v: free.v }));
      const moved = plain.filter((b, i) => i && dist(b, plain[i - 1]!) > 0.005);
      if (moved.length < 60) continue;
      const kid = moved[Math.floor(moved.length * at)]!;
      if (dist(kid, start) < 2 || dist(kid, free) < 1.6) continue;
      let near = Infinity;
      play([r], () => SKIES[other], 90, kid, () => (near = Math.min(near, dist(r, kid))));
      expect(near, `${t} at ${at}`).toBeGreaterThan(0.95);
      expect(r.beat.plan(r.air), `${t} at ${at}`).toContain(r.post);
      if (r.beat.plan(r.air).length === 1) expect(r.busy, `${t} got there, ${at}`).toBe(true);
    }
  });

  it('is light enough to have all of them in one view', () => {
    const all = TRADES.map((t) => folkTriangles(FOLK[t]()));
    for (const n of all) expect(n).toBeLessThan(1900);
    expect(all.reduce((a, b) => a + b, 0)).toBeLessThan(7500);
  });
});
