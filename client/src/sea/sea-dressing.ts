import type { Dressing, District } from '../world/dressing';
import type { Circle } from '../world/layout';
import type { PortArt } from './port-art';
import { toPort } from './harbour';
import { PORT, type Harbour } from './ports';

/** Sea islets the designer scatters this far past their island's rim are dropped (they would switch on with their island in view). */
export const ISLET_REACH = 12;

/** The course dressing at sea: each island's district joined with its port's art, props cleared off the harbour water. */
export function seaDressing(designed: Dressing, arts: readonly PortArt[], circles: readonly Circle[], ports: readonly Harbour[]): Dressing {
  const inHarbour = (x: number, z: number): boolean => inAnyHarbour(ports, x, z);
  const districts: District[] = designed.districts.map((d, i) => {
    const art = arts[i]!.district;
    const c = circles[i]!;
    const near = d.placements.filter((p) => Math.hypot(p.x - c.x, p.z - c.z) < c.radius + ISLET_REACH && !inHarbour(p.x, p.z));
    return { ...d, placements: [...near, ...art.placements], terrain: [...d.terrain, ...art.terrain], glow: [...d.glow, ...art.glow] };
  });
  const life = [...designed.life.filter((l) => !inHarbour(l.x, l.z)), ...arts.flatMap((a) => a.life)];
  return { ...designed, districts, life, critters: designed.critters.filter((c) => !inHarbour(c.x, c.z)), sails: [] };
}

/** Whether (x, z) lies in a port's harbour water: the slip, the stage and the approach to the mouth. */
export function inAnyHarbour(ports: readonly Harbour[], x: number, z: number): boolean {
  return ports.some((h) => {
    const l = toPort(h, x, z);
    return l.u > 1.5 && l.u < PORT.mouth + 7 && Math.abs(l.v) < 13;
  });
}
