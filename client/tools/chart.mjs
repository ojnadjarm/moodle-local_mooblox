// Chart world level and tap to mark (hub plan L7): node tools/chart.mjs <outdir> [--n 3,10,100] [--rigs medium,low]
//   [--widths 400,768,1366,1920,2560] [--live <site> --user <u> --password <pw> [--course 90]]
// Hub, per rig and course count: the chart opens on the world level with the hub and one glyph per course on its horizon slot
// (chart bearing = the placeholder's sea bearing, <= 1°); a tap marks a course (the mark is set, the chart flags it), a locked
// course refuses with its reason, the hub says "You are here"; the mouse shows a hand over a glyph (medium); over 10 courses
// the search finds a course, names it and its row marks it; a reload and a crossing (keeper hop) keep the mark. Course: the chart opens on the course level;
// a tap marks an island, the card's row an activity; the world level marks a course and the hub; the mark carries hub → course.
// The marked course's arch rises at sea at the chart's bearing (<= 1°). Unmark (T2769): the compass has no clear button; the
// marked glyph's card (hub course, course island for its activity) clears the mark, and it marks again.
// Shots: the world chart at 10 and 100 courses and the course chart, at every width. Writes results.json; exit 0 = all pass.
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
const course = Number(flag('--course', '0'));
const counts = flag('--n', '3,10,100').split(',').filter(Boolean).map(Number);
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
const widths = flag('--widths', '400,768,1366,1920,2560').split(',').filter(Boolean).map(Number);
if (!out || (live && !user)) {
  console.error('usage: node tools/chart.mjs <outdir> [--n ..] [--rigs ..] [--widths ..] [--live site --user u --password p [--course id]]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const HEIGHT = { 400: 860, 768: 1024, 1366: 768, 1920: 1080, 2560: 1440 };
const DEG = Math.PI / 180;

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
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function context(opts) {
  const ctx = await browser.newContext({ deviceScaleFactor: 1, ...opts });
  await noPointerLock(ctx);
  if (live) {
    const page = await ctx.newPage();
    await page.goto(`${live}/login/index.php`);
    await page.fill('#username', user);
    await page.fill('#password', password);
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
  await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 180000 });
  await settle(page, 1200);
  return page;
}

/** Opens the chart and waits for its level (the world level waits for the hub payload). */
async function chart(page, level) {
  await page.evaluate(() => window.mooblox.openMap(true));
  if (level === 'world') {
    await page.waitForFunction(() => window.mooblox.chart.probe.ready, null, { timeout: 30000 });
    await page.evaluate(() => window.mooblox.chart.setLevel('world'));
  } else await page.evaluate(() => window.mooblox.chart.setLevel('course'));
  await settle(page, 700);
  return page.evaluate(() => window.mooblox.chart.probe);
}

/** Taps (touch) or clicks (mouse) the canvas over a hit's centre. */
async function tapHit(page, rig, hit) {
  const box = await page.evaluate(() => {
    const r = window.mooblox.chart.element.querySelector('canvas').getBoundingClientRect();
    return { x: r.left, y: r.top, dpr: window.mooblox.chart.probe.dpr };
  });
  const x = box.x + hit.x / box.dpr;
  const y = box.y + hit.y / box.dpr;
  // An open card over the glyph (phone) is closed first, as a kid would.
  const covered = await page.evaluate(([cx, cy]) => {
    const c = window.mooblox.chart.element.querySelector('.mooblox-chart-card');
    const r = c && !c.hidden ? c.getBoundingClientRect() : null;
    return !!r && cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
  }, [x, y]);
  if (covered) {
    const close = page.locator('.mooblox-chart-card .x');
    if (rig === 'low') await close.tap();
    else await close.click();
    await settle(page, 200);
  }
  if (rig === 'low') await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await settle(page, 300);
  return page.evaluate(() => window.mooblox.chart.probe);
}

const hitFor = (p, dest) => p.hits.find((h) => same(h.dest, dest));

/** Clears the mark with the card's Clear mark (T2769): the compass has none; returns the probe after. */
async function unmark(page, rig, tag) {
  check(`${tag}: the compass has no clear-mark button`, (await page.locator('.mooblox-next button').count()) === 0);
  const b = page.locator('.mooblox-chart-card .unmark');
  const shown = (await b.count()) === 1;
  if (shown) {
    if (rig === 'low') await b.tap();
    else await b.click();
    await settle(page, 300);
  }
  const p = await page.evaluate(() => window.mooblox.chart.probe);
  check(`${tag}: the mark's card clears it on the chart`, shown && p.mark === null && /Mark cleared/.test(p.card ?? ''), `${JSON.stringify(p.mark)} ${p.card}`);
  return p;
}
const mb = async (page) => page.evaluate(() => Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576));

