// A newcomer's way in, by pointing only: node tools/point-click.mjs <outdir> --live <site> --user <u> --password <pw> [--course 90] [--rig medium|low|keys] [--dist <dir>]
// Lobby -> rainbow arch -> course -> boat -> island -> an open activity, only by clicking (medium) or tapping (low) the name tags on
// screen, dragging to look when none leads on; `keys`: the same course with WASD + E. `--dist` serves a local build in the site's place.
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
    if (!m?.view || document.querySelector('#mooblox-root')?.dataset['ready'] !== '1') return { course: -1, mode: '', x: 0, z: 0, panel: false, tags: [] };
    const p = m.mode === 'sail' ? m.boat : m.player?.body?.position;
    const panel = [...document.querySelectorAll('.mooblox-panel-backdrop')].some((b) => !b.hidden && b.getBoundingClientRect().width > 0);
    const tags = [...document.querySelectorAll('.mooblox-point-tag:not([hidden])')].map((e) => {
      const r = e.getBoundingClientRect();
      return { name: e.textContent, next: e.classList.contains('next'), x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    return { course: m.view?.world?.courseId ?? 0, mode: m.mode, x: p?.x ?? 0, z: p?.z ?? 0, panel, tags };
  });
const press = (x, y) => (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
/** Drags to look round, clear of the stick and the buttons. */
const look = async (dx) => {
  const [x, y] = [size.width / 2, size.height * 0.45];
  if (!touch) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y, { steps: 8 });
    await page.mouse.up();
    return;
  }
  const cdp = await ctx.newCDPSession(page);
  const at = (type, px) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: px, y }] });
  await at('touchStart', x);
  for (let k = 1; k <= 8; k++) await at('touchMove', x + (dx * k) / 8);
  await at('touchEnd', x);
};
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
/** What a newcomer tries last: the shops, the way back, and the boat once ashore. */
const ASIDE = /tailor|boatyard|departure board|keeper|light the/i;
/** Follows the tags until `done`: the orange one first, then `wanted`, then one not tried yet, then the boat; looks round when none shows. */
const follow = async (wanted, done) => {
  let looks = 0;
  const tried = new Set();
  for (let step = 0; step < 14; step++) {
    const s = await state();
    if (done(s)) return true;
    const t = s.tags.find((g) => g.next) ?? s.tags.find((g) => wanted.test(g.name) && !tried.has(g.name)) ?? s.tags.find((g) => /your boat/i.test(g.name));
    if (!t) {
      if (++looks > 18) break;
      say(`no way on among [${s.tags.map((g) => g.name).join(', ')}]: looks round`);
      await look(size.width * 0.3);
      await wait(600);
      continue;
    }
    await shot(t.name.replace(/\W+/g, '-').slice(0, 24));
    // The view may still be settling: press the tag where it is by now.
    const now = (await state()).tags.find((g) => g.name === t.name);
    if (!now) continue;
    Object.assign(t, now);
    say(`${touch ? 'taps' : 'clicks'} "${t.name}"${t.next ? ' (next)' : ''} at ${t.x.toFixed(0)}, ${t.y.toFixed(0)}, ${s.mode}`);
    tried.add(t.name);
    await press(t.x, t.y);
    await arrive(s.course);
  }
  return done(await state());
};

let ok = true;
const check = (what, pass, detail = '') => {
  ok &&= pass;
  say(`${pass ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
};
try {
  await page.goto(`${live}/login/index.php`);
  await page.fill('#username', flag('--user', ''));
  await page.fill('#password', flag('--password', process.env.MOOBLOX_PASSWORD ?? ''));
  await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
  if (rig === 'keys') {
    await page.goto(`${live}/local/mooblox/play.php?id=${course}`);
    await ready();
    await wait(2500);
    const a = await state();
    await page.keyboard.down('KeyW');
    await wait(1500);
    await page.keyboard.up('KeyW');
    const b = await state();
    check('W walks', Math.hypot(b.x - a.x, b.z - a.z) > 3, `${Math.hypot(b.x - a.x, b.z - a.z).toFixed(1)} m`);
    await page.evaluate(() => {
      const [m, h] = [window.mooblox, window.mooblox.ports[0]];
      m.player.teleport(h.step.x, h.step.z, h.yaw);
    });
    await wait(1200);
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => window.mooblox.mode === 'sail', null, { timeout: 15000 }).catch(() => undefined);
    const c = await state();
    await page.keyboard.down('KeyW');
    await wait(3000);
    await page.keyboard.up('KeyW');
    const d = await state();
    check('E boards, W sails', d.mode === 'sail' && Math.hypot(d.x - c.x, d.z - c.z) > 5, `${d.mode}, ${Math.hypot(d.x - c.x, d.z - c.z).toFixed(1)} m`);
    await shot('keys');
  } else {
    await page.goto(`${live}/local/mooblox/index.php`);
    await ready();
    await wait(2500);
    await shot('lobby');
    const name = await page.evaluate((id) => window.mooblox.hub.data.courses.find((c) => c.id === id)?.fullname ?? '', course);
    const arch = new RegExp(name.slice(0, 12).replace(/[^\w ]/g, '.'), 'i');
    const from = (await state()).course;
    check('the Lobby leads to the course', await follow(arch, (s) => s.course === course && s.course !== from), name);
    await ready();
    await wait(3000);
    await shot('course');
    check('the course leads to an open activity', await follow(new RegExp(`^(?!.*(?:${ASIDE.source}|your boat|${arch.source}))`, 'i'), (s) => s.panel));
    await wait(1500);
    await shot('activity');
  }
} catch (e) {
  check('runs to the end', false, String(e).split('\n')[0]);
  await shot('stopped').catch(() => undefined);
}
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
process.exit(ok ? 0 : 1);
