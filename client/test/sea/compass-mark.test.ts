import { describe, expect, it } from 'vitest';
import { MarkStore, type Destination } from '../../src/domain/destination';
import { compassShown } from '../../src/sea/next-mark';
import { ownTrip } from '../../src/sea/next-goal';
import { planVoyageTo, steerVoyage } from '../../src/sea/voyage';
import type { Plot } from '../../src/world/layout';

const plot = { activityId: 916, x: 5, z: 6 } as unknown as Plot;
const islandOf = (section: number): number => ({ 420: 2, 421: 3 })[section] ?? -1;
const trip = (d: Destination | null, course = 90) => ownTrip(d, course, islandOf, (id) => (id === 916 ? plot : null), () => 'Rock page');

describe('the compass shows the student’s mark (T2751)', () => {
  it('an activity mark in this course: its island, plot and name', () => {
    expect(trip({ kind: 'activity', course: 90, section: 420, activity: 916 })).toEqual({ island: 2, plot, activity: 'Rock page' });
  });

  it('an island mark: its island, no plot', () => {
    expect(trip({ kind: 'island', course: 90, section: 421 })).toEqual({ island: 3, plot: null, activity: null });
  });

  it('a mark beyond this sea (another course, the hub, a course) is no trip here', () => {
    expect(trip({ kind: 'activity', course: 7, section: 420, activity: 916 })).toBeNull();
    expect(trip({ kind: 'hub' })).toBeNull();
    expect(trip({ kind: 'course', course: 90 })).toBeNull();
    expect(trip(null)).toBeNull();
    expect(trip({ kind: 'island', course: 90, section: 999 })).toBeNull();
  });

  it('on foot the compass shows only with something to point at; afloat always', () => {
    const target = { bearing: 0, name: 'Rock page', metres: 20, own: true };
    expect(compassShown(true, null)).toBe(false);
    expect(compassShown(true, target)).toBe(true);
    expect(compassShown(false, null)).toBe(true);
  });

  it('arriving clears the mark, so the compass lets go of it', () => {
    const store = new MarkStore(JSON.stringify({ kind: 'activity', course: 90, section: 420, activity: 916 }), async () => undefined);
    expect(store.leg({ place: 'course', course: 90, section: 421, walking: false })?.kind).toBe('port');
    expect(store.mark).not.toBeNull();
    expect(store.leg({ place: 'course', course: 90, section: 420, walking: true, at: 916 })?.kind).toBe('arrived');
    expect(store.mark).toBeNull();
  });
});

describe('a hub Go there sails to open water short of the course (T2751)', () => {
  it('steers out and hands the helm back `stop` m short of the placeholder', () => {
    const v = planVoyageTo({ x: 0, z: 0, yaw: 0 }, { x: 0, z: 150 }, 30, []);
    expect(v.to).toBeNull();
    expect(steerVoyage(v, 0, 10).dock).toBe(false);
    expect(steerVoyage(v, 0, 10).z).toBeGreaterThan(0);
    expect(steerVoyage(v, 0, 125).dock).toBe(true);
  });
});
