import fixture from '../../test/fixtures/get_world_e2e90.json';
import { toWorld } from '../domain/mapper';
import type { HubData, HubRow } from '../hub/courses';
import type { EggState } from '../hub/dragon-egg';
import { HubPlace } from '../hub/hub-place';
import type { AjaxGateway } from '../moodle/ajax-gateway';
import { FakeGateway } from '../moodle/fake-gateway';
import type { WorldDto } from '../domain/dto';
import { WorldShell } from '../shell/world-shell';
import { readConfig } from './config';

const NAMES = ['Volcanoes', 'Ocean friends', 'Space camp', 'Dinosaurs', 'Fractions fun', 'Rainforest', 'Robots 101', 'Music makers', 'Weather watch',
  'Ancient Egypt', 'Plants and seeds', 'Story writing', 'My body', 'Maps and flags', 'Coding with blocks', 'Healthy food'];
const BADGES = ['Island champion', 'Quiz whiz', 'Bookworm', 'Explorer', 'Star reader', 'Team player'];

/** Dev page course list (`?n=` courses, `?done=` finished ones, `?trophies=` badges spread over them): some never visited, some free browse. */
function fakeCourses(n: number, done: number, trophies: number): HubRow[] {
  const day = 86400;
  const now = Math.floor(Date.now() / 1000);
  return Array.from({ length: n }, (_, i) => {
    const gemstotal = 4 + ((i * 5) % 9);
    return {
      id: 100 + i,
      fullname: i < NAMES.length ? NAMES[i]! : `${NAMES[i % NAMES.length]} ${Math.floor(i / NAMES.length) + 1}`,
      summary: '',
      image: '',
      progress: i < done ? 100 : i % 4 === 3 ? -1 : (i * 37) % 100,
      completed: i < done,
      lastaccess: i % 5 === 4 ? 0 : now - (i % 7) * day - i,
      url: `play.html?id=${100 + i}`,
      xp: i < done ? 160 : (i * 23) % 90,
      level: 1,
      gems: i < done ? gemstotal : (i * 3) % gemstotal,
      gemstotal,
      crystals: i < done ? 3 : i % 3,
      stars: i % 4,
      trophies: Array.from({ length: trophies }, (_, k) => k).filter((k) => k % Math.max(1, n) === i)
        .map((k) => ({ badgeid: 500 + k, name: BADGES[k % BADGES.length]!, image: '', timeissued: now - (trophies - k) * day })),
      state: i < done ? 'done' : 'open',
      reason: '',
    };
  });
}

const params = new URLSearchParams(location.search);
const n = Number(params.get('n') ?? 6);
const done = Number(params.get('done') ?? Math.min(1, n));
const trophies = Number(params.get('trophies') ?? 3);
// `?locked=` the last N courses locked by a path, with Path flow's reason; the mark is kept in localStorage across reloads.
const locked = Number(params.get('locked') ?? 0);
const courses = fakeCourses(n, done, trophies).map((c, i): HubRow => (i >= n - locked ? { ...c, state: 'locked', reason: `After “${NAMES[0]}” is finished` } : c));
const MARK = 'mooblox-dev-mark';
// `?egg=ready` the egg hatches, `?egg=hatched` the baby is there; else as the courses say.
const egg = (params.get('egg') ?? (n > 0 && done >= n ? 'ready' : '')) as EggState;
// `?path=N`: the first N courses are a course path, in site order (the chart's route).
const pathN = Math.min(n, Number(params.get('path') ?? 0));
const paths = pathN ? [{ id: 1, name: 'Path', steps: courses.slice(0, pathN).map((c, i) => ({ courseid: c.id, name: c.fullname, order: i, state: 'open', reason: '', enforced: false, enter: true, progress: 0 })), links: courses.slice(1, pathN).map((c, i) => ({ from: courses[i]!.id, to: c.id })) }] : [];
const hub: HubData = { courses, paths, badges: courses.flatMap((c) => c.trophies.map((t) => ({ ...t, courseid: c.id }))), boats: [], kids: [], mark: localStorage.getItem(MARK) ?? '', egg };
const world = async (id: number) => {
  const w = toWorld(fixture);
  // No Moodle here to serve the activity icons.
  const sections = w.sections.map((s) => ({ ...s, activities: s.activities.map((a) => ({ ...a, iconUrl: '' })) }));
  return { ...w, sections, courseId: id, courseName: courses.find((c) => c.id === id)?.fullname ?? '' };
};
// A course crossed into is the e2e fixture under the picked course's name; `?slow=` holds its entry back (ms).
const fake = new FakeGateway(fixture as unknown as WorldDto);
const slow = Number(params.get('slow') ?? 0);
const gateway = Object.assign(fake, {
  getHub: async () => hub,
  getWorld: world,
  enterCourse: async (id: number, section = 0) => {
    await new Promise((done) => setTimeout(done, slow));
    return { world: await world(id), rewards: await fake.getRewards(fixture.courseid), sea: '', sectionid: section, urls: { play: `hub.html?course=${id}`, course: '' } };
  },
  courseIslands: async (id: number) =>
    (await world(id)).sections.map((s) => ({ id: s.id, number: s.number, name: s.name, done: 0, total: s.activities.length, available: s.available, reason: s.availableInfo })),
  savePreference: async (name: string, value: string) => void (name === 'local_mooblox_mark' && localStorage.setItem(MARK, value)),
});
const root = document.getElementById('mooblox-root')!;
const assets = new URL('/assets/', location.href).href;
const config = readConfig(JSON.stringify({ wwwroot: location.origin, courseid: 0, sesskey: '', firstname: 'Dev', avatar: params.get('avatar') ?? '', sound: 'off70', rev: 1, mode: 'hub', mark: hub.mark }));
const shell = new WorldShell(root, config, assets, gateway as unknown as AjaxGateway);
Object.assign(window, { moobloxShell: shell });
shell.enter(new HubPlace()).catch((e: unknown) => console.error('mooblox: hub failed', e));
