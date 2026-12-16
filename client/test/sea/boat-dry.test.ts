import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Box3, MeshBasicMaterial, Vector3, type Mesh } from 'three';
import { DEFAULT_BOAT } from '../../src/sea/boat-look';
import { BOAT, boatGeometry } from '../../src/sea/boat-model';
import { boatAt, sail, type SailEvents } from '../../src/sea/boat-motion';
import { WATER_Y } from '../../src/world/dressing';
import { WATER_ORDER } from '../../src/world/water';
import { SwellField } from '../../src/sea/swell';

/** Stick, boost, hop and frame time for step `i` of a sailing run. */
type Run = (i: number) => [number, number, boolean, boolean, number];
const RUNS: Record<string, Run> = {
  idle: () => [0, 0, false, false, 1 / 60],
  boost: () => [0, 1, true, false, 1 / 60],
  zigzag: (i) => [Math.sin(Math.sin(i / 60) * 2.5), Math.cos(Math.sin(i / 60) * 2.5), true, false, 1 / 60],
  circle: (i) => [Math.sin(i / 30), Math.cos(i / 30), true, false, 1 / 60],
  flip: (i) => [Math.floor(i / 50) % 2 ? 1 : -1, 0.3, true, i % 70 === 0, 1 / 60],
  hitches: (i) => [Math.floor(i / 40) % 2 ? 1 : -1, 0.5, true, i % 90 === 0, i % 7 === 0 ? 0.1 : 1 / 60],
};

async function makeBoat() {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  const { Boat } = await import('../../src/sea/boat');
  return new Boat({ plastic: new MeshBasicMaterial(), textured: () => new MeshBasicMaterial() } as never, DEFAULT_BOAT);
}

describe('the sea never shows inside the boat (FLAWS4 #14)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('a depth-only cap over the whole hull top draws after the boat and before the sea', async () => {
    const boat = await makeBoat();
    const meshes = boat.group.children.filter((c): c is Mesh => (c as Mesh).isMesh);
    const cap = meshes.find((m) => !(m.material as MeshBasicMaterial).colorWrite);
    expect(cap).toBeDefined();
    const mat = cap!.material as MeshBasicMaterial;
    expect(mat.depthWrite && mat.depthTest && !mat.transparent).toBe(true);
    for (const m of meshes) if (m !== cap) expect(m.renderOrder).toBeLessThan(cap!.renderOrder);
    expect(cap!.renderOrder).toBeLessThan(WATER_ORDER);
    const top = new Box3().setFromBufferAttribute(cap!.geometry.getAttribute('position') as never);
    expect(top.min.y).toBeCloseTo(BOAT.rim, 5);
    expect(top.max.y).toBeCloseTo(BOAT.rim, 5);
    // The hull outline's full beam and length.
    [top.min.x, top.max.x, top.min.z, top.max.z].forEach((d, i) => expect(d).toBeCloseTo([-1, 1, -2.25, 2.65][i]!, 5));
    const src = readFileSync(new URL('../../src/world/island-builder.ts', import.meta.url), 'utf8');
    expect(src).toMatch(/water\.renderOrder = WATER_ORDER;/);
  });

  it('the gunwale stays above the water at rest, at speed, in hard turns, on hops and through frame hitches', async () => {
    const boat = await makeBoat();
    const rim = (boatGeometry().geometry.getAttribute('position') as { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number });
    const ring: Vector3[] = [];
    for (let i = 0; i < rim.count; i++) if (Math.abs(rim.getY(i) - BOAT.rim) < 1e-4) ring.push(new Vector3(rim.getX(i), rim.getY(i), rim.getZ(i)));
    expect(ring.length).toBeGreaterThan(12);
    const ev: SailEvents = { hopped: false, landed: 0, bumped: false };
    const v = new Vector3();
    for (const [name, run] of Object.entries(RUNS)) {
      const s = boatAt(0, 0, 0);
      let t = 0;
      let low = Infinity;
      for (let i = 0; i < 60 * 40; i++) {
        const [wx, wz, boost, jump, dt] = run(i);
        t += dt;
        sail(s, wx, wz, boost, jump, dt, [], ev);
        boat.update(s, t, dt);
        boat.group.updateMatrixWorld(true);
        for (const p of ring) low = Math.min(low, v.copy(p).applyMatrix4(boat.group.matrixWorld).y - WATER_Y);
      }
      expect(low, name).toBeGreaterThan(0.05);
    }
  });

  it('riding big waves and a storm swell, the gunwale stays above the lifted sea surface (T2683)', async () => {
    const boat = await makeBoat();
    const rim = boatGeometry().geometry.getAttribute('position') as { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number };
    const ring: Vector3[] = [];
    for (let i = 0; i < rim.count; i++) if (Math.abs(rim.getY(i) - BOAT.rim) < 1e-4) ring.push(new Vector3(rim.getX(i), rim.getY(i), rim.getZ(i)));
    const ev: SailEvents = { hopped: false, landed: 0, bumped: false };
    const v = new Vector3();
    for (const crest of [1.6, 1.7]) {
      for (const [name, run] of Object.entries(RUNS)) {
        const swell = new SwellField([], null, { deep: 0x4688d2, foam: 0xffffff, sun: [0.6, 0.62, 0.5] }, true);
        swell.yaw = 0.3;
        const s = boatAt(0, 0, 0);
        let t = 0;
        let low = Infinity;
        for (let i = 0; i < 60 * 40; i++) {
          const [wx, wz, boost, jump, dt] = run(i);
          t += dt;
          sail(s, wx, wz, boost, jump, dt, [], ev);
          swell.want(crest);
          swell.update(s.x, s.z, dt);
          boat.update(s, t, dt, swell);
          boat.group.updateMatrixWorld(true);
          for (const p of ring) {
            v.copy(p).applyMatrix4(boat.group.matrixWorld);
            low = Math.min(low, v.y - WATER_Y - swell.height(v.x, v.z));
          }
        }
        expect(low, `${name} ${crest}`).toBeGreaterThan(0.05);
      }
    }
  }, 60000);
});
