// Book and world marking (L8): node tools/marks.mjs <outdir> [--live <site> --user <u> --password <pw> [--course 90] [--activity <cmid>]]
//   [--locked-user <u> --locked-password <pw>] [--rigs medium,low] [--widths 400,768,1366,1920,2560] [--full]
// Hub, per rig: the chip's clear empties the mark (also after a reload); the book (B or its button) lists every course; a locked course,
// island and activity refuse "Mark" with their reason and leave the mark alone; marking an activity of a course from the hub book
// closes it and sets local_mooblox_mark, the chip names it, legFor says gate to that course; a reload keeps it. Book shots at 5 widths.
// Course (live), per rig: the mark arrives with the page; legFor gives port, then (Go there sails and walks) pad, then arrived;
// the course book's Mark, hold E (long press on touch) at a pad, the spyglass from the boat (Q or its button) on an island each replace the mark.
// --full: hub → gate at its placeholder → island → pad by boat in one runtime (L5); skipped with its reason until the gate exists.
// Without --live the hub runs on the dev page (hub.html, ?locked=1). Writes results.json; exit 0 = every check passed.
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
const course = Number(flag('--course', live ? '90' : '101'));
const wanted = Number(flag('--activity', '0'));
const lockedUser = flag('--locked-user', '');
const lockedPassword = flag('--locked-password', password);
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
const widths = flag('--widths', '400,768,1366,1920,2560').split(',').filter(Boolean).map(Number);
const full = args.includes('--full');
if (!out || (live && !user)) {
  console.error('usage: node tools/marks.mjs <outdir> [--live site --user u --password p [--course 90] [--activity cmid]] [--locked-user u] [--rigs ..] [--widths ..] [--full]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const HEIGHT = { 400: 860, 768: 1024, 1366: 768, 1920: 1080, 2560: 1440 };

let server = null;
let base = live;
if (!live) {
  server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  base = server.resolvedUrls.local[0].replace(/\/$/, '');
}
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-domain-blocking-for-3d-apis'] });
const results = { checks: [], skipped: [], memory: {} };
let fails = 0;
const check = (name, ok, detail = '') => {
  results.checks.push({ name, ok: !!ok, detail });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};
const skip = (name, why) => {
  results.skipped.push({ name, why });
  console.log(`skip ${name}: ${why}`);
};
const settle = (page, ms) => page.waitForTimeout(ms);
const hubUrl = live ? `${live}/local/mooblox/index.php` : `${base}/hub.html?n=6&locked=1`;
const playUrl = `${live}/local/mooblox/play.php?id=${course}`;

async function context(rig, who = user, pw = password) {
  const ctx = await browser.newContext({ deviceScaleFactor: 1, ...RIGS[rig] });
  await noPointerLock(ctx);
  if (live) {
    const page = await ctx.newPage();
    await page.goto(`${live}/login/index.php`);
    await page.fill('#username', who);
    await page.fill('#password', pw);
    await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
    await page.close();
  }
  return ctx;
}

async function open(ctx, url, errors) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  await page.goto(url);
  await page.waitForFunction(() => window.mooblox?.marks && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 120000 });
  await settle(page, 1500);
  return page;
}

/** In-page: the mark, the leg to it, and what the chip says. */
function state() {
  const m = window.mooblox.marks;
  const chip = document.querySelector('.mooblox-mark');
  return { mark: m.mark, leg: m.leg(), chip: chip && !chip.hidden ? chip.textContent.trim() : null, refused: chip?.dataset['refused'] ?? null };
}

