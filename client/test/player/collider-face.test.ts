import { BoxGeometry, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BvhCollider } from '../../src/player/collider';

describe('BvhCollider.resolve', () => {
  it('pushes a point lying exactly on a wall face out along the face (the camera probe stepping onto a shop wall, T2810)', () => {
    const wall = BvhCollider.fromMeshes([new Mesh(new BoxGeometry(6, 4, 0.3).translate(0, 2, -2.25))]);
    const onFace = new Vector3(0, 2.8, -2.4);
    const push = wall.resolve(onFace, onFace.clone(), 0.3);
    expect(push.z).toBeCloseTo(-0.3, 5);
    expect(Math.abs(push.x) + Math.abs(push.y)).toBeLessThan(1e-6);
  });
});
