import { describe, expect, it } from 'vitest';
import { gateSpot, gateTo, GATE_OUT } from '../../src/hub/course-gate-plan';
import { ARCH } from '../../src/hub/rainbow-arch-plan';

describe('gateTo', () => {
  it('crosses to the hub on a hub mark and to another course on its mark', () => {
    expect(gateTo({ kind: 'hub' }, 7)).toBe('hub');
    expect(gateTo({ kind: 'course', course: 9 }, 7)).toBe(9);
    expect(gateTo({ kind: 'island', course: 9, section: 4 }, 7)).toBe(9);
  });

  it('raises no gate with no mark or a mark in this course', () => {
    expect(gateTo(null, 7)).toBeNull();
    expect(gateTo({ kind: 'course', course: 7 }, 7)).toBeNull();
    expect(gateTo({ kind: 'activity', course: 7, section: 2, activity: 5 }, 7)).toBeNull();
  });
});

describe('gateSpot', () => {
  it('stands the arch straight ahead in open water', () => {
    const s = gateSpot({ x: 10, z: 20, yaw: Math.PI / 2 }, []);
    expect(s.x).toBeCloseTo(10 + GATE_OUT[0]!);
    expect(s.z).toBeCloseTo(20);
  });

  it('turns or moves out until its span clears every island', () => {
    const islands = [{ x: 0, z: 160, radius: 40 }, { x: 60, z: 150, radius: 30 }];
    const s = gateSpot({ x: 0, z: 0, yaw: 0 }, islands);
    for (const c of islands) expect(Math.hypot(c.x - s.x, c.z - s.z)).toBeGreaterThan(c.radius + ARCH.r);
    expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(GATE_OUT.at(-1)! + 1e-6);
  });
});
