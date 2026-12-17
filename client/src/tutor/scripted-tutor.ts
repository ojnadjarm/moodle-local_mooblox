import { nextActivity as firstOpen } from '../domain/next-step';
import type { Activity } from '../domain/types';
import type { Tutor, TutorContext, TutorLine } from './tutor';

/** The tutor's words; `{name}` and `{activity}` are filled in. */
export interface TutorStrings {
  readonly greeting: string;
  readonly next: string;
  readonly alldone: string;
}

export const DEFAULT_TUTOR_STRINGS: TutorStrings = {
  greeting: 'Hi {name}! I am your Guide.',
  next: 'Next up: {activity}. Want me to show you the way?',
  alldone: 'You did everything here. Amazing work!',
};

/** Rule-based stub: greets by first name and points to the guide's next activity; only greets without a guide. No AI, no free text. */
export class ScriptedTutor implements Tutor {
  constructor(private readonly strings: TutorStrings = DEFAULT_TUTOR_STRINGS) {}

  greet(ctx: TutorContext): TutorLine {
    if (!ctx.world.guide) return { text: fill(this.strings.greeting, { name: ctx.world.firstName }), activityId: null };
    const next = this.nextStep(ctx);
    return { text: `${fill(this.strings.greeting, { name: ctx.world.firstName })} ${next.text}`, activityId: next.activityId };
  }

  nextStep(ctx: TutorContext): TutorLine {
    if (!ctx.world.guide) return this.greet(ctx);
    const a = nextActivity(ctx);
    return a
      ? { text: fill(this.strings.next, { activity: a.name }), activityId: a.id }
      : { text: this.strings.alldone, activityId: null };
  }
}

/** The guide's next activity. */
export function nextActivity(ctx: TutorContext): Activity | null {
  return firstOpen(ctx.world);
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (m, key: string) => values[key] ?? m);
}
