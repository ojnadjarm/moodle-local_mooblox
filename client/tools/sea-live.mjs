// The sea on a live course: node tools/sea-live.mjs <outdir> --live <site> --user <u> --password <pw> [--course 90] [--rigs medium,low] [--dist <dir>]
// Per rig: sea loads (no bridges, one hub port), an island activity opens, board at the hub and sail, dock at the first section
// island, chart (M), logbook (J), flag (boatyard, saved), reload keeps progress, ?seademo=1; heap + GPU MB; shots. `--dist` serves
// a local client build instead of the site's (before a deploy). Writes results.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { loadChromium, noPointerLock } from './playwright.mjs';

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
/** `--quick`: layout shots only (start, afloat, chart, logbook, boatyard). */
const quick = process.argv.includes('--quick');
if (!out || !live || !user) {
  console.error('usage: node tools/sea-live.mjs <outdir> --live <site> --user <u> --password <pw> [--course 90] [--rigs medium,low] [--dist dir]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const TYPES = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webm': 'audio/webm', '.m4a': 'audio/mp4', '.wasm': 'application/wasm' };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = {};
const play = `${live}/local/mooblox/play.php?id=${course}`;

const ready = (page) => page.waitForFunction(() => window.mooblox?.view && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 120000 });
const unlock = (page) => page.evaluate(() => document.exitPointerLock());
const press = async (page, key) => {
  await page.keyboard.press(key);
  await unlock(page);
};
const settle = (page, ms) => page.waitForTimeout(ms);
const config = (page) => page.evaluate(() => JSON.parse(document.getElementById('mooblox-config').textContent));

/** In-page: heap and the GPU estimate of sea-perf (geometry, textures, canvas, shadow map). */
function memory() {
  const v = window.mooblox;
  const r = v.stage.renderer;
  const geos = new Set();
  const textures = new Set();
  v.stage.scene.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    for (const m of [o.material].flat()) if (m?.map) textures.add(m.map);
  });
  let bytes = 0;
  for (const g of geos) {
    for (const a of Object.values(g.attributes)) bytes += a.array?.byteLength ?? a.count * a.itemSize * 4;
    if (g.index) bytes += g.index.array.byteLength;
  }
  for (const t of textures) if (t.image?.width) bytes += t.image.width * t.image.height * 4 * 1.33;
  const samples = r.getContext().getContextAttributes().antialias ? 4 : 1;
  const shadow = v.stage.sun.castShadow ? v.stage.sun.shadow.mapSize.x : 0;
  bytes += r.domElement.width * r.domElement.height * 8 * samples + shadow * shadow * 4;
  return { heapMb: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), gpuMb: +(bytes / 1048576).toFixed(1) };
}

/** Walks onto the hub port's step, boards (E) and sails ahead (W) for a few seconds. */
async function castOff(page) {
  const step = await page.evaluate(() => {
    const m = window.mooblox;
    const h = m.ports[0];
    m.player.teleport(h.step.x - Math.sin(h.yaw) * 8, h.step.z - Math.cos(h.yaw) * 8, h.yaw);
    return { x: h.step.x, z: h.step.z };
  });
  await settle(page, 1500);
  // The boat is offered only to a child who walked up to it.
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => [...document.querySelectorAll('.mooblox-prompt')].some((e) => e.offsetParent), null, { timeout: 8000 }).catch(() => {});
  await page.keyboard.up('KeyW');
  await press(page, 'KeyE');
  await settle(page, 4500);
  const cast = await page.evaluate(() => ({ mode: window.mooblox.mode, x: window.mooblox.boat.x, z: window.mooblox.boat.z }));
  await page.keyboard.down('KeyW');
  await settle(page, 3500);
  await page.keyboard.up('KeyW');
  await unlock(page);
  return { step, cast };
}

