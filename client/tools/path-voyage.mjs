// Path voyage (plan LP, T2781), live on the sandbox: node tools/path-voyage.mjs <outdir> --live <site> --password <pw>
//   [--user agent-fx-path] [--nopath agent-fx-c3] [--locks open,enrol,hidden] [--rigs medium,low] [--steps next,finish,hub,nopath]
//   [--db moodle52sandbox-db-1] [--hubfrom 1-6] [--fixtures <sandbox-fixtures>]
// next, per lock (fixture switched, path reset) and rig, in Voyage 1 unfinished: the Next course row in the book's Departures page
// and under the keeper's Harbour row (open: lit; enrol: grey with Path flow's reason, a tap raises 0 gates; hidden: none), the
// World chart's route leg Voyage 1 → 2 (none under hidden), a forged enter_course on Voyage 2 refused (enrol, hidden); open: the
// book's Next course raises 1 arch ≤ 165 m off the port, sailing under lands in Voyage 2 with 0 page loads, no loading screen,
// course_viewed logged. finish: "Finish voyage 1" ticked in the world → the Sail on card for Voyage 2, the row lit, its pick
// crosses. hub (open lock): from each of the 6 courses, on the quay and afloat mid-lane, the Hub button raises 1 arch and
// sailing under lands on the hub quay with the boat at the berth, 0 page loads. nopath: no Next row, no card, the Hub button
// still raises its arch, 0 console errors. Ends on the enrol lock, path reset. Writes results.json and shots; exit 0 = all pass.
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
const password = flag('--password', process.env.MOOBLOX_PASSWORD ?? '');
const user = flag('--user', 'agent-fx-path');
const nopath = flag('--nopath', 'agent-fx-c3');
const locks = flag('--locks', 'open,enrol,hidden').split(',').filter(Boolean);
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
const steps = flag('--steps', 'next,finish,hub,nopath').split(',').filter(Boolean);
const db = flag('--db', 'moodle52sandbox-db-1');
const hubFrom = Number(flag('--hubfrom', 1)) - 1;
const fixtures = flag('--fixtures', join(dirname(fileURLToPath(import.meta.url)), '../../tools/sandbox-fixtures/sandbox-fixtures'));
if (!out || !live || !password) {
  console.error('usage: node tools/path-voyage.mjs <outdir> --live site --password p [--user u] [--nopath u] [--locks ..] [--rigs ..] [--steps ..] [--db c]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
setTimeout(() => {
  console.error('FAIL watchdog: the run took over 40 min');
  process.exit(3);
}, 40 * 60 * 1000).unref();

const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-domain-blocking-for-3d-apis'] });
const results = { checks: [] };
let fails = 0;
const check = (name, ok, detail = '') => {
  results.checks.push({ name, ok: !!ok, detail });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};
const fixture = (...a) => execFileSync(fixtures, a, { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, MOOBLOX_FIXTURES_PASSWORD: password } });
const sql = (q) => execFileSync('docker', ['exec', db, 'psql', '-U', 'moodle', '-d', 'moodle', '-tAc', q]).toString().trim();
const V = sql("select id from mdl_course where shortname like 'mbx-fx-path-%' order by shortname").split('\n').map(Number);
const settle = (page, ms) => page.waitForTimeout(ms);
const started = Math.floor(Date.now() / 1000);

/** In-page: logs the shell's crossing phases and any loading screen seen, every frame. */
function watch() {
  const w = (window.__hops = { phases: [], loading: false });
  const tick = () => {
    const p = window.moobloxShell?.travelling ?? 'idle';
    if (w.phases.at(-1) !== p) w.phases.push(p);
    const l = document.querySelector('.local-mooblox-loading');
    if (l && l.offsetParent !== null && getComputedStyle(l).opacity !== '0') w.loading = true;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
const ready = (place) => window.mooblox?.place === place && document.querySelector('#mooblox-root')?.dataset['ready'] === '1' && window.moobloxShell?.travelling === 'idle';

/** A logged-in page of `who` on `rig`, with its console errors. */
async function session(rig, who) {
  const ctx = await browser.newContext({ deviceScaleFactor: 1, ...RIGS[rig] });
  await noPointerLock(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  await page.goto(`${live}/login/index.php`);
  await page.fill('#username', who);
  await page.fill('#password', password);
  await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
  return { ctx, page, errors };
}

/** Loads course `id`'s world (a page load: the start of a run), clears any mark, starts the crossing watch. */
async function course(page, id) {
  await page.goto(`${live}/local/mooblox/play.php?id=${id}`);
  await page.waitForFunction(ready, `course:${id}`, { timeout: 180000 });
  await page.evaluate(() => window.mooblox.marks.marks.clear());
  await settle(page, 2500);
  await page.evaluate(() => (window.__stay = 1));
  await page.evaluate(watch);
}

/** Waits for `place`, then where the kid and the boat are. */
async function arrive(page, place, timeout = 120000) {
  try {
    await page.waitForFunction(ready, place, { timeout });
  } catch (e) {
    const st = await page.evaluate(() => ({ place: window.mooblox?.place, mode: window.mooblox?.mode, autopilot: window.mooblox?.autopilot, boat: window.mooblox?.boat, out: window.mooblox?.out?.(), travelling: window.moobloxShell?.travelling }));
    await page.screenshot({ path: join(out, `stuck-${place.replace(':', '-')}.png`) });
    throw new Error(`not in ${place}: ${JSON.stringify(st)}`, { cause: e });
  }
  await settle(page, 1200);
  return page.evaluate(() => {
    const v = window.mooblox;
    const port = v.ports[v.current] ?? v.ports[0];
    return { place: v.place, mode: v.mode, berth: +Math.hypot(v.boat.x - port.berth.x, v.boat.z - port.berth.z).toFixed(2), stay: window.__stay === 1, hops: window.__hops };
  });
}

/** The Next course rows of the book's Departures page. */
async function bookNext(page) {
  await page.evaluate(() => void window.mooblox.interaction.book.open('courses'));
  await page.waitForSelector('.mooblox-gbook', { timeout: 15000 });
  await settle(page, 500);
  return page.$$eval('.mooblox-board-continue[data-next]', (els) => els.map((e) => ({ course: Number(e.dataset.course), locked: e.classList.contains('locked'), text: e.textContent })));
}
const closeBook = async (page) => {
  await page.keyboard.press('Escape');
  await settle(page, 500);
};

/** The keeper's Next course rows (on its Other courses tab). */
async function keeperNext(page) {
  await page.evaluate(() => window.mooblox.keepers.open());
  await page.waitForSelector('.mooblox-keeper', { timeout: 15000 });
  if (await page.$('.mooblox-book-tab[data-page="away"]')) await page.click('.mooblox-book-tab[data-page="away"]');
  await page.waitForSelector('.mooblox-keeper [data-away="hub"]', { timeout: 15000 });
  await settle(page, 400);
  return page.$$eval('.mooblox-keeper [data-next]', (els) => els.map((e) => ({ course: Number(e.dataset.course), locked: e.classList.contains('locked'), meta: e.querySelector('.mooblox-keeper-meta')?.textContent ?? '' })));
}

/** The gate standing: count, where to, the load, its spot, and its distance from the port mouth and from the boat. */
const gate = (page) =>
  page.evaluate(() => {
    const v = window.mooblox;
    const o = v.out();
    const mouth = v.ports[v.current]?.mouth ?? v.ports[0].mouth;
    return { raised: o.raised, to: o.to, loading: o.loading, spot: o.spot, port: o.spot ? Math.hypot(o.spot.x - mouth.x, o.spot.z - mouth.z) : null, boat: o.spot ? Math.hypot(o.spot.x - v.boat.x, o.spot.z - v.boat.z) : null };
  });

/** Sails under the gate: the boat set 40 m in front of the arch, heading through, then the autopilot crosses. */
async function cross(page) {
  // Boarding or casting off (the pick's own Go there) runs to its end first.
  await page.waitForFunction(() => ['walk', 'sail'].includes(window.mooblox.mode), null, { timeout: 30000 });
  await page.evaluate(() => {
    const v = window.mooblox;
    const a = v.out().spot;
    // `place` on the handle is the place's id; the sea view's own `place` puts the boat.
    Object.getPrototypeOf(v).place(a.x + Math.sin(a.yaw) * 40, a.z + Math.cos(a.yaw) * 40, a.yaw + Math.PI, 3);
  });
  await settle(page, 600);
  const sails = await page.evaluate(() => window.mooblox.out().autopilot());
  if (!sails) console.log('autopilot refused', JSON.stringify(await page.evaluate(() => ({ mode: window.mooblox.mode, autopilot: window.mooblox.autopilot, boat: window.mooblox.boat }))));
}

/** A forged `local_mooblox_enter_course` call for `id`: refused or not, with Moodle's error. */
const forged = (page, id) =>
  page.evaluate(async (courseid) => {
    const url = `${M.cfg.wwwroot}/lib/ajax/service.php?sesskey=${M.cfg.sesskey}&info=local_mooblox_enter_course`;
    const body = JSON.stringify([{ index: 0, methodname: 'local_mooblox_enter_course', args: { courseid } }]);
    const r = await (await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body })).json();
    return { refused: r[0]?.error === true, why: r[0]?.exception?.errorcode ?? '' };
  }, id);

/** Ticks the activity named `name` done as the kid, then the world re-reads the course as after an activity closes. */
const tick = (page, name) =>
  page.evaluate(async (n) => {
    const a = window.mooblox.store.world.sections.flatMap((s) => s.activities).find((x) => x.name === n);
    if (!a) return false;
    const url = `${M.cfg.wwwroot}/lib/ajax/service.php?sesskey=${M.cfg.sesskey}&info=core_completion_update_activity_completion_status_manually`;
    const body = JSON.stringify([{ index: 0, methodname: 'core_completion_update_activity_completion_status_manually', args: { cmid: a.id, completed: true } }]);
    const r = await (await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body })).json();
    for (const l of window.mooblox.interaction.closed) l(a);
    return r[0]?.error === false;
  }, name);

