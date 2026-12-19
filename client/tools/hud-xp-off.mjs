// HUD with XP off on a live course (as a student): node tools/hud-xp-off.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--rigs medium,low] [--dist <dir>]
// Per rig and sea memory (none: no finds yet; some: 2 fish caught, 3 things spotted), served in place of the stored one, saves blocked:
// ready (no finds: nothing shows), island, boat, chart, logbook and a new catch (the pill pops); fails when a counter shows 0 or a star/gem/chest counter shows, or a HUD box overlaps
// another (Book, finds, rewards, hub, sound, avatar, next strip, sea buttons, touch stick and jump). Writes results.json and shots.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { loadChromium } from './playwright.mjs';

const out = process.argv[2];
const flag = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const live = flag('--live', '');
const user = flag('--user', '');
const password = flag('--password', process.env.MOOBLOX_PASSWORD ?? '');
const course = flag('--course', '90');
const dist = flag('--dist', '');
const rigs = flag('--rigs', 'medium,low').split(',');
if (!out || !live || !user) {
  console.error('usage: node tools/hud-xp-off.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--rigs medium,low] [--dist dir]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const TYPES = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webm': 'audio/webm', '.m4a': 'audio/mp4', '.wasm': 'application/wasm' };
const MEMORY = {
  none: {},
  some: {
    [`mooblox-sea-${course}`]: { awake: [], lit: [], hauled: [], taken: [], counts: { fish: 2 } },
    [`mooblox-sea-log-${course}`]: { entries: [{ kind: 'spot', name: 'Dolphins' }, { kind: 'spot', name: 'Turtle' }, { kind: 'spot', name: 'Whale' }, { kind: 'catch', name: 'Sunfish', size: 30 }] },
  },
};
const HUD = ['.mooblox-hud-book', '.mooblox-hud-rewards', '.mooblox-hud-hub', '.mooblox-sound', '.mooblox-hud-avatar', '.mooblox-next .strip', '.mooblox-sea-hud .tools', '.mooblox-sea-hud .count', '.mooblox-sea-hud .finds', '.mooblox-stick', '.mooblox-jump'];
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = {};
const play = `${live}/local/mooblox/play.php?id=${course}`;
const settle = (page, ms) => page.waitForTimeout(ms);

/** In-page: the visible HUD boxes, the counters' texts, and every pair of boxes that overlap. */
function audit(selectors) {
  const shown = (el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0 && r.width > 0 && r.height > 0 && !el.closest('[hidden]');
  };
  const boxes = [];
  for (const sel of selectors) for (const el of document.querySelectorAll(sel)) if (shown(el)) boxes.push({ sel, r: el.getBoundingClientRect(), el });
  const overlaps = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i].r;
      const b = boxes[j].r;
      if (boxes[i].el.contains(boxes[j].el) || boxes[j].el.contains(boxes[i].el)) continue;
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) overlaps.push(`${boxes[i].sel} x ${boxes[j].sel}`);
    }
  }
  const counters = [...document.querySelectorAll('.mooblox-sea-hud .count, .mooblox-sea-hud .finds [data-id]')].filter(shown).map((c) => ({ id: c.dataset['id'] ?? c.title, text: c.textContent.trim() }));
  return { boxes: boxes.map((b) => `${b.sel} ${Math.round(b.r.left)},${Math.round(b.r.top)} ${Math.round(b.r.width)}x${Math.round(b.r.height)}`), overlaps, counters };
}

/** In-page: heap after a GC, MB. */
const heap = () => {
  window.gc?.();
  return +(performance.memory.usedJSHeapSize / 1048576).toFixed(1);
};