async function rig(name) {
  const checks = [];
  const errors = [];
  const check = (what, ok, detail = '') => {
    checks.push({ what, ok: !!ok, detail });
    console.log(`${name} ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
  };
  const shot = (page, label) => page.screenshot({ path: join(out, `${name}-${label}.png`) });
  const ctx = await browser.newContext({ ...RIGS[name], deviceScaleFactor: 1 });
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
  page.on('pageerror', (e) => errors.push(e.message));
  // The Moodle login page's own theme errors are the site's, not the game's.
  page.on('console', (m) => m.type() === 'error' && !page.url().includes('/login/') && errors.push(`${m.text().slice(0, 300)} ${m.location().url}`.trim()));
  await page.goto(`${live}/login/index.php`);
  await page.fill('#username', user);
  await page.fill('#password', password);
  await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);

  // 1. The sea loads on the course.
  await page.goto(play);
  await ready(page);
  await settle(page, 5000);
  const boot = await page.evaluate(() => ({ mode: window.mooblox.mode, built: window.mooblox.built, islands: window.mooblox.islands.length, sections: window.mooblox.view.world.sections.length }));
  check('sea world loads', boot.mode === 'walk' && boot.built.bridgeParts === 0 && boot.built.hubPorts === 1 && boot.built.ports === boot.islands, JSON.stringify(boot.built));
  await shot(page, '1-start');

  if (quick) {
    await page.evaluate(() => {
      const h = window.mooblox.ports[0];
      (typeof window.mooblox.place === 'function' ? window.mooblox.place : Object.getPrototypeOf(window.mooblox).place)(h.mouth.x + Math.sin(h.mouth.yaw) * 30, h.mouth.z + Math.cos(h.mouth.yaw) * 30, h.mouth.yaw);
    });
    await settle(page, 3000);
    await shot(page, 'q-sail');
    for (const [key, label] of [['KeyM', 'q-chart'], ['KeyJ', 'q-logbook'], ['', 'q-yard']]) {
      if (key) await press(page, key);
      else await page.evaluate(() => window.mooblox.openYard(true));
      await settle(page, 1200);
      await shot(page, label);
      if (!key) await page.keyboard.press('Escape');
      else await press(page, key);
      await settle(page, 600);
    }
    results[name] = { checks, errors, memory: await page.evaluate(memory) };
    await ctx.close();
    return;
  }

  // 2. An activity on a section island opens (the book's Go there carries the kid across).
  const opened = await page.evaluate(async () => {
    const m = window.mooblox;
    const world = m.view.world;
    const acts = world.sections.filter((s) => s.number > 0 && s.available).flatMap((s) => s.activities).filter((a) => a.available);
    const target = acts.find((a) => a.modname === 'page') ?? acts[0];
    if (!target) return { ok: false };
    const went = m.view.travel(m.view.layout.zones.flatMap((z) => z.plots).find((p) => p.activityId === target.id));
    // Another island's activity walks to the port and sails first (T2737).
    for (let t = 0; t < 120 && m.interaction.nearId !== target.id; t++) await new Promise((r) => setTimeout(r, 500));
    await new Promise((r) => setTimeout(r, 500));
    const near = m.interaction.nearId;
    void m.interaction.openCurrent();
    await new Promise((r) => setTimeout(r, 3000));
    const shown = [...document.querySelectorAll('.mooblox-panel-backdrop')].some((b) => !b.hidden);
    return { ok: went === true && near === target.id && shown, name: target.name, island: m.view.island, near, went };
  });
  await shot(page, '2-activity');
  check('an activity on an island opens', opened.ok, `${opened.name} on island ${opened.island}, near ${opened.near}, went ${opened.went}`);
  await page.keyboard.press('Escape');
  await settle(page, 1500);

  // 3. Back at the hub: board, cast off, sail; then dock at the first section island.
  await page.goto(play);
  await ready(page);
  await settle(page, 3000);
  const { step, cast } = await castOff(page);
  const sailed = await page.evaluate(() => ({ mode: window.mooblox.mode, x: window.mooblox.boat.x, z: window.mooblox.boat.z }));
  await shot(page, '3-sail');
  const metres = Math.hypot(sailed.x - cast.x, sailed.z - cast.z);
  check('boards at the hub port and sails', cast.mode === 'sail' && metres > 5, `${cast.mode}, ${metres.toFixed(1)} m under sail; step ${step.x.toFixed(0)},${step.z.toFixed(0)}`);
  const target = await page.evaluate(() => {
    const m = window.mooblox;
    const i = m.islands.findIndex((s) => s.section && s.section.number > 0 && s.section.available && !s.awake);
    const k = i >= 0 ? i : m.islands.findIndex((s) => s.section && s.section.number > 0);
    const h = m.ports[k];
    (typeof m.place === 'function' ? m.place : Object.getPrototypeOf(m).place)(h.mouth.x + Math.sin(h.mouth.yaw) * 6, h.mouth.z + Math.cos(h.mouth.yaw) * 6, h.mouth.yaw + Math.PI);
    return { island: k, section: m.islands[k].section.id, name: m.islands[k].section.name };
  });
  await settle(page, 2500);
  const offer = await page.evaluate(() => [...document.querySelectorAll('.mooblox-prompt')].filter((p) => !p.hidden).map((p) => p.textContent).join(' | '));
  await press(page, 'KeyE');
  await page.waitForFunction(() => window.mooblox.mode === 'walk', null, { timeout: 30000 }).catch(() => undefined);
  await settle(page, 6000);
  const landed = await page.evaluate((k) => ({ mode: window.mooblox.mode, island: window.mooblox.view.island, awake: window.mooblox.islands[k].awake }), target.island);
  await shot(page, '4-landed');
  check('sails into the next island and goes ashore', landed.mode === 'walk' && landed.island === target.island, `${target.name}: offer "${offer}", awake ${landed.awake}`);
  results[name] = { memory: await page.evaluate(memory) };

  // 4. Chart and logbook.
  await press(page, 'KeyM');
  await settle(page, 1200);
  const chart = await page.evaluate(() => document.querySelector('.mooblox-sea-map')?.style.pointerEvents === '');
  await shot(page, '5-chart');
  check('M opens the chart', chart);
  await press(page, 'KeyM');
  await press(page, 'KeyJ');
  await settle(page, 800);
  const log = await page.evaluate(() => ({ open: !document.querySelector('.mooblox-logbook')?.hidden, text: document.querySelector('.mooblox-logbook')?.textContent ?? '' }));
  await shot(page, '6-logbook');
  check('J opens the logbook with the docked port', log.open && log.text.includes(target.name), log.open ? 'open' : 'closed');
  await press(page, 'KeyJ');

  // 5. The flag: the boatyard paints the boat and saves it.
  await press(page, 'KeyY');
  await settle(page, 400);
  check('Y opens nothing: the boatyard is a place to go to', await page.evaluate(() => document.querySelector('.mooblox-yard')?.hidden !== false));
  await page.evaluate(() => window.mooblox.openYard(true));
  await settle(page, 800);
  const yardOpen = await page.evaluate(() => !document.querySelector('.mooblox-yard')?.hidden);
  await page.evaluate(() => {
    const tab = [...document.querySelectorAll('.mooblox-yard button')].find((b) => b.textContent.trim() === 'Boat');
    tab?.click();
  });
  await settle(page, 300);
  const picked = await page.evaluate(() => {
    const sw = [...document.querySelectorAll('.mooblox-yard button.sw')].find((b) => b.getAttribute('aria-pressed') !== 'true' && /^Hull/.test(b.getAttribute('aria-label') ?? b.title ?? ''));
    sw?.click();
    return sw?.getAttribute('aria-label') ?? sw?.title ?? '';
  });
  await shot(page, '7-yard');
  await page.keyboard.press('Escape');
  check('the boatyard paints flag and boat', yardOpen && picked !== '', picked);
  await settle(page, 2500);

  // 6. Reload keeps the progress (server-side preferences).
  await page.reload();
  await ready(page);
  await settle(page, 3000);
  const kept = await page.evaluate((k) => {
    const c = JSON.parse(document.getElementById('mooblox-config').textContent);
    return { boat: c.boat ?? '', sea: c.sea ?? '', awake: window.mooblox.islands[k].awake };
  }, target.island);
  const sea = (() => {
    try {
      return JSON.parse(kept.sea || '{}');
    } catch {
      return {};
    }
  })();
  const memo = sea[`mooblox-sea-${course}`] ?? {};
  const book = sea[`mooblox-sea-log-${course}`] ?? {};
  const docked = (book.entries ?? []).some((e) => e.kind === 'arrive' && e.name === target.name);
  check('reload keeps progress (island awake, docked port in the log, boat)', kept.awake && (memo.awake ?? []).includes(target.section) && docked && kept.boat.includes((picked.split(' ').pop() ?? '#').replace('#', '')), `awake ${kept.awake}, log ${(book.entries ?? []).length}, boat ${kept.boat.slice(0, 24)}`);

  // 7. The Demo.
  await page.goto(`${play}&seademo=1`);
  await ready(page);
  await settle(page, 3000);
  await castOff(page);
  await settle(page, 9000);
  const demo = await page.evaluate(() => window.mooblox.show);
  await shot(page, '8-demo');
  check('?seademo=1 runs the Demo', demo.demo !== null && (demo.demo.phase === 'show' || demo.sky !== null || demo.sea !== null || demo.demo.index > 0), JSON.stringify(demo));

  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' / '));
  results[name] = { ...results[name], checks, errors };
  await ctx.close();
}

try {
  for (const r of rigs) await rig(r);
} finally {
  await browser.close();
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
}
const all = Object.values(results).flatMap((r) => r.checks ?? []);
console.log(`${all.filter((c) => c.ok).length}/${all.length} checks`);
process.exit(all.every((c) => c.ok) ? 0 : 1);
