import type { PointTarget } from './pointing';

/** What the big button says and does when its target is the next step. The lowest rank is offered; of one rank the nearest. */
export interface Step {
  readonly rank: number;
  readonly verb: string;
  readonly name: string;
  readonly picture: 'sail' | 'walk';
  /** In place of the target's own `run`. */
  run?(): void;
}

/** What a step is offered for: the student's own mark, the guide's next, the nearest thing to do, or something to go on with. */
export const RANK = { mark: 0, guide: 1, todo: 2, idle: 3, last: 4 } as const;

/** How much nearer (share of the way) another thing of the same rank has to be to take over. */
const TAKE = 0.7;

/** The target the big button offers and the pin stands on, or null; `was` is the one offered so far (its key), kept while another is about as near. */
export function nextTarget(targets: readonly PointTarget[], at: { readonly x: number; readonly z: number }, was: string | null): PointTarget | null {
  let best: PointTarget | null = null;
  let bestD = Infinity;
  for (const t of targets) {
    if (!t.step) continue;
    const d = Math.hypot(t.x - at.x, t.z - at.z) * (t.key === was ? TAKE : 1);
    const lead = best ? t.step.rank - best.step!.rank : -1;
    if (lead < 0 || (lead === 0 && d < bestD)) {
      best = t;
      bestD = d;
    }
  }
  return best;
}