async function rig(name, memory) {
  const checks = [];
  const errors = [];
  const label = `${name}-${memory}`;
  const check = (what, ok, detail = '') => {
    checks.push({ what, ok: !!ok, detail });
    console.log(`${label} ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
  };
  const ctx = await browser.newContext({ ...RIGS[name], deviceScaleFactor: 1 });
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
  // The page gets this probe's sea memory; nothing it saves reaches the student's preferences.
  await ctx.route('**/local/mooblox/play.php?*', async (route) => {
    const res = await route.fetch();
    const unescape = (t) => t.replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
    const escape = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const body = (await res.text()).replace(/(<div id="mooblox-config" hidden>)([\s\S]*?)(<\/div>)/, (_, a, json, b) => {
      const config = JSON.parse(unescape(json));
      config.sea = JSON.stringify(MEMORY[memory]);
      return a + escape(JSON.stringify(config)) + b;
    });
    route.fulfill({ response: res, body });
  });
  await ctx.route('**/lib/ajax/service.php*', (route) => {
    if (route.request().postData()?.includes('core_user_update_user_preferences')) route.fulfill({ contentType: 'application/json', body: '[{"error":false,"data":{"saved":[],"warnings":[]}}]' });
    else route.continue();
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => errors.push(`request failed: ${r.url().slice(0, 120)}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  await page.goto(`${live}/login/index.php`);
  await page.fill('#username', user);
  await page.fill('#password', password);
  await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
  // The login page's own errors (its background image) are the site's, not the world's.
  errors.length = 0;
  await page.goto(play);
  await page.waitForFunction(() => window.mooblox?.view && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 120000 });
  // Checked at once: a sighting from the shore in the next seconds is a real first find.
  const first = await page.evaluate(audit, HUD);
  if (memory === 'none') {
    // A count may only be a find the logbook wrote this visit (a turtle seen from the shore while the world loaded).
    const logged = await page.evaluate(() => {
      window.mooblox.openJournal(true);
      const lines = [...document.querySelectorAll('.mooblox-logbook .line')].map((l) => l.textContent.trim());
      window.mooblox.openJournal(false);
      return { spot: lines.filter((l) => l.startsWith('Spotted')).length, fish: lines.filter((l) => l.startsWith('Caught')).length };
    });
    const real = first.counters.every((c) => Number(c.text) === logged[c.id]);
    check('ready: nothing before the first find', real && (first.counters.length > 0) === first.boxes.some((b) => b.includes('.finds')), `${first.counters.map((c) => `${c.id}=${c.text}`).join(',') || 'none shown'}; logged ${JSON.stringify(logged)}`);
  }
  await settle(page, 6000);
  const rewardsOn = await page.evaluate(() => !!window.mooblox.rewards?.store?.rewards?.enabled);
  check('course has rewards off', !rewardsOn);
  const states = {};
  const look = async (state) => {
    await page.evaluate(() => document.exitPointerLock());
    await settle(page, 1200);
    await page.screenshot({ path: join(out, `${label}-${state}.png`) });
    const a = await page.evaluate(audit, HUD);
    states[state] = a;
    const zero = a.counters.filter((c) => /(^|\D)0$/.test(c.text));
    const xp = a.counters.filter((c) => ['star', 'gem', 'chest'].includes(c.id));
    check(`${state}: no counter shows 0`, zero.length === 0, zero.map((c) => c.id).join(','));
    check(`${state}: no star/gem/chest counter`, xp.length === 0, xp.map((c) => c.id).join(','));
    check(`${state}: no HUD overlap`, a.overlaps.length === 0, a.overlaps.join('; '));
    if (memory === 'some' && state !== 'chart' && state !== 'logbook') check(`${state}: finds shown`, a.counters.length > 0, a.counters.map((c) => `${c.id}=${c.text}`).join(','));
  };
  await look('island');
  await page.evaluate(() => {
    const h = window.mooblox.ports[0];
    (typeof window.mooblox.place === 'function' ? window.mooblox.place : Object.getPrototypeOf(window.mooblox).place)(h.mouth.x + Math.sin(h.mouth.yaw) * 30, h.mouth.z + Math.cos(h.mouth.yaw) * 30, h.mouth.yaw);
  });
  await settle(page, 3000);
  check('afloat', await page.evaluate(() => window.mooblox.mode === 'sail'));
  await look('boat');
  await page.evaluate(() => window.mooblox.openMap(true));
  await look('chart');
  await page.evaluate(() => window.mooblox.openMap(false));
  await page.evaluate(() => window.mooblox.openJournal(true));
  await look('logbook');
  await page.evaluate(() => window.mooblox.openJournal(false));
  // A new catch: the pill shows it and pops.
  const caught = await page.evaluate(() => {
    const before = document.querySelector('.mooblox-sea-hud .finds [data-id="fish"] b')?.textContent ?? '';
    window.mooblox.events.emit({ kind: 'catch', fish: 'Probe fish', size: 12 });
    const pill = document.querySelector('.mooblox-sea-hud .finds');
    return { before, after: pill.querySelector('[data-id="fish"] b').textContent, pop: pill.classList.contains('pop'), shown: !pill.hidden };
  });
  check('new find: pill shows it and pops', caught.shown && caught.pop && Number(caught.after) === Number(caught.before || 0) + 1, JSON.stringify(caught));
  await settle(page, 150);
  await page.screenshot({ path: join(out, `${label}-pop.png`) });
  const mb = await page.evaluate(heap);
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  results[label] = { checks, states, heapMb: mb, errors };
  await ctx.close();
}

for (const name of rigs) for (const memory of Object.keys(MEMORY)) await rig(name, memory);
await browser.close();
writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
const failed = Object.values(results).flatMap((r) => r.checks.filter((c) => !c.ok));
console.log(`${failed.length ? 'FAIL' : 'PASS'} ${Object.values(results).flatMap((r) => r.checks).length - failed.length}/${Object.values(results).flatMap((r) => r.checks).length}`);
process.exit(failed.length ? 1 : 0);
