import { Matrix4, PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plan, segmentDistance } from '../../src/hub/horizon-plan';
import { RainbowArches, type ArchSource } from '../../src/hub/rainbow-arch';
import { CELL, NAME, nameGeometry, nameLayout } from '../../src/hub/arch-name';
import { archGeometry, BANDS, CLOUD_PUFFS, cloudBankGeometry, CREST, CUP, cupGeometry } from '../../src/hub/rainbow-arch-art';
import { ARCH, archCourses, archSpot, crossed, feet, FOOT_R, INNER_R, local, lookUp } from '../../src/hub/rainbow-arch-plan';
import { WATER_Y } from '../../src/world/dressing';

const mouth = { x: 0, z: 0, yaw: 0 };
const courses = (n: number) => Array.from({ length: n }, (_, i) => ({ id: 10 + i }));

describe('rainbow-arch plan', () => {
  for (const n of [1, 3, 10]) {
    it(`stands an arch at every course up to 10 (${n}), whatever the pick`, () => {
      const slots = plan(courses(n), mouth);
      expect(archCourses(slots, null, [])).toEqual(slots.map((s) => s.course));
      expect(archCourses(slots, 10, [11])).toEqual(slots.map((s) => s.course));
    });
  }

  for (const n of [11, 34, 100]) {
    it(`stands exactly one arch over 10 courses (${n}): the pick, else Next, else none`, () => {
      const slots = plan(courses(n), mouth);
      expect(archCourses(slots, null, [])).toEqual([]);
      expect(archCourses(slots, 15, [])).toEqual([15]);
      expect(archCourses(slots, 15, [20])).toEqual([15]);
      expect(archCourses(slots, null, [20])).toEqual([20]);
      expect(archCourses(slots, null, [20, 12])).toEqual([20, 12]);
      expect(archCourses(slots, 9999, [20])).toEqual([20]);
      expect(archCourses(slots, 9999, [])).toEqual([]);
    });
  }

  it('faces every arch to the harbour mouth', () => {
    for (const s of plan(courses(10), mouth)) {
      const a = archSpot(s, mouth);
      expect(local(a, mouth).along).toBeCloseTo(Math.hypot(s.x, s.z), 5);
      expect(local(a, mouth).across).toBeCloseTo(0, 5);
    }
  });

  it('puts the feet either side, clear of the straight lane from the mouth, and keeps neighbours apart at 10 courses', () => {
    const slots = plan(courses(10), mouth);
    const all = slots.flatMap((s) => feet(archSpot(s, mouth)).map((f) => ({ ...f, course: s.course })));
    for (const s of slots) {
      const [l, r] = feet(archSpot(s, mouth));
      expect(Math.hypot(l!.x - s.x, l!.z - s.z)).toBeCloseTo(ARCH.r - (ARCH.band * ARCH.bands) / 2, 5);
      expect(Math.hypot(r!.x - s.x, r!.z - s.z)).toBeCloseTo(ARCH.r - (ARCH.band * ARCH.bands) / 2, 5);
      for (const f of [l!, r!]) expect(segmentDistance(f, mouth, s) - f.radius).toBeGreaterThanOrEqual(8);
    }
    for (const a of all) for (const b of all) if (a.course !== b.course) expect(Math.hypot(a.x - b.x, a.z - b.z) - 2 * FOOT_R).toBeGreaterThan(8);
  });

  it('tells a pass under the arch, its way, and a pass beside it', () => {
    const a = archSpot({ course: 1, x: 0, z: 100 }, mouth);
    expect(crossed(a, { x: 0, z: 90 }, { x: 0, z: 110 })).toBe(1);
    expect(crossed(a, { x: 3, z: 110 }, { x: 3, z: 95 })).toBe(-1);
    expect(crossed(a, { x: INNER_R + 1, z: 90 }, { x: INNER_R + 1, z: 110 })).toBe(0);
    expect(crossed(a, { x: 0, z: 80 }, { x: 0, z: 95 })).toBe(0);
  });

  it('looks up at an arch ahead, fully near it, not at one far off, behind or abeam', () => {
    const a = archSpot({ course: 1, x: 0, z: 200 }, mouth);
    expect(lookUp({ x: 0, z: 130 }, 0, [a])).toBe(1);
    expect(lookUp({ x: 0, z: -100 }, 0, [a])).toBe(0);
    expect(lookUp({ x: 0, z: 230 }, 0, [a])).toBe(0);
    expect(lookUp({ x: 0, z: 140 }, Math.PI / 2, [a])).toBe(0);
    const mid = lookUp({ x: 0, z: 40 }, 0, [a]);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });
});

