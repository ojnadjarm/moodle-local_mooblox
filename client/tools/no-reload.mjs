// No reload on a completion (T2806), live on the sandbox as the Path flow student: node tools/no-reload.mjs <outdir> --live <site>
//   --user agent-fx-path --password <pw> --course <Voyage 1 id> [--rigs medium,low] [--steps unlock,shape] [--fixtures <sandbox-fixtures>]
// Needs the sandbox fixture (tools/sandbox-fixtures, enrol lock). A window marker set before each change must survive it.
// unlock: ticking "Finish voyage 1" in the world opens its "Treasure cove" island (its activities appear) and finishes the
//   course (Voyage 2 opens, Sail on): the page never reloads, the kid stays put, the island's activity stands, memory stays flat.
// shape: an open section added to the course (--bonus=add) and taken away again: a new island, then one less, no page reload.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadChromium, noPointerLock } from './playwright.mjs';

const args = process.argv.slice(2);
const out = args[0];
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const live = flag('--live', '');
const user = flag('--user', '');
const password = flag('--password', process.env.MOOBLOX_PASSWORD ?? '');
const course = Number(flag('--course', 0));
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
const steps = flag('--steps', 'unlock,shape').split(',').filter(Boolean);
const fixtures = flag('--fixtures', join(dirname(fileURLToPath(import.meta.url)), '../../tools/sandbox-fixtures/sandbox-fixtures'));
if (!out || !live || !user || !course) {
  console.error('usage: node tools/no-reload.mjs <outdir> --live site --user u --password p --course id [--rigs ..] [--steps ..]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });

const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-domain-blocking-for-3d-apis'] });
const results = { checks: [], memory: {} };
let fails = 0;
const check = (name, ok, detail = '') => {
  results.checks.push({ name, ok: !!ok, detail });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};
const settle = (page, ms) => page.waitForTimeout(ms);
const fixture = (...a) => execFileSync(fixtures, a, { stdio: ['ignore', 'ignore', 'inherit'] });

async function context(rig) {
  const ctx = await browser.newContext({ deviceScaleFactor: 1, ...RIGS[rig] });
  await noPointerLock(ctx);
  const page = await ctx.newPage();
  await page.goto(`${live}/login/index.php`);
  await page.fill('#username', user);
  await page.fill('#password', password);
  await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
  await page.close();
  return ctx;
}

async function world(ctx, errors) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  let loads = 0;
  page.on('load', () => loads++);
  await page.goto(`${live}/local/mooblox/play.php?id=${course}`);
  await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 180000 });
  return { page, loads: () => loads };
}

/** In-page: heap after a full GC plus the scene's GPU estimate (as tools/voyage-beats.mjs), and the renderer's live geometries. */
function memory() {
  window.gc?.();
  const v = window.mooblox;
  const r = v.view.stage.renderer;
  const geos = new Set();
  const textures = new Set();
  v.view.stage.scene.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    for (const m of [o.material].flat()) if (m?.map) textures.add(m.map);
  });
  let bytes = 0;
  for (const g of geos) {
    for (const a of Object.values(g.attributes)) bytes += a.array?.byteLength ?? a.count * a.itemSize * 4;
    if (g.index) bytes += g.index.array.byteLength;
  }
  for (const t of textures) if (t.image?.width) bytes += t.image.width * t.image.height * 4 * 1.33;
  return { mb: +((performance.memory.usedJSHeapSize + bytes) / 1048576).toFixed(1), geometries: r.info.memory.geometries };
}

/** In-page: the marker, where the kid is, the islands and which activities have a prop. */
function snapshot() {
  const v = window.mooblox;
  const p = v.player.body.position;
  const ids = v.store.world.sections.flatMap((s) => s.activities).map((a) => a.id);
  return {
    marker: window.__t2806 ?? null,
    at: { x: p.x, z: p.z },
    mode: v.mode,
    islands: v.islands.map((i) => i.section?.name ?? null),
    activities: v.store.world.sections.flatMap((s) => s.activities).map((a) => a.name),
    props: ids.filter((id) => v.view.props.get(id)).length,
    plots: v.view.layout.zones.flatMap((z) => z.plots).length,
    count: ids.length,
  };
}

/** Ticks the activity named `name` done as the kid, then the world re-reads the course as after an activity closes. */
async function tick(page, name) {
  return page.evaluate(async (n) => {
    const a = window.mooblox.store.world.sections.flatMap((s) => s.activities).find((x) => x.name === n);
    if (!a) return false;
    const url = `${M.cfg.wwwroot}/lib/ajax/service.php?sesskey=${M.cfg.sesskey}&info=core_completion_update_activity_completion_status_manually`;
    const body = JSON.stringify([{ index: 0, methodname: 'core_completion_update_activity_completion_status_manually', args: { cmid: a.id, completed: true } }]);
    const r = await (await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body })).json();
    for (const l of window.mooblox.interaction.closed) l(a);
    return r[0]?.error === false;
  }, name);
}

/** The world re-reads the course (as after any activity closes). */
const reread = (page) => page.evaluate(() => {
  const a = window.mooblox.store.world.sections.flatMap((s) => s.activities)[0];
  for (const l of window.mooblox.interaction.closed) l(a);
});

