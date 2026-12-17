import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/get_rewards_demo.json';
import type { RewardsDto } from '../../src/domain/rewards-dto';
import { assertRewardsDto, toRewards } from '../../src/domain/rewards-mapper';
import { hudView } from '../../src/ui/hud-model';

/** What get_rewards returns for a course whose settings were never turned on (summary::off). */
const OFF = {
  enabled: false, xp: 0, level: 0, peaklevel: 0, levelstart: 0, levelnext: 0, quests: [], collectibles: [], unlocks: [], trophies: [],
  look: structuredClone(fixture.look), weeks: { weeks: 0, welcomeback: false },
  goal: { week: 0, target: 0, progress: 0, reached: false, timereached: 0 },
};

describe('a fresh course with every setting off', () => {
  it('shows no rewards HUD, no week leaf and no class goal', () => {
    const dto: unknown = { ...structuredClone(fixture), ...OFF };
    assertRewardsDto(dto);
    const r = toRewards(dto);
    expect(r.enabled).toBe(false);
    expect(r.goal).toBeNull();
    expect(r.weeks.count).toBe(0);
    expect(hudView(r, r.weeks.count || null)).toBeNull();
  });

  it('brings the class goal back once a teacher turns it on', () => {
    const dto = { ...structuredClone(fixture), goal: { week: 202651, target: 6, progress: 2, reached: false, timereached: 0 } } as RewardsDto;
    expect(toRewards(dto).goal).toEqual({ week: 202651, target: 6, progress: 2, reached: false, timeReached: 0 });
  });
});
