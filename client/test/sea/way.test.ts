import { describe, expect, it } from 'vitest';
import { MeshStandardMaterial } from 'three';
import e2e from '../fixtures/get_world_e2e90.json';
import { shapeWorld } from '../../src/domain/course-shape';
import { toWorld } from '../../src/domain/mapper';
import { harbours, inBasin, portSites } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { seaWay } from '../../src/sea/voyage';
import { LAND, rounded, SEA, spaced, Way } from '../../src/sea/way';
import { MarkLight } from '../../src/sea/mark-light';
import { WAVE } from '../../src/sea/way-glsl';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { seededRandom } from '../../src/world/random';

const sea = new SeaLayout(new IslandLayout(CAMPUS.size));
const COURSES = [toWorld(e2e), shapeWorld(476, Array<number>(12).fill(10)), shapeWorld(476, Array<number>(20).fill(6))];

describe('the way at sea', () => {
  it('keeps its waves off every island and wall, from every port and from the open sea', () => {
    const random = seededRandom(3325);
    const wrong: string[] = [];
    for (const [n, world] of COURSES.entries()) {
      const l = sea.layout(world);
      const islands = [...l.hubs, ...l.zones];
      const ports = harbours(l, portSites(l));
      const open = Array.from({ length: 12 }, () => ({ x: (random() * 2 - 1) * l.extent, z: (random() * 2 - 1) * l.extent, yaw: random() * 6.28 })).filter((p) => islands.every((c) => Math.hypot(p.x - c.x, p.z - c.z) > c.radius + 60));
      [...ports.map((h) => ({ ...h.berth, yaw: h.yaw })), ...open].forEach((from, a) =>
        ports.forEach((to, b) => {
          if (a === b) return;
          const line = spaced(rounded(seaWay(from, to, islands, ports), SEA.round), SEA.step);
          for (const p of line) {
            const i = islands.findIndex((c) => Math.hypot(p.x - c.x, p.z - c.z) < c.radius + 60);
            if (i < 0) continue;
            const [c, h] = [islands[i]!, ports[i]!];
            const inside = inBasin(h, p.x, p.z);
            const ashore = Math.hypot(p.x - c.x, p.z - c.z) - c.radius;
            if (ashore < (inside ? 8 : WAVE.half) || (!inside && h.solids.some((s) => Math.hypot(p.x - s.x, p.z - s.z) < s.radius + WAVE.half))) wrong.push(`course ${n}: ${a} to ${b} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
          }
        }),
      );
    }
    expect(wrong).toEqual([]);
  }, 60_000);

  it('ends in the arch that stands on the open sea', () => {
    expect(seaWay({ x: 0, z: 0, yaw: 2 }, { x: 0, z: 200 }, [], []).at(-1)).toEqual({ x: 0, z: 200 });
  });
});

describe('the way on land', () => {
  const flat = (): number => 0;
  const goal = { x: 0, z: 40, ring: 1 };
  const run = (way: Way, p: { x: number; z: number }, seconds: number): void => {
    for (let t = 0; t < seconds; t += 1 / 60) way.update(1 / 60, { ...p, y: 0 }, flat);
  };

  it('lies on stairs, and leaves out a wall or a pillar in the way', () => {
    const at = (ground: (x: number, z: number) => number): number[] => {
      const way = new Way(new MarkLight());
      way.lay([{ x: 0, z: 8 }, goal], goal);
      for (let t = 0; t < 3; t += 1 / 60) way.update(1 / 60, { x: 0, z: 8, y: 0 }, ground);
      return way.arrows.map((a) => a.z);
    };
    const even = at(flat);
    expect(at((_, z) => Math.floor(Math.max(0, Math.min(6, z - 18)) / 0.36) * 0.2)).toHaveLength(even.length);
    const walled = at((_, z) => (Math.abs(z - 21) < 0.5 ? 0.6 : 0));
    expect(walled.length).toBeLessThan(even.length);
    expect(walled.filter((z) => z > 20.5 && z - 2.2 < 21.5)).toEqual([]);
  });

  it('leaves an arrow where it lies when the kid strays and the way is planned again', () => {
    const way = new Way(new MarkLight());
    way.lay([{ x: 0, z: 0 }, { x: 0, z: 20 }, goal], goal);
    run(way, { x: 0, z: 0 }, 3);
    const before = way.arrows;
    expect(before.length).toBeGreaterThan(6);
    expect(way.wants({ x: LAND.off - 0.1, z: 5 }, goal, false)).toBe(false);
    const stray = { x: LAND.off + 0.5, z: 5 };
    expect(way.wants(stray, goal, false)).toBe(true);
    way.lay([stray, { x: 0, z: 20 }, goal], goal);
    way.update(1 / 60, { ...stray, y: 0 }, flat);
    const kept = before.filter((a) => a.z > 23);
    expect(kept.length).toBeGreaterThan(2);
    for (const a of kept) expect(way.arrows.find((b) => Math.hypot(a.x - b.x, a.z - b.z) < 0.01)?.woke).toBeGreaterThanOrEqual(a.woke);
    for (const b of way.arrows) expect(Math.abs(b.woke)).toBeLessThanOrEqual(1);
  });

  it('lays no arrow over a kerb', () => {
    const kerb = { kind: 'run', x: 0, z: 21, yaw: Math.PI / 2, len: 8 } as const;
    const arrows = [[], [kerb]].map((kerbs) => {
      const way = new Way(new MarkLight());
      way.lay([{ x: 0, z: 8 }, goal], goal, false, kerbs);
      run(way, { x: 0, z: 8 }, 3);
      return way.arrows.filter((a) => a.z > 20.8 && a.z < 22.4).length;
    });
    expect(arrows).toEqual([1, 0]);
  });

  it('lets no arrow come or go at once', () => {
    const way = new Way(new MarkLight());
    way.lay([{ x: 0, z: 0 }, goal], goal);
    let last = new Map<string, number>();
    for (let t = 0; t < 14; t += 1 / 60) {
      if (Math.abs(t - 6) < 0.001) way.lay([{ x: 0, z: 18 }, { x: 9, z: 22 }], { x: 9, z: 22, ring: 1 });
      if (Math.abs(t - 9) < 0.001) way.lay(null, null);
      way.update(1 / 60, { x: 0, z: Math.min(t, 6) * 3, y: 0 }, flat);
      const now = new Map(way.arrows.map((a) => [`${a.x.toFixed(2)},${a.z.toFixed(2)}`, Math.abs(a.woke)]));
      for (const k of new Set([...last.keys(), ...now.keys()])) expect(Math.abs((now.get(k) ?? 0) - (last.get(k) ?? 0)), `${k} at ${t.toFixed(2)}`).toBeLessThan(0.08);
      last = now;
    }
    expect(way.arrows).toEqual([]);
  });
});

describe('the ground shader', () => {
  it('asks for the place in the haze only where there is fog, so the boatyard draws its boats', () => {
    const m = new MeshStandardMaterial();
    new Way(new MarkLight()).onGround(m);
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: 'void main() {\n#include <fog_fragment>\n}' };
    m.onBeforeCompile(shader as never, null as never);
    expect(shader.fragmentShader.replace(/#ifdef USE_FOG[^]*?#endif/g, '')).not.toContain('vHazeWorld');
  });
});