/** In-page: heap and the GPU estimate, as tools/hub.mjs. */
function memory() {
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
  const samples = r.getContext().getContextAttributes().antialias ? 4 : 1;
  const shadow = v.view.stage.sun.castShadow ? v.view.stage.sun.shadow.mapSize.x : 0;
  bytes += r.domElement.width * r.domElement.height * 8 * samples + shadow * shadow * 4;
  return +((performance.memory.usedJSHeapSize + bytes) / 1048576).toFixed(1);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Opens the hub book (B on a keyboard, its button on touch). */
async function openBook(page, rig) {
  if (rig === 'low') await page.tap('.mooblox-hud-book');
  else await page.keyboard.press('KeyB');
  return page.waitForSelector('.mooblox-gbook', { timeout: 5000 }).then(() => true, () => false);
}

/** Clicks "Mark" in `sel` and reads the refusal shown in its row and the mark after. */
async function refusal(page, sel) {
  const button = await page.$(`${sel} .mooblox-gbook-mark`);
  if (!button) return null;
  await button.scrollIntoViewIfNeeded();
  await button.click();
  await settle(page, 300);
  return page.evaluate((s) => ({ text: document.querySelector(`${s} .mooblox-gbook-refused`)?.textContent ?? '', mark: window.mooblox.marks.mark, open: !!document.querySelector('.mooblox-gbook') }), sel);
}

async function hub(rig) {
  const errors = [];
  const ctx = await context(rig);
  let page = await open(ctx, hubUrl, errors);
  const t = `hub ${rig}`;
  // Start clean: the chip's clear empties the mark, and a reload keeps it empty.
  if ((await page.evaluate(state)).mark) {
    await page.click('.mooblox-mark-clear');
    await settle(page, 600);
  }
  let s = await page.evaluate(state);
  check(`${t}: no mark, no chip`, s.mark === null && s.chip === null, JSON.stringify(s));
  check(`${t}: the book opens`, await openBook(page, rig));
  const rows = await page.$$eval('.mooblox-gbook-course', (els) => els.map((e) => ({ id: Number(e.dataset['course']), locked: e.classList.contains('locked') })));
  const hubCourses = await page.evaluate(() => window.mooblox.hub.data.courses.length);
  check(`${t}: one book row per course`, rows.length === hubCourses && hubCourses > 0, `${rows.length} rows, ${hubCourses} courses`);
  const lockedCourse = rows.find((r) => r.locked);
  if (lockedCourse) {
    const r = await refusal(page, `.mooblox-gbook-course[data-course="${lockedCourse.id}"] > .mooblox-gbook-head`);
    check(`${t}: a locked course refuses with its reason`, r && r.mark === null && r.open && /:\s*\S/.test(r.text), r?.text);
  } else skip(`${t}: a locked course refuses`, 'this student has no locked course (see --locked-user)');
  // The course's islands, loaded on open.
  await page.click(`.mooblox-gbook-course[data-course="${course}"] .mooblox-gbook-open`);
  const loaded = await page.waitForSelector(`.mooblox-gbook-course[data-course="${course}"] .mooblox-gbook-island`, { timeout: 30000 }).then(() => true, () => false);
  check(`${t}: the course's islands load on open`, loaded);
  const lockedIsland = await page.$eval(`[data-course="${course}"]`, (c) => [...c.querySelectorAll('.mooblox-gbook-island')].find((i) => i.querySelector(':scope > .mooblox-gbook-head .mooblox-gbook-mark.locked'))?.dataset['section'] ?? null);
  if (lockedIsland) {
    const r = await refusal(page, `[data-course="${course}"] .mooblox-gbook-island[data-section="${lockedIsland}"] > .mooblox-gbook-head`);
    check(`${t}: a locked island refuses with its reason`, r && r.mark === null && r.open && /:\s*\S/.test(r.text), r?.text);
  } else skip(`${t}: a locked island refuses`, 'no locked island in this course');
  const lockedRow = await page.$eval(`[data-course="${course}"]`, (c) => c.querySelector('.mooblox-gbook-row.locked')?.dataset['cmid'] ?? null);
  if (lockedRow) {
    const r = await refusal(page, `[data-course="${course}"] .mooblox-gbook-row[data-cmid="${lockedRow}"]`);
    check(`${t}: a locked activity refuses with its reason`, r && r.mark === null && r.open && /:\s*\S/.test(r.text), r?.text);
  } else skip(`${t}: a locked activity refuses`, 'no locked activity in this course');
  // The activity to mark: --activity, else the first open one on the course's second island.
  const pick = await page.$eval(`[data-course="${course}"]`, (c, want) => {
    const rows = [...c.querySelectorAll('.mooblox-gbook-island')].slice(1).flatMap((i) => [...i.querySelectorAll('.mooblox-gbook-row:not(.locked)')]);
    const row = want ? c.querySelector(`.mooblox-gbook-row[data-cmid="${want}"]`) : rows[0];
    return row ? { cmid: Number(row.dataset['cmid']), name: row.querySelector('.mooblox-gbook-name').textContent, dest: JSON.parse(row.querySelector('.mooblox-gbook-mark').dataset['mark']) } : null;
  }, wanted);
  if (rig === 'medium') {
    for (const w of widths) {
      await page.setViewportSize({ width: w, height: HEIGHT[w] ?? 900 });
      await settle(page, 400);
      await page.screenshot({ path: join(out, `book-hub-${w}.png`) });
      const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(`${t}: book at ${w} px has no sideways scroll`, scroll <= 0, `${scroll} px`);
    }
    await page.setViewportSize(RIGS.medium.viewport);
  }
  check(`${t}: an open activity to mark`, !!pick, pick ? `${pick.name} (${pick.cmid})` : '');
  if (!pick) return { ctx, page, errors, pick };
  await page.click(`.mooblox-gbook-row[data-cmid="${pick.cmid}"] .mooblox-gbook-mark`);
  await settle(page, 800);
  s = await page.evaluate(state);
  const closed = await page.evaluate(() => !document.querySelector('.mooblox-gbook'));
  check(`${t}: Mark sets the mark and closes the book`, same(s.mark, pick.dest) && closed, JSON.stringify(s.mark));
  check(`${t}: the chip names it`, s.chip?.includes(pick.name), s.chip);
  check(`${t}: legFor from the hub = gate to the course`, same(s.leg, { kind: 'gate', to: course }), JSON.stringify(s.leg));
  if (rig === 'medium') await page.screenshot({ path: join(out, 'chip-hub-1366.png') });
  if (rig === 'low') await page.screenshot({ path: join(out, 'chip-hub-400.png') });
  // A reload keeps it.
  await page.close();
  page = await open(ctx, hubUrl, errors);
  await page.waitForFunction((n) => document.querySelector('.mooblox-mark')?.textContent.includes(n), pick.name, { timeout: 15000 }).catch(() => undefined);
  s = await page.evaluate(state);
  check(`${t}: a reload keeps the mark and its name`, same(s.mark, pick.dest) && s.chip?.includes(pick.name), `${JSON.stringify(s.mark)} · ${s.chip}`);
  results.memory[t] = await page.evaluate(memory);
  return { ctx, page, errors, pick };
}

/** Course: legs on the way to the hub's mark, then the course's own ways to mark. */
async function inCourse(rig, ctx, pick, errors) {
  const t = `course ${rig}`;
  const page = await open(ctx, playUrl, errors);
  let s = await page.evaluate(state);
  check(`${t}: the mark arrives with the page`, same(s.mark, pick.dest), JSON.stringify(s.mark));
  check(`${t}: legFor on the home island = port of the mark's island`, same(s.leg, { kind: 'port', section: pick.dest.section }), JSON.stringify(s.leg));
  // Go there (Book) sails and walks to it: sample the legs on the way.
  if (rig === 'low') await page.tap('.mooblox-hud-book');
  else await page.keyboard.press('KeyB');
  await page.waitForSelector(`.mooblox-book-row[data-cmid="${pick.cmid}"] .mooblox-book-go`, { timeout: 5000 });
  await page.$eval(`.mooblox-book-row[data-cmid="${pick.cmid}"] .mooblox-book-go`, (b) => b.scrollIntoView());
  await page.click(`.mooblox-book-row[data-cmid="${pick.cmid}"] .mooblox-book-go`);
  const seen = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 150000) {
    const leg = (await page.evaluate(state)).leg;
    const kind = leg?.kind ?? 'none';
    if (seen.at(-1) !== kind) seen.push(kind);
    if (kind === 'arrived') break;
    await settle(page, 400);
  }
  check(`${t}: legs on the way: port → pad → arrived`, seen.includes('port') && seen.includes('pad') && seen.at(-1) === 'arrived' && seen.indexOf('port') < seen.indexOf('pad'), seen.join(' → '));
  s = await page.evaluate(state);
  check(`${t}: arriving leaves the mark for the guide (L9 clears it)`, same(s.mark, pick.dest), JSON.stringify(s.mark));
  // Hold E (long press on touch) at the pad marks it: first mark something else from the course book.
  if (rig === 'low') await page.tap('.mooblox-hud-book');
  else await page.keyboard.press('KeyB');
  await page.waitForSelector('.mooblox-book', { timeout: 5000 });
  const other = await page.$eval('.mooblox-book', (b, cmid) => {
    const row = [...b.querySelectorAll('.mooblox-book-row:not(.locked)')].find((r) => Number(r.dataset['cmid']) !== cmid);
    return row ? Number(row.dataset['cmid']) : null;
  }, pick.cmid);
  await page.$eval(`.mooblox-book-row[data-cmid="${other}"] .mooblox-gbook-mark`, (b) => b.scrollIntoView());
  await page.click(`.mooblox-book-row[data-cmid="${other}"] .mooblox-gbook-mark`);
  await settle(page, 700);
  s = await page.evaluate(state);
  check(`${t}: the course book's Mark replaces the mark and closes the book`, s.mark?.activity === other && !(await page.$('.mooblox-book')), JSON.stringify(s.mark));
  const near = await page.evaluate(() => window.mooblox.interaction.nearId);
  if (rig === 'low') {
    const go = await page.$('.mooblox-prompt:not([hidden]) .mooblox-prompt-go');
    if (go) {
      await go.dispatchEvent('pointerdown');
      await settle(page, 900);
      await go.dispatchEvent('pointerup');
      await go.dispatchEvent('click');
    }
  } else {
    await page.keyboard.down('KeyE');
    await settle(page, 900);
    await page.keyboard.up('KeyE');
  }
  await settle(page, 500);
  s = await page.evaluate(state);
  const panel = await page.evaluate(() => !!document.querySelector('.mooblox-panel-backdrop:not([hidden]), .mooblox-panel:not([hidden]) iframe'));
  check(`${t}: holding ${rig === 'low' ? 'the prompt' : 'E'} at the pad marks it, nothing opens`, near === pick.cmid && s.mark?.activity === pick.cmid && !panel, `near ${near}, ${JSON.stringify(s.mark)}`);
  // The spyglass: Q (or its sea HUD button). Ashore it only says to sail out; afloat it zooms and marks the island in its lens.
  const raise = () => (rig === 'low' ? page.evaluate(() => [...document.querySelectorAll('.mooblox-sea-hud .tools button')].find((b) => b.textContent.startsWith('Spyglass'))?.click()) : page.keyboard.press('KeyQ'));
  const spyState = () => page.evaluate(() => ({ open: !document.querySelector('.mooblox-spy').hidden, ashore: document.querySelector('.mooblox-spy').classList.contains('ashore'), fov: window.mooblox.view.stage.camera.fov, target: window.mooblox.marks.spyglass.target }));
  const fov0 = (await spyState()).fov;
  await raise();
  await settle(page, 300);
  let spy = await spyState();
  check(`${t}: ashore the spyglass says to sail out and does not zoom`, spy.open && spy.ashore && spy.fov === fov0, JSON.stringify(spy));
  await settle(page, 2600);
  // Go there to the other activity (another island) and raise the spyglass once afloat: the island ahead comes into the lens.
  if (rig === 'low') await page.tap('.mooblox-hud-book');
  else await page.keyboard.press('KeyB');
  await page.waitForSelector(`.mooblox-book-row[data-cmid="${other}"] .mooblox-book-go`, { timeout: 5000 });
  await page.$eval(`.mooblox-book-row[data-cmid="${other}"] .mooblox-book-go`, (b) => b.scrollIntoView());
  await page.click(`.mooblox-book-row[data-cmid="${other}"] .mooblox-book-go`);
  const sailing = await page.waitForFunction(() => window.mooblox.mode === 'sail', null, { timeout: 90000 }).then(() => true, () => false);
  let target = null;
  if (sailing) {
    await raise();
    const t1 = Date.now();
    while (Date.now() - t1 < 30000 && !target) {
      await settle(page, 300);
      spy = await spyState();
      target = spy.target;
      if (!spy.open) break;
    }
    check(`${t}: afloat the spyglass rises, zooms and names the island ahead`, spy.open && !spy.ashore && spy.fov < fov0 / 2 && !!target, `${target?.name ?? 'none'}, fov ${spy.fov}`);
    await page.screenshot({ path: join(out, `spyglass-${rig}.png`) });
  } else check(`${t}: Go there puts the boat on the water`, false);
  if (target && !target.locked) {
    // The boat sails on: the mark is whatever island the lens names at the tap.
    await page.waitForFunction(() => window.mooblox.marks.spyglass.target, null, { timeout: 10000 }).catch(() => undefined);
    const named = await page.evaluate(() => {
      const t = window.mooblox.marks.spyglass.target;
      document.querySelector('.mooblox-spy-mark').click();
      return t;
    });
    await settle(page, 500);
    s = await page.evaluate(state);
    spy = await spyState();
    check(`${t}: the spyglass marks the island in its lens and lowers`, !!named && same(s.mark, named.dest) && s.mark.kind === 'island' && !spy.open && spy.fov === fov0, `${named?.name}: ${JSON.stringify(s.mark)}`);
  } else if (target) skip(`${t}: the spyglass marks an island`, `the island in the lens is locked (${target.name})`);
  await page.waitForFunction(() => window.mooblox.mode === 'walk', null, { timeout: 120000 }).catch(() => undefined);
  results.memory[t] = await page.evaluate(memory);
  // Leave the student with no mark.
  await page.click('.mooblox-mark-clear').catch(() => undefined);
  await settle(page, 800);
  s = await page.evaluate(state);
  check(`${t}: the chip's clear empties the mark`, s.mark === null && s.chip === null, JSON.stringify(s));
  await page.close();
}

