import { describe, expect, it } from 'vitest';
import e2e from '../fixtures/get_world_e2e90.json';
import { toWorld } from '../../src/domain/mapper';
import { legFor } from '../../src/domain/destination';
import { activityTarget, courseTarget, islandTarget, markName, whereInCourse } from '../../src/marks/mark-target';

const world = toWorld(e2e);

describe('mark targets', () => {
  it('a course is open, done or locked with Path flow’s reason', () => {
    expect(courseTarget({ id: 5, fullname: 'Voyage 2', state: 'open', reason: '' })).toEqual({ dest: { kind: 'course', course: 5 }, name: 'Voyage 2', locked: '' });
    expect(courseTarget({ id: 5, fullname: 'Voyage 2', state: 'done', reason: '' }).locked).toBe('');
    expect(courseTarget({ id: 5, fullname: 'Voyage 2', state: 'locked', reason: 'After “Voyage 1” is finished' }).locked).toBe('After “Voyage 1” is finished');
    expect(courseTarget({ id: 5, fullname: 'Voyage 2', state: 'locked', reason: '' }).locked).toBe('Locked');
  });

  it('an island carries its section and Moodle’s short reason when closed', () => {
    expect(islandTarget(world, 420)).toEqual({ dest: { kind: 'island', course: 90, section: 420 }, name: 'Reading', locked: '' });
    expect(islandTarget(world, 426)?.locked).toBe('Not open for you yet');
    expect(islandTarget(world, 1)).toBeNull();
  });

  it('an activity carries its island; a restricted one is locked with its reason', () => {
    expect(activityTarget(world, 915)).toEqual({ dest: { kind: 'activity', course: 90, section: 420, activity: 915 }, name: 'Rock book', locked: '' });
    expect(activityTarget(world, 932)?.locked).toMatch(/^Not available unless/);
    expect(activityTarget(world, 1)).toBeNull();
  });

  it('an activity on a closed island is locked with the island’s reason', () => {
    const closed = { ...world, sections: world.sections.map((s) => (s.id === 420 ? { ...s, available: false, lock: 'Finish General first' } : s)) };
    expect(activityTarget(closed, 915)?.locked).toBe('Finish General first');
  });

  it('a mark is named by its activity, island or course, else the hub', () => {
    const courses = (id: number) => (id === 7 ? 'Maths' : null);
    const known = (id: number) => (id === 90 ? world : null);
    expect(markName({ kind: 'hub' }, courses, known, 'Harbour')).toBe('Harbour');
    expect(markName({ kind: 'activity', course: 90, section: 420, activity: 915 }, courses, known)).toBe('Rock book');
    expect(markName({ kind: 'island', course: 90, section: 420 }, courses, known)).toBe('Reading');
    expect(markName({ kind: 'course', course: 90 }, courses, known)).toBe(world.courseName);
    expect(markName({ kind: 'activity', course: 7, section: 1, activity: 2 }, courses, known)).toBe('Maths');
    expect(markName({ kind: 'course', course: 8 }, courses, known)).toBe('');
  });

  it('where: the nearest island’s section, on foot with the pad at hand, afloat without', () => {
    const islands = [
      { x: 0, z: 0, radius: 30, section: { id: 419 } },
      { x: 200, z: 0, radius: 25, section: { id: 420 } },
      { x: 999, z: 999, radius: 10, section: null },
    ];
    expect(whereInCourse(90, islands, 190, 4, true, 915)).toEqual({ place: 'course', course: 90, section: 420, walking: true, at: 915 });
    expect(whereInCourse(90, islands, 60, 0, false, null)).toEqual({ place: 'course', course: 90, section: 419, walking: false, at: null });
  });

  it('the legs an activity mark set in the hub takes: gate, port, pad, arrived', () => {
    const dest = activityTarget(world, 915)!.dest;
    const islands = [
      { x: 0, z: 0, radius: 30, section: { id: 419 } },
      { x: 200, z: 0, radius: 25, section: { id: 420 } },
    ];
    expect(legFor(dest, { place: 'hub' })).toEqual({ kind: 'gate', to: 90 });
    expect(legFor(dest, whereInCourse(90, islands, 5, 5, true, null))).toEqual({ kind: 'port', section: 420 });
    expect(legFor(dest, whereInCourse(90, islands, 120, 0, false, null))).toEqual({ kind: 'port', section: 420 });
    expect(legFor(dest, whereInCourse(90, islands, 195, 0, true, null))).toEqual({ kind: 'pad', section: 420, activity: 915 });
    expect(legFor(dest, whereInCourse(90, islands, 195, 0, true, 915))).toEqual({ kind: 'arrived' });
  });
});