async function shots(page, name, rig) {
  if (rig !== 'medium') return page.screenshot({ path: join(out, `${name}-${rig}.png`) });
  for (const w of widths) {
    await page.setViewportSize({ width: w, height: HEIGHT[w] ?? 900 });
    await settle(page, 700);
    await page.screenshot({ path: join(out, `${name}-w${w}.png`) });
  }
  await page.setViewportSize(RIGS.medium.viewport);
  await settle(page, 400);
}

async function hubRun(rig, n) {
  const tag = `${rig} ${live ? 'live' : `n=${n}`}`;
  const ctx = await context(RIGS[rig]);
  const errors = [];
  const url = live ? `${live}/local/mooblox/index.php` : `${base}/hub.html?n=${n}&done=${Math.min(2, n)}&locked=${n > 3 ? 2 : 0}&path=${Math.min(6, n)}`;
  const page = await open(ctx, url, errors);
  if (!live) await page.evaluate(() => localStorage.removeItem('mooblox-dev-mark'));
  let p = await chart(page, 'world');
  const data = await page.evaluate(() => ({ courses: window.mooblox.hub.data.courses.map((c) => ({ id: c.id, state: c.state, fullname: c.fullname })), slots: window.mooblox.hub.horizon.slots.map((s) => ({ course: s.course, bearing: s.bearing })) }));
  check(`${tag}: opens on the world level`, p.level === 'world', p.level);
  check(`${tag}: hub + one glyph per course`, p.hits.length === data.slots.length + 1, `${p.hits.length} hits, ${data.slots.length} slots`);
  let worst = 0;
  for (const s of data.slots) worst = Math.max(worst, Math.abs((await page.evaluate((c) => window.mooblox.chart.probe.bearing(c), s.course)) - s.bearing));
  check(`${tag}: chart bearing = sea bearing for every course`, worst <= DEG, `worst ${(worst / DEG).toFixed(4)}°`);
  const open1 = data.courses.find((c) => c.state !== 'locked');
  if (open1) {
    p = await tapHit(page, rig, hitFor(p, { kind: 'course', course: open1.id }));
    check(`${tag}: a tap marks a course`, same(p.mark, { kind: 'course', course: open1.id }) && /Marked/.test(p.card ?? ''), `${JSON.stringify(p.mark)} card ${p.card}`);
    // The pick raises that course's arch on the hub's horizon (L5/L6) at the chart's bearing.
    await settle(page, 600);
    const g = await page.evaluate((c) => {
      const m = window.mooblox;
      const mouth = m.hub.horizon.mouth;
      const at = m.hub.horizon.arches.spot(c);
      const fx = Math.sin(mouth.yaw);
      const fz = Math.cos(mouth.yaw);
      const b = (q) => Math.atan2((q.z - mouth.z) * fx - (q.x - mouth.x) * fz, (q.x - mouth.x) * fx + (q.z - mouth.z) * fz);
      return { raised: m.gate.raised, course: m.gate.course, gate: at ? b(at) : null, chart: m.chart.probe.bearing(c) };
    }, open1.id);
    check(`${tag}: the arch rises at the chart's bearing (<= 1°)`, g.raised === 1 && g.course === open1.id && g.gate !== null && Math.abs(g.gate - g.chart) <= DEG, JSON.stringify(g));
    const hit = hitFor(p, { kind: 'course', course: open1.id });
    p = await tapHit(page, rig, hit);
    check(`${tag}: tapping the marked course again keeps the mark and offers Clear mark`, same(p.mark, { kind: 'course', course: open1.id }) && /Your mark/.test(p.card ?? ''), p.card ?? '');
    p = await unmark(page, rig, tag);
    p = await tapHit(page, rig, hit);
  }
  const locked = data.courses.find((c) => c.state === 'locked');
  if (locked) {
    const before = p.mark;
    p = await tapHit(page, rig, hitFor(p, { kind: 'course', course: locked.id }));
    check(`${tag}: a locked course refuses with its reason`, same(p.mark, before) && /Can't mark this: .+/.test(p.card ?? ''), p.card ?? '');
  } else skip(`${tag}: locked course`, 'none locked here');
  p = await tapHit(page, rig, hitFor(p, { kind: 'hub' }));
  check(`${tag}: the hub says "You are here"`, /You are here/.test(p.card ?? ''), p.card ?? '');
  if (rig === 'medium') {
    const h = p.hits[1];
    const cur = await page.evaluate(async (hit) => {
      const c = window.mooblox.chart.element.querySelector('canvas');
      const r = c.getBoundingClientRect();
      return { x: r.left + hit.x / window.mooblox.chart.probe.dpr, y: r.top + hit.y / window.mooblox.chart.probe.dpr };
    }, h);
    await page.mouse.move(cur.x, cur.y);
    await settle(page, 150);
    check(`${tag}: the mouse shows a hand over a glyph`, (await page.evaluate(() => window.mooblox.chart.element.querySelector('canvas').style.cursor)) === 'pointer');
  }
  if (data.slots.length > 10) {
    const target = data.courses.filter((c) => c.state !== 'locked').at(-1);
    const q = target.fullname.slice(0, Math.max(4, target.fullname.length - 1));
    await page.evaluate((v) => window.mooblox.chart.probe.search(v), q);
    await settle(page, 400);
    p = await page.evaluate(() => window.mooblox.chart.probe);
    const rows = await page.evaluate(() => [...window.mooblox.chart.element.querySelectorAll('.mooblox-chart-list button')].map((b) => b.textContent));
    check(`${tag}: search finds the course and names it`, p.found.includes(target.id) && rows.some((r) => r.includes(target.fullname)), `${rows.length} rows`);
    await shots(page, `world-search-n${data.slots.length}`, rig);
    const row = page.locator('.mooblox-chart-list button', { hasText: target.fullname }).first();
    if (rig === 'low') await row.tap();
    else await row.click();
    await settle(page, 300);
    p = await page.evaluate(() => window.mooblox.chart.probe);
    check(`${tag}: a found row marks its course`, same(p.mark, { kind: 'course', course: target.id }), JSON.stringify(p.mark));
    await page.evaluate(() => window.mooblox.chart.probe.search(''));
  }
  await page.evaluate(() => window.mooblox.chart.probe.tap(-100, -100));
  results.memory[`hub ${tag}`] = await mb(page);
  await shots(page, `world-n${data.slots.length}`, rig);
  const kept = p.mark;
  if (!live) await page.evaluate(() => undefined);
  await page.reload();
  await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 180000 });
  await settle(page, 800);
  const after = await chart(page, 'world');
  check(`${tag}: the mark survives a reload and shows on the chart`, kept && same(after.mark, kept), JSON.stringify(after.mark));
  if (!live) {
    // A crossing: the hub keeper hops to another open course; the mark is not that course, so it stays and the chart shows it.
    const other = data.courses.find((c) => c.state !== 'locked' && !same({ kind: 'course', course: c.id }, kept));
    await page.evaluate(() => window.mooblox.openMap(false));
    await page.evaluate(() => window.mooblox.keepers.open());
    const go = `.mooblox-keeper [data-away="course"][data-course="${other.id}"] .mooblox-keeper-go`;
    await page.waitForSelector(go, { timeout: 15000 });
    await page.click(go);
    await page.waitForFunction((place) => window.mooblox?.place === place && document.querySelector('#mooblox-root')?.dataset['ready'] === '1' && window.moobloxShell?.travelling === 'idle', `course:${other.id}`, { timeout: 60000 });
    await settle(page, 1500);
    const crossed = await chart(page, 'world');
    check(`${tag}: the mark survives a crossing (keeper hop to another course) and shows on its chart`, same(crossed.mark, kept) && crossed.hits.some((h) => h.here && same(h.dest, { kind: 'course', course: other.id })), JSON.stringify({ mark: crossed.mark, in: other.id }));
  }
  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
  return kept;
}