const viewed = (id) => Number(sql(`select count(*) from mdl_logstore_standard_log l join mdl_user u on u.id = l.userid where u.username = '${user}' and l.courseid = ${id} and l.eventname = '\\core\\event\\course_viewed' and l.timecreated >= ${started}`));
const px = (rig) => (rig === 'medium' ? 1366 : 400);
const why1 = 'After “Voyage 1” is finished';

/** In Voyage 1 unfinished: what the lock shows of the Next course, and (open) the voyage to Voyage 2. */
async function next(lock, rig) {
  const at = `${lock} ${rig}`;
  const { ctx, page, errors } = await session(rig, user);
  await course(page, V[0]);
  const book = await bookNext(page);
  await page.screenshot({ path: join(out, `next-book-${lock}-${px(rig)}.png`) });
  const want = lock === 'hidden' ? [] : [{ course: V[1], locked: lock === 'enrol' }];
  check(`${at}: book Next course row`, JSON.stringify(book.map(({ course: c, locked }) => ({ course: c, locked }))) === JSON.stringify(want) && (lock !== 'enrol' || book[0].text.includes(why1)), JSON.stringify(book));
  if (lock === 'enrol') {
    await page.click('.mooblox-board-continue[data-next]', { force: true });
    await settle(page, 1200);
    const g = await gate(page);
    check(`${at}: a tap on the grey row raises 0 gates`, g.raised === 0 && g.loading === null, JSON.stringify(g));
  }
  await closeBook(page);
  const keeper = await keeperNext(page);
  check(`${at}: keeper Next course row`, JSON.stringify(keeper.map(({ course: c, locked }) => ({ course: c, locked }))) === JSON.stringify(want) && (lock !== 'enrol' || keeper[0].meta.includes(why1)), JSON.stringify(keeper));
  if (lock === 'enrol') {
    await page.click('.mooblox-keeper [data-next] .mooblox-keeper-go');
    await settle(page, 800);
    const said = await page.evaluate(() => ({ say: document.querySelector('.mooblox-keeper-say')?.textContent ?? '', running: window.mooblox.keepers.running }));
    check(`${at}: the keeper's grey row says why and hops nowhere`, said.say.includes(why1) && said.running === null, JSON.stringify(said));
  }
  await page.keyboard.press('Escape');
  await settle(page, 400);
  await page.evaluate(() => (window.mooblox.chart.setLevel('world'), window.mooblox.openMap(true)));
  await page.waitForFunction(() => window.mooblox.chart.probe.ready, null, { timeout: 30000 }).catch(() => undefined);
  await settle(page, 800);
  const leg = await page.evaluate(([a, b]) => window.mooblox.chart.probe.leg(a, b), [V[0], V[1]]);
  check(`${at}: World chart route leg Voyage 1 → 2`, leg === (lock !== 'hidden'), String(leg));
  await page.evaluate(() => window.mooblox.openMap(false));
  await settle(page, 400);
  if (lock !== 'open') {
    const f = await forged(page, V[1]);
    check(`${at}: a forged enter_course on Voyage 2 is refused`, f.refused, JSON.stringify(f));
  } else {
    await bookNext(page);
    await page.click(`.mooblox-board-continue[data-next][data-course="${V[1]}"]`);
    await settle(page, 1500);
    const g = await gate(page);
    check(`${at}: Next course raises 1 arch ≤ 165 m off the port, loading Voyage 2`, g.raised === 1 && g.to === V[1] && g.loading === V[1] && g.port <= 165, JSON.stringify({ ...g, spot: undefined }));
    if (rig === 'medium') await page.screenshot({ path: join(out, `next-arch-${px(rig)}.png`) });
    await cross(page);
    const w = await arrive(page, `course:${V[1]}`);
    check(`${at}: sailing under lands in Voyage 2, 0 page loads, no loading screen`, w.place === `course:${V[1]}` && w.stay && !w.hops.loading, `${w.hops.phases.join('>')}`);
    check(`${at}: course_viewed logged for Voyage 2`, viewed(V[1]) > 0);
  }
  check(`${at}: no console error`, !errors.length, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

/** Voyage 1 finished in the world: the Sail on card, the row lit, and its pick crosses. */
async function finish(lock, rig) {
  const at = `${lock} ${rig} finish`;
  fixture('--reset-path');
  const { ctx, page, errors } = await session(rig, user);
  await course(page, V[0]);
  check(`${at}: "Finish voyage 1" ticked in the world`, await tick(page, 'Finish voyage 1'));
  // Voyage 1 gains an island as it is finished, so the world may start the page again (T2775) before it tells.
  let card = null;
  for (let k = 0; k < 75; k++) {
    card = await page.evaluate(() => window.mooblox?.unlocks?.() ?? null).catch(() => null);
    if (card?.kind === 'sail') break;
    // Another notice first (the island): closed once, the card moves on in 0.65 s.
    if (card?.shown) await page.evaluate(() => window.mooblox.unlocks().close()).catch(() => undefined);
    await settle(page, 1000);
  }
  await page.waitForFunction(ready, `course:${V[0]}`, { timeout: 60000 });
  await page.evaluate(() => window.__stay === undefined && ((window.__stay = 1), true)).then((fresh) => fresh && page.evaluate(watch));
  check(`${at}: the Sail on card names Voyage 2`, card?.kind === 'sail' && card.shown === 'Voyage 2', JSON.stringify(card && { kind: card.kind, shown: card.shown, told: card.told }));
  await settle(page, 700);
  await page.screenshot({ path: join(out, `sail-on-${lock}-${px(rig)}.png`) });
  const told = await page.evaluate(() => window.mooblox.unlocks().told);
  check(`${at}: Voyage 2 told once (the Sail on card stands for its unlock)`, told.filter((t) => t === 'Voyage 2').length === 1, told.join('|'));
  await page.evaluate(() => window.mooblox.unlocks().close());
  await settle(page, 800);
  const book = await bookNext(page);
  await page.screenshot({ path: join(out, `finish-book-${lock}-${px(rig)}.png`) });
  check(`${at}: the Next course row is there and lit`, book.length === 1 && book[0].course === V[1] && !book[0].locked, JSON.stringify(book));
  await page.click(`.mooblox-board-continue[data-next][data-course="${V[1]}"]`);
  await settle(page, 1500);
  const g = await gate(page);
  check(`${at}: its pick raises the arch and loads Voyage 2`, g.raised === 1 && g.to === V[1] && g.loading === V[1], JSON.stringify({ ...g, spot: undefined }));
  await cross(page);
  const w = await arrive(page, `course:${V[1]}`);
  check(`${at}: the pick crosses into Voyage 2, 0 page loads`, w.place === `course:${V[1]}` && w.stay && !w.hops.loading, w.hops.phases.join('>'));
  check(`${at}: no console error`, !errors.length, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

/** Back to the hub from each course, on the quay and afloat mid-lane; between, the hub keeper hops to the next course. */
async function home(rig) {
  const { ctx, page, errors } = await session(rig, user);
  await course(page, V[hubFrom]);
  const hubPick = async (tag) => {
    await page.evaluate(() => document.querySelector('.mooblox-bag [data-item="hub"]').click());
    await settle(page, 1500);
    const g = await gate(page);
    await cross(page);
    const w = await arrive(page, 'hub');
    check(`hub ${rig} ${tag}: 1 arch (to the hub, ${Math.round(g.port)} m off the port, ${Math.round(g.boat)} m off the boat), lands on the hub quay, boat at the berth, 0 page loads`, g.raised === 1 && g.to === 'hub' && g.loading === null && w.mode === 'walk' && w.berth < 0.6 && w.stay && !w.hops.loading, JSON.stringify({ raised: g.raised, to: g.to, mode: w.mode, berth: w.berth, stay: w.stay }));
    return w;
  };
  const hop = async (id) => {
    await page.evaluate(() => window.mooblox.keepers.open());
    await page.waitForSelector(`.mooblox-keeper [data-away="course"][data-course="${id}"] .mooblox-keeper-go`, { timeout: 15000 });
    await settle(page, 300);
    await page.click(`.mooblox-keeper [data-away="course"][data-course="${id}"]:not([data-next]) .mooblox-keeper-go`);
    await arrive(page, `course:${id}`);
  };
  for (const [k, id] of V.entries()) {
    if (k < hubFrom) continue;
    if (k > hubFrom) await hop(id);
    await hubPick(`Voyage ${k + 1} quay`);
    if (k === 0) await page.screenshot({ path: join(out, `hub-quay-${px(rig)}.png`) });
    await hop(id);
    // Afloat mid-lane: halfway to the next island's port, or 80 m out off the home port.
    await page.evaluate(() => {
      const v = window.mooblox;
      const a = v.ports[0].mouth;
      const b = v.ports[1]?.mouth ?? { x: a.x + Math.sin(a.yaw) * 160, z: a.z + Math.cos(a.yaw) * 160 };
      Object.getPrototypeOf(v).place((a.x + b.x) / 2, (a.z + b.z) / 2, Math.atan2(b.x - a.x, b.z - a.z), 0);
    });
    await settle(page, 1000);
    await hubPick(`Voyage ${k + 1} mid-lane`);
  }
  check(`hub ${rig}: no console error`, !errors.length, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

/** A student on no path: nothing of a path shows, the Hub button still works. */
async function noPath(rig) {
  const at = `nopath ${rig}`;
  const { ctx, page, errors } = await session(rig, nopath);
  const id = Number(sql(`select e.courseid from mdl_user_enrolments ue join mdl_enrol e on e.id = ue.enrolid join mdl_user u on u.id = ue.userid where u.username = '${nopath}' order by e.courseid limit 1`));
  await course(page, id);
  const book = await bookNext(page);
  const rows = await page.$$eval('.mooblox-gbook-course', (els) => els.length);
  await closeBook(page);
  const keeper = await keeperNext(page);
  const hubRow = await page.$$eval('.mooblox-keeper [data-away="hub"]', (els) => els.length);
  await page.keyboard.press('Escape');
  await settle(page, 2500);
  const card = await page.evaluate(() => window.mooblox.unlocks());
  check(`${at}: 0 Next course rows (book, keeper), no Sail on card`, !book.length && !keeper.length && card.kind !== 'sail' && !card.told.length, JSON.stringify({ book, keeper, told: card.told }));
  check(`${at}: the hub rows still work (the other courses listed, the Hub row)`, rows >= 1 && hubRow === 1, `${rows} rows, ${hubRow} hub row`);
  await page.evaluate(() => (window.mooblox.chart.setLevel('world'), window.mooblox.openMap(true)));
  await page.waitForFunction(() => window.mooblox.chart.probe.ready, null, { timeout: 30000 }).catch(() => undefined);
  await settle(page, 600);
  const legend = await page.evaluate(() => window.mooblox.chart.element.textContent);
  check(`${at}: no route on the World chart`, !/Your path/.test(legend), '');
  await page.evaluate(() => window.mooblox.openMap(false));
  await page.evaluate(() => document.querySelector('.mooblox-bag [data-item="hub"]').click());
  await settle(page, 1500);
  const g = await gate(page);
  check(`${at}: the Hub button raises its arch`, g.raised === 1 && g.to === 'hub', JSON.stringify({ raised: g.raised, to: g.to }));
  await page.evaluate(() => window.mooblox.marks.marks.clear());
  check(`${at}: 0 console errors`, !errors.length, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

try {
  for (const lock of locks) {
    fixture(`--lock=${lock}`, '--reset-path');
    if (steps.includes('next')) for (const rig of rigs) await next(lock, rig);
    if (steps.includes('finish')) for (const rig of rigs) await finish(lock, rig);
  }
  if (steps.includes('hub')) {
    fixture('--lock=open', '--reset-path');
    for (const rig of rigs) await home(rig);
  }
  if (steps.includes('nopath')) for (const rig of rigs) await noPath(rig);
} finally {
  fixture('--lock=enrol', '--reset-path');
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
  await browser.close();
}
console.log(`${results.checks.length - fails}/${results.checks.length} passed`);
process.exit(fails ? 1 : 0);
