// A newcomer's trip with only a mouse or only a finger: node tools/point-click.mjs <outdir> --live <site> --user <u> --password <pw> [--course 90] [--rig medium|low|keys] [--part lobby|course] [--dist <dir>]
// Lobby -> board -> course -> island -> activity -> another island -> activity, on the big button where it stands at something and on the
// things themselves and the guide's pin everywhere else; no big button while walking and sailing free. "keys" only tries "Only WASD". Each rig first picks its controls in the
// settings. `--part` plays only the Lobby or only the course; `--dist` serves a local build in the site's place.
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
const part = flag('--part', '');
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
    if (!m?.view || document.querySelector('#mooblox-root')?.dataset['ready'] !== '1') return { course: -1, mode: '', x: 0, z: 0, panel: false, tags: [], go: undefined, skip: undefined };
    const p = m.mode === 'sail' ? m.boat : m.player?.body?.position;
    const panel = [...document.querySelectorAll('.mooblox-panel-backdrop')].some((b) => !b.hidden && b.getBoundingClientRect().width > 0);
    const tags = [...document.querySelectorAll('.mooblox-lead-pin:not([hidden])')].map((e) => {
      const r = e.getBoundingClientRect();
      return { name: e.ariaLabel, pin: true, x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    // Each thing's own body: a spot on it that nothing covers, as a press there would find it.
    const p0 = m.view.pointing;
    const targets = m.mode === 'walk' || m.mode === 'sail' ? p0.targets() : [];
    for (const t of targets) {
      const c = m.view.stage.camera;
      const q = c.position.clone().set(t.x, t.y, t.z).project(c);
      if (q.z >= 1) continue;
      const [cx, cy] = [((q.x + 1) / 2) * innerWidth, ((1 - q.y) / 2) * innerHeight];
      const spot = [0, -12, 12, -30, 30, -60, 60, -90, -120].flatMap((dy) => [0, -12, 12, -30, 30, -60, 60].map((dx) => [cx + dx, cy + dy])).find(([x, y]) => {
        if (document.elementFromPoint(x, y)?.tagName !== 'CANVAS') return false;
        p0.aim(x, y);
        return p0.pick(0, targets)?.key === t.key;
      });
      if (spot) tags.push({ name: t.name, pin: false, x: spot[0], y: spot[1] });
    }
    const big = [...document.querySelectorAll('.mooblox-prompt:not([hidden]):not(.aside) .mooblox-prompt-go')].filter((e) => e.offsetParent !== null);
    const r = big[0]?.getBoundingClientRect();
    const go = r && { text: big[0].querySelector('span').innerText.replace(/\n/g, ' '), locked: big[0].getAttribute('aria-disabled') === 'true', count: big.length, x: r.x + r.width / 2, y: r.y + r.height / 2 };
    const k = [...document.querySelectorAll('.skip-trip')].find((e) => e.offsetParent !== null)?.getBoundingClientRect();
    const skip = k && { x: k.x + k.width / 2, y: k.y + k.height / 2 };
    return { skip, course: m.view?.world?.courseId ?? 0, mode: m.mode, x: p?.x ?? 0, z: p?.z ?? 0, panel, tags, go };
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
/** Turns the view a little, as a drag does. */
const turn = async () => {
  const [y, a, b] = [size.height * 0.3, size.width * 0.7, size.width * 0.35];
  if (touch) {
    const cdp = await ctx.newCDPSession(page);
    const finger = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await finger('touchStart', a);
    for (let k = 1; k <= 6; k++) await finger('touchMove', a + ((b - a) * k) / 6);
    await finger('touchEnd');
    return;
  }
  await page.mouse.move(a, y);
  await page.mouse.down();
  await page.mouse.move(b, y, { steps: 6 });
  await page.mouse.up();
};
/** One leg: presses the big button when it says `button`, else the pin or the thing named `tag`, looking round for it, until `done`. */
const leg = async (what, { button, tag }, done) => {
  let looked = 0;
  let pressed = 0;
  for (let step = 0; step < 40; step++) {
    const s = await state();
    if (done(s)) break;
    if (s.go?.count > 1) check('one big button at a time', false, `${s.go.count}`);
    const t = s.go && !s.go.locked && button?.test(s.go.text) ? s.go : s.tags.find((g) => tag.test(g.name) && g.x > 0 && g.x < size.width);
    if (!t || pressed > 8) {
      if (++looked > 14) break;
      await turn();
      await wait(700);
      continue;
    }
    pressed++;
    say(`${touch ? 'taps' : 'clicks'} ${t.text ? `the button "${t.text}"` : `the ${t.pin ? 'pin over' : 'body of'} "${t.name}"`}, ${s.mode}`);
    await shot(what.replace(/\W+/g, '-').slice(0, 28));
    await press(t.x, t.y);
    await wait(600);
    await arrive(s.course);
  }
  const s = await state();
  if (!done(s)) await shot('stuck');
  check(what, done(s), `${s.mode}, button ${s.go?.text ?? 'none'}, in view ${s.tags.map((t) => t.name).join(' / ')}`);
  if (!done(s)) throw new Error(`stopped at: ${what}`);
};
/** The big button is not on the screen. */
const calm = async (where) => {
  const s = await state();
  await shot(where.replace(/\W+/g, '-'));
  check(`no big button ${where}`, !s.go, s.go?.text ?? '');
};
/** The names of the open activities (a label has nothing to open) on the island underfoot, and of the other open islands with one. */
const near = () =>
  page.evaluate(() => {
    const m = window.mooblox;
    const here = m.view.layout.zones[m.view.island - m.view.layout.hubs.length]?.sectionId;
    const open = m.store.world.sections.filter((s) => s.available && s.activities.some((a) => a.available));
    return {
      island: m.view.island,
      acts: open.find((s) => s.id === here)?.activities.filter((a) => a.available && a.modname !== 'label').map((a) => a.name) ?? [],
      isles: open.filter((s) => s.id !== here && m.view.layout.zones.some((z) => z.sectionId === s.id)).map((s) => s.name),
    };
  });
const any = (names) => new RegExp(`^(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`);
/** Stands the kid at the top of the quay, facing the boat: further in, a prop may hide it. */
const quay = async () => {
  await page.evaluate(() => {
    const m = window.mooblox;
    if (m.mode !== 'walk') return;
    const [s, p] = [m.islands[m.view.island], m.ports[m.view.island]];
    const l = Math.hypot(p.x - s.x, p.z - s.z);
    m.player.teleport(p.x - ((p.x - s.x) / l) * 4, p.z - ((p.z - s.z) / l) * 4, Math.atan2(m.boat.x - p.x, m.boat.z - p.z));
  });
  await wait(1500);
};
/** Puts the boat 60 m off the port of the island `name`, facing it: from further out the haze hides an island. */
const offshore = async (name) => {
  await page.evaluate((name) => {
    const m = window.mooblox;
    const id = m.store.world.sections.find((s) => s.name === name).id;
    const i = m.view.layout.hubs.length + m.view.layout.zones.findIndex((z) => z.sectionId === id);
    const [s, p] = [m.islands[i], m.ports[i]];
    const l = Math.hypot(p.x - s.x, p.z - s.z);
    Object.assign(m.boat, { x: p.x + ((p.x - s.x) / l) * 90, z: p.z + ((p.z - s.z) / l) * 90 });
    m.player.camera.yaw = Math.atan2(m.boat.x - p.x, m.boat.z - p.z);
  }, name);
  await wait(2500);
};
/** From the island underfoot by boat to another one, then up to an activity there, and back out of it. */
const trip = async (n) => {
  await quay();
  await leg(`${n}: the boat puts out`, { button: /^(Set sail|Sail to)/, tag: /^Your boat$/ }, (s) => s.mode === 'sail');
  await wait(1500);
  const from = await near();
  if ((await page.evaluate(() => !window.mooblox.autopilot))) {
    await offshore(from.isles[0]);
    await press(size.width * 0.2, size.height * 0.6);
    await wait(2500);
    await calm(`${n} sailing free`);
    await leg(`${n}: an island is chosen from the boat`, { tag: any(from.isles) }, (s) => s.mode !== 'sail' || s.skip);
  }
  const seen = await state();
  if (seen.skip) {
    await shot(`${n}-voyage`);
    check(`${n}: Skip and no big button on the voyage`, !seen.go, seen.go?.text ?? '');
    await press(seen.skip.x, seen.skip.y);
    await wait(2500);
  }
  const at = await near();
  check(`${n}: ashore on another island`, (await state()).mode === 'walk' && at.acts.length > 0, `island ${at.island}`);
  const ashore = (await state()).go?.text ?? '';
  check(`${n}: ashore nothing but the guardians is offered`, !ashore || /guardians/.test(ashore), ashore);
  await leg(`${n}: an activity opens`, { button: new RegExp(`^Open (${any(at.acts).source.slice(2, -2)})$`), tag: any(at.acts) }, (s) => s.panel);
  await wait(2000);
  await shot(`${n}-activity`);
  await page.evaluate(() => document.activeElement?.blur?.());
  await page.keyboard.press('Escape');
  await wait(1500);
  const back = await state();
  check(`${n}: at the activity its button shows`, !back.panel && /^Open/.test(back.go?.text ?? ''), back.go?.text ?? 'none');
  await shot(`${n}-at-activity`);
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
  if (rig !== 'keys' && part !== 'course') {
    await calm('in the Lobby');
    // The start faces the town: the kid turns to the board beside it, then presses the board itself.
    await page.evaluate(() => {
      const { player, pointing } = window.mooblox;
      const p = player.body.position, t = pointing.target('fixture:Departure board');
      player.teleport(p.x, p.z, Math.atan2(t.x - p.x, t.z - p.z));
    });
    await wait(1200);
    const board = await page.evaluate(() => {
      const m = window.mooblox;
      const t = m.pointing.target('fixture:Departure board');
      const p = m.player.body.position.clone().set(t.x, t.y, t.z).project(m.view.stage.camera);
      return { x: Math.min(innerWidth - 14, ((p.x + 1) / 2) * innerWidth), y: ((1 - p.y) / 2) * innerHeight };
    });
    say(`presses the board at ${board.x.toFixed(0)}, ${board.y.toFixed(0)}`);
    await press(board.x, board.y);
    await wait(700);
    await shot('board-pressed');
    await arrive(lobby);
    check('a press on the board opens it', (await state()).panel);
    const at = await page.evaluate((name) => {
      const row = [...document.querySelectorAll('.mooblox-panel-backdrop button')].filter((b) => b.textContent.trim() === 'Pick');
      const r = (row.find((b) => b.parentElement.parentElement.textContent.includes(name) || b.parentElement.textContent.includes(name)) ?? row[0])?.getBoundingClientRect();
      return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, name);
    await shot('board');
    if (at) await press(at.x, at.y);
    await wait(1500);
    if ((await state()).panel) await page.keyboard.press('Escape');
    await wait(1500);
    await leg('the Lobby leads to a course', { button: /^Sail to/, tag: new RegExp(name.slice(0, 12).replace(/[^\w ]/g, '.'), 'i') }, (s) => s.course > 0 && s.course !== lobby);
  }
  if ((await state()).course !== course) await page.goto(`${live}/local/mooblox/play.php?id=${course}`);
  await ready();
  check('the choice is still there after a load', await page.evaluate((id) => document.querySelector(`.mooblox-settings-moves [data-choice="${id}"]`)?.getAttribute('aria-pressed') === 'true', mine));
  await wait(3000);
  if (rig !== 'keys' && part !== 'lobby') {
    await trip('first');
    await trip('second');
  }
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
    // The choice is stored: left on "Only WASD", the next check's clicks would do nothing.
    await choose('mouse');
  }
} catch (e) {
  check('runs to the end', false, String(e).split('\n')[0]);
  await shot('stopped').catch(() => undefined);
}
const last = await state().catch(() => null);
if (last) say(`ends in course ${last.course}, ${last.mode}`);
check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
process.exit(ok ? 0 : 1);
