// Course to course and back to the hub, by boat and on foot (plan L6): node tools/course-hops.mjs <outdir> [--live <site> --user <u>
//   --password <pw>] [--rigs medium,low] [--db <container>]
// Per rig, in one runtime from the hub: the hub keeper's row for course A hops to A's central island beside its keeper with the boat
// moored, no arch on the quay; in A, 0 arches before a pick, the book's Courses page Go there on B raises 1 arch (its name over the
// clouds) and loads B, clearing the mark sinks it and drops the load; picked again, sailing under crosses into B; B's Hub button picks
// the hub (1 arch, no load) and sailing under lands in the hub; A's keeper shows this course first and the harbour and other courses
// on their own tab, no ▸ on a course (T2764); walking away during a cast cancels it and drops its load; A's keeper Hub row hops to
// the hub quay. Throughout: 0 page loads, no loading screen. Live with --db: Moodle's log holds `course_viewed` for B. Writes results.json and shots; exit 0 = all passed.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { loadChromium, noPointerLock } from './playwright.mjs';

const args = process.argv.slice(2);
const out = args.shift();
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i < 0 ? dflt : args.splice(i, 2)[1];
};
const live = flag('--live', '');
const user = flag('--user', '');
const password = flag('--password', process.env.MOOBLOX_PASSWORD ?? '');
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
const db = flag('--db', '');
if (!out || (live && !user)) {
  console.error('usage: node tools/course-hops.mjs <outdir> [--live site --user u --password p] [--rigs medium,low] [--db container]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
// A step that never settles fails the run instead of holding a browser.
setTimeout(() => {
  console.error('FAIL watchdog: the run took over 20 min');
  process.exit(3);
}, 20 * 60 * 1000).unref();
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };

let server = null;
let base = live;
if (!live) {
  server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  base = server.resolvedUrls.local[0].replace(/\/$/, '');
}
const hubUrl = live ? `${live}/local/mooblox/index.php` : `${base}/hub.html?n=6`;
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = { checks: [] };
let fails = 0;
const settle = (page, ms) => page.waitForTimeout(ms);

/** In-page: where the kid stands, the boat, the keeper nearest, arches in the course and near the kid, the loading screen. */
function where() {
  const v = window.mooblox;
  const p = v.player.body.position;
  const i = v.view?.island ?? v.current;
  const port = v.ports[i];
  let keeper = Infinity;
  let arches = 0;
  v.stage.scene.traverse((o) => {
    if (o.name === 'rainbow-keeper') keeper = Math.min(keeper, Math.hypot(o.position.x - p.x, o.position.z - p.z));
    if (o.name === 'course-arches' && o.parent) arches++;
  });
  const loading = document.querySelector('.local-mooblox-loading, .mooblox-loading');
  return {
    place: v.place,
    island: i,
    section: v.islands[i]?.section?.id ?? 0,
    mode: v.mode,
    keeper: +keeper.toFixed(2),
    boat: port ? +Math.hypot(v.boat.x - port.berth.x, v.boat.z - port.berth.z).toFixed(2) : -1,
    out: typeof v.out === 'function' ? (({ raised, to, loading }) => ({ raised, to, loading }))(v.out()) : null,
    arches,
    loading: !!loading && loading.offsetParent !== null && getComputedStyle(loading).opacity !== '0',
    stay: window.__stay === 1,
  };
}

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

async function rig(name) {
  const check = (what, ok, detail = '') => {
    results.checks.push({ rig: name, what, ok: !!ok, detail });
    if (!ok) fails++;
    console.log(`${name} ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
  };
  const shot = (page, label) => page.screenshot({ path: join(out, `${name}-${label}.png`) });
  const ctx = await browser.newContext({ ...RIGS[name], deviceScaleFactor: 1 });
  await noPointerLock(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  if (live) {
    await page.goto(`${live}/login/index.php`);
    await page.fill('#username', user);
    await page.fill('#password', password);
    await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
  }
  await page.goto(hubUrl);
  await page.waitForFunction(ready, 'hub', { timeout: 120000 });
  // A leftover mark from an earlier run would raise an arch in the course before any pick.
  await page.evaluate(() => window.mooblox.marks.book.marks.clear());
  await settle(page, 2500);
  await page.evaluate(() => (window.__stay = 1));
  await page.evaluate(watch);
  const courses = await page.evaluate(() => window.mooblox.hub.data.courses.filter((c) => c.state !== 'locked').map((c) => c.id));
  const [A, B] = courses;
  if (B === undefined) {
    check('two open courses', false, JSON.stringify(courses));
    return;
  }
  const arrive = async (place, timeout = 60000) => {
    try {
      await page.waitForFunction(ready, place, { timeout });
    } catch (e) {
      const st = await page.evaluate(() => ({ place: window.mooblox?.place, mode: window.mooblox?.mode, boat: window.mooblox?.boat, out: window.mooblox?.out?.(), travelling: window.moobloxShell?.travelling }));
      await shot(page, `stuck-${place.replace(':', '-')}`);
      throw new Error(`not in ${place}: ${JSON.stringify(st)}`, { cause: e });
    }
    await settle(page, 1200);
    return page.evaluate(where);
  };
  const keeperRow = async (sel) => {
    await page.evaluate(() => window.mooblox.keepers.open());
    await page.waitForSelector('.mooblox-keeper', { timeout: 15000 });
    // In a course the harbour and the other courses are on their own tab.
    if (sel.includes('data-away') && (await page.$('.mooblox-book-tab[data-page="away"]'))) await page.click('.mooblox-book-tab[data-page="away"]');
    await page.waitForSelector(`.mooblox-keeper ${sel} .mooblox-keeper-go`, { timeout: 15000 });
    await settle(page, 400);
  };

  const hopTo = async (sel, place) => {
    await keeperRow(sel);
    await page.click(`.mooblox-keeper ${sel} .mooblox-keeper-go`);
    const cast = await page.evaluate(() => window.mooblox.keepers.running);
    return { cast, ...(await arrive(place)) };
  };
  const ashore = (w) => w.mode === 'walk' && w.keeper < 2.5 && w.boat < 0.6 && (w.out === null || w.out.raised === 0) && w.arches <= (w.place === 'hub' ? w.arches : 0);

  // 1. Hub keeper → course A, on foot.
  await keeperRow(`[data-away="course"][data-course="${A}"]`);
  if (name === 'medium') await shot(page, '1-hub-keeper');
  await page.keyboard.press('Escape');
  await settle(page, 400);
  let w = await hopTo(`[data-away="course"][data-course="${A}"]`, `course:${A}`);
  await shot(page, '2-foot-in-A');
  check('hub keeper → A: central island, beside its keeper, boat moored, 0 arches', w.cast?.phase === 'cast' && w.island === 0 && ashore(w), JSON.stringify(w));

  // 2. In A: 0 arches before a pick, the book's Go there on B raises 1 and loads B, clearing the mark sinks it and drops the load.
  const before = w.out;
  const goBook = async (course) => {
    await page.evaluate(() => void window.mooblox.interaction.book.open('courses'));
    await page.waitForSelector(`.mooblox-gbook-course[data-course="${course}"] .mooblox-gbook-go`, { timeout: 10000 });
    if (name === 'medium') await shot(page, '7-book-courses');
    await page.click(`.mooblox-gbook-course[data-course="${course}"] .mooblox-gbook-go`);
    await settle(page, 1500);
    return page.evaluate(() => window.mooblox.out());
  };
  // A pick that starts no voyage (the book's Go there, which also sails, is step 7).
  await page.evaluate((b) => window.mooblox.marks.marks.offer({ dest: { kind: 'course', course: b }, name: '', locked: '' }), B);
  await settle(page, 1500);
  let picked = await page.evaluate(() => window.mooblox.out());
  if (name === 'medium') await shot(page, '3-pick-arch');
  await page.evaluate(() => window.mooblox.marks.marks.clear());
  await settle(page, 1500);
  const cleared = await page.evaluate(() => window.mooblox.out());
  check('in a course: 0 arches before a pick, 1 after (loading B), 0 and no load once the mark is cleared', before.raised === 0 && before.loading === null && picked.raised === 1 && picked.to === B && picked.loading === B && cleared.raised === 0 && cleared.loading === null, JSON.stringify({ before, picked: { raised: picked.raised, to: picked.to, loading: picked.loading }, cleared: { raised: cleared.raised, loading: cleared.loading } }));
  // 3. A's keeper: this course's islands first, the harbour and the other courses on their own tab, no ▸ on a course.
  await page.evaluate(() => window.mooblox.keepers.open());
  await page.waitForSelector('.mooblox-book-tab[data-page="away"]', { timeout: 15000 });
  const first = await page.evaluate(() => ({ tabs: [...document.querySelectorAll('.mooblox-book-tab')].map((t) => `${t.dataset.page}:${t.getAttribute('aria-selected')}`), away: document.querySelectorAll('.mooblox-keeper [data-away]').length, numbered: [...document.querySelectorAll('.mooblox-keeper-row[data-kind="island"] .mooblox-keeper-chip')].some((c) => /\d/.test(c.textContent)) }));
  await shot(page, '4-keeper-course-tab');
  await page.click('.mooblox-book-tab[data-page="away"]');
  await page.waitForSelector(`.mooblox-keeper [data-away="course"][data-course="${B}"] .mooblox-keeper-go`, { timeout: 15000 });
  await settle(page, 400);
  const second = await page.evaluate(() => ({ hub: document.querySelectorAll('.mooblox-keeper [data-away="hub"]').length, more: document.querySelectorAll('.mooblox-keeper-more').length }));
  await shot(page, '5-keeper-away-tab');
  await page.keyboard.press('Escape');
  await settle(page, 400);
  check("A's keeper: islands tab first (unnumbered), the harbour and other courses on their own tab, no ▸", first.tabs.join() === 'course:true,away:false' && first.away === 0 && !first.numbered && second.hub === 1 && second.more === 0, JSON.stringify({ first, second }));

  // 4. Walking away during the cast cancels the hop and drops its load.
  await keeperRow(`[data-away="course"][data-course="${B}"]`);
  await page.click(`.mooblox-keeper [data-away="course"][data-course="${B}"] .mooblox-keeper-go`);
  await settle(page, 200);
  await page.evaluate(() => {
    const v = window.mooblox;
    const p = v.player.body.position;
    v.player.teleport(p.x + 3.5, p.z, 0);
  });
  await settle(page, 3500);
  const stayed = await page.evaluate(() => ({ place: window.mooblox.place, hop: window.mooblox.keepers.running, travelling: window.moobloxShell.travelling }));
  check('walking away during the cast cancels the hop: no crossing, still in A', stayed.place === `course:${A}` && stayed.hop === null && stayed.travelling === 'idle', JSON.stringify(stayed));
  await page.evaluate(() => {
    const v = window.mooblox;
    const p = v.player.body.position;
    v.player.teleport(p.x - 3.5, p.z, 0);
  });

  // 5. A keeper → hub, on foot; then the hub keeper → A again.
  w = await hopTo('[data-away="hub"]', 'hub');
  await shot(page, '6-foot-in-hub');
  check('A keeper → hub quay, beside its keeper, boat moored', ashore(w), JSON.stringify(w));
  w = await hopTo(`[data-away="course"][data-course="${A}"]`, `course:${A}`);

  // 6. A keeper → B's row: B's central island.
  w = await hopTo(`[data-away="course"][data-course="${B}"]`, `course:${B}`);
  check("A keeper's B row → B's central island, beside its keeper, boat moored, 0 arches", w.island === 0 && ashore(w), JSON.stringify(w));

  // 7. B → A direct by boat: the book's pick, Go there hands the helm back short of the arch, the autopilot sails under it.
  const helm = () => window.mooblox.mode === 'sail' && Math.abs(window.mooblox.boat.speed) < 0.3;
  picked = await goBook(A);
  await page.waitForFunction(helm, null, { timeout: 120000 });
  await shot(page, '7-arch-to-A');
  await page.evaluate(() => window.mooblox.out().autopilot());
  w = await arrive(`course:${A}`, 120000);
  await shot(page, '8-boat-in-A');
  check('B → A direct by boat, no arch left standing', picked.raised === 1 && picked.to === A && w.out?.raised === 0, JSON.stringify(w));

  // 8. A → hub by boat: the Hub button picks the hub (1 arch, nothing to load).
  await page.evaluate(() => document.querySelector('.mooblox-bag [data-item="hub"]').click());
  await settle(page, 1500);
  const hubPick = await page.evaluate(() => window.mooblox.out());
  await page.waitForFunction(helm, null, { timeout: 120000 });
  await page.evaluate(() => window.mooblox.out().autopilot());
  w = await arrive('hub', 120000);
  await shot(page, '9-boat-in-hub');
  check('Hub button picks the hub (1 arch, no load); A → hub by boat lands in the hub', hubPick.raised === 1 && hubPick.to === 'hub' && hubPick.loading === null && w.place === 'hub', JSON.stringify({ raised: hubPick.raised, to: hubPick.to, loading: hubPick.loading, place: w.place }));

  const seen = await page.evaluate(() => window.__hops);
  check('0 page loads, no loading screen, 0 console errors', w.stay && !seen.loading && errors.length === 0, `phases ${seen.phases.join('>')}; errors ${errors.slice(0, 3).join(' | ')}`);
  if (live && db) {
    const sql = `select count(*) from mdl_logstore_standard_log l join mdl_user u on u.id = l.userid where u.username = '${user}' and l.courseid = ${B} and l.eventname = '\\core\\event\\course_viewed' and l.timecreated > extract(epoch from now()) - 900`;
    const n = Number(execFileSync('docker', ['exec', db, 'psql', '-U', 'moodle', '-d', 'moodle', '-tAc', sql]).toString().trim());
    check('Moodle log holds course_viewed for B', n > 0, `${n} in the last 15 min`);
  }
  await ctx.close();
}

for (const r of rigs) await rig(r);
await browser.close();
await server?.close();
writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
console.log(`${results.checks.length - fails}/${results.checks.length} passed`);
process.exit(fails ? 1 : 0);
