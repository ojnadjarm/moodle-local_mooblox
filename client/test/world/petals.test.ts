import { MeshBasicMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { petalGeometry, Petals } from '../../src/world/petals';

const tree = { x: 10, y: 1.5, z: -4, reach: 3, hang: 4, colours: [0xffffff, 0xffc0d0] };
const make = () => new Petals(new MeshBasicMaterial(), petalGeometry(), tree, 60);

describe('the petals of a tree in blossom', () => {
  it('lie on the ground at the start, and come down a few at a time', () => {
    const p = make();
    expect(p.list.every((q) => q.lie > 0 && Math.abs(q.y - tree.y) < 0.1)).toBe(true);
    let [most, seen] = [0, 0];
    for (let t = 0; t < 90; t += 1 / 30) {
      p.update(t, 1 / 30);
      const falling = p.list.filter((q) => q.lie === 0).length;
      most = Math.max(most, falling);
      seen += falling;
    }
    expect(seen).toBeGreaterThan(0);
    expect(most).toBeLessThan(p.list.length / 2);
  });

  it('settle on the ground near the tree, and stay where they settled', () => {
    const p = make();
    let [low, far] = [Infinity, 0];
    for (let t = 0; t < 90; t += 1 / 30) {
      p.update(t, 1 / 30);
      for (const q of p.list) {
        low = Math.min(low, q.y);
        far = Math.max(far, Math.hypot(q.x - tree.x, q.z - tree.z));
      }
    }
    expect(low).toBeGreaterThanOrEqual(tree.y);
    expect(far).toBeLessThan(tree.reach + 6);
    const lying = p.list.filter((q) => q.lie > 5).map((q) => ({ q, x: q.x, y: q.y, z: q.z }));
    expect(lying.length).toBeGreaterThan(10);
    p.update(90, 1 / 30);
    for (const { q, x, y, z } of lying) expect([q.x, q.y, q.z]).toEqual([x, y, z]);
  });
});
