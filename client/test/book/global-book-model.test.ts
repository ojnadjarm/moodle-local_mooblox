import { describe, expect, it } from 'vitest';
import e2e from '../fixtures/get_world_e2e90.json';
import { toWorld } from '../../src/domain/mapper';
import { globalIslands, isMark, markIn } from '../../src/book/global-book-model';
import { bookModel } from '../../src/ui/book-model';

const world = toWorld(e2e);

describe('the hub book’s islands', () => {
  it('lists the course book’s islands in order, each activity with its mark target', () => {
    const islands = globalIslands(world, null);
    expect(islands.map((i) => i.target.name)).toEqual(bookModel(world).sections.map((s) => s.name));
    const reading = islands.find((i) => i.target.name === 'Reading')!;
    expect(reading.target.dest).toEqual({ kind: 'island', course: 90, section: 420 });
    expect(reading.rows.map((r) => r.target.dest)).toEqual([915, 916, 917, 918, 919].map((activity) => ({ kind: 'activity', course: 90, section: 420, activity })));
    expect(reading.total).toBe(5);
  });

  it('keeps a closed island and a restricted activity, each locked with its reason', () => {
    const islands = globalIslands(world, null);
    expect(islands.find((i) => i.target.name === 'Red team only')!.target.locked).toBe('Not open for you yet');
    const essay = islands.flatMap((i) => i.rows).find((r) => r.target.name === 'Rock essay')!;
    expect(essay.status).toBe('locked');
    expect(essay.target.locked).toMatch(/^Not available unless/);
  });

  it('flags the one row that is the mark', () => {
    const mark = { kind: 'activity', course: 90, section: 420, activity: 916 } as const;
    const rows = globalIslands(world, mark).flatMap((i) => i.rows);
    expect(rows.filter((r) => r.marked).map((r) => r.target.name)).toEqual(['Rock page']);
    expect(globalIslands(world, { kind: 'island', course: 90, section: 421 }).filter((i) => i.marked).map((i) => i.target.name)).toEqual(['Practice']);
  });

  it('tells a mark exactly and a mark inside a course', () => {
    expect(isMark({ kind: 'course', course: 3 }, { kind: 'course', course: 3 })).toBe(true);
    expect(isMark({ kind: 'course', course: 3 }, { kind: 'course', course: 4 })).toBe(false);
    expect(isMark(null, { kind: 'hub' })).toBe(false);
    expect(markIn({ kind: 'activity', course: 3, section: 1, activity: 2 }, 3)).toBe(true);
    expect(markIn({ kind: 'hub' }, 3)).toBe(false);
  });
});
