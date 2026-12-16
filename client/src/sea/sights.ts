import { Mesh, type BufferGeometry } from 'three';
import { WATER_Y } from '../world/dressing';
import type { Circle } from '../world/layout';
import type { ModelLibrary } from '../world/model-library';
import { singleModel } from '../world/scenery';
import { archParts, mergeParts, sandbarParts } from './creatures';
import type { Lane } from './pickups';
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

/** One placed sight. */
export interface Sight {
  readonly name: string;
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  seen: boolean;
}

/** Landmarks out at sea, one per lane off to the side: a palm sandbar with a crab, an old wreck, a rock arch to sail through. */
export class Sights implements SeaSystem {
  readonly list: Sight[] = [];
  /** Hull clearance circles for the boat. */
  readonly solids: Circle[] = [];
  private readonly mesh: Mesh;

  constructor(
    private readonly env: SeaEnv,
    lanes: readonly Lane[],
    models: ModelLibrary,
  ) {
    const parts: BufferGeometry[] = [];
    lanes.forEach((l, i) => {
      const kind = KINDS[i % KINDS.length]!;
      const len = Math.hypot(l.bx - l.ax, l.bz - l.az);
      const fx = (l.bx - l.ax) / len;
      const fz = (l.bz - l.az) / len;
      const side = (i % 2 ? 1 : -1) * OFF_LANE;
      const x = l.ax + fx * len * 0.5 - fz * side;
      const z = l.az + fz * len * 0.5 + fx * side;
      const yaw = Math.atan2(fx, fz) + (kind.name === 'Rock Arch' ? 0 : i);
      this.list.push({ name: kind.name, x, z, yaw, seen: false });
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      for (const p of kind.solid) this.solids.push({ x: x + p.x * c + p.z * s, z: z - p.x * s + p.z * c, radius: p.r });
      const local = kind.name === 'Palm Sandbar' ? sandbarParts() : kind.name === 'Rock Arch' ? archParts() : [wreck(models)];
      for (const g of local) parts.push(g.rotateY(yaw).translate(x, WATER_Y, z));
    });
    this.mesh = new Mesh(mergeParts(parts), env.kit.scenery);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    env.add(this.mesh);
  }

  update(ctx: SeaContext): void {
    for (const s of this.list) {
      if (s.seen || Math.hypot(s.x - ctx.boat.x, s.z - ctx.boat.z) > SPOT) continue;
      s.seen = true;
      this.env.events.emit({ kind: 'spot', what: s.name, x: s.x, z: s.z });
    }
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}

/** The kit's small ship, listing and half sunk, bow up. */
function wreck(models: ModelLibrary): BufferGeometry {
  return singleModel(models, 'pirate/ship-small', 9).rotateZ(0.35).rotateX(-0.22).translate(0, -2.4, 0);
}