/** Hub → gate → island → pad in one runtime: needs L5's gate; skipped until the hub raises one. */
async function fullVoyage(rig, ctx, pick, errors) {
  const t = `voyage ${rig}`;
  const page = await open(ctx, hubUrl, errors);
  const gate = await page.evaluate(() => !!window.mooblox.gate);
  if (!gate) {
    skip(`${t}: hub → gate → island → pad`, 'gates and crossings come in L5 (window.mooblox.gate absent); turn on with --full once L5 is on hub');
    await page.close();
    return;
  }
  const nav = await page.evaluate(() => performance.getEntriesByType('navigation').length);
  check(`${t}: one gate stands at the marked course's placeholder`, await page.evaluate((c) => window.mooblox.gate.raised === 1 && window.mooblox.gate.course === c, pick.dest.course));
  await page.evaluate(() => window.mooblox.gate.autopilot());
  const seen = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 240000) {
    const leg = (await page.evaluate(state)).leg;
    const kind = leg?.kind ?? 'none';
    if (seen.at(-1) !== kind) seen.push(kind);
    if (kind === 'port' && seen.length > 1) break;
    await settle(page, 500);
  }
  check(`${t}: gate → port in one runtime`, seen[0] === 'gate' && seen.at(-1) === 'port' && (await page.evaluate(() => performance.getEntriesByType('navigation').length)) === nav, seen.join(' → '));
  await page.close();
}

