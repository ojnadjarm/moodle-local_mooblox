import { describe, expect, it } from 'vitest';
import { beastSpot, landPlan, landRadius, type UV } from '../../src/world/land-plan';

const COUNTS = [3, 4, 5, 6, 7, 8];

describe.each([
  ['a beast that lifts its head', false, [1.6, 2.6], -4.9],
  ['the whale', true, [0.8, 7.3], -1.7],
] as const)('where %s lies', (_, whale, [x, z], back) => {
  /** The least angle between a spot of the beast and an activity, seen from `eye`. */
  const gap = (count: number, eye: UV, at: UV): number => {
    const bearing = ([u, v]: UV): number => Math.atan2(v - eye[1], eye[0] - u);
    return Math.min(...landPlan(count, landRadius(count)).spots.map((p) => Math.abs(bearing(p) - bearing(at))));
  };

  it.each(COUNTS)('shows its face to a kid on the bridge between two of %i activities', (count) => {
    const radius = landRadius(count);
    expect(gap(count, [radius * 0.47 + 8.7, 1], beastSpot(count, radius, x, z, whale))).toBeGreaterThan(0.06);
  });

  it.each(COUNTS)('shows its landmark to a kid coming in between two of %i activities', (count) => {
    const radius = landRadius(count);
    expect(gap(count, [radius - 3, 0], beastSpot(count, radius, 0, back, whale))).toBeGreaterThan(0.08);
  });
});
