import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ballHit } from '../../src/interaction/pointing';

describe('ballHit', () => {
  const o = new Vector3(0, 0, 0);
  const d = new Vector3(0, 0, 1);

  it('hits a target the ray passes within reach of, and gives how far along it is', () => {
    expect(ballHit(o, d, { x: 1, y: 0, z: 10, r: 1.5 }, 0)).toBeCloseTo(10);
    expect(ballHit(o, d, { x: 2, y: 0, z: 10, r: 1.5 }, 0)).toBeNull();
  });

  it('reaches wider for a finger the further the target', () => {
    expect(ballHit(o, d, { x: 2, y: 0, z: 40, r: 1 }, 0.03)).toBeCloseTo(40);
  });

  it('never hits behind the camera', () => {
    expect(ballHit(o, d, { x: 0, y: 0, z: -5, r: 1 }, 0)).toBeNull();
  });
});
