import { nextQuest, nextStep } from '../domain/next-step';
import type { Rewards } from '../domain/rewards';
import type { WorldData } from '../domain/types';

/** HUD texts; `{level}`, `{xp}`, `{next}`, `{done}`, `{total}` and `{weeks}` are filled in. */
export interface HudStrings {
  readonly hud_level: string;
  readonly hud_xp: string;
  readonly hud_progress: string;
  readonly hud_alldone: string;
  readonly hud_week: string;
  readonly hud_weeks: string;
  readonly hud_welcome: string;
}

export const DEFAULT_HUD_STRINGS: HudStrings = {
  hud_level: 'Level {level}',
  hud_xp: '{xp} / {next} XP',
  hud_progress: '{done}/{total}',
  hud_alldone: 'Every quest done!',
  hud_week: '1 learning week',
  hud_weeks: '{weeks} learning weeks',
  hud_welcome: 'Welcome back!',
};

/** What the rewards HUD shows. */
export interface HudView {
  readonly level: number;
  readonly levelLabel: string;
  /** Share of the way from this level to the next, 0..1. */
  readonly fraction: number;
  readonly xpLabel: string;
  /** Next quest, the all-done cheer, or empty when the course has no quests or no guide. */
  readonly quest: string;
  /** Quest progress (`2/3`), empty when every quest is done. */
  readonly progress: string;
  /** Learning weeks label, null when there are none to show. */
  readonly weeks: string | null;
  readonly weekCount: number;
}

/** The HUD view of `rewards` (its quest: the next step in `world`), or null when rewards are off or nothing can be earned (no HUD at all). */
export function hudView(rewards: Rewards, weeks: number | null, s: HudStrings = DEFAULT_HUD_STRINGS, world: WorldData | null = null): HudView | null {
  if (!rewards.enabled || (rewards.quests.length === 0 && rewards.xp === 0)) {
    return null;
  }
  const span = rewards.levelNext - rewards.levelStart;
  const fraction = span > 0 ? Math.min(1, Math.max(0, (rewards.xp - rewards.levelStart) / span)) : 1;
  const quest = nextStep(world, rewards.quests).quest;
  return {
    level: rewards.level,
    levelLabel: fill(s.hud_level, { level: rewards.level }),
    fraction,
    xpLabel: fill(s.hud_xp, { xp: rewards.xp, next: rewards.levelNext }),
    quest: quest ? quest.text : world?.guide !== null && rewards.quests.length && rewards.quests.every((q) => q.complete) ? s.hud_alldone : '',
    progress: quest ? fill(s.hud_progress, { done: quest.done, total: quest.total }) : '',
    weeks: weeks && weeks > 0 ? (weeks === 1 && rewards.weeks.welcomeBack ? s.hud_welcome : fill(weeks === 1 ? s.hud_week : s.hud_weeks, { weeks })) : null,
    weekCount: weeks && weeks > 0 ? weeks : 0,
  };
}

export { nextQuest };

/** Replaces `{name}` placeholders. */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}
