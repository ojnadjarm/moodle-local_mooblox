// Unlock moment (T2775), live on the sandbox as the Path flow student: node tools/unlock.mjs <outdir> --live <site> --user agent-fx-path
//   --password <pw> --course <Voyage 1 id> --next <Voyage 2 id> [--rigs medium,low] [--steps world,visit,hub] [--fixtures <sandbox-fixtures>]
// Needs the sandbox fixture (tools/sandbox-fixtures, enrol lock): "Finish voyage 1" opens Voyage 1's "Treasure cove" island and Voyage 2.
// world: a reset visit tells nothing; ticking the page in the world tells the island, then the voyage (queued, not stacked); the chart
//   plays the voyage; a reload tells nothing again. visit: both opened since the last visit are told on entering the course.
// hub: a voyage opened since the last visit is told at the hub, Go there marks it and sails. Ends with the path reset (locked again).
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
const next = Number(flag('--next', 0));
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
const steps = flag('--steps', 'world,visit,hub').split(',').filter(Boolean);
const fixtures = flag('--fixtures', join(dirname(fileURLToPath(import.meta.url)), '../../tools/sandbox-fixtures/sandbox-fixtures'));
if (!out || !live || !user || !course || !next) {
  console.error('usage: node tools/unlock.mjs <outdir> --live site --user u --password p --course id --next id [--rigs ..] [--steps ..]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });

const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-domain-blocking-for-3d-apis'] });
const results = { checks: [] };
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

async function open(ctx, url, errors) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  await page.goto(url);
  await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 180000 });
  return page;
}

const world = (ctx, errors) => open(ctx, `${live}/local/mooblox/play.php?id=${course}`, errors);
const hub = (ctx, errors) => open(ctx, `${live}/local/mooblox/index.php`, errors);
/** The card's probe in a course world or at the hub. */
const probe = (page) => page.evaluate(() => (window.mooblox?.hub ? window.mooblox.hub.unlocks() : window.mooblox.unlocks()));
/** Waits until `n` notices were told (or the time is up), through a restart of the world, then reads the card. */
async function told(page, n, ms = 30000) {
  const end = Date.now() + ms;
  for (;;) {
    const p = await probe(page).catch(() => null);
    if ((p && p.told.length >= n) || Date.now() > end) return p ?? { told: [], shown: null, kind: null, waiting: 0 };
    await settle(page, 400);
  }
}

/** Ticks the activity named `name` done as the kid (the world's own manual-completion call), then the world re-reads the course as after an activity closes. */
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

async function clearMark(page) {
  await page.evaluate(async () => {
    const url = `${M.cfg.wwwroot}/lib/ajax/service.php?sesskey=${M.cfg.sesskey}&info=core_user_update_user_preferences`;
    const body = JSON.stringify([{ index: 0, methodname: 'core_user_update_user_preferences', args: { preferences: [{ type: 'local_mooblox_mark', value: '' }] } }]);
    await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body });
  });
}

const shot = (page, name, rig) => page.screenshot({ path: join(out, `${name}-${rig === 'medium' ? 1366 : 400}.png`) });

/** In the world: the reset visit is quiet; one tick opens the island and the voyage, told one after the other; a reload is quiet. */
async function inWorld(rig) {
  const tag = `${rig} world`;
  fixture('--reset-path');
  const ctx = await context(rig);
  const errors = [];
  let page = await world(ctx, errors);
  await settle(page, 4000);
  check(`${tag}: a visit with nothing opened tells nothing`, (await probe(page)).told.length === 0, JSON.stringify((await probe(page)).told));
  check(`${tag}: the page is ticked in the world`, await tick(page, 'Finish voyage 1'));
  let p = await told(page, 1);
  check(`${tag}: the island is told first`, p.shown === 'Treasure cove' && p.kind === 'island', `${p.kind} ${p.shown}`);
  for (let k = 0; k < 20 && p.waiting < 1; k++) p = await settle(page, 400).then(() => probe(page));
  check(`${tag}: the voyage waits behind it (queued, not stacked)`, p.waiting === 1 && (await page.locator('.mooblox-unlock').count()) === 1, `waiting ${p.waiting}`);
  check(`${tag}: the chart holds the island's reveal`, (await page.evaluate(() => window.mooblox.chart.revealing)) >= 1);
  await settle(page, 1200);
  await shot(page, 'section-unlock', rig);
  // Map: the course chart plays the island's reveal (the padlock flies off, the path draws in).
  await page.evaluate(() => window.mooblox.unlocks().map());
  await settle(page, 1000);
  const ci = await page.evaluate(() => ({ level: window.mooblox.chart.probe.level, open: !window.mooblox.chart.element.hidden, revealing: window.mooblox.chart.revealing }));
  check(`${tag}: Map opens the course chart playing the island`, ci.open && ci.level === 'course' && ci.revealing >= 1, JSON.stringify(ci));
  await shot(page, 'section-unlock-chart', rig);
  await page.evaluate(() => window.mooblox.openMap(false));
  p = await told(page, 2, 5000);
  // Voyage 1 is done, so its next course is told by the Sail on card (T2781).
  check(`${tag}: then the voyage, as Sail on`, p.shown === 'Voyage 2' && p.kind === 'sail', `${p.kind} ${p.shown}`);
  await settle(page, 1000);
  await shot(page, 'course-unlock', rig);
  // Map: the chart opens on the World and plays the voyage's reveal.
  await page.evaluate(() => window.mooblox.unlocks().map());
  await page.waitForFunction(() => window.mooblox.chart.probe.ready, null, { timeout: 30000 }).catch(() => undefined);
  await settle(page, 900);
  const c = await page.evaluate(() => ({ level: window.mooblox.chart.probe.level, open: !window.mooblox.chart.element.hidden }));
  check(`${tag}: Map opens the chart on the World`, c.open && c.level === 'world', JSON.stringify(c));
  await shot(page, 'course-unlock-chart', rig);
  const stop = await page.evaluate((id) => window.mooblox.chart.probe.hits.find((h) => h.dest.kind === 'course' && h.dest.course === id)?.name ?? null, next);
  check(`${tag}: the voyage is open on the chart`, stop === 'Voyage 2', String(stop));
  await page.waitForFunction(() => window.mooblox.chart.revealing === 0, null, { timeout: 8000 }).catch(() => undefined);
  check(`${tag}: the reveals play once and end`, (await page.evaluate(() => window.mooblox.chart.revealing)) === 0);
  await page.evaluate(() => window.mooblox.openMap(false));
  await page.reload();
  await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 180000 });
  await settle(page, 5000);
  check(`${tag}: a reload tells nothing again`, (await probe(page)).told.length === 0, JSON.stringify((await probe(page)).told));
  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

