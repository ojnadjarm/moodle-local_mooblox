import { Mesh, type BufferGeometry } from 'three';
import { WATER_Y } from '../world/dressing';
import type { Circle } from '../world/layout';
import type { ModelLibrary } from '../world/model-library';
import { singleModel } from '../world/scenery';
import { CAMPUS } from '../world/look';
import { ARCH_FEET, rockArch } from '../world/stones';
import type { SailSolid } from './boat-motion';
import { mergeParts, sandbarParts } from './creatures';
import { alongLane, type Lane } from './pickups';
import { HARBOUR_DISC, portPoint, type Harbour } from './ports';
import { onWayIn } from './sea-dressing';
import type { Rock } from './voyage';
import type { SeaContext, SeaEnv, SeaSystem } from './sea-life';

/** Things to spot between islands, in lane order. */
const KINDS = [
  { name: 'Palm Sandbar', solid: [{ x: 0, z: 0, r: 7.5 }] },
  { name: 'Old Wreck', solid: [{ x: 0, z: 0, r: 6 }] },
  { name: 'Rock Arch', solid: [...ARCH_FEET.pillars, ...ARCH_FEET.stones] },
] as const;
/** How near the boat must pass to log a sight in the journal (m), and how far off the lane a sight sits. */
const SPOT = 38;
const OFF_LANE = 42;
/** Hull clearance past a sight's own circles (m), and past the arch's: half the widest boat with its sails, and how far from its middle the ends reach as wide. */
const HULL_OFF = 1.6;
export const ARCH_HULL = { off: 2.3, ends: 2.95 } as const;
/** The open water (m) round the arch for a boat to turn in to it. */
const ARCH_ROOM = 8;

/** What sights keep clear of: the islands, their harbours, and what else lies at sea (those there before, finds, rocks). */
export interface SeaRoom {
  readonly islands: readonly Circle[];
  readonly ports: readonly Harbour[];
  readonly taken: readonly Circle[];
}
/** The water (m) one that has to move keeps from islands and harbours, and from the rest, so that a boat passes between; less where a crowded sea has no such spot. */
const MOVED = [{ shore: 40, rest: 20 }, { shore: 12, rest: 10 }] as const;
/** How far (m) each ring looked at for a free spot lies past the last, the spots on one, and the rings. */
const RINGS = { step: 6, spots: 16, most: 40 } as const;

/** One placed sight. */
export interface Sight {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  seen: boolean;
}

/** Whether `c` keeps `shore` m off every island and harbour. */
function offShore(c: Circle, { islands, ports }: SeaRoom, shore: number): boolean {
  const near = (o: Circle): boolean => Math.hypot(o.x - c.x, o.z - c.z) < o.radius + c.radius + shore;
  return !islands.some(near) && !ports.some((h) => near({ ...portPoint(h, HARBOUR_DISC.u, HARBOUR_DISC.v), radius: HARBOUR_DISC.r }) || onWayIn(h, c.x, c.z, c.radius + shore));
}

/** Where a sight `c` stands: there, or when that is on an island, in a harbour or on another sight, the free spot nearest to it; `open`: with that much water (m) off everything. */
function freeSpot(c: Circle, others: readonly Circle[], room: SeaRoom, open: number): Circle {
  const off = (q: Circle, all: readonly Circle[], keep: number): boolean => all.every((o) => Math.hypot(o.x - q.x, o.z - q.z) >= o.radius + q.radius + keep);
  if (offShore(c, room, open) && off(c, open ? [...others, ...room.taken] : others, open)) return c;
  for (const { shore, rest } of MOVED) {
    for (let k = 1; k <= RINGS.most; k++) {
      for (let j = 0; j < RINGS.spots; j++) {
        const a = (j / RINGS.spots) * 2 * Math.PI;
        const q = { x: c.x + Math.sin(a) * k * RINGS.step, z: c.z + Math.cos(a) * k * RINGS.step, radius: c.radius };
        if (offShore(q, room, shore) && off(q, [...others, ...room.taken], rest)) return q;
      }
    }
  }
  return c;
}

