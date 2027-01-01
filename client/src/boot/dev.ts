import fixture from '../../test/fixtures/get_world_demo.json';
import rewardsFixture from '../../test/fixtures/get_rewards_demo.json';
import { parseShape, shapeWorld } from '../domain/course-shape';
import type { WorldDto } from '../domain/dto';
import type { Rewards } from '../domain/rewards';
import type { RewardsDto } from '../domain/rewards-dto';
import { CompletionTracking, isDone, type WorldData } from '../domain/types';
import type { HubData, HubRow } from '../hub/courses';
import type { AjaxGateway } from '../moodle/ajax-gateway';
import { FakeGateway } from '../moodle/fake-gateway';
import { COSMETICS } from '../rewards/catalog';
import { celebratedKey } from '../rewards/new-badges';
import { WorldShell } from '../shell/world-shell';
import { readConfig } from './config';
import type { RewardsRuntime } from './rewards';

const FIXTURE_HOST = 'https://moodle.example';
const XP_PER_COMPLETION = 10;
const LEVEL_REWARD = 'hat-explorer';

/** Fake Moodle whose XP grows by 10 per newly completed activity, levelling on the server curve 25·n·(n+1). */
class DevRewardsGateway extends FakeGateway {
  private baseline: number | null = null;

  constructor(
    world: WorldDto,
    rewards: RewardsDto,
    private readonly startXp: number,
    private readonly allUnlocked: boolean,
    private readonly goal: readonly [number, number] | null,
    private readonly shaped: WorldData | null,
  ) {
    super(world, { ...rewards, collectibles: devCollectibles(world) });
  }

  override async getWorld(courseId: number): Promise<WorldData> {
    return this.shaped ?? super.getWorld(courseId);
  }

  /** Unlocks gems of done activities and crystals of finished sections (all of them with `?collect=all`). */
  private async unlock(courseId: number): Promise<void> {
    const sections = (await this.getWorld(courseId)).sections;
    for (const c of this.rewards.collectibles) {
      const acts = sections.find((s) => s.id === c.sectionid)?.activities.filter((a) => a.completion.tracking !== 0) ?? [];
      const done = c.kind === 'gem' ? acts.some((a) => a.id === c.cmid && isDone(a.completion)) : acts.length > 0 && acts.every((a) => isDone(a.completion));
      c.unlocked = this.allUnlocked || done;
    }
  }

  override async claimCollectible(courseId: number, key: string): Promise<number> {
    await this.unlock(courseId);
    return super.claimCollectible(courseId, key);
  }

  override async getRewards(courseId: number): Promise<Rewards> {
    await this.unlock(courseId);
    const r = await super.getRewards(courseId);
    const done = (await this.getWorld(courseId)).sections.flatMap((s) => s.activities).filter((a) => isDone(a.completion)).length;
    this.baseline ??= done;
    const xp = this.startXp + (done - this.baseline) * XP_PER_COMPLETION;
    const level = levelOf(xp);
    const peak = Math.max(level, r.peakLevel);
    const unlocks = peak > r.peakLevel && !r.unlocks.includes(LEVEL_REWARD) ? [...r.unlocks, LEVEL_REWARD] : r.unlocks;
    const goal = this.goal && { week: 202643, target: this.goal[1], progress: Math.min(this.goal[1], this.goal[0] + done - this.baseline), reached: false, timeReached: 0 };
    if (goal) goal.reached = goal.progress >= goal.target;
    return { ...r, xp, level, peakLevel: peak, levelStart: 25 * level * (level + 1), levelNext: 25 * (level + 1) * (level + 2), unlocks, goal };
  }
}

/** The server's keys for the demo world: a gem per tracked activity, a crystal per section, a star where 2+ are tracked. */
function devCollectibles(world: WorldDto): RewardsDto['collectibles'] {
  return world.sections.flatMap((sec) => {
    const tracked = sec.modules.filter((m) => m.completion !== 0);
    if (!tracked.length) return [];
    const item = (key: string, kind: 'gem' | 'crystal' | 'star', cmid: number) => ({ key, kind, sectionid: sec.id, cmid, unlocked: false, found: false });
    return [
      ...tracked.map((m) => item(`gem:${m.id}`, 'gem', m.id)),
      item(`crystal:${sec.id}`, 'crystal', 0),
      ...(tracked.length >= 2 ? [item(`star:${sec.id}:0`, 'star', 0)] : []),
    ];
  });
}

const BADGE_NAMES = ['Bookworm', 'Quiz champ', 'Helper', 'Star reader', 'Explorer', 'Team player', 'Night owl', 'Speedy', 'Inventor', 'Artist', 'Scientist', 'Kind heart'];
const BADGE_COLOURS = ['#2fa39a', '#e0844f', '#a774f0', '#1e88e5', '#5db761', '#f6c445'];

