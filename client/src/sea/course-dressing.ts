import type { BufferGeometry } from 'three';
import type { WorldData } from '../domain/types';
import { BEASTS, designWorld, type District, type Dressing, type Redesign } from '../world/dressing';
import { packGeometry, unpackGeometry, type PackedGeometry } from '../world/geometry-pack';
import { pickThemes, type ThemeId } from '../world/landmarks/themes';
import { IslandLayout } from '../world/island-layout';
import type { Circle, WorldLayout } from '../world/layout';
import { CAMPUS } from '../world/look';
import { Occupancy } from '../world/occupancy';
import type { PortArt } from './port-art';
import { PortPlan } from './port-plan';
import { seaDressing } from './sea-dressing';
import { SeaLayout } from './sea-layout';

const purposesOf = (w: WorldData): Map<number, string> => new Map(w.sections.flatMap((s) => s.activities).map((a) => [a.id, a.purpose]));

/** The theme each section's activities ask for. */
export function courseThemes(w: WorldData, l: WorldLayout): ThemeId[] {
  const purposes = purposesOf(w);
  return pickThemes(l.zones.map((z) => z.plots.map((p) => purposes.get(p.activityId) ?? '')));
}

/** A course's islands and ports dressed, the same for the same course; `named`: the main island's arch carries its name. */
export function courseDressing(w: WorldData, l: WorldLayout, circles: readonly Circle[], plan: PortPlan, themes: readonly ThemeId[], named: boolean, part?: Redesign): Dressing {
  const purposes = purposesOf(w);
  const arts = plan.arts(CAMPUS.palette, (i) => named || i !== 0, (i) => BEASTS[themes[i - l.hubs.length]!]);
  const designed = designWorld(l, w.courseId, CAMPUS.palette, (id) => purposes.get(id), plan.sites, themes, part);
  return seaDressing(designed, arts, circles, plan.ports);
}

/** A course dressed off the main thread: its dressing and the port art in it. */
export interface LaidOut {
  readonly dressing: Dressing;
  readonly arts: readonly PortArt[];
}

type Art<G> = { readonly terrain: readonly { readonly geometry: G; readonly solid: boolean; readonly detail: boolean }[]; readonly glow: readonly G[]; readonly blockers: readonly G[] };
type Packed<T extends Art<BufferGeometry>> = Omit<T, keyof Art<unknown>> & Art<PackedGeometry>;

/** `LaidOut` as plain arrays that survive a postMessage. */
export interface PackedCourse {
  readonly dressing: Dressing;
  readonly districts: readonly Packed<District>[];
  readonly arts: readonly { readonly district: Packed<District>; readonly life: PortArt['life'] }[];
}

/** Lays a course out from its data alone (the build worker's half). */
export function layOut(w: WorldData, named: boolean): PackedCourse {
  const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(w);
  const plan = new PortPlan(layout);
  const dressing = courseDressing(w, layout, [...layout.hubs, ...layout.zones], plan, courseThemes(w, layout), named);
  const pack = each(packGeometry);
  return { dressing: { ...dressing, districts: [] }, districts: dressing.districts.map(pack), arts: plan.drawn.map((a) => ({ district: pack(a.district), life: a.life })) };
}

/** The laid-out course back from the worker. */
export function unpackCourse(p: PackedCourse): LaidOut {
  const unpack = each(unpackGeometry);
  const occupancy = Object.assign(new Occupancy(), p.dressing.occupancy);
  return { dressing: { ...p.dressing, occupancy, districts: p.districts.map(unpack) }, arts: p.arts.map((a) => ({ district: unpack(a.district), life: a.life })) };
}

/** Turns every geometry of a district with `f`; one used twice stays one. */
function each<A extends object, B>(f: (g: A) => B): <T extends Art<A>>(d: T) => Omit<T, keyof Art<unknown>> & { terrain: { geometry: B; solid: boolean; detail: boolean }[]; glow: B[]; blockers: B[] } {
  const done = new Map<A, B>();
  const turn = (g: A): B => {
    if (!done.has(g)) done.set(g, f(g));
    return done.get(g)!;
  };
  return (d) => ({ ...d, terrain: d.terrain.map((t) => ({ ...t, geometry: turn(t.geometry) })), glow: d.glow.map(turn), blockers: d.blockers.map(turn) });
}