/** Waits until `ok(snapshot)` holds (or the time is up); null when the page went away. */
async function until(page, ok, ms = 30000) {
  const end = Date.now() + ms;
  for (;;) {
    const s = await page.evaluate(snapshot).catch(() => null);
    if ((s && ok(s)) || Date.now() > end) return s;
    await settle(page, 400);
  }
}

/** Moves the kid a few metres off the start, so staying put means something. */
async function step(page) {
  await page.evaluate(() => {
    const p = window.mooblox.player.body.position;
    window.mooblox.player.teleport(p.x + 3, p.z + 2, 1);
  });
  await settle(page, 800);
}

const shot = (page, name, rig) => page.screenshot({ path: join(out, `${name}-${rig === 'medium' ? 1366 : 400}.png`) });
const moved = (a, b) => Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z);

/** A section unlock and the course finish from one tick: the world updates in place. */
async function unlock(rig) {
  const tag = `${rig} unlock`;
  fixture('--reset-path');
  const ctx = await context(rig);
  const errors = [];
  const { page, loads } = await world(ctx, errors);
  await settle(page, 5000);
  await page.evaluate(() => (window.__t2806 = 'kept'));
  await step(page);
  const before = await page.evaluate(snapshot);
  const mem0 = await page.evaluate(memory);
  check(`${tag}: Treasure cove is locked, no activity of it yet`, !before.activities.includes('Treasure map'), before.activities.join('|'));
  check(`${tag}: the page is ticked in the world`, await tick(page, 'Finish voyage 1'));
  const after = await until(page, (s) => s.activities.includes('Treasure map'));
  check(`${tag}: the page did not reload (marker kept, one load)`, after?.marker === 'kept' && loads() === 1, `marker ${after?.marker} loads ${loads()}`);
  check(`${tag}: Treasure map is in the world`, !!after?.activities.includes('Treasure map'));
  check(`${tag}: every activity has its prop and plot`, after && after.props === after.count && after.plots === after.count, after ? `${after.props}/${after.plots}/${after.count}` : 'gone');
  check(`${tag}: the kid stays put`, after && moved(before, after) < 0.5 && after.mode === before.mode, after ? `${moved(before, after).toFixed(2)} m, ${after.mode}` : 'gone');
  check(`${tag}: the same islands`, after && after.islands.join('|') === before.islands.join('|'), after?.islands.join('|'));
  const told = await page.waitForFunction(() => window.mooblox.unlocks().told.length >= 2, null, { timeout: 30000 }).then(() => true, () => false);
  const p = await page.evaluate(() => window.mooblox.unlocks());
  check(`${tag}: the island, then Sail on, are told`, told && p.told.join('|') === 'Treasure cove|Voyage 2', p.told.join('|'));
  await settle(page, 1500);
  await shot(page, 'course-done', rig);
  const mem1 = await page.evaluate(memory);
  results.memory[rig] = { before: mem0, after: mem1 };
  check(`${tag}: memory flat (MB before/after)`, mem1.mb - mem0.mb < 40 && mem1.mb < 800, `${mem0.mb} -> ${mem1.mb} MB, geometries ${mem0.geometries} -> ${mem1.geometries}`);
  check(`${tag}: still no reload`, (await page.evaluate(() => window.__t2806)) === 'kept' && loads() === 1);
  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

/** The course changes shape (a section added, then taken away): no page reload either way. */
async function shape(rig) {
  const tag = `${rig} shape`;
  fixture('--reset-path', '--bonus=remove');
  const ctx = await context(rig);
  const errors = [];
  const { page, loads } = await world(ctx, errors);
  await settle(page, 5000);
  await page.evaluate(() => (window.__t2806 = 'kept'));
  await step(page);
  const before = await page.evaluate(snapshot);
  fixture('--bonus=add');
  await reread(page);
  const added = await until(page, (s) => s.islands.includes('Bonus bay'), 60000);
  check(`${tag}: a new island for the new section`, !!added?.islands.includes('Bonus bay'), added?.islands.join('|'));
  check(`${tag}: the page did not reload on the new section`, added?.marker === 'kept' && loads() === 1, `marker ${added?.marker} loads ${loads()}`);
  check(`${tag}: the kid stays put`, added && moved(before, added) < 0.5, added ? `${moved(before, added).toFixed(2)} m` : 'gone');
  await shot(page, 'shape-added', rig);
  fixture('--bonus=remove');
  await reread(page);
  const gone = await until(page, (s) => !s.islands.includes('Bonus bay'), 60000);
  check(`${tag}: the island goes with its section`, !!gone && !gone.islands.includes('Bonus bay'), gone?.islands.join('|'));
  check(`${tag}: the page did not reload on the removed section`, gone?.marker === 'kept' && loads() === 1, `marker ${gone?.marker} loads ${loads()}`);
  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

try {
  for (const rig of rigs) {
    if (steps.includes('unlock')) await unlock(rig);
    if (steps.includes('shape')) await shape(rig);
  }
} finally {
  fixture('--reset-path', '--bonus=remove');
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
  await browser.close();
}
console.log(`${results.checks.length - fails}/${results.checks.length} ok; MB ${JSON.stringify(results.memory)}`);
process.exit(fails ? 1 : 0);
