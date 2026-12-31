import { legFor, type Destination, type Where } from '../domain/destination';
import type { WorldData } from '../domain/types';
import type { HubData } from '../hub/courses';
import { hubShape } from '../hub/hub-island-plan';
import { HUB_ISLAND_R, HUB_WORLD } from '../hub/hub-layout';
import { plan as horizon, type Slot } from '../hub/horizon-plan';
import { activityTarget, courseTarget, islandTarget, type MarkTarget } from '../marks/mark-target';
import { HERE, type Marks } from '../marks/marks';
import { htmlToText } from '../ui/style';
import { IslandLayout } from '../world/island-layout';
import { CAMPUS } from '../world/look';
import type { ChartLink } from './chart-world';
import { harbours, portSites, type Pose } from './ports';
import { SeaLayout } from './sea-layout';
import { plan, type ChartWorld } from './world-chart-plan';

/** The hub island and its harbour mouth as the hub page lays them out (the same layout `startSea` builds from `HUB_WORLD`). */
export function hubFrame(): { readonly hub: ChartWorld['hub']; readonly mouth: Pose } {
  const layout = new SeaLayout(new IslandLayout({ ...CAMPUS.size, hubRadius: HUB_ISLAND_R })).layout(HUB_WORLD);
  const port = harbours(layout, portSites(layout))[0]!;
  return { hub: hubShape(port), mouth: port.mouth };
}

/** Offers `t` to the marks: '' when marked, the plain reason when locked, null with no target. */
function offerTo(marks: Marks | null, t: MarkTarget | null): string | null {
  if (!marks || !t) return null;
  return marks.offer(t) ? '' : htmlToText(t.locked) || HERE;
}

/** The hub's chart: opens on the world level; a tap marks a course or the hub. */
export function hubChartLink(o: { readonly hub: HubData; readonly hubName: string; readonly slots: () => readonly Slot[]; readonly frame: () => ReturnType<typeof hubFrame> | null; readonly marks: () => Marks | null }): ChartLink {
  let world: ChartWorld | null = null;
  return {
    start: 'world',
    here: 'hub',
    hubName: o.hubName,
    world: () => {
      const f = world ? null : o.frame();
      if (f) world = plan(o.hub, o.slots(), f.hub, f.mouth);
      return world;
    },
    mark: () => o.marks()?.mark ?? null,
    clear: () => o.marks()?.clear(),
    offer: (dest: Destination) => {
      if (dest.kind !== 'course') return null;
      const row = o.hub.courses.find((c) => c.id === dest.course);
      return offerTo(o.marks(), row ? courseTarget(row) : null);
    },
  };
}

/** A course's chart: opens on the course level; the world level comes with the hub payload; a tap marks the hub, a course, an island or an activity. */
export function courseChartLink(o: { readonly course: number; readonly hubName: string; readonly hub: () => Promise<HubData>; readonly world: () => WorldData; readonly marks: () => Marks | null; readonly where?: () => Where | null }): ChartLink {
  let data: HubData | null = null;
  let chart: ChartWorld | null = null;
  let asked: Promise<HubData> | null = null;
  return {
    start: 'course',
    here: o.course,
    hubName: o.hubName,
    world: () => {
      // A fresh hub load (a course opened) plans the world again.
      const p = asked ? o.hub() : null;
      if (!asked || p !== asked) {
        const load = (asked = p ?? o.hub());
        load.then(
          (h) => {
            const f = hubFrame();
            data = h;
            chart = plan(h, horizon(h.courses, f.mouth), f.hub, f.mouth);
          },
          (e: unknown) => console.warn('mooblox: the world chart could not load the hub', e),
        );
      }
      return chart;
    },
    mark: () => o.marks()?.mark ?? null,
    clear: () => o.marks()?.clear(),
    reached: (dest: Destination) => {
      const where = o.where?.();
      return !!where && legFor(dest, where)?.kind === 'arrived';
    },
    offer: (dest: Destination) => {
      const w = o.world();
      if (dest.kind === 'hub') return offerTo(o.marks(), { dest, name: o.hubName, locked: '' });
      if (dest.kind === 'course') {
        const row = data?.courses.find((c) => c.id === dest.course);
        return offerTo(o.marks(), row ? courseTarget(row) : null);
      }
      if (dest.course !== o.course) return null;
      return offerTo(o.marks(), dest.kind === 'island' ? islandTarget(w, dest.section) : activityTarget(w, dest.activity));
    },
  };
}
