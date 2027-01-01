import type { Dressing, District } from '../world/dressing';
import type { Circle } from '../world/layout';
import type { PortArt } from './port-art';
import { toPort } from './harbour';
import { portPoint, WALL, type Harbour } from './ports';

/** Sea islets the designer scatters this far past their island's rim are dropped (they would switch on with their island in view). */
export const ISLET_REACH = 12;
/** An islet's radius (m). */
const ISLET = 3;
/** Metres inside the rim, toward its port, where an island's landing (walk-grid seed) lies. */
export const LANDING_IN = 3;

/** The course dressing at sea: each island's district joined with its port's art, props cleared off the harbour water. */
export function seaDressing(designed: Dressing, arts: readonly PortArt[], circles: readonly Circle[], ports: readonly Harbour[]): Dressing {
  const inHarbour = (x: number, z: number): boolean => inAnyHarbour(ports, x, z) || ports.some((h) => onWayIn(h, x, z, ISLET));
  const islets: Circle[] = [];
  const districts: District[] = designed.districts.map((d, i) => {
    const art = arts[i]!.district;
    const c = circles[i]!;
    const near = d.placements.filter((p) => Math.hypot(p.x - c.x, p.z - c.z) < c.radius + ISLET_REACH && !inHarbour(p.x, p.z));
    const terrain = d.terrain.filter((t) => !t.islet || !inHarbour(t.islet.x, t.islet.z));
    islets.push(...new Set(terrain.flatMap((t) => t.islet ?? [])));
    return { ...d, placements: [...near, ...art.placements], terrain: [...terrain, ...art.terrain], glow: [...d.glow, ...art.glow], blockers: [...d.blockers, ...art.blockers] };
  });
  const life = [...designed.life.filter((l) => !inHarbour(l.x, l.z)), ...arts.flatMap((a) => a.life)];
  const landings = circles.map((_, i) => portPoint(ports[i]!, -LANDING_IN, 0));
  return { ...designed, districts, life, critters: designed.critters.filter((c) => !inHarbour(c.x, c.z)), landings, islets };
}

/** The dressing with no placement or life spot inside any of `clear` (ground another builder fills). */
export function clearGround(d: Dressing, clear: readonly Circle[]): Dressing {
  if (!clear.length) return d;
  const free = (x: number, z: number): boolean => clear.every((c) => Math.hypot(x - c.x, z - c.z) >= c.radius);
  return { ...d, districts: d.districts.map((k) => ({ ...k, placements: k.placements.filter((p) => free(p.x, p.z)) })), life: d.life.filter((l) => free(l.x, l.z)) };
}

/** Whether (x, z) lies in a port's harbour water: the slip, the stage and the approach to the mouth, its wall and landing. */
export function inAnyHarbour(ports: readonly Harbour[], x: number, z: number): boolean {
  return ports.some((h) => {
    const l = toPort(h, x, z);
    return l.u > 1.5 && l.u < h.reach + 7 && Math.abs(l.v) < (h.kind === 'walled' ? WALL.wide : h.kind === 'lobby' && l.v < 0 ? 26 : 16);
  });
}

/** Open water (m) before a harbour's mouth and to each side of its way in. */
const WAY_IN = { ahead: 20, half: 8 } as const;

/** Whether something of radius `r` at (x, z) stands in port `h`'s way in or the water before its mouth. */
export function onWayIn(h: Harbour, x: number, z: number, r: number): boolean {
  const { u, v } = toPort(h, x, z);
  return u > 0 && u < h.reach + WAY_IN.ahead + r && Math.abs(v) < WAY_IN.half + r;
}