describe('RainbowArches', () => {
  let painted: string[] = [];
  let inks: { fill: Set<unknown>; stroke: Set<unknown>; stops: string[] } = { fill: new Set(), stroke: new Set(), stops: [] };
  beforeEach(() => {
    painted = [];
    inks = { fill: new Set(), stroke: new Set(), stops: [] };
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (t, k) =>
        k === 'measureText' ? (s: string) => ({ width: s.length * 40 })
        : k === 'fillText' ? (s: string) => (painted.push(s), inks.fill.add(t['fillStyle']))
        : k === 'strokeText' ? () => inks.stroke.add(t['strokeStyle'])
        : k === 'createLinearGradient' ? () => ({ addColorStop: (_: number, c: string) => inks.stops.push(c) })
        : k in t ? t[k as string]
        : () => undefined,
      set: (t, k, v) => ((t[k as string] = v), true),
    });
    vi.stubGlobal('document', { createElement: () => ({ width: 300, height: 150, getContext: () => ctx }) });
  });
  afterEach(() => vi.unstubAllGlobals());

  const source = (state: (c: number) => 'open' | 'locked' | 'done' = () => 'open'): ArchSource => ({ name: (c) => `Course ${c}`, state });
  const run = (arches: RainbowArches, s: number, picked: number | null, boat: { x: number; z: number } | null = null): void => {
    for (let t = 0; t < s; t += 1 / 60) arches.update(1 / 60, picked, [], boat);
  };

  it('is 4 depth-tested scene meshes and the portal: no overlay, no render order over the world, only the bands see-through, drawn first of the see-through', () => {
    const arches = new RainbowArches(plan(courses(3), mouth), mouth, source());
    expect(arches.group.children).toEqual([arches.bands, arches.cups, arches.clouds, arches.names, arches.portal.group]);
    for (const m of [arches.bands, arches.cups, arches.clouds, arches.names]) {
      expect(m.isInstancedMesh).toBe(true);
      expect(m.renderOrder).toBe(m === arches.bands ? -1 : m === arches.cups ? -2 : 0);
      const mat = m.material as { depthTest: boolean; depthWrite: boolean; transparent: boolean };
      expect(mat.depthTest).toBe(true);
      expect(mat.depthWrite).toBe(true);
      expect(mat.transparent).toBe(m === arches.bands || m === arches.cups);
    }
    arches.dispose();
  });

  it('draws the see-through arches far to near from the camera', () => {
    const slots = plan(courses(4), mouth);
    const arches = new RainbowArches(slots, mouth, source());
    const near = slots[2]!;
    const camera = new PerspectiveCamera();
    camera.position.set(near.x * 3, 2, near.z * 3);
    camera.lookAt(mouth.x, 2, mouth.z);
    camera.updateMatrixWorld();
    arches.bands.onBeforeRender(undefined as never, undefined as never, camera, undefined as never, undefined as never, undefined as never);
    expect(arches.bands.count).toBe(4);
    const m = new Matrix4();
    const order = Array.from({ length: 4 }, (_, k) => {
      arches.bands.getMatrixAt(k, m);
      const p = new Vector3().setFromMatrixPosition(m);
      return Math.hypot(p.x - camera.position.x, p.z - camera.position.z);
    });
    expect(order).toEqual([...order].sort((a, b) => b - a));
    arches.names.getMatrixAt(3, m);
    expect(new Vector3().setFromMatrixPosition(m).x).toBeCloseTo(near.x);
    arches.dispose();
  });

  it('leaves out the arches behind the camera and brings them back when it turns', () => {
    const slots = plan(courses(4), mouth);
    const arches = new RainbowArches(slots, mouth, source());
    const near = slots[2]!;
    const camera = new PerspectiveCamera(20);
    camera.position.set(mouth.x, 2, mouth.z);
    const look = (k: number): number => {
      camera.lookAt(mouth.x + (near.x - mouth.x) * k, 2, mouth.z + (near.z - mouth.z) * k);
      camera.updateMatrixWorld();
      arches.bands.onBeforeRender(undefined as never, undefined as never, camera, undefined as never, undefined as never, undefined as never);
      return arches.bands.count;
    };
    expect(look(-1)).toBe(0);
    expect(look(1)).toBeGreaterThan(0);
    const m = new Matrix4();
    arches.names.getMatrixAt(arches.names.count - 1, m);
    expect(Math.hypot(m.elements[12]! - near.x, m.elements[14]! - near.z)).toBeLessThan(5);
    arches.dispose();
  });

  it('folds the names for a portrait view: narrower, so they stay whole in front of the arch on a phone', () => {
    const arches = new RainbowArches(plan(courses(2), mouth), mouth, { name: () => 'Fractions fun', state: () => 'open' });
    const wide = painted.length;
    const camera = new PerspectiveCamera(60, 0.5);
    arches.bands.onBeforeRender(undefined as never, undefined as never, camera, undefined as never, undefined as never, undefined as never);
    expect(painted.length).toBe(wide * 2);
    painted = [];
    arches.bands.onBeforeRender(undefined as never, undefined as never, camera, undefined as never, undefined as never, undefined as never);
    expect(painted).toHaveLength(0);
    arches.dispose();
  });

  it('stands and names every arch up to 10 courses from the start', () => {
    const slots = plan(courses(10), mouth);
    const arches = new RainbowArches(slots, mouth, source());
    expect(arches.courses).toEqual(slots.map((s) => s.course));
    expect(arches.bands.count).toBe(10);
    expect(painted.join('')).toBe(slots.map((s) => `Course ${s.course}`).join(''));
    expect(arches.state(10)!.rise).toBe(1);
    run(arches, 1, null);
    expect(arches.courses).toHaveLength(10);
    arches.dispose();
  });

  it('over 10 courses raises one arch at the pick, moves it on a new pick and drops it on clearing', () => {
    const arches = new RainbowArches(plan(courses(40), mouth), mouth, source());
    run(arches, 0.5, null);
    expect(arches.bands.count).toBe(0);
    run(arches, 2, 20);
    expect(arches.courses).toEqual([20]);
    expect(arches.state(20)!.rise).toBe(1);
    run(arches, 0.3, 25);
    expect(arches.courses).toEqual([25]);
    run(arches, 2, 25);
    expect(arches.bands.count).toBe(1);
    expect(arches.state(20)).toBeNull();
    run(arches, 2, null);
    expect(arches.bands.count).toBe(0);
    arches.dispose();
  });

  it('paints every open and finished name in one colour family: a cream face, the dark ink outline, no coloured letters', () => {
    const slots = plan(courses(4), mouth);
    const arches = new RainbowArches(slots, mouth, source((c) => (c === 10 ? 'done' : 'open')));
    expect(painted.join('')).toBe(slots.map((s) => `Course ${s.course}`).join(''));
    expect(inks.stroke.size).toBe(1);
    const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    for (const stop of new Set(inks.stops)) {
      const [r, g, b] = rgb(stop);
      expect((r! + g! + b!) / 3).toBeGreaterThan(210);
      expect(Math.max(r!, g!, b!) - Math.min(r!, g!, b!)).toBeLessThan(60);
    }
    const [ink] = [...inks.stroke] as string[];
    expect(rgb(ink!).reduce((a, b) => a + b, 0) / 3).toBeLessThan(80);
    arches.dispose();
  });

  it('stands its feet in the water, the crest, cloud and name above, facing the mouth', () => {
    const slots = plan(courses(3), mouth);
    const arches = new RainbowArches(slots, mouth, source());
    const m = new Matrix4();
    arches.bands.getMatrixAt(1, m);
    const at = new Vector3().setFromMatrixPosition(m);
    expect(at.y).toBe(WATER_Y);
    expect(Math.hypot(at.x - slots[1]!.x, at.z - slots[1]!.z)).toBeLessThan(1e-6);
    expect(CREST).toBeGreaterThan(INNER_R + 4);
    expect(NAME.y - NAME.h / 2).toBeGreaterThan(CREST);
    arches.dispose();
  });

  it('stands the name in front of the cloud bank, so a two-line name\'s lower line is never behind a cloud', () => {
    const name = nameGeometry().getAttribute('position');
    const cloud = cloudBankGeometry().getAttribute('position');
    let low = Infinity;
    let back = Infinity;
    for (let i = 0; i < name.count; i++) {
      low = Math.min(low, name.getY(i));
      back = Math.min(back, name.getZ(i));
    }
    let cloudFront = -Infinity;
    for (let i = 0; i < cloud.count; i++) if (cloud.getY(i) > low) cloudFront = Math.max(cloudFront, cloud.getZ(i));
    expect(back).toBeGreaterThan(cloudFront);
  });

  // The cup model is 0.86 wide, 0.805 tall and 0.67 deep before scaling.
  const cupTop = CUP.y + 0.805 * CUP.scale;
  const inPuff = (x: number, y: number, z: number): boolean =>
    CLOUD_PUFFS.some(([px, py, pz, r, sx = 1, sy = 1, sz = 1]) => ((x - px) / (r * sx)) ** 2 + ((y - py) / (r * sy)) ** 2 + ((z - pz) / (r * sz)) ** 2 < 1);
  /** Highest cloud or cup point over x (m, arch frame), -Infinity where there is none. */
  const cover = (x: number): number => {
    let top = -Infinity;
    for (const [px, py, , r, sx = 1, sy = 1] of CLOUD_PUFFS) {
      const t = 1 - ((x - px) / (r * sx)) ** 2;
      if (t > 0) top = Math.max(top, py + r * sy * Math.sqrt(t));
    }
    return Math.abs(Math.abs(x) - CUP.x) < 0.43 * CUP.scale ? Math.max(top, cupTop) : top;
  };

  for (const [label, widths, size] of [
    ['a two-line name', [640, 720], 116],
    ['a long one-line name', [930], 168],
    ['a short name', [300], 168],
  ] as const) {
    it(`draws ${label} whole in its cell, every letter above the clouds and cups under it`, () => {
      const l = nameLayout(widths, size);
      const half = l.size * 0.58;
      expect(l.top - half).toBeGreaterThanOrEqual(0);
      widths.forEach((w0, k) => {
        const w = (w0 * l.size) / size;
        const y = l.top + k * l.line;
        const r = l.r0 - k * l.line;
        for (let i = 0; i <= 20; i++) {
          const u = (i / 20 - 0.5) * w;
          const bottom = y + r - Math.sqrt(r * r - u * u) + half;
          expect(bottom).toBeLessThanOrEqual(CELL.h);
          const world = NAME.y + (NAME.h / 2 - (bottom * NAME.h) / CELL.h) * Math.cos(NAME.lean);
          expect(world).toBeGreaterThan(cover((u * NAME.w) / CELL.w));
        }
      });
    });
  }

  it('sits the gold cups on the cloud bank, their front never inside a puff', () => {
    const w = 0.43 * CUP.scale * 0.8;
    for (const side of [-1, 1])
      for (let i = 0; i <= 8; i++)
        for (let j = 0; j <= 8; j++)
          for (const dz of [0, 0.15 * CUP.scale, 0.3 * CUP.scale]) {
            const x = side * CUP.x + (i / 8 - 0.5) * 2 * w;
            const y = CUP.y + 0.12 * CUP.scale + (j / 8) * 0.69 * CUP.scale;
            expect(inPuff(x, y, CUP.z + dz)).toBe(false);
          }
  });

  it('holds six bands and two gold cups, the cups shown only on a finished course', () => {
    expect(BANDS).toHaveLength(6);
    for (const [k, g] of [archGeometry(), cupGeometry()].entries()) {
      expect(new Set(Array.from(g.getAttribute('part').array as Float32Array))).toEqual(new Set([k]));
      g.dispose();
    }
    const slots = plan(courses(3), mouth);
    const arches = new RainbowArches(slots, mouth, source((c) => (c === 10 ? 'done' : c === 11 ? 'locked' : 'open')));
    const states = arches.bands.geometry.getAttribute('state');
    expect([states.getX(0), states.getX(1), states.getX(2)]).toEqual([2, 1, 0]);
    expect(arches.cups.count).toBe(1);
    const [cup, arch] = [new Matrix4(), new Matrix4()];
    arches.cups.getMatrixAt(0, cup);
    arches.bands.getMatrixAt(0, arch);
    expect(cup).toEqual(arch);
    arches.dispose();
  });

  it('calls the crossing hook once when the boat sails under, and sweeps the arch bright', () => {
    const slots = plan(courses(3), mouth);
    const arches = new RainbowArches(slots, mouth, source());
    const s = slots[1]!;
    const hits: [number, number][] = [];
    arches.onCross = (c, way) => hits.push([c, way]);
    const dir = new Vector3(s.x, 0, s.z).normalize();
    for (let d = -20; d <= 20; d += 2) arches.update(1 / 60, null, [], { x: s.x + dir.x * d, z: s.z + dir.z * d });
    expect(hits).toEqual([[s.course, 1]]);
    expect(arches.state(s.course)!.pulse).toBeGreaterThan(0.5);
    arches.update(1 / 60, null, [], null);
    arches.update(1 / 60, null, [], { x: s.x + dir.x * 30, z: s.z + dir.z * 30 });
    expect(hits).toHaveLength(1);
    arches.dispose();
  });

  it('lights only the open arch the boat sails at, the others stay still, and darkens it once passed', () => {
    const slots = plan(courses(3), mouth);
    const arches = new RainbowArches(slots, mouth, source((c) => (c === slots[2]!.course ? 'locked' : 'open')));
    const s = slots[1]!;
    const dir = new Vector3(s.x, 0, s.z).normalize();
    const at = (d: number) => ({ x: s.x + dir.x * d, z: s.z + dir.z * d });
    run(arches, 0.5, null, at(-80));
    expect(arches.portal.course).toBe(s.course);
    run(arches, 3, null, at(-20));
    expect(arches.portal.glow).toBeGreaterThan(0.8);
    expect(arches.portal.group.visible).toBe(true);
    arches.onCross = () => undefined;
    run(arches, 4, null, at(40));
    expect(arches.portal.glow).toBe(0);
    expect(arches.portal.group.visible).toBe(false);
    const locked = slots[2]!;
    const ld = new Vector3(locked.x, 0, locked.z).normalize();
    run(arches, 3, null, { x: locked.x - ld.x * 20, z: locked.z - ld.z * 20 });
    expect(arches.portal.glow).toBe(0);
    arches.dispose();
  });

  it('picks by a ray on the arch, the nearer arch first', () => {
    const slots = plan(courses(3), mouth);
    const arches = new RainbowArches(slots, mouth, source());
    arches.group.updateMatrixWorld(true);
    const s = slots[1]!;
    const cam = new PerspectiveCamera(55, 1366 / 768, 0.1, 900);
    cam.position.set(0, 4, 0);
    cam.lookAt(s.x, WATER_Y + CREST, s.z);
    cam.updateMatrixWorld();
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(0, 0), cam);
    expect(arches.hit(ray)?.course).toBe(s.course);
    ray.setFromCamera(new Vector2(0, -0.98), cam);
    expect(arches.hit(ray)).toBeNull();
    arches.dispose();
  });
});
