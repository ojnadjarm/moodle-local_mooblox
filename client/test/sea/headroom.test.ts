import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PlaneGeometry, type BufferGeometry } from 'three';
import fixture from '../fixtures/get_world_demo.json';
import { FakeGateway } from '../../src/moodle/fake-gateway';
import { BODY } from '../../src/player/character/parts';
import { Physics } from '../../src/player/controller';
import { DECK_Y, paintPlace } from '../../src/world/dressing';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';
import { toPort } from '../../src/sea/harbour';
import { ARCH, HEADROOM, portArt } from '../../src/sea/port-art';
import { harbours, PORT, portPoint, type Harbour } from '../../src/sea/ports';
import { quayHalf } from '../../src/world/quay-edge';
import { SeaLayout } from '../../src/sea/sea-layout';

/** The tallest hat in cosmetics/hats.glb (m above the head top), read from its accessors' bounds. */
function tallestHat(): number {
  const f = readFileSync(new URL('../../public/assets/cosmetics/hats.glb', import.meta.url));
  const json = JSON.parse(f.subarray(20, 20 + f.readUInt32LE(12)).toString('utf8')) as { meshes: { primitives: { attributes: { POSITION: number } }[] }[]; accessors: { max: number[] }[] };
  return Math.max(...json.meshes.flatMap((m) => m.primitives.map((p) => json.accessors[p.attributes.POSITION]!.max[1]!)));
}

/** A part's bounds in its port's frame (u out, y up, v right). */
interface Box {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  y0: number;
  y1: number;
  solid: boolean;
}

/** The vertices of each separate piece of a merged part: triangles that share a corner belong together. */
function pieces(g: BufferGeometry): number[][] {
  const pos = g.getAttribute('position');
  const at = (i: number) => (g.index ? g.index.getX(i) : i);
  const root = new Map<string, string>();
  const find = (k: string): string => {
    const up = root.get(k) ?? k;
    if (up === k) return k;
    const top = find(up);
    root.set(k, top);
    return top;
  };
  const key = (i: number) => [pos.getX(i), pos.getY(i), pos.getZ(i)].map((n) => n.toFixed(3)).join();
  const n = g.index ? g.index.count : pos.count;
  for (let t = 0; t < n; t += 3) for (const k of [1, 2]) root.set(find(key(at(t + k))), find(key(at(t))));
  const out = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    const k = find(key(at(i)));
    out.set(k, [...(out.get(k) ?? []), at(i)]);
  }
  return [...out.values()];
}

function frameBox(h: Harbour, g: BufferGeometry, solid: boolean, of?: readonly number[]): Box {
  const pos = g.getAttribute('position');
  const b: Box = { u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity, y0: Infinity, y1: -Infinity, solid };
  for (const i of of ?? Array.from({ length: pos.count }, (_, k) => k)) {
    const l = toPort(h, pos.getX(i), pos.getZ(i));
    const y = pos.getY(i);
    b.u0 = Math.min(b.u0, l.u);
    b.u1 = Math.max(b.u1, l.u);
    b.v0 = Math.min(b.v0, l.v);
    b.v1 = Math.max(b.v1, l.v);
    b.y0 = Math.min(b.y0, y);
    b.y1 = Math.max(b.y1, y);
  }
  return b;
}

/** Half the kid's width (m). */
const BODY_HALF = Physics.radius;

/** Walk cells under a part hanging lower than `clear` over a port's walks (quay, landing stage, finger piers). */
function lowOverheads(h: Harbour, clear: number): string[] {
  const art = portArt(h, CAMPUS.palette);
  const boxes = art.district.terrain.flatMap((t) => pieces(t.geometry).map((of) => frameBox(h, t.geometry, t.solid, of)));
  // The painted name boards on the arch (harbour-life.ts) hang where the board frame does.
  const p = portPoint(h, 0.15, 0);
  boxes.push(frameBox(h, paintPlace(new PlaneGeometry(ARCH.board.w - 0.08, ARCH.board.h - 0.08), 0, p.x, DECK_Y + ARCH.board.y, p.z, h.yaw), false));
  const half = quayHalf(h.big);
  const walks = [
    { u: [-1.2, PORT.quay], v: [-half, half], y: DECK_Y },
    { u: [PORT.stage, PORT.stageEnd], v: [-PORT.stageHalf, PORT.stageHalf], y: PORT.stageY },
    ...[-1, 1].map((s) => ({ u: [PORT.stageEnd, PORT.tip], v: [s * PORT.finger - PORT.fingerHalf, s * PORT.finger + PORT.fingerHalf].sort((a, b) => a - b), y: PORT.stageY })),
  ];
  const bad = new Set<string>();
  for (const w of walks) {
    for (let u = w.u[0]! + 0.1; u < w.u[1]!; u += 0.25) {
      for (let v = w.v[0]! + 0.1; v < w.v[1]!; v += 0.25) {
        const over = boxes.filter((b) => u > b.u0 && u < b.u1 && v > b.v0 && v < b.v1);
        // A cell with a solid thing standing in it (a post, a bollard, a barrel), or within the kid's own half width of one, is not walked through.
        if (boxes.some((b) => b.solid && b.y0 < w.y + 1 && b.y1 > w.y + 0.5 && u > b.u0 - BODY_HALF && u < b.u1 + BODY_HALF && v > b.v0 - BODY_HALF && v < b.v1 + BODY_HALF)) continue;
        for (const b of over) {
          if (b.y0 > w.y + 1 && b.y0 < w.y + clear) bad.add(`island ${h.island}: part at u ${b.u0.toFixed(1)}..${b.u1.toFixed(1)} v ${b.v0.toFixed(1)}..${b.v1.toFixed(1)} hangs ${(b.y0 - w.y).toFixed(2)} m over the walk`);
        }
      }
    }
  }
  return [...bad];
}

const bigCourse = () => {
  const big = structuredClone(fixture);
  big.sections.push(...Array.from({ length: 14 }, (_, k) => ({ ...structuredClone(fixture.sections[1]!), id: 100 + k, name: `Extra ${k}`, modules: fixture.sections[1]!.modules.map((m) => ({ ...m, id: 1000 + k })) })));
  return big;
};

describe('headroom over port walks (FLAWS4 #8)', () => {
  it('HEADROOM covers the tallest avatar: head top plus the tallest hat plus a margin', () => {
    expect(HEADROOM).toBeGreaterThanOrEqual(BODY.head.max[1] + tallestHat() + 0.25);
  });

  it('every sign, arch and beam over a port walk clears HEADROOM, plaza and island ports, small and big course', async () => {
    for (const dto of [fixture, bigCourse()]) {
      const world = await new FakeGateway(dto).getWorld(30);
      const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world);
      const bad = harbours(layout).flatMap((h) => lowOverheads(h, HEADROOM));
      expect(bad).toEqual([]);
    }
  }, 30_000);

  it('the check finds a board hung at the old height', async () => {
    const world = await new FakeGateway(fixture).getWorld(30);
    const h = harbours(new SeaLayout(new IslandLayout(CAMPUS.size)).layout(world))[0]!;
    expect(lowOverheads(h, ARCH.board.y + 1).length).toBeGreaterThan(0);
  });
});
