import { Mesh, PlaneGeometry, Vector3, type BufferGeometry, type Material, type ShaderMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import type { ColliderPart } from '../../../src/player/composite-collider';
import { PEARL, TideOut, type TideWorld } from '../../../src/sea/rare/tide';
import { depthAt, EBB, planTide, ROAD, seen, spotAt, WADE, type TidePlace } from '../../../src/sea/rare/tide-plan';
import { Climate } from '../../../src/world/climate';
import { MeshBasicMaterial, PerspectiveCamera } from 'three';

const ISLE = { x: 40, z: -30, radius: 30 };
const free = { solids: [], taken: () => false };
const place = planTide(ISLE, 1, free)!;

describe('where the tide goes out', () => {
  it('bares a road from the grass to the machine, and nothing at the port', () => {
    for (let d = 2; d < ROAD.machine + 6; d += 1) {
      const p = spotAt(place, 0, d);
      expect(depthAt(place, p.x, p.z, EBB)).toBeLessThan(0);
      expect(depthAt(place, p.x, p.z, 0)).toBeGreaterThan(0);
    }
    const port = { x: ISLE.x + Math.cos(1) * 45, z: ISLE.z + Math.sin(1) * 45 };
    expect(depthAt(place, port.x, port.z, EBB)).toBeCloseTo(depthAt(place, port.x, port.z, 0), 5);
  });

  it('keeps away from what lies at sea, from small islands and from what grows', () => {
    const at = spotAt(place, 0, 30);
    const other = planTide(ISLE, 1, { ...free, solids: [{ ...at, radius: 4 }] });
    expect(other?.way).not.toBe(place.way);
    expect(planTide(ISLE, 1, { ...free, solids: [{ x: at.x, z: at.z, radius: 40 }] })).toBeNull();
    expect(planTide({ ...ISLE, radius: 12 }, 1, free)).toBeNull();
    expect(planTide(ISLE, 1, { ...free, taken: () => true })).toBeNull();
  });
});

function noon() {
  const climate = new Climate();
  Object.assign(climate.now, { season: 1, sky: 'fair', dark: 0, night: false, turn: 900, cloud: 0, lying: 0, snow: 0, rain: 0 });
  const kid = { ...spotAt(place, 0, -3), y: 0 };
  let clear = true;
  const seenOf = { homes: 0, calls: 0, taken: 0, parts: [] as readonly ColliderPart[] };
  const sea = new Mesh(new PlaneGeometry(1, 1)) as unknown as Mesh<BufferGeometry, ShaderMaterial>;
  const own = sea.geometry;
  const world: TideWorld = {
    climate, sea, low: false, still: false, eye: new PerspectiveCamera(), material: new MeshBasicMaterial() as Material,
    camera: { sight: null, up: 0, untouched: 9 } as unknown as TideWorld['camera'],
    kid: () => kid, place: (): TidePlace => place, sees: () => clear, ground: () => 0, px: () => 500, splash: () => undefined, play: () => undefined,
    solid: (parts) => { seenOf.parts = parts; return () => void (seenOf.parts = []); },
    home: () => { seenOf.homes++; Object.assign(kid, spotAt(place, 0, tide.bed!.steps ? ROAD.lawn : ROAD.foot)); },
    call: () => void seenOf.calls++, taken: () => void seenOf.taken++,
  };
  const tide = new TideOut(world);
  const put = (a: number, d: number): void => void Object.assign(kid, spotAt(place, a, d));
  const run = (s: number, leave = false, each = (): void => undefined): boolean => {
    let on = true;
    for (let t = 0; t < s && on; t += 1 / 30) (on = tide.step(1 / 30, leave)), each();
    return on;
  };
  const clean = (): void => expect([tide.bed, tide.ring, tide.spot, seenOf.parts.length, climate.dwell, sea.geometry === own, tide.group.visible]).toEqual([null, null, null, 0, false, true, false]);
  const hide = (): void => void (clear = false);
  return { tide, hide, climate, kid, seenOf, put, run, clean };
}

describe('the tide goes out', () => {
  it('needs a fair noon and the child near the back of the island', () => {
    const { tide, climate, put, hide } = noon();
    expect(tide.cause()).toBe(true);
    for (const no of [{ dark: 0.2 }, { night: true }, { cloud: 0.9 }, { lying: 0.5 }, { sky: 'rain' }, { turn: 60 }]) {
      const was = { ...climate.now };
      Object.assign(climate.now, no);
      expect(tide.cause()).toBe(false);
      Object.assign(climate.now, was);
    }
    put(Math.PI, 0);
    expect(tide.cause()).toBe(false);
    put(0, -3);
    hide();
    expect(tide.cause()).toBe(false);
  });

  it('is answered: the ring, the pearl, one bell, and the sea is back', () => {
    const { tide, kid, seenOf, put, run, clean } = noon();
    tide.begin();
    run(20);
    expect([tide.met, tide.bed!.drop, tide.bed!.steps]).toEqual([true, EBB, true]);
    put(0.03, ROAD.machine - 10.5);
    tide.turn();
    run(7.5);
    expect(Math.hypot(tide.spot!.x - kid.x, tide.spot!.z - kid.z)).toBeLessThan(PEARL);
    tide.take();
    tide.take();
    expect(seenOf.taken).toBe(1);
    expect(run(40)).toBe(false);
    expect([seenOf.calls, seenOf.homes > 0]).toEqual([1, true]);
    clean();
  });

  it('brings a child home from anywhere on the bed, and never ends while they are out', () => {
    for (const [a, d] of [[0, 3], [0, 9], [0, 31], [0, 38], [0.9, 20], [-0.9, 12], [0.3, 40]] as const) {
      const { tide, kid, put, run, clean } = noon();
      tide.begin();
      run(20);
      put(a, d);
      expect(run(60, true)).toBe(false);
      expect(seen(place, kid.x, kid.z).d).toBeLessThan(0);
      clean();
    }
  });

  it('comes back no faster than a child walks, whenever they leave it', () => {
    for (const at of [1, 6, 12, 25]) {
      const { tide, run, clean } = noon();
      tide.begin();
      run(at);
      let [was, most] = [tide.bed!.drop, 0];
      expect(run(60, true, () => {
        const now = tide.bed?.drop ?? 0;
        most = Math.max(most, was - now);
        was = now;
      })).toBe(false);
      expect(most * 30).toBeLessThan(0.2);
      clean();
    }
  });

  it('is put back at once when the place is left', () => {
    const { tide, run, clean } = noon();
    tide.begin();
    run(20);
    tide.drop();
    clean();
  });
});

describe('the sea on its bed', () => {
  it('carries a child who stands too deep to the beach, and leaves the ford by the steps alone', () => {
    const { tide, run } = noon();
    tide.begin();
    run(20);
    const bed = tide.bed!;
    bed.drop = 0;
    const water = tide.bed!.parts.at(-1)!.collider;
    const p = { ...spotAt(place, 0.3, 30), y: 0 };
    for (let i = 0; i < 400 && bed.held(p.x, p.z); i++) {
      const s = water.resolve(new Vector3(p.x, -3, p.z), new Vector3(p.x, -2, p.z), 0.3);
      p.x += s.x;
      p.z += s.z;
    }
    expect(depthAt(place, p.x, p.z, 0)).toBeLessThanOrEqual(WADE[1] + 0.02);
    const ford = spotAt(place, 0, ROAD.foot);
    expect(bed.held(ford.x, ford.z)).toBe(false);
  });

  it('leads round the machine, and first to the foot of the steps while they do not stand', () => {
    const { tide, run } = noon();
    tide.begin();
    run(20);
    const bed = tide.bed!;
    const behind = spotAt(place, 0, 38);
    const way = bed.up(behind);
    const middle = spotAt(place, 0, ROAD.machine);
    expect(way.length).toBe(4);
    for (const l of way) expect(Math.hypot(l.x - middle.x, l.z - middle.z)).toBeGreaterThan(8);
    bed.steps = false;
    expect(bed.up(spotAt(place, 0, 3))).toEqual([bed.foot]);
  });
});
