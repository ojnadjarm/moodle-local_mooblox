import fixture from '../../test/fixtures/get_world_e2e90.json';
import { toWorld } from '../domain/mapper';
import type { HubData, HubRow } from '../hub/courses';
import { HubPlace } from '../hub/hub-place';
import { ProgressStore } from '../sea/progress-store';
import type { PlaceContext } from '../shell/place';
import { PlaceScope } from '../shell/place-scope';
import { modelIds } from '../world/dressing';
import { ModelLibrary } from '../world/model-library';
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
// `?path=N`: the first N courses are a course path, in site order (the chart's route).
const pathN = Math.min(n, Number(params.get('path') ?? 0));
const paths = pathN ? [{ id: 1, name: 'Path', steps: courses.slice(0, pathN).map((c, i) => ({ courseid: c.id, name: c.fullname, order: i, state: 'open', reason: '', enforced: false, enter: true, progress: 0 })), links: courses.slice(1, pathN).map((c, i) => ({ from: courses[i]!.id, to: c.id })) }] : [];
const hub: HubData = { courses, paths, badges: courses.flatMap((c) => c.trophies.map((t) => ({ ...t, courseid: c.id }))), mark: localStorage.getItem(MARK) ?? '' };
const gateway = {
  getHub: async () => hub,
  getWorld: async (id: number) => {
    const w = toWorld(fixture);
    // No Moodle here to serve the activity icons.
    const sections = w.sections.map((s) => ({ ...s, activities: s.activities.map((a) => ({ ...a, iconUrl: '' })) }));
    return { ...w, sections, courseId: id, courseName: courses.find((c) => c.id === id)?.fullname ?? '' };
  },
  savePreference: async (name: string, value: string) => void (name === 'local_mooblox_mark' && localStorage.setItem(MARK, value)),
};
const root = document.getElementById('mooblox-root')!;
const assets = new URL('/assets/', location.href).href;
const config = readConfig(JSON.stringify({ wwwroot: location.origin, courseid: 0, sesskey: '', firstname: 'Dev', avatar: params.get('avatar') ?? '', sound: 'off70', rev: 1, mode: 'hub' }));
const scope = new PlaceScope([window, document, root], root);
let models: Promise<ModelLibrary> | null = null;
const ctx = {
  root,
  config,
  assets,
  gateway,
  scope,
  models: () => (models ??= ModelLibrary.load(assets, modelIds())),
  progress: () => new ProgressStore('', async () => undefined),
} as unknown as PlaceContext;
const place = new HubPlace();
place.enter(ctx).catch((e: unknown) => console.error('mooblox: hub failed', e));
