import { Mesh, type BufferGeometry } from 'three';
import { WATER_Y } from '../world/dressing';
import type { Circle } from '../world/layout';
import type { ModelLibrary } from '../world/model-library';
import { singleModel } from '../world/scenery';
import { archParts, mergeParts, sandbarParts } from './creatures';
import { alongLane, type Lane } from './pickups';
import type { SeaContext, SeaEnv, SeaSystem } from './sea-life';

/** Things to spot between islands, in lane order. */
const KINDS = [
  { name: 'Palm Sandbar', solid: [{ x: 0, z: 0, r: 7.5 }] },
  { name: 'Old Wreck', solid: [{ x: 0, z: 0, r: 6 }] },
  { name: 'Rock Arch', solid: [{ x: -3.4, z: 0, r: 2.6 }, { x: 3.4, z: 0, r: 2.6 }] },
] as const;
/** How near the boat must pass to log a sight in the journal (m), and how far off the lane a sight sits. */
const SPOT = 38;
const OFF_LANE = 42;
/** Hull clearance past a sight's own circles (m). */
export const HULL_OFF = 1.6;

/** One placed sight. */
export interface Sight {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  seen: boolean;
}

/** One sight per lane, off to alternating sides at its middle, the hull's clearance circles round them and one circle round each whole sight, which a boat under way goes round (`first`: the first lane's number). */
export function placeSights(lanes: readonly Lane[], first = 0): { list: Sight[]; solids: Circle[]; rounds: Circle[] } {
  const list: Sight[] = [];
  const solids: Circle[] = [];
  const rounds: Circle[] = [];
  lanes.forEach((l, n) => {
    const i = first + n;
    const kind = KINDS[i % KINDS.length]!;
    const mid = alongLane(l, 0.5, (i % 2 ? 1 : -1) * OFF_LANE);
    const { x, z } = mid;
    const yaw = mid.yaw + (kind.name === 'Rock Arch' ? 0 : i);
    list.push({ name: kind.name, x, z, yaw, seen: false });
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    for (const p of kind.solid) solids.push({ x: x + p.x * c + p.z * s, z: z - p.x * s + p.z * c, radius: p.r });
    rounds.push({ x, z, radius: Math.max(...kind.solid.map((p) => Math.hypot(p.x, p.z) + p.r)) });
  });
  return { list, solids, rounds };
}

/** Landmarks out at sea, one per lane off to the side: a palm sandbar with a crab, an old wreck, a rock arch to sail through. */
export class Sights implements SeaSystem {
  readonly list: Sight[] = [];
  /** Hull clearance circles for the boat. */
  readonly solids: Circle[] = [];
  /** One circle round each whole sight. */
  readonly rounds: Circle[] = [];
  /** One mesh per sight: only those in view of the boat or the kid are drawn. */
  private readonly meshes: Mesh[];

  constructor(
    private readonly env: SeaEnv,
    lanes: readonly Lane[],
    models: ModelLibrary,
    first = 0,
  ) {
    const placed = placeSights(lanes, first);
    this.list.push(...placed.list);
    this.solids.push(...placed.solids);
    this.rounds.push(...placed.rounds);
    this.meshes = placed.list.map(({ name, x, z, yaw }) => {
      const m = new Mesh(mergeParts(name === 'Palm Sandbar' ? sandbarParts() : name === 'Rock Arch' ? archParts() : [wreck(models)]), env.kit.scenery);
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
