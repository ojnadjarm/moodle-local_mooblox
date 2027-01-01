import { Box3, BufferGeometry, Mesh, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { describe, expect, it } from 'vitest';
import { LOOKOUT, ringGuards, ringHead, ringTower, SPIRAL, stairStep } from '../../src/hub/ring-light';
import { BvhCollider } from '../../src/player/collider';
import { CompositeCollider } from '../../src/player/composite-collider';

const bare = (g: BufferGeometry): BufferGeometry => new BufferGeometry().setAttribute('position', (g.index ? g.toNonIndexed() : g).getAttribute('position'));
const tris = (g: BufferGeometry): number => g.getAttribute('position').count / 3;

describe('the hub lighthouse', () => {
  const tower = ringTower();
  const body = new Mesh(mergeGeometries([bare(tower.solid), ...ringGuards().map(bare)])!);
  const world = new CompositeCollider();
  world.addStatic({ collider: BvhCollider.fromMeshes([body]), bounds: new Box3().setFromObject(body) });
  /** How far a kid with the feet at (`bearing`, `r`, `y`) is pushed level. */
  const push = (bearing: number, r: number, y: number): number => {
    const [x, z] = [Math.sin((bearing * Math.PI) / 180) * r, Math.cos((bearing * Math.PI) / 180) * r];
    const p = world.resolve(new Vector3(x, y + 0.7, z), new Vector3(x, y + 2.1, z), 0.45);
    return Math.hypot(p.x, p.z);
  };
  const middle = (SPIRAL.r0 + SPIRAL.r1) / 2;

  it('has a stair a kid walks up freely, with a wall on its open side all the way', () => {
    for (let k = 2; k < SPIRAL.rises; k++) {
      const { a, b, y } = stairStep(k);
      expect(push((a + b) / 2, middle, y + 0.15), `step ${k}`).toBeLessThan(0.2);
      if (k > 3) expect(push((a + b) / 2, SPIRAL.r1, y + 0.15), `edge of step ${k}`).toBeGreaterThan(0.1);
    }
  });

  it('holds a kid on the lookout, all round but at the stair', () => {
    for (let a = 90; a < 390; a += 15) expect(push(a, LOOKOUT.r + 0.05, LOOKOUT.y + 0.1), `edge ${a}`).toBeGreaterThan(0.1);
    expect(push(58, LOOKOUT.r, LOOKOUT.y + 0.1)).toBeLessThan(0.2);
  });

  it('carries a gem per course, 30 as well as 1, at a cost that does not run away', () => {
    const cost = (all: number): number => { const h = ringHead({ all, done: 0 }); return tris(h.solid) + tris(h.glow); };
    expect(cost(6)).toBeGreaterThan(cost(1));
    expect(cost(30)).toBeGreaterThan(cost(6));
    expect(cost(200)).toBeLessThan(cost(30) * 1.5);
  });
});
