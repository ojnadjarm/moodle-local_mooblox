import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Fog, Group, PerspectiveCamera, type BufferGeometry } from 'three';
import { IsleShadows, type Isle } from '../../src/sea/isle-shadows';
import type { SeaContext } from '../../src/sea/sea-life';
import { SEA_POLICY } from '../../src/sea/sea-streamer';
import { Haze } from '../../src/world/haze';
import { HAZE_BAND } from '../../src/world/hallway';

const isle = (x: number, over: Partial<Isle['shape']> = {}): Isle => ({ x, z: 0, port: { yaw: 0 }, shape: { radius: 20, count: 5, theme: 'library', main: false, guard: 'owl', trees: [], ...over } });
const bubble = (view: number): Haze => {
  const haze = new Haze(new Fog(0), HAZE_BAND);
  haze.target(0, 0, view, true);
  return haze;
};
const settle = (): Promise<void> => new Promise((r) => setTimeout(r));

function sea(isles: Isle[], make?: (n: number) => Promise<BufferGeometry[]>) {
  const scene = new Group();
  const real = new Set<number>();
  const shut = new Set<number>();
  const haze = bubble(70);
  const shadows = new IsleShadows((o) => scene.add(o), haze, 70, { real: (i) => real.has(i), shut: (i) => shut.has(i) }, (s) => make?.(s.length) ?? Promise.resolve(s.map(() => new BoxGeometry())));
  const camera = new PerspectiveCamera();
  const step = (x: number, dt = 0.1): void => {
    camera.position.set(x, 3, 0);
    haze.target(x, 0, 70, true);
    shadows.update({ camera } as unknown as SeaContext, dt);
  };
  shadows.lay(new Map(isles.map((s, i) => [i, s])));
  return { shadows, scene, real, shut, step, shown: (i: number) => shadows.meshes[i]?.visible };
}

afterEach(() => vi.restoreAllMocks());

describe('the islands as shadows of themselves', () => {
  it('stand in their true place, larger than true only far off', async () => {
    const s = sea([isle(0)]);
    await settle();
    s.step(330);
    const mesh = s.shadows.meshes[0]!;
    expect([mesh.position.x, mesh.position.z]).toEqual([0, 0]);
    expect(mesh.scale.y).toBeGreaterThan(1.3);
    s.step(180);
    expect(mesh.scale.y).toBe(1);
    s.step(600);
    expect(mesh.visible).toBe(false);
  });

  it('give way only to a real island out of the thick of the haze, and slowly', async () => {
    const s = sea([isle(0)]);
    await settle();
    s.step(250), s.step(250);
    s.real.add(0);
    for (let i = 0; i < 40; i++) s.step(250);
    expect(s.shown(0)).toBe(true);
    s.step(120);
    expect(s.shown(0)).toBe(true);
    for (let i = 0; i < 20; i++) s.step(120);
    expect(s.shown(0)).toBe(false);
  });

  it('leave no gap when the real island goes', async () => {
    const s = sea([isle(0)]);
    await settle();
    s.real.add(0);
    s.step(120);
    expect(s.shown(0)).toBe(false);
    s.real.clear();
    s.step(120, 0.001);
    expect(s.shown(0)).toBe(true);
  });

  it('follow a course that changes: a new shape and place, an island gone', async () => {
    const s = sea([isle(0), isle(300)]);
    await settle();
    const old = s.shadows.meshes[0]!.geometry;
    s.shadows.lay(new Map([[0, isle(10, { count: 9 })]]));
    s.shadows.drop(1);
    await settle();
    expect(s.shadows.meshes[0]!.geometry).not.toBe(old);
    expect(s.shadows.meshes[0]!.position.x).toBe(10);
    expect(s.shadows.meshes[1]).toBeNull();
    expect(s.scene.children).toHaveLength(1);
    s.step(200);
  });

  it('throw away a shape that comes after its island changed or left', async () => {
    const asked: ((g: BufferGeometry[]) => void)[] = [];
    const s = sea([isle(0), isle(300)], () => new Promise((r) => asked.push(r)));
    s.shadows.lay(new Map([[0, isle(10)]]));
    s.shadows.drop(1);
    const [late, fresh] = [[new BoxGeometry(), new BoxGeometry()], [new BoxGeometry()]];
    asked[1]!(fresh);
    await settle();
    asked[0]!(late);
    await settle();
    expect(s.shadows.meshes.map((m) => m?.geometry ?? null)).toEqual([fresh[0], null]);
  });
});

describe('the sea builds an island', () => {
  it('well before it takes over from its shadow', () => {
    for (const { view, keep, drop } of Object.values(SEA_POLICY)) {
      const haze = bubble(view);
      const handover = Array.from({ length: 300 }, (_, d) => d).find((d) => haze.fogAt(d, 0, 0) >= 0.8)!;
      expect(keep - handover).toBeGreaterThan(55);
      expect(drop - keep).toBeGreaterThanOrEqual(60);
    }
  });
});
