import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Destination } from '../../src/domain/destination';
import type { HubData, HubRow } from '../../src/hub/courses';
import { plan as horizon } from '../../src/hub/horizon-plan';
import { archSpot } from '../../src/hub/rainbow-arch-plan';
import type { MarkTarget } from '../../src/marks/mark-target';
import type { Marks } from '../../src/marks/marks';
import { hubChartLink } from '../../src/sea/chart-link';
import { bearingFrom } from '../../src/sea/world-chart-plan';

const mouth = { x: 12, z: -40, yaw: 0.7 };
const row = (id: number, state: HubRow['state'] = 'open', reason = ''): HubRow =>
  ({ id, fullname: `Course ${id}`, summary: '', image: '', progress: 0, completed: false, lastaccess: 0, url: '', xp: 0, level: 1, gems: 0, gemstotal: 0, crystals: 0, stars: 0, trophies: [], state, reason }) as HubRow;

/** Marks that keep what they were offered: one mark, a locked target refused. */
function fakeMarks(): Marks & { offered: MarkTarget[] } {
  let mark: Destination | null = null;
  const offered: MarkTarget[] = [];
  return {
    offered,
    get mark() {
      return mark;
    },
    offer(t: MarkTarget) {
      offered.push(t);
      if (t.locked) return false;
      mark = t.dest;
      return true;
    },
  } as unknown as Marks & { offered: MarkTarget[] };
}

describe('chart tap marks (L7)', () => {
  const courses = [row(1), row(2, 'locked', 'After “Course 1” is finished'), row(3, 'done')];
  const hub: HubData = { courses, paths: [], badges: [], mark: '' };
  const slots = horizon(courses, mouth);

  afterEach(() => vi.unstubAllGlobals());

  it('a tapped course on the hub chart becomes the one mark; a locked one refuses with its reason', () => {
    // The reason is read as plain text from Moodle's HTML: a template whose text is what was put in.
    vi.stubGlobal('document', { createElement: () => ({ content: { textContent: '' }, set innerHTML(v: string) { this.content.textContent = v; } }) });
    const marks = fakeMarks();
    const link = hubChartLink({ hub, hubName: 'Harbour', slots: () => slots, frame: () => ({ hub: { x: 0, z: -90, radius: 40 }, mouth }), marks: () => marks });
    expect(link.offer({ kind: 'course', course: 1 })).toBe('');
    expect(link.mark()).toEqual({ kind: 'course', course: 1 });
    expect(link.offer({ kind: 'course', course: 3 })).toBe('');
    expect(link.mark()).toEqual({ kind: 'course', course: 3 });
    expect(link.offer({ kind: 'course', course: 2 })).toBe('After “Course 1” is finished');
    expect(link.mark()).toEqual({ kind: 'course', course: 3 });
    expect(link.offer({ kind: 'course', course: 99 })).toBeNull();
    expect(link.offer({ kind: 'hub' })).toBeNull();
  });

  it('the world level draws each course where its arch rises at sea (same bearing from the mouth, <= 1°)', () => {
    const link = hubChartLink({ hub, hubName: 'Harbour', slots: () => slots, frame: () => ({ hub: { x: 0, z: -90, radius: 40 }, mouth }), marks: () => null });
    const w = link.world()!;
    expect(w.stops.map((s) => s.course)).toEqual([1, 2, 3]);
    for (const s of w.stops) {
      const arch = archSpot(slots.find((p) => p.course === s.course)!, mouth);
      expect(Math.abs(bearingFrom(mouth, arch) - s.bearing)).toBeLessThan(Math.PI / 180);
    }
  });
});
