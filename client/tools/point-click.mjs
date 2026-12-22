// A newcomer's way in, by the big button only: node tools/point-click.mjs <outdir> --live <site> --user <u> --password <pw> [--course 90] [--rig medium|low|keys] [--dist <dir>]
// Lobby -> course -> island -> an open activity -> back out, pressing the big button with a click (medium), a finger (low) or E in "Only WASD"
// (keys); a name tag when there is no button. Each rig first picks its controls in the settings. `--dist` serves a local build in the site's place.
import { mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { loadChromium, noPointerLock } from './playwright.mjs';

const out = process.argv[2];
const flag = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const live = flag('--live', '');
const course = Number(flag('--course', '90'));
const rig = flag('--rig', 'medium');
const dist = flag('--dist', '');
if (!out || !live) {
  console.error('usage: node tools/point-click.mjs <outdir> --live <site> --user <u> --password <pw> [--course 90] [--rig medium|low|keys] [--dist dir]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const touch = rig === 'low';
const size = touch ? { width: 400, height: 800 } : { width: 1366, height: 768 };
const TYPES = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.png': 'image/png', '.json': 'application/json', '.wasm': 'application/wasm' };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: size, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
await noPointerLock(ctx);
if (dist) {
  await ctx.route('**/local/mooblox/client/dist/**', (route) => {
    const path = new URL(route.request().url()).pathname.split('/client/dist/')[1];
    try {
      route.fulfill({ body: readFileSync(join(dist, path)), contentType: TYPES[extname(path)] ?? 'application/octet-stream' });
    } catch {
      route.fulfill({ status: 404, body: '' });
    }
  });
}
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const t0 = Date.now();
let shots = 0;
const say = (s) => console.log(`${rig} ${((Date.now() - t0) / 1000).toFixed(0).padStart(3)}s ${s}`);
const shot = (label) => page.screenshot({ path: join(out, `${rig}-${++shots}-${label}.png`) });
const wait = (ms) => page.waitForTimeout(ms);
const ready = () => page.waitForFunction(() => window.mooblox?.view && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 90000 });
const state = () =>
  page.evaluate(() => {
    const m = window.mooblox;
    // Between two places there is no world to ask.
    if (!m?.view || document.querySelector('#mooblox-root')?.dataset['ready'] !== '1') return { course: -1, mode: '', x: 0, z: 0, panel: false, tags: [], go: undefined };
    const p = m.mode === 'sail' ? m.boat : m.player?.body?.position;
    const panel = [...document.querySelectorAll('.mooblox-panel-backdrop')].some((b) => !b.hidden && b.getBoundingClientRect().width > 0);
    const tags = [...document.querySelectorAll('.mooblox-point-tag:not([hidden])')].map((e) => {
      const r = e.getBoundingClientRect();
      return { name: e.textContent, named: getComputedStyle(e.querySelector('span')).opacity > 0, next: e.classList.contains('next'), x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    const big = [...document.querySelectorAll('.mooblox-prompt:not([hidden]):not(.aside) .mooblox-prompt-go')].filter((e) => e.offsetParent !== null);
    const r = big[0]?.getBoundingClientRect();
    const go = r && { text: big[0].querySelector('span').innerText.replace(/\n/g, ' '), locked: big[0].getAttribute('aria-disabled') === 'true', count: big.length, x: r.x + r.width / 2, y: r.y + r.height / 2 };
    return { course: m.view?.world?.courseId ?? 0, mode: m.mode, x: p?.x ?? 0, z: p?.z ?? 0, panel, tags, go };
  });
const press = (x, y) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
/** Waits until the player stands still, a panel is up or the place changed. */
const arrive = async (from) => {
  let last = await state();
  for (let k = 0; k < 120; k++) {
    await wait(700);
    const s = await state();
    if (s.course < 0) continue;
    if (s.panel || s.course !== from) return s;
    if (k > 2 && s.mode === last.mode && s.mode !== 'cast' && s.mode !== 'dock' && Math.hypot(s.x - last.x, s.z - last.z) < 0.05) return s;
    last = s;
  }
  return last;
};
/** Presses the big button until `done`; a name tag matching `wanted` when there is none. */
const follow = async (wanted, done) => {
  let idle = 0;
  let last = '';
  let same = 0;
  for (let step = 0; step < 16; step++) {
    const s = await state();
    if (done(s)) return true;
    const now = `${s.panel}|${s.go?.text}|${s.mode}`;
    same = now === last ? same + 1 : 0;
    last = now;
    if (same > 2) break;
    if (s.panel) {
      // The departure board: the first course on it.
      const at = await page.evaluate((name) => {
        const row = [...document.querySelectorAll('.mooblox-panel-backdrop button')].filter((b) => b.textContent.trim() === 'Pick');
        const b = row.find((r) => r.parentElement.parentElement.textContent.includes(name) || r.parentElement.textContent.includes(name)) ?? row[0];
        const r = b?.getBoundingClientRect();
        return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      }, name);
      if (!at) break;
      await shot('board');
      say('picks a course on the board');
      await press(at.x, at.y);
      await wait(1500);
      continue;
    }
    const t = s.go && !s.go.locked ? s.go : touch || rig === 'medium' ? s.tags.find((g) => wanted.test(g.name)) : undefined;
    if (!t) {
      if (++idle > 12) break;
      await wait(1000);
      continue;
    }
    if (s.go?.count > 1) check('one big button at a time', false, `${s.go.count}`);
    await shot((t.text ?? t.name).replace(/\W+/g, '-').slice(0, 28));
    say(`${rig === 'keys' ? 'E on' : touch ? 'taps' : 'clicks'} "${t.text ?? `tag ${t.name}`}", ${s.mode}`);
    if (rig === 'keys') await page.keyboard.press('KeyE');
    else await press(t.x, t.y);
    await wait(500);
    await arrive(s.course);
  }
  return done(await state());
};
/** Opens the settings, by their key or the gear, and picks how to move. */
const choose = async (id) => {
  if (touch) await press(38, 38);
  else await page.keyboard.press('Escape');
  await wait(300);
  await shot('settings');
  const at = await page.evaluate((id) => {
    const r = document.querySelector(`.mooblox-settings-moves [data-choice="${id}"]`)?.getBoundingClientRect();
    return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  }, id);
  if (at) await press(at.x, at.y);
  await wait(200);
  check(`"${id}" is picked in the settings`, await page.evaluate((id) => document.querySelector(`.mooblox-settings-moves [data-choice="${id}"]`)?.getAttribute('aria-pressed') === 'true', id));
  if (touch) await press(38, 38);
  else await page.keyboard.press('Escape');
  await wait(300);
};

let ok = true;
/** The course's name, as the board writes it. */
let name = '';
const check = (what, pass, detail = '') => {
  ok &&= pass;
  say(`${pass ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
};
try {
  await page.goto(`${live}/login/index.php`);
  await page.fill('#username', flag('--user', ''));
  await page.fill('#password', flag('--password', process.env.MOOBLOX_PASSWORD ?? ''));
  await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
  await page.goto(`${live}/local/mooblox/index.php`);
  await ready();
  await wait(2500);
  await shot('lobby');
  const mine = { medium: 'mouse', low: 'both', keys: 'keys' }[rig];
  await choose(mine);
  name = await page.evaluate((id) => window.mooblox.hub.data.courses.find((c) => c.id === id)?.fullname ?? '', course);
  const lobby = (await state()).course;
  const there = await follow(new RegExp(name.slice(0, 12).replace(/[^\w ]/g, '.'), 'i'), (s) => s.course > 0 && s.course !== lobby);
  check('the Lobby leads to a course', there, `course ${(await state()).course}`);
  if ((await state()).course !== course) {
    await page.goto(`${live}/local/mooblox/play.php?id=${course}`);
    await ready();
  }
  check('the choice is still there after a load', await page.evaluate((id) => document.querySelector(`.mooblox-settings-moves [data-choice="${id}"]`)?.getAttribute('aria-pressed') === 'true', mine));
  await wait(3000);
  await shot('course');
  check('the course leads to an open activity', await follow(/./, (s) => s.panel && s.mode === 'walk'));
  await wait(2500);
  await shot('activity');
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press('Escape');
  await wait(1500);
  const back = await state();
  check('back in the world', !back.panel && !!back.mode, back.go?.text ?? 'no button');
  await shot('back');
  if (rig === 'keys') {
    const p = await state();
    await page.keyboard.down('KeyW');
    await wait(1200);
    await page.keyboard.up('KeyW');
    const q = await state();
    check('W walks', Math.hypot(q.x - p.x, q.z - p.z) > 2, `${Math.hypot(q.x - p.x, q.z - p.z).toFixed(1)} m`);
    await page.mouse.click(size.width / 2 + 120, size.height * 0.6);
    await wait(1200);
    const r = await state();
    check('a click walks nobody', Math.hypot(r.x - q.x, r.z - q.z) < 0.5);
    check('no names in the air', !r.tags.some((t) => t.named), r.tags.map((t) => t.name).join(', '));
  }
} catch (e) {
  check('runs to the end', false, String(e).split('\n')[0]);
  await shot('stopped').catch(() => undefined);
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
process.exit(ok ? 0 : 1);
