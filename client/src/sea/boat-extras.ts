import { block, limb } from '../world/loft';
import type { BoatFront } from './boat-look';
import type { BoatPlan } from './boat-types';
import { CREAM, flat, INK, LAMP, Role, ROPE, type Add, type P3 } from './boat-planks';

/** How high a lantern hangs over the foot of its post (m). */
const POST = 0.72;

/** Four lanterns on posts along the gunwale; their panes go to `glow`, lit day and night. */
export function lanterns(add: Add, glow: Add, plan: BoatPlan): void {
  for (const [x, y, z] of plan.lanterns) {
    add(Role.fixed, limb([[x, y - 0.12, z, 0.04], [x, y + POST - 0.14, z, 0.03]], INK, 4), block(0.27, 0.06, 0.27, INK, x, y + POST - 0.13, z), block(0.31, 0.12, 0.31, INK, x, y + POST + 0.21, z, 0.55));
    glow(Role.fixed, block(0.2, 0.25, 0.2, LAMP, x, y + POST + 0.02, z));
  }
}

/** Where the bunting's line to the bow starts, and the top of each front it ends at. */
const MASTHEAD: P3 = [0, 5.5, 0.66];
const BOW: Readonly<Record<BoatFront, P3>> = { dragon: [0, 2.82, 3.3], plain: [0, 2.12, 3.6], fox: [0, 2.6, 3.4] };
const FLAGS = [Role.trim, Role.hull, Role.sail] as const;

/** Pennants in the boat's own colours on lines from the mast to the bow and the gunwale. */
export function bunting(add: Add, plan: BoatPlan, front: BoatFront): void {
  for (const [from, to] of [...(plan.mast ? [] : [[MASTHEAD, BOW[front]] as const]), ...plan.bunting]) {
    const n = Math.round(Math.hypot(...from.map((v, i) => to[i]! - v)) / 0.55);
    const at = (t: number): P3 => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - 0.3 * Math.sin(Math.PI * t), from[2] + (to[2] - from[2]) * t];
    const line = [0, 0.25, 0.5, 0.75, 1].map(at);
    add(Role.fixed, limb(line.map((p) => [...p, 0.018] as const), ROPE, 3));
    for (let i = 0; i < n; i++) {
      const [a, b] = [at((i + 0.12) / n), at((i + 0.88) / n)];
      const tip: P3 = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 0.24, (a[2] + b[2]) / 2];
      add(FLAGS[i % 3]!, flat([[a, tip, b], [b, tip, a]], 0xffffff));
    }
  }
}

/** A round bed where the pet rides: a soft cushion in a rope-bound rim. */
export function petBed(add: Add, [x, y, z]: P3): void {
  add(Role.trim, limb([[x, y, z, 0.42], [x, y + 0.08, z, 0.46], [x, y + PET_BED, z, 0.4]], 0xffffff, 8));
  add(Role.fixed, limb([[x, y + 0.02, z, 0.45], [x, y + 0.05, z, 0.45]], CREAM, 8));
  add(Role.sail, limb([[x, y + 0.1, z, 0.34], [x, y + PET_BED + 0.03, z, 0.3]], 0xffffff, 8));
}

/** How high the bed lifts the pet (m). */
export const PET_BED = 0.15;