/** `n` badges with drawn SVG images (data URIs: no server needed). */
function devTrophies(n: number): RewardsDto['trophies'] {
  return Array.from({ length: n }, (_, i) => {
    const c = BADGE_COLOURS[i % BADGE_COLOURS.length]!;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="${c}"/><path d="M50 16l9 22 24 2-18 16 6 24-21-13-21 13 6-24-18-16 24-2z" fill="#fff"/><text x="50" y="62" font-size="22" font-family="sans-serif" font-weight="900" text-anchor="middle" fill="${c}">${i + 1}</text></svg>`;
    return { badgeid: i + 1, name: BADGE_NAMES[i % BADGE_NAMES.length]!, image: `data:image/svg+xml,${encodeURIComponent(svg)}`, timeissued: 1792847382 + i * 3600 };
  });
}

/** `?goal=3/6`: class goal progress and target (completions on the page add to it). */
function devGoal(value: string | null): [number, number] | null {
  const m = /^(\d+)\/(\d+)$/.exec(value ?? '');
  return m ? [Number(m[1]), Number(m[2])] : null;
}

const levelOf = (xp: number): number => Math.floor((Math.sqrt(1 + (4 * xp) / 25) - 1) / 2);

/** Dev page of a course: the demo course as play.php opens it, from captured replies, no Moodle needed; the query sets the course, rewards and look. */
async function boot(): Promise<void> {
  const root = document.getElementById('mooblox-root')!;
  const params = new URLSearchParams(location.search);
  const dto = JSON.parse(JSON.stringify(fixture).replaceAll(FIXTURE_HOST, location.origin)) as WorldDto;
  const shape = params.get('shape');
  const shaped = shape ? shapeWorld(Number(params.get('course') ?? 7), parseShape(shape)) : null;
  const courseid = shaped?.courseId ?? dto.courseid;
  dto.courseid = courseid;
  const modules = dto.sections.flatMap((s) => s.modules);
  const picked = (key: string) => modules.filter((m) => m.id === Number(params.get(key) ?? 0));
  for (const m of picked('manual')) Object.assign(m, { completion: CompletionTracking.Manual, isautomatic: false });
  for (const m of picked('locked')) Object.assign(m, { available: false, availableinfo: 'Not available unless: The activity <strong>Moodle logo video</strong> is marked complete' });
  for (const m of picked('due')) m.dates = [{ label: 'Opened:', timestamp: 1792828800 }, { label: 'Closes:', timestamp: 1793433600 }];
  const rewards = structuredClone(rewardsFixture) as RewardsDto;
  rewards.enabled = !params.has('off');
  for (const slot of ['hat', 'pet'] as const) {
    const item = params.get(slot);
    if (!item) continue;
    rewards.look[slot] = item;
    rewards.unlocks.push(item);
  }
  // `?earned=N`: the clothes to earn, the first N the child's.
  const mine = Number(params.get('earned') ?? NaN);
  if (mine >= 0) rewards.kids = Object.keys(COSMETICS).filter((id) => COSMETICS[id]!.slot === 'kid').map((id, i) => ({ part: id.slice(4), owned: i < mine, left: i < mine ? 0 : i - mine + 1 }));
  if (params.has('trophies')) rewards.trophies = devTrophies(Number(params.get('trophies')));
  if (params.has('weeks')) rewards.weeks.weeks = Number(params.get('weeks'));
  const fake = new DevRewardsGateway(dto, rewards, Number(params.get('xp') ?? rewards.xp), params.get('collect') === 'all', devGoal(params.get('goal')), shaped);
  const here = { id: courseid, fullname: (await fake.getWorld(courseid)).courseName, summary: '', image: '', progress: 0, completed: false, lastaccess: 0, url: '', xp: 0, level: 0, gems: 0, gemstotal: 0, crystals: 0, stars: 0, trophies: [], state: 'open', reason: '' } satisfies HubRow;
  const hub: HubData = { courses: [here], paths: [], badges: [], boats: [], kids: [], mark: '', egg: '' };
  const gateway = Object.assign(fake, { getHub: async () => hub });
  // The page's badges count as celebrated (`?fresh`: a first visit); `?earn` hands out "Island champion" 2.5 s after the start.
  if (!params.has('fresh')) localStorage.setItem(celebratedKey(0, courseid), JSON.stringify(rewards.trophies.map((t) => t.badgeid)));
  const config = readConfig(JSON.stringify({ wwwroot: location.origin, courseid, sesskey: '', firstname: 'Dev', avatar: params.get('avatar') ?? '', boat: params.get('boat') ?? '', sound: params.get('sound') ?? '', rev: 1 }));
  const shell = new WorldShell(root, config, new URL('/assets/', location.href).href, gateway as unknown as AjaxGateway);
  await shell.enterCourse(courseid);
  const live = (window as unknown as { mooblox: { rewards: RewardsRuntime } }).mooblox;
  if (params.has('earn')) {
    window.setTimeout(() => {
      const r = live.rewards.store.rewards!;
      live.rewards.store.set({ ...r, trophies: [...r.trophies, { badgeId: 99, name: 'Island champion', imageUrl: devTrophies(5)[4]!.image, timeIssued: Math.floor(Date.now() / 1000) }] });
    }, 2500);
  }
  const moment = params.get('moment');
  if (moment) (await import('../rough/moments')).play(live as never, moment, params);
  Object.assign(live, { gateway, probe: { ready: true } });
}

boot().catch((e: unknown) => console.error('mooblox: dev boot failed', e));
