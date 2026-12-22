import type { Quest } from './rewards';
import { CompletionTracking, isDone, type Activity, type WorldData } from './types';

/** The next thing to do: the activity the Next mark and the Guide lead to, and the quest the HUD card names. */
export interface NextStep {
  readonly activity: Activity | null;
  readonly quest: Quest | null;
}

/** The next activity the course's guide names: the flow's, or the first open, tracked, not-done one in course order; none without a guide. */
export function nextActivity(world: WorldData): Activity | null {
  const guide = world.guide;
  if (!guide) return null;
  if (guide.source === 'flow') return world.sections.flatMap((s) => s.activities).find((a) => a.id === guide.next) ?? null;
  for (const s of world.sections) {
    for (const a of s.activities) {
      if (a.available && a.completion.tracking !== CompletionTracking.None && !isDone(a.completion)) {
        return a;
      }
    }
  }
  return null;
}

/** Every open activity still to do, for a course that names no next: the tracked ones not done, or all of them where nothing is tracked. */
export function unfinished(world: WorldData): ReadonlySet<number> {
  const all = world.sections.flatMap((s) => s.activities);
  const tracked = all.some((a) => a.completion.tracking !== CompletionTracking.None);
  return new Set(all.filter((a) => a.available && (!tracked || (a.completion.tracking !== CompletionTracking.None && !isDone(a.completion)))).map((a) => a.id));
}

/**
 * One source for "what next": the next activity, and its section's quest; with no section quest open for it, a quest tied
 * to no island (kind, badge, course); with nothing left to walk to, the open quest closest to done; nothing without a guide.
 */
export function nextStep(world: WorldData | null, quests: readonly Quest[]): NextStep {
  if (world && !world.guide) return { activity: null, quest: null };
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