for (const rig of rigs) {
  const { ctx, page, errors, pick } = await hub(rig);
  await page.close();
  if (live && pick) await inCourse(rig, ctx, pick, errors);
  else if (!live) skip(`course ${rig}`, 'the course legs run on a live site (--live)');
  if (full && pick) await fullVoyage(rig, ctx, pick, errors);
  else skip(`voyage ${rig}: hub → gate → island → pad`, 'gates and crossings come in L5; run with --full once L5 is on hub');
  check(`${rig}: no page errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// A course locked by a path refuses Mark with Path flow's reason.
if (live && lockedUser) {
  const ctx = await context('medium', lockedUser, lockedPassword);
  const errors = [];
  const page = await open(ctx, hubUrl, errors);
  await openBook(page, 'medium');
  const locked = await page.$eval('.mooblox-gbook', (b) => b.querySelector('.mooblox-gbook-course.locked')?.dataset['course'] ?? null);
  const before = await page.evaluate(() => window.mooblox.marks.mark);
  const r = locked ? await refusal(page, `.mooblox-gbook-course[data-course="${locked}"] > .mooblox-gbook-head`) : null;
  check(`path student: a locked course refuses with Path flow's reason`, r && same(r.mark, before) && /finished/.test(r.text), r?.text ?? 'no locked course');
  await page.screenshot({ path: join(out, 'book-locked-course-1366.png') });
  await ctx.close();
}

writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
console.log(`${results.checks.length - fails}/${results.checks.length} passed, ${results.skipped.length} skipped; MB ${JSON.stringify(results.memory)}`);
await browser.close();
await server?.close();
process.exit(fails ? 1 : 0);
