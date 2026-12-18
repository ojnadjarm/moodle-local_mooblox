import { describe, expect, it } from 'vitest';
import { PlaceLoader, type CourseEntry } from '../../src/shell/place-loader';

const entry = (course: number): CourseEntry => ({ world: { course } as never, rewards: {} as never, sea: '', sectionid: 0, urls: { play: `p${course}`, course: `c${course}` } });

function gateway(fail: number[] = []): { asked: number[]; enterCourse(c: number): Promise<CourseEntry> } {
  const asked: number[] = [];
  return { asked, enterCourse: async (c) => (asked.push(c), fail.includes(c) ? Promise.reject(new Error(`no ${c}`)) : entry(c)) };
}

describe('PlaceLoader', () => {
  it('loads the pick once, and hands that load over at the crossing', async () => {
    const g = gateway();
    const l = new PlaceLoader(g);
    l.want(5);
    l.want(5);
    expect(l.course).toBe(5);
    expect((await l.take(5)).urls.play).toBe('p5');
    expect(g.asked).toEqual([5]);
  });

  it('drops the load on a new pick or a cleared one', () => {
    const g = gateway();
    const l = new PlaceLoader(g);
    l.want(5);
    l.want(6);
    expect(l.course).toBe(6);
    l.want(null);
    expect(l.course).toBeNull();
    expect(g.asked).toEqual([5, 6]);
  });

  it('loads at the crossing a course nobody picked', async () => {
    const g = gateway();
    const l = new PlaceLoader(g);
    l.want(5);
    expect((await l.take(7)).urls.play).toBe('p7');
    expect(g.asked).toEqual([5, 7]);
  });

  it('keeps a failed load quiet until it is taken', async () => {
    const l = new PlaceLoader(gateway([5]));
    l.want(5);
    await Promise.resolve();
    await expect(l.take(5)).rejects.toThrow('no 5');
  });
});
