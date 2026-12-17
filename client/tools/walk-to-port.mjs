// A Book pick for another island walks the kid to its own port, then boards (T2737), on a live course:
// node tools/walk-to-port.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--rigs medium,low] [--dist <dir>] [--strip <dir>]
// From the start and then from every island in turn (each reached by Skip, so the kid stands by an activity), it picks an activity
// on the next island: every frame until boarding stays a walk (no jump), boarding happens on the port's step, the boat sails.
// Once per rig a movement key during the walk takes control back (no boarding), and picking again walks again. Writes results.json.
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
const strip = flag('--strip', '');
const rigs = flag('--rigs', 'medium,low').split(',');
if (!out || !live || !user) {
  console.error('usage: node tools/walk-to-port.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--rigs medium,low] [--dist dir] [--strip dir]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
if (strip) mkdirSync(strip, { recursive: true });
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const TYPES = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webm': 'audio/webm', '.m4a': 'audio/mp4', '.wasm': 'application/wasm' };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = {};
const play = `${live}/local/mooblox/play.php?id=${course}`;
const ready = (page) => page.waitForFunction(() => window.mooblox?.view && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 120000 });
const settle = (page, ms) => page.waitForTimeout(ms);
const heapMb = (page) => page.evaluate(() => +(performance.memory.usedJSHeapSize / 1048576).toFixed(1));

/** In-page: the islands with an open activity: island index, section name and its last open activity. */
function islands() {
  const m = window.mooblox;
  const { hubs, zones } = m.view.layout;
  return zones
    .map((z, i) => {
      const sec = m.store.world.sections.find((s) => s.id === z.sectionId);
      const act = sec?.available ? sec.activities.filter((a) => a.available).at(-1) : null;
      return act ? { island: hubs.length + i, section: sec.name, id: act.id, name: act.name } : null;
    })
    .filter(Boolean);
}

/** In-page: picks `id` (as the Book's Go there does) and records the kid every frame until boarding, a timeout or `stopAfter` ms. */
function pick({ id, stopAfter }) {
  const m = window.mooblox;
  const plot = m.view.layout.zones.flatMap((z) => z.plots).find((p) => p.activityId === id);
  const from = m.view.island;
  const step = m.ports[from].step;
  const samples = [];
  const p = m.player.body.position;
  samples.push({ t: performance.now(), x: p.x, z: p.z, mode: m.mode });
  const ok = m.view.travel(plot);
  return new Promise((done) => {
    const t0 = performance.now();
    const tick = () => {
      const q = m.player.body.position;
      samples.push({ t: performance.now(), x: q.x, z: q.z, mode: m.mode, guided: m.player.guided.active });
      const end = m.mode !== 'walk' || performance.now() - t0 > (stopAfter ?? 120000) || (!m.player.guided.active && performance.now() - t0 > 1500);
      if (end) done({ ok, from, step: { x: step.x, z: step.z }, samples });
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/** The walk's verdict from its frame samples: the longest jump between frames (beyond run speed), metres walked, the boarding spot's distance to the step. */
function judge(r) {
  const walk = r.samples.filter((s) => s.mode === 'walk');
  if (walk.length < 2) return { jump: 0, metres: 0, seconds: 0, boarded: false, atStep: Infinity, startStep: 0, frames: walk.length };
  let jump = 0;
  let metres = 0;
  for (let k = 1; k < walk.length; k++) {
    const d = Math.hypot(walk[k].x - walk[k - 1].x, walk[k].z - walk[k - 1].z);
    metres += d;
    jump = Math.max(jump, d - 12 * ((walk[k].t - walk[k - 1].t) / 1000));
  }
  const last = walk.at(-1);
  const boarded = r.samples.at(-1).mode === 'board';
  const atStep = last ? Math.hypot(last.x - r.step.x, last.z - r.step.z) : Infinity;
  const startStep = Math.hypot(walk[0].x - r.step.x, walk[0].z - r.step.z);
  return { jump: +jump.toFixed(2), metres: +metres.toFixed(1), seconds: +((last.t - walk[0].t) / 1000).toFixed(1), boarded, atStep: +atStep.toFixed(2), startStep: +startStep.toFixed(1), frames: walk.length };
}

async function rig(name) {
  const checks = [];
  const errors = [];
  const check = (what, ok, detail = '') => {
    checks.push({ what, ok: !!ok, detail });
    console.log(`${name} ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
  };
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
  await page.goto(`${live}/login/index.php`);
  await page.fill('#username', user);
  await page.fill('#password', password);
  await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  await page.goto(play);
  await ready(page);
  await settle(page, 4000);
  const list = await page.evaluate(islands);
  const walks = [];
  let peak = 0;
  // Departs from the start, then from each island in turn, to the next one (the last back to the first).
  for (let k = 0; k <= list.length; k++) {
    const to = list[k % list.length];
    const here = await page.evaluate(() => window.mooblox.view.island);
    if (to.island === here) continue;
    if (k === 1) {
      // Cancel: a movement key mid-walk takes control back and nothing boards; picking again walks again.
      const c = page.evaluate(pick, { id: to.id, stopAfter: 6000 });
      await settle(page, 1500);
      await page.keyboard.down('KeyW');
      await settle(page, 300);
      await page.keyboard.up('KeyW');
      const r = await c;
      await settle(page, 2500);
      const after = await page.evaluate(() => ({ mode: window.mooblox.mode, guided: window.mooblox.player.guided.active }));
      check(`a movement key mid-walk takes control back (island ${here})`, r.samples.at(-1).mode === 'walk' && after.mode === 'walk' && !after.guided, `mode ${after.mode}, guided ${after.guided}`);
    }
    const shots = strip && name === 'medium' && here === 4;
    const run = page.evaluate(pick, { id: to.id, stopAfter: null });
    if (shots) {
      for (const [n, ms] of [[1, 400], [2, 1500], [3, 1500]]) {
        await settle(page, ms);
        await page.screenshot({ path: join(strip, `walk-${n}.png`) });
      }
    }
    const r = await run;
    const j = judge(r);
    if (shots) await page.screenshot({ path: join(strip, 'walk-4-board.png') });
    walks.push({ from: here, to: to.island, ...j });
    check(`island ${here} -> ${to.section}: walks to its port and boards on the step`, r.ok && j.boarded && j.jump < 3 && j.atStep < 1.2 && (j.startStep < 3 || j.metres > j.startStep * 0.8), `${j.metres} m in ${j.seconds} s over ${j.frames} frames, longest jump past run speed ${j.jump} m, boarded ${j.atStep} m from the step`);
    await page.waitForFunction(() => window.mooblox.mode === 'sail', null, { timeout: 20000 }).catch(() => undefined);
    const sailing = await page.evaluate(() => window.mooblox.mode);
    check(`island ${here}: the boat sails`, sailing === 'sail', sailing);
    await settle(page, 1200);
    await page.keyboard.press('KeyE');
    await page.waitForFunction((i) => window.mooblox.mode === 'walk' && window.mooblox.view.island === i, to.island, { timeout: 30000 }).catch(() => undefined);
    await settle(page, 1500);
    peak = Math.max(peak, await heapMb(page));
    if (peak > 2048) {
      check('tab heap under 2 GB', false, `${peak} MB`);
      break;
    }
  }
  results[name] = { walks, heapMb: peak, islands: list.length };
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