/** One sight per lane, off to alternating sides at its middle or nearby where there is `room`, the circles they stand in, those the boat's middle keeps out of and one circle round each whole sight, which a boat under way goes round (`first`: the first lane's number). */
export function placeSights(lanes: readonly Lane[], room: SeaRoom, first = 0): { list: Sight[]; solids: Circle[]; hulls: SailSolid[]; rounds: Rock[] } {
  const list: Sight[] = [];
  const solids: Circle[] = [];
  const hulls: SailSolid[] = [];
  const rounds: Rock[] = [];
  lanes.forEach((l, n) => {
    const i = first + n;
    const kind = KINDS[i % KINDS.length]!;
    const mid = alongLane(l, 0.5, (i % 2 ? 1 : -1) * OFF_LANE);
    const radius = Math.max(...kind.solid.map((p) => Math.hypot(p.x, p.z) + p.r));
    const arch = kind.name === 'Rock Arch';
    const others = rounds.map((c, k) => (list[k]!.name === 'Rock Arch' ? { ...c, radius: c.radius + ARCH_ROOM } : c));
    const { x, z } = freeSpot({ x: mid.x, z: mid.z, radius }, others, room, arch ? ARCH_ROOM : 0);
    const yaw = mid.yaw + (arch ? 0 : i);
    list.push({ name: kind.name, x, z, yaw, seen: false });
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    for (const p of kind.solid) {
      const foot = { x: x + p.x * c + p.z * s, z: z - p.x * s + p.z * c };
      solids.push({ ...foot, radius: p.r });
      hulls.push(arch ? { ...foot, radius: p.r + ARCH_HULL.off, ends: ARCH_HULL.ends } : { ...foot, radius: p.r + HULL_OFF });
    }
    rounds.push({ x, z, radius, ...(arch && { through: yaw }) });
  });
  return { list, solids, hulls, rounds };
}

/** Landmarks out at sea, one per lane off to the side: a palm sandbar with a crab, an old wreck, a rock arch to sail through. */
export class Sights implements SeaSystem {
  readonly list: Sight[] = [];
  /** The circles they stand in, and what of them pushes the boat back. */
  readonly solids: Circle[] = [];
  readonly hulls: SailSolid[] = [];
  /** One circle round each whole sight. */
  readonly rounds: Rock[] = [];
  /** One mesh per sight: only those in view of the boat or the kid are drawn. */
  private readonly meshes: Mesh[];

  constructor(
    private readonly env: SeaEnv,
    lanes: readonly Lane[],
    models: ModelLibrary,
    room: SeaRoom,
    first = 0,
  ) {
    const placed = placeSights(lanes, room, first);
    this.list.push(...placed.list);
    this.solids.push(...placed.solids);
    this.hulls.push(...placed.hulls);
    this.rounds.push(...placed.rounds);
    this.meshes = placed.list.map(({ name, x, z, yaw }) => {
      const m = new Mesh(mergeParts(name === 'Palm Sandbar' ? sandbarParts() : name === 'Rock Arch' ? [rockArch(CAMPUS.palette)] : [wreck(models)]), env.kit.scenery);
      m.position.set(x, WATER_Y, z);
      m.rotation.y = yaw;
      m.castShadow = m.receiveShadow = true;
      env.add(m);
      return m;
    });
  }

  update(ctx: SeaContext): void {
    this.list.forEach((s, i) => (this.meshes[i]!.visible = ctx.sees(s.x, s.z)));
    for (const s of this.list) {
      if (s.seen || Math.hypot(s.x - ctx.boat.x, s.z - ctx.boat.z) > SPOT) continue;
      s.seen = true;
      this.env.events.emit({ kind: 'spot', what: s.name, x: s.x, z: s.z });
    }
  }

  dispose(): void {
    for (const m of this.meshes) m.removeFromParent(), m.geometry.dispose();
  }
}

/** The kit's small ship, listing and half sunk, bow up. */
function wreck(models: ModelLibrary): BufferGeometry {
  return singleModel(models, 'pirate/ship-small', 9).rotateZ(0.35).rotateX(-0.22).translate(0, -2.4, 0);
}