/** Opened while away: entering the course tells the island, then the voyage. */
async function sinceVisit(rig) {
  const tag = `${rig} visit`;
  fixture('--reset-path');
  const ctx = await context(rig);
  const errors = [];
  let page = await world(ctx, errors);
  await settle(page, 4000);
  await page.close();
  fixture('--finish=1');
  page = await world(ctx, errors);
  let p = await told(page, 1);
  check(`${tag}: the island opened while away is told on entering`, p.shown === 'Treasure cove', `${p.kind} ${p.shown}`);
  // Go there on the island: it is marked and the kid sets off for its port.
  const btn = page.locator('.mooblox-unlock .go');
  if (rig === 'low') await btn.tap();
  else await btn.click();
  await settle(page, 1500);
  const m = await page.evaluate(() => ({ mark: window.mooblox.marks.mark, island: window.mooblox.islands.find((i) => i.section?.name === 'Treasure cove')?.section?.id ?? null }));
  check(`${tag}: Go there marks the island`, m.mark?.kind === 'island' && m.mark.section === m.island, JSON.stringify(m));
  p = await told(page, 2, 8000);
  check(`${tag}: then the voyage opened while away`, p.told.join('|') === 'Treasure cove|Voyage 2', p.told.join('|'));
  await clearMark(page);
  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

/** At the hub: a voyage opened since the last visit is told, Go there marks it and sails; once only. */
async function atHub(rig) {
  const tag = `${rig} hub`;
  fixture('--reset-path');
  const ctx = await context(rig);
  const errors = [];
  let page = await hub(ctx, errors);
  await settle(page, 4000);
  check(`${tag}: a visit with nothing opened tells nothing`, (await probe(page)).told.length === 0, JSON.stringify((await probe(page)).told));
  await page.close();
  fixture('--finish=1');
  page = await hub(ctx, errors);
  let p = await told(page, 1);
  check(`${tag}: the voyage opened while away is told`, p.shown === 'Voyage 2' && p.kind === 'course', `${p.kind} ${p.shown}`);
  await settle(page, 1500);
  await shot(page, 'hub-course-unlock', rig);
  const btn = page.locator('.mooblox-unlock .go');
  if (rig === 'low') await btn.tap();
  else await btn.click();
  await settle(page, 2500);
  const g = await page.evaluate(() => ({ picked: window.mooblox.hub.picked, autopilot: window.mooblox.autopilot, mode: window.mooblox.mode }));
  check(`${tag}: Go there marks the voyage and sets off`, g.picked === next && (g.autopilot || g.mode === 'walk'), JSON.stringify(g));
  await clearMark(page);
  await page.reload();
  await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 180000 });
  await settle(page, 5000);
  check(`${tag}: a reload tells nothing again`, (await probe(page)).told.length === 0, JSON.stringify((await probe(page)).told));
  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

try {
  for (const rig of rigs) {
    if (steps.includes('world')) await inWorld(rig);
    if (steps.includes('visit')) await sinceVisit(rig);
    if (steps.includes('hub')) await atHub(rig);
  }
} finally {
  fixture('--reset-path');
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
  await browser.close();
}
console.log(`${results.checks.length - fails}/${results.checks.length} ok`);
process.exit(fails ? 1 : 0);
