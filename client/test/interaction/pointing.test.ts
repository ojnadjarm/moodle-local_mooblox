import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ballHit, leadTarget, type PointTarget } from '../../src/interaction/pointing';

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

  it('counts the upper part of a tall body, and nothing over its top', () => {
    const up = new Vector3(0, 0.3, 1).normalize();
    expect(ballHit(o, up, { x: 0, y: 0, z: 10, r: 1.5 }, 0)).toBeNull();
    expect(ballHit(o, up, { x: 0, y: 0, z: 10, r: 1.5, up: 2 }, 0)).toBeCloseTo(10, 0);
    expect(ballHit(o, new Vector3(0, 0.5, 1).normalize(), { x: 0, y: 0, z: 10, r: 1.5, up: 2 }, 0)).toBeNull();
  });

  it('never hits behind the camera', () => {
    expect(ballHit(o, d, { x: 0, y: 0, z: -5, r: 1 }, 0)).toBeNull();
  });
});

describe('leadTarget', () => {
  const target = (key: string, own?: boolean): PointTarget => ({ key, name: key, x: 0, y: 0, z: 0, r: 1, tagY: 2, range: 20, run: () => undefined, ...(own === undefined ? {} : { lead: { own } }) });

  it('the own mark goes before the guide, and nothing is pinned with neither', () => {
    expect(leadTarget([target('plain'), target('guide', false), target('mark', true)])?.key).toBe('mark');
    expect(leadTarget([target('plain'), target('guide', false)])?.key).toBe('guide');
    expect(leadTarget([target('plain')])).toBeNull();
  });
});
