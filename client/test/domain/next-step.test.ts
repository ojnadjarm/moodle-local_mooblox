import { describe, expect, it } from 'vitest';
import e2e from '../fixtures/get_world_e2e90.json';
import rewardsFixture from '../fixtures/get_rewards_demo.json';
import { toWorld } from '../../src/domain/mapper';
import { nextStep } from '../../src/domain/next-step';
import type { RewardsDto } from '../../src/domain/rewards-dto';
import { toRewards } from '../../src/domain/rewards-mapper';
import type { Quest, Rewards } from '../../src/domain/rewards';
import { CompletionState, CompletionTracking, isDone, type WorldData } from '../../src/domain/types';
import { hudView } from '../../src/ui/hud-model';
import { harbours, portSites } from '../../src/sea/ports';
import { SeaLayout } from '../../src/sea/sea-layout';
import { markGoal } from '../../src/sea/next-goal';
import { IslandLayout } from '../../src/world/island-layout';
import { CAMPUS } from '../../src/world/look';

const base = toWorld(e2e);

/** The world with the activities in `done` complete. */
function withDone(world: WorldData, done: ReadonlySet<number>): WorldData {
  return {
    ...world,
    sections: world.sections.map((s) => ({
      ...s,
      activities: s.activities.map((a) => (done.has(a.id) ? { ...a, completion: { ...a.completion, state: CompletionState.Complete } } : a)),
    })),
  };
}

/** Quests as the server's quest_generator makes them: one per section with activities, plus a page quest. */
function questsOf(world: WorldData): Quest[] {
  const count = (id: string, kind: Quest['kind'], name: string, acts: WorldData['sections'][number]['activities']): Quest => {
    const done = acts.filter((a) => isDone(a.completion)).length;
    return { id, kind, name, text: name ? `Finish ${name}` : `Read ${acts.length} pages`, done, total: acts.length, complete: done >= acts.length, reward: null };
  };
  const sections = world.sections.filter((s) => s.activities.length > 0).map((s) => count(`sec:${s.id}`, 'section', s.name, s.activities));
  const pages = world.sections.flatMap((s) => s.activities).filter((a) => a.modname === 'page');
  return [...sections, ...(pages.length >= 3 ? [count('mod:page', 'page', '', pages)] : [])];
}

const rewardsOf = (world: WorldData): Rewards => ({ ...toRewards(structuredClone(rewardsFixture) as RewardsDto), quests: questsOf(world) });

/** Seeded 0..1 numbers. */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

describe('nextStep', () => {
  it('names the quest of the next activity in course order, not the one closest to done (T2694: General vs Reading)', () => {
    const reading = base.sections.find((s) => s.name === 'Reading')!;
    const world = withDone(base, new Set([reading.activities.find((a) => a.completion.tracking !== CompletionTracking.None)!.id]));
    const step = nextStep(world, questsOf(world));
    expect(step.activity?.sectionId).toBe(base.sections.find((s) => s.name === 'General')!.id);
    expect(step.quest?.id).toBe(`sec:${step.activity!.sectionId}`);
    expect(hudView(rewardsOf(world), null, undefined, world)!.quest).toBe('Finish General');
  });

  it('falls back to the open quest closest to done when nothing is left to walk to', () => {
    const quests: Quest[] = [
      { id: 'badge:1', kind: 'badge', name: 'Star', text: 'Earn Star', done: 0, total: 1, complete: false, reward: null },
      { id: 'course', kind: 'course', name: '', text: 'Finish the course', done: 0, total: 1, complete: false, reward: null },
    ];
    const all = new Set(base.sections.flatMap((s) => s.activities).map((a) => a.id));
    expect(nextStep(withDone(base, all), quests)).toEqual({ activity: null, quest: quests[0] });
  });

  it('never shows "Every quest done!" while a quest is open', () => {
    const world = withDone(base, new Set());
    const rewards = { ...rewardsOf(world), quests: questsOf(world).filter((q) => q.kind !== 'section') };
    expect(hudView(rewards, null, undefined, world)!.quest).not.toBe('Every quest done!');
  });
});

describe('the quest card and the Next mark', () => {
  const layout = new SeaLayout(new IslandLayout(CAMPUS.size)).layout(base);
  const circles = [...layout.hubs, ...layout.zones];
  const ports = harbours(layout, portSites(layout));
  const islandOf = (sectionId: number): number => layout.hubs.length + layout.zones.findIndex((z) => z.sectionId === sectionId);
  const tracked = base.sections.flatMap((s) => s.activities).filter((a) => a.completion.tracking !== CompletionTracking.None);

  it('point at the same island for any progress, from any island, ashore or afloat', () => {
    const rand = seeded(2697);
    for (let run = 0; run < 300; run++) {
      const world = withDone(base, new Set(tracked.filter(() => rand() < run / 300).map((a) => a.id)));
      const rewards = rewardsOf(world);
      const card = hudView(rewards, null, undefined, world)!.quest;
      const step = nextStep(world, rewards.quests);
      const next = step.activity ? islandOf(step.activity.sectionId) : null;
      const plot = step.activity ? (layout.zones.flatMap((z) => z.plots).find((p) => p.activityId === step.activity!.id) ?? null) : null;
      const current = Math.floor(rand() * circles.length);
      const walking = rand() < 0.6;
      const goal = markGoal({ walking, current, next, plot, activity: step.activity?.name ?? null, moored: walking ? ports[current]! : null, ports, name: (i) => `Island ${i}` });
      if (!step.activity) {
        expect(goal).toBeNull();
        continue;
      }
      const section = world.sections.find((s) => s.id === step.activity!.sectionId)!;
      expect(card, `run ${run}`).toBe(`Finish ${section.name}`);
      expect(goal!.island, `run ${run}`).toBe(next);
    }
  });

  it('point at a Go there trip while it runs, and back at the next step once it ends (T2699)', () => {
    const rand = seeded(2699);
    const plots = layout.zones.flatMap((z) => z.plots);
    const names = new Map(base.sections.flatMap((s) => s.activities).map((a) => [a.id, a.name]));
    for (let run = 0; run < 300; run++) {
      const world = withDone(base, new Set(tracked.filter(() => rand() < run / 300).map((a) => a.id)));
      const step = nextStep(world, rewardsOf(world).quests);
      const next = step.activity ? islandOf(step.activity.sectionId) : null;
      const plot = step.activity ? (plots.find((p) => p.activityId === step.activity!.id) ?? null) : null;
      const to = plots[Math.floor(rand() * plots.length)]!;
      const trip = { island: islandOf(to.sectionId), plot: to, activity: names.get(to.activityId) ?? null };
      const current = Math.floor(rand() * circles.length);
      const state = { walking: false, current, next, plot, activity: step.activity?.name ?? null, moored: null, ports, name: (i: number) => `Island ${i}` };
      const during = markGoal({ ...state, trip });
      expect(during, `run ${run}`).toEqual({ x: ports[trip.island]!.mouth.x, z: ports[trip.island]!.mouth.z, name: `Island ${trip.island}`, island: trip.island });
      const after = markGoal({ ...state, trip: null });
      expect(after?.island ?? null, `run ${run}`).toBe(next);
    }
  });
});
