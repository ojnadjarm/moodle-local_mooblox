import type { Quest } from './rewards';
import { CompletionTracking, isDone, type Activity, type WorldData } from './types';

/** The next thing to do: the activity the Next mark and the Guide lead to, and the quest the HUD card names. */
export interface NextStep {
  readonly activity: Activity | null;
  readonly quest: Quest | null;
}

/** The first activity in course order that is open, tracked and not done. */
export function nextActivity(world: WorldData): Activity | null {
  for (const s of world.sections) {
    for (const a of s.activities) {
      if (a.available && a.completion.tracking !== CompletionTracking.None && !isDone(a.completion)) {
        return a;
      }
    }
  }
  return null;
}

/**
 * One source for "what next": the next activity, and its section's quest; with no section quest open for it, a quest tied
 * to no island (kind, badge, course); with nothing left to walk to, the open quest closest to done.
 */
export function nextStep(world: WorldData | null, quests: readonly Quest[]): NextStep {
  const activity = world ? nextActivity(world) : null;
  if (!activity) return { activity, quest: nextQuest(quests) };
  const own = quests.find((q) => q.id === `sec:${activity.sectionId}` && !q.complete);
  return { activity, quest: own ?? nextQuest(quests.filter((q) => q.kind !== 'section')) };
}

/** The open quest closest to done (first in server order on a tie), null when all are done. */
export function nextQuest(quests: readonly Quest[]): Quest | null {
  let best: Quest | null = null;
  for (const q of quests) {
    if (!q.complete && (!best || share(q) > share(best))) {
      best = q;
    }
  }
  return best;
}

const share = (q: Quest): number => (q.total > 0 ? q.done / q.total : 0);
