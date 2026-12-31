import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Box3, MeshBasicMaterial, Vector3, type Mesh } from 'three';
import { DEFAULT_BOAT, TYPES, type BoatType } from '../../src/sea/boat-look';
import { PLANS } from '../../src/sea/boat-model';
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

/** The gunwale at every frame, both sides (boat space). */
const gunwale = (type: BoatType) => PLANS[type].frames.flatMap(([z, beam, rim]) => [new Vector3(-beam, rim, z), new Vector3(beam, rim, z)]);

async function makeBoat(type: BoatType) {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
  const { Boat } = await import('../../src/sea/boat');
  return new Boat({ plastic: new MeshBasicMaterial(), glow: new MeshBasicMaterial(), textured: () => new MeshBasicMaterial() } as never, { ...DEFAULT_BOAT, type });
}

describe('the sea never shows inside the boat (FLAWS4 #14)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(TYPES)('%s: a depth-only cap over the whole hull top draws after the boat and before the sea', async (type) => {
    const boat = await makeBoat(type);
    const meshes = boat.group.children.filter((c): c is Mesh => (c as Mesh).isMesh);
    const cap = meshes.find((m) => !(m.material as MeshBasicMaterial).colorWrite);
    expect(cap).toBeDefined();
    const mat = cap!.material as MeshBasicMaterial;
    expect(mat.depthWrite && mat.depthTest && !mat.transparent).toBe(true);
    // The rainbow lies on the water, over it.
    for (const m of meshes) if (m !== cap && m.name !== 'rainbow-trail') expect(m.renderOrder).toBeLessThan(cap!.renderOrder);
    expect(cap!.renderOrder).toBeLessThan(WATER_ORDER);
    const top = new Box3().setFromBufferAttribute(cap!.geometry.getAttribute('position') as never);
    // From gunwale to gunwale along the whole sheer.
    const span = (k: 0 | 1 | 2) => [Math.min(...PLANS[type].frames.map((f) => f[k])), Math.max(...PLANS[type].frames.map((f) => f[k]))] as const;
    const beam = span(1)[1];
    [top.min.x, top.max.x, top.min.y, top.max.y, top.min.z, top.max.z].forEach((d, i) => expect(d).toBeCloseTo([-beam, beam, ...span(2), ...span(0)][i]!, 5));
    const src = readFileSync(new URL('../../src/world/island-builder.ts', import.meta.url), 'utf8');
    expect(src).toMatch(/water\.renderOrder = WATER_ORDER;/);
  });

  it.each(TYPES)('%s: the gunwale stays above the water at rest, at speed, in hard turns, on hops and through frame hitches', async (type) => {
    const boat = await makeBoat(type);
    const ring = gunwale(type);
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

  it.each(TYPES)('%s: riding big waves and a storm swell, the gunwale stays above the lifted sea surface (T2683)', async (type) => {
    const boat = await makeBoat(type);
    const ring = gunwale(type);
    const ev: SailEvents = { hopped: false, landed: 0, bumped: false };
    const v = new Vector3();
    for (const crest of [1.6, 1.7]) {
      for (const [name, run] of Object.entries(RUNS)) {
        const swell = new SwellField([], null, true);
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