async function courseRun(rig, kept) {
  const tag = `${rig} course`;
  const ctx = await context(RIGS[rig]);
  const errors = [];
  const url = live ? `${live}/local/mooblox/play.php?id=${course}` : `${base}/sea.html?quality=medium&fresh=1&chart=12`;
  const page = await open(ctx, url, errors);
  let p = await chart(page, 'course');
  // Entering the marked course is arriving: the mark clears (D25); any other mark carries over.
  if (live && kept) check(`${tag}: the mark carries hub → course (cleared on arriving at it)`, same(kept, { kind: 'course', course }) ? p.mark === null : same(p.mark, kept), JSON.stringify(p.mark));
  check(`${tag}: opens on the course level`, p.level === 'course' && p.hits.length > 0, `${p.hits.length} islands`);
  // The island underfoot says "You are here" (a mark there would clear at once); the next one marks.
  let isl = null;
  let underfoot = false;
  for (const h of p.hits.filter((x) => x.dest.kind === 'island')) {
    p = await tapHit(page, rig, h);
    if (/You are here/.test(p.card ?? '')) underfoot = !same(p.mark, h.dest);
    else {
      isl = h;
      break;
    }
  }
  check(`${tag}: a tap marks an island (the one underfoot says "You are here")`, isl && (same(p.mark, isl.dest) || /Can't mark this/.test(p.card ?? '')), `${JSON.stringify(p.mark)} ${p.card}${underfoot ? ' (one underfoot)' : ''}`);
  const act = page.locator('.mooblox-chart-card li button:not(.locked)').first();
  if (await act.count()) {
    const id = Number(await act.getAttribute('data-activity'));
    if (rig === 'low') await act.tap();
    else await act.click();
    await settle(page, 300);
    p = await page.evaluate(() => window.mooblox.chart.probe);
    check(`${tag}: the card's row marks an activity`, p.mark?.kind === 'activity' && p.mark.activity === id, JSON.stringify(p.mark));
    p = await unmark(page, rig, tag);
    const row = page.locator(`.mooblox-chart-card li button[data-activity="${id}"]`);
    if (rig === 'low') await row.tap();
    else await row.click();
    await settle(page, 300);
  } else skip(`${tag}: activity`, 'the island has no open activity');
  await page.evaluate(() => window.mooblox.chart.probe.tap(-100, -100));
  await shots(page, 'course', rig);
  p = await chart(page, 'world');
  check(`${tag}: the world level opens in a course`, p.level === 'world');
  const other = p.hits.find((h) => h.dest.kind === 'course' && !h.here);
  if (other) {
    p = await tapHit(page, rig, other);
    check(`${tag}: a tap on the world level marks a course`, same(p.mark, other.dest) || /Can't mark this/.test(p.card ?? ''), `${JSON.stringify(p.mark)} ${p.card}`);
  }
  p = await tapHit(page, rig, hitFor(p, { kind: 'hub' }));
  check(`${tag}: a tap marks the hub`, same(p.mark, { kind: 'hub' }), JSON.stringify(p.mark));
  await page.evaluate(() => window.mooblox.chart.probe.tap(-100, -100));
  await shots(page, 'world-in-course', rig);
  results.memory[`course ${tag}`] = await mb(page);
  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

try {
  for (const rig of rigs) {
    let kept = null;
    for (const n of live ? [0] : counts) kept = await hubRun(rig, n);
    if (!live || course) await courseRun(rig, kept);
    else skip(`${rig} course`, 'no --course given');
  }
} finally {
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
  await browser.close();
  await server?.close();
}
const total = results.checks.length;
console.log(`${total - fails}/${total} passed, ${results.skipped.length} skipped; memory MB ${JSON.stringify(results.memory)}`);
process.exit(fails ? 1 : 0);
