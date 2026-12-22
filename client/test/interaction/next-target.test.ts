import { describe, expect, it } from 'vitest';
import { nextTarget, RANK } from '../../src/interaction/next-target';
import type { PointTarget } from '../../src/interaction/pointing';

const at = { x: 0, z: 0 };
const target = (key: string, x: number, rank: number | null): PointTarget => ({ key, name: key, x, y: 0, z: 0, r: 1, tagY: 2, range: 20, run: () => undefined, ...(rank === null ? {} : { step: { rank, verb: 'Go to', name: key, picture: 'walk' as const } }) });

describe('the thing the big button offers', () => {
  it('the own mark goes before the guide, the guide before anything nearer', () => {
    const [mark, guide, todo] = [target('mark', 90, RANK.mark), target('guide', 50, RANK.guide), target('todo', 2, RANK.todo)];
    expect(nextTarget([todo, guide, mark], at, null)?.key).toBe('mark');
    expect(nextTarget([todo, guide], at, null)?.key).toBe('guide');
    expect(nextTarget([todo], at, null)?.key).toBe('todo');
  });

  it('without a guide the nearest thing to do, and nothing when nothing is a step', () => {
    expect(nextTarget([target('far', 30, RANK.todo), target('near', 10, RANK.todo), target('plain', 1, null)], at, null)?.key).toBe('near');
    expect(nextTarget([target('plain', 1, null)], at, null)).toBeNull();
  });

  it('two about as near never take turns', () => {
    const two = [target('a', 10, RANK.todo), target('b', 9, RANK.todo)];
    expect(nextTarget(two, at, 'a')?.key).toBe('a');
    expect(nextTarget([two[0]!, target('b', 5, RANK.todo)], at, 'a')?.key).toBe('b');
  });
});
