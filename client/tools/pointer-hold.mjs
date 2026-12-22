// The held pointer in a real browser window, played by a real mouse: xvfb-run -a -s "-screen 0 1366x900x24" node tools/pointer-hold.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--dist <dir>] [--only turn|play|sail]
// Drag against free mouse, slow and fast; more than a full circle; an activity opened by click, the pointer back in it; one sail. Needs xdotool
// (a headless browser floods a page that holds the pointer) and a Chromium in CHROME when Playwright's own is not installed.
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { loadChromium } from './playwright.mjs';

const out = process.argv[2];
const flag = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const live = flag('--live', '');
const dist = flag('--dist', '');
const only = flag('--only', '');
if (!out || !live) {
  console.error('usage: node tools/pointer-hold.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--dist dir] [--only turn|play|sail]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const RAD = 0.008;
const TYPES = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.png': 'image/png', '.json': 'application/json', '.wasm': 'application/wasm' };
const browser = await (await loadChromium()).launch({
  headless: false,
  ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}),
  args: ['--mute-audio', '--ozone-platform=x11', '--use-gl=angle', '--use-angle=gl-egl', '--disable-gpu-sandbox', '--ignore-gpu-blocklist', '--window-size=1366,900', '--window-position=0,0'],
});
const ctx = await browser.newContext({ viewport: null });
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
let ok = true;
const t0 = Date.now();
const say = (s) => console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(3)}s ${s}`);
const check = (what, pass, detail = '') => {
  ok &&= pass;
  say(`${pass ? 'ok  ' : 'FAIL'} ${what}${detail === '' ? '' : ` (${detail})`}`);
};
const x = (c) => execSync(`xdotool ${c}`);
const wait = (ms) => page.waitForTimeout(ms);
const shot = (n) => page.screenshot({ path: join(out, `${n}.png`) });
const state = () =>
  page.evaluate(() => {
    const m = window.mooblox;
    const p = m.mode === 'sail' ? m.boat : m.player.body.position;
    const seen = (q) => [...document.querySelectorAll(q)].some((e) => !e.hidden && e.getBoundingClientRect().width > 0);
    return {
      held: !!document.pointerLockElement, yaw: m.player.camera.yaw, mode: m.mode, x: p.x, z: p.z,
      mark: seen('.mooblox-aim'), on: seen('.mooblox-aim.on'), over: m.view.pointing.over?.key ?? null, bag: seen('.mooblox-bag-sheet'), panel: seen('.mooblox-panel-backdrop'),
    };
  });
/** The hand moves `n` times by (dx, dy) over `ms`; how far the view turned, and how far it still went after the first frame past the last move. */
const hand = async (n, dx, dy, ms) => {
  await page.evaluate(() => {
    const c = window.mooblox.player.camera;
    const log = (window.moved = { last: 0, frames: [], on: true });
    window.onpointermove = () => (log.last = performance.now());
    const f = () => {
      log.frames.push([performance.now(), Math.atan2(c.eye.x - c.look.x, c.eye.z - c.look.z)]);
      if (log.on) requestAnimationFrame(f);
    };
    f();
  });
  const from = (await state()).yaw;
  const t = Date.now();
  for (let i = 0; i < n; i++) {
    x(`mousemove_relative -- ${dx} ${dy}`);
    while (Date.now() - t < ((i + 1) * ms) / n) await new Promise((r) => setTimeout(r, 1));
  }
  await wait(600);
  const turned = (await state()).yaw - from;
  const glide = await page.evaluate(() => {
    const { last, frames } = window.moved;
    window.moved.on = false;
    const after = frames.filter((f) => f[0] > last);
    const d = after.at(-1)[1] - after[1][1];
    return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
  });
  return { turned, glide };
};
const told = (r) => `${r.turned.toFixed(3)} rad, ${r.glide.toFixed(3)} after`;
/** Turns the view by hand until the mark is on `key`. */
const aimAt = async (key) => {
  for (let k = 0; k < 14; k++) {
    const d = await page.evaluate((key) => {
      const { view } = window.mooblox;
      const t = view.pointing.target(key);
      if (!t) return null;
      const c = view.stage.camera;
      const p = c.position.clone().set(t.x, t.y, t.z);
      const to = p.clone().sub(c.position);
      const f = c.getWorldDirection(c.position.clone());
      const a = Math.atan2(to.x, to.z) - Math.atan2(f.x, f.z);
      p.project(c);
      return { a: Math.atan2(Math.sin(a), Math.cos(a)), y: 0.22 - p.y, over: view.pointing.over?.key ?? null };
    }, key);
    if (!d) return false;
    if (d.over === key) return true;
    x(`mousemove_relative -- ${Math.round(-d.a / RAD)} ${Math.abs(d.a) < 0.3 ? Math.round(d.y * 60) : 0}`);
    await wait(200);
  }
  return false;
};
/** Picks "Mouse and keyboard" in the open bag. */
const clicks = () => page.evaluate(() => document.querySelector('.mooblox-bag-moves [data-choice="mouse"]').click());
const until = async (test, ms) => {
  for (const t = Date.now(); Date.now() - t < ms; await wait(300)) if (test(await state())) return true;
  return false;
};

try {
  await page.goto(`${live}/login/index.php`);
  await page.fill('#username', flag('--user', ''));
  await page.fill('#password', flag('--password', process.env.MOOBLOX_PASSWORD ?? ''));
  await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
  await page.goto(`${live}/local/mooblox/play.php?id=${flag('--course', '90')}`);
  await page.waitForFunction(() => window.mooblox?.view && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 60000 });
  await wait(3500);
  x('mousemove 500 500');
  if (!only || only === 'turn') {
    await page.evaluate(() => (Element.prototype.requestPointerLock = ((r) => function () { return window.mayHold ? r.call(this) : Promise.reject(new Error('later')); })(Element.prototype.requestPointerLock)));
    x('mousedown 3');
    const drag = [await hand(40, 5, 0, 1200), await hand(10, 20, 0, 120)];
    x('mouseup 3');
    await wait(2200);
    check('the drag opens nothing', !(await state()).bag);
    await page.evaluate(() => (window.mayHold = true));
    x('click 3');
    await wait(500);
    check('a right click opens the bag', (await state()).bag);
    await clicks();
    x('key Escape');
    await wait(500);
    check('closing it holds the pointer', (await state()).held);
    const free = [await hand(40, 5, 0, 1200), await hand(10, 20, 0, 120)];
    for (const [i, how] of ['slow', 'fast'].entries()) check(`${how}: the mouse turns as far as the drag, and stops with the hand`, Math.abs(free[i].turned - drag[i].turned) < 0.01 && free[i].glide < 0.01, `drag ${told(drag[i])}; free ${told(free[i])}`);
    const round = await hand(100, 10, 0, 1500);
    check('one sweep goes past a full circle', Math.abs(round.turned) > 2 * Math.PI, told(round));
    await shot('held');
  } else {
    x('click 3');
    await wait(400);
    await clicks();
    x('key Escape');
    await wait(500);
  }
  const keys = await page.evaluate(() => {
    const p = window.mooblox.player.body.position;
    const all = window.mooblox.view.layout.zones.flatMap((z) => z.plots).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    return all.map((q) => `activity:${q.activityId}`).filter((k) => window.mooblox.view.pointing.target(k)?.range);
  });
  if ((!only || only === 'play') && !keys.length) say('no activity on this island: sails first');
  const sail = async () => {
    check('the mark finds the boat', await aimAt('boat'));
    await shot('boat');
    x('click 1');
    check('a click on it boards', await until((s) => s.mode === 'sail', 25000));
    await wait(800);
    const isle = await page.evaluate(() => {
      const b = window.mooblox.boat;
      const t = window.mooblox.view.layout.zones.map((z, i) => window.mooblox.view.pointing.target(`island:${i + window.mooblox.view.layout.hubs.length}`)).filter((t) => t?.range);
      return t.sort((a, c) => Math.hypot(a.x - b.x, a.z - b.z) - Math.hypot(c.x - b.x, c.z - b.z))[0]?.key;
    });
    const found = await aimAt(isle);
    await shot('sea');
    check('the mark finds an island at sea', found, isle);
    x('click 1');
    check('a click sails there and lands', await until((s) => s.mode === 'walk', 45000));
    await wait(1500);
  };
  const open = async () => {
    const all = await page.evaluate(() => {
      const { view, player } = window.mooblox;
      const far = (q) => Math.hypot(q.x - player.body.position.x, q.z - player.body.position.z);
      return (view.layout.zones[view.island - view.layout.hubs.length]?.plots ?? []).sort((a, b) => far(a) - far(b)).map((q) => `activity:${q.activityId}`).filter((k) => view.pointing.target(k)?.range);
    });
    let found = null;
    for (const k of all) if ((found = (await aimAt(k)) ? k : null)) break;
    check('the mark finds an activity', !!found, found ?? all.join());
    await shot('activity');
    x('click 1');
    check('a click walks there and opens it, the pointer back', await until((s) => s.panel && !s.held, 25000));
    await wait(2000);
    await shot('open');
    await page.evaluate(() => document.activeElement?.blur?.());
    x('key Escape');
    check('closing it goes on where it was', await until((s) => !s.panel && s.held, 5000));
  };
  if (only !== 'turn') {
    if (!keys.length || only === 'sail') await sail();
    if (only !== 'sail') await open();
  }
} catch (e) {
  check('runs to the end', false, String(e).split('\n')[0]);
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
process.exit(ok ? 0 : 1);
