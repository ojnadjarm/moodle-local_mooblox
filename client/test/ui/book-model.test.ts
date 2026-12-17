import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/get_world_demo.json';
import type { WorldDto } from '../../src/domain/dto';
import { toWorld } from '../../src/domain/mapper';
import { bookModel } from '../../src/ui/book-model';

describe('bookModel', () => {
  it('lists sections with their activities, statuses and progress', () => {
    const dto: WorldDto = structuredClone(fixture);
    dto.sections[1]!.modules[0]!.state = 1;
    Object.assign(dto.sections[2]!.modules[1]!, { available: false, availableinfo: 'Not available unless: <b>video</b> done' });
    dto.sections[3]!.modules[0]!.dates = [{ label: 'Closes:', timestamp: 1793000000 }];
    const book = bookModel(toWorld(dto));
    expect(book.title).toBe('MOOBLOX demo');
    expect(book.sections.map((s) => s.name)).toEqual(['General', 'Reading corner', 'Cinema', 'Arena']);
    expect(book.sections.flatMap((s) => s.rows).map((r) => `${r.id}:${r.status}`)).toEqual([
      '40:untracked', '41:done', '42:todo', '43:locked', '44:todo',
    ]);
    expect(book.sections[2]!.rows[1]!.lockedInfo).toContain('video');
    expect(book.sections[3]!.rows[0]!.dates).toEqual([{ label: 'Closes:', timestamp: 1793000000 }]);
    expect([book.done, book.total]).toEqual([1, 4]);
  });

  it('lists a closed section with its lock reason even without activities, and prefers the short reason', () => {
    const dto: WorldDto = structuredClone(fixture);
    dto.sections.push({ id: 99, number: 4, name: 'Lava lab', available: false, availableinfo: '<b>long</b>',
      lock: 'Finish How volcanoes work first', modules: [] });
    Object.assign(dto.sections[2]!.modules[1]!, { available: false, availableinfo: 'x', lock: 'Opens Mon 3 Nov' });
    const book = bookModel(toWorld(dto));
    const lava = book.sections.find((s) => s.id === 99)!;
    expect(lava.lockedInfo).toBe('Finish How volcanoes work first');
    expect(lava.rows).toEqual([]);
    expect(book.sections[2]!.rows[1]!).toMatchObject({ status: 'locked', lockedInfo: 'Opens Mon 3 Nov' });
  });
});

describe('bookModel Next mark', () => {
  const world = (guide: WorldDto['guide']) => toWorld({ ...structuredClone(fixture), guide } as WorldDto);
  const marked = (b: ReturnType<typeof bookModel>) => b.sections.flatMap((s) => s.rows).filter((r) => r.next).map((r) => r.id);

  it('marks the next activity with a guide, nothing without one', () => {
    expect(marked(bookModel(world({ source: 'sequence', next: null })))).toEqual([41]);
    expect(bookModel(world({ source: 'sequence', next: null })).next).toEqual({ id: 41, elsewhere: null });
    expect(marked(bookModel(world(null)))).toEqual([]);
    expect(bookModel(world(null)).next).toBeNull();
  });

  it('moves when the next activity changes', () => {
    expect(marked(bookModel(world({ source: 'flow', next: 44 })))).toEqual([44]);
    const dto: WorldDto = structuredClone(fixture);
    dto.sections[1]!.modules[0]!.state = 1;
    expect(marked(bookModel(toWorld(dto)))).toEqual([42]);
  });

  it('names the island when the next activity is on another one', () => {
    expect(bookModel(world({ source: 'sequence', next: null }), 36).next).toEqual({ id: 41, elsewhere: 'Reading corner' });
    expect(bookModel(world({ source: 'sequence', next: null }), 34).next).toEqual({ id: 41, elsewhere: null });
  });
});
