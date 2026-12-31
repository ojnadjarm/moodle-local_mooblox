// Book and world marking (L8) and the portal crossing (L5): node tools/marks.mjs <outdir> [--live <site> --user <u> --password <pw> [--course id]]
//   [--locked-user <u> --locked-password <pw>] [--rigs medium,low] [--widths 400,768,1366,1920,2560] [--full [--crossings 6]]
// Hub, per rig: clearing empties the mark and the compass; the hub book (B or its button) lists one row per course, a locked one
// with no Go there and its reason; Go there marks the course, closes the book, the big button names it, legFor says gate to it; a
// reload keeps it. Book shots at 5 widths.
// --full, per rig, in one runtime: one arch stands at the marked course; its portal lights as the boat sails at it; under it the
// crossing runs swallow → tunnel → emerge under a light veil (never black) and lands at the course's port with an arch behind the
// boat, no page load (live: play.php?id= in the address bar); then the course book's Go there to an open activity on another
// island: legs port → pad → arrived; holding E (long press on touch) at the pad marks it; the spyglass from the boat marks an island;
// clearing empties the mark (on the chart since T2769; here through the store). Then --crossings hub ↔ course crossings and their memory peak (MB, ≤ 800).
// Without --live the hub runs on the dev page (hub.html, ?locked=1) and crosses into the dev courses. Writes results.json; exit 0 =
// every check passed.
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
let course = Number(flag('--course', live ? '0' : '101'));
const crossings = Number(flag('--crossings', '6'));
const lockedUser = flag('--locked-user', '');
const lockedPassword = flag('--locked-password', password);
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
const widths = flag('--widths', '400,768,1366,1920,2560').split(',').filter(Boolean).map(Number);
const full = args.includes('--full');
if (!out || (live && !user)) {
  console.error('usage: node tools/marks.mjs <outdir> [--live site --user u --password p [--course id]] [--locked-user u] [--rigs ..] [--widths ..] [--full [--crossings 6]]');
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
/** The memory budget over the crossings (MB, heap and GPU estimate). */
const PEAK_MB = 800;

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

const ready = () => window.mooblox?.marks && document.querySelector('#mooblox-root')?.dataset['ready'] === '1';

async function open(ctx, url, errors) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  await page.goto(url);
  await page.waitForFunction(ready, null, { timeout: 120000 });
  await settle(page, 1500);
  return page;
}

/** In-page: the mark, the leg to it, and what the pin stands on for it (null when it is not the mark's). */
function state() {
  const m = window.mooblox.marks;
  const pin = window.mooblox.pointing.lead;
  return { mark: m.mark, leg: m.leg(), flag: pin?.lead.own ? (pin.lead.sail?.name ?? pin.name) : null };
}

/** In-page: empties the mark through the store (the chart's card clears it for a kid, T2769). */
function clearMark() {
  (window.mooblox.marks.marks ?? window.mooblox.marks.book?.marks)?.clear();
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

/** In-page: logs every crossing step with its time, and the least veil and light-behind-the-glass cover seen in the tunnel, once per frame. */
function watchCrossing() {
  const w = (window.__crossing = { steps: [], veilMin: 1, skyMin: 1, tunnelLight: null });
  let last = '';
  const tick = () => {
    const phase = window.moobloxShell.travelling;
    if (phase !== last) w.steps.push([Math.round(performance.now()), (last = phase)]);
    const veil = document.querySelector('.mooblox-veil');
    if (phase === 'tunnel' && veil) {
      w.veilMin = Math.min(w.veilMin, +getComputedStyle(veil).opacity);
      const sky = veil.querySelector('.mooblox-veil-sky');
      w.skyMin = Math.min(w.skyMin, sky ? +getComputedStyle(sky).opacity : 0);
      if (w.tunnelLight === null) {
        const c = veil.querySelector('canvas');
        const d = c?.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        // The see-through facets as seen: over the light behind them (its darkest stop, #e6f6ff).
        const back = sky ? ((0.2126 * 230 + 0.7152 * 246 + 0.0722 * 255) / 255) * +getComputedStyle(sky).opacity : 0;
        let sum = 0;
        if (d) for (let i = 0; i < d.length; i += 4 * 97) { const a = d[i + 3] / 255; sum += (a * (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2])) / 255 + (1 - a) * back; }
        w.tunnelLight = d ? +(sum / (d.length / (4 * 97))).toFixed(2) : 0;
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Opens the book (B on a keyboard, its button on touch). */
async function openBook(page, rig, sel = '.mooblox-gbook') {
  if (rig === 'low') await page.evaluate(() => document.querySelector('.mooblox-bag [data-item="book"]').click());
  else await page.keyboard.press('KeyB');
  return page.waitForSelector(sel, { timeout: 5000 }).then(() => true, () => false);
}

async function hub(rig) {
  const errors = [];
  const ctx = await context(rig);
  let page = await open(ctx, hubUrl, errors);
  const t = `hub ${rig}`;
  if ((await page.evaluate(state)).mark) {
    await page.evaluate(clearMark);
    await settle(page, 600);
  }
  let s = await page.evaluate(state);
  check(`${t}: no mark, the big button leads to none`, s.mark === null && s.flag === null, JSON.stringify(s));
  check(`${t}: the book opens`, await openBook(page, rig));
  const rows = await page.$$eval('.mooblox-gbook-course', (els) =>
    els.map((e) => ({ id: Number(e.dataset['course']), locked: e.classList.contains('locked'), go: !!e.querySelector('.mooblox-gbook-go:not(:disabled)'), why: e.querySelector('.mooblox-gbook-meta')?.textContent.trim() ?? '' })),
  );
  const hubCourses = await page.evaluate(() => window.mooblox.hub.data.courses.length);
  check(`${t}: one book row per course`, rows.length === hubCourses && hubCourses > 0, `${rows.length} rows, ${hubCourses} courses`);
  const locked = rows.find((r) => r.locked);
  if (locked) check(`${t}: a locked course has no Go there and says why`, !locked.go && /\S/.test(locked.why), locked.why);
  else skip(`${t}: a locked course says why`, 'this student has no locked course (see --locked-user)');
  // Live without --course: the student's first open course.
  if (!course) course = rows.find((r) => r.go)?.id ?? 0;
  const row = rows.find((r) => r.id === course);
  check(`${t}: course ${course} is open with Go there`, !!row?.go, JSON.stringify(row ?? null));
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
  if (!row?.go) return { ctx, page, errors, marked: false };
  await page.click(`.mooblox-gbook-course[data-course="${course}"] .mooblox-gbook-go`);
  await settle(page, 1200);
  s = await page.evaluate(state);
  const closed = await page.evaluate(() => !document.querySelector('.mooblox-gbook'));
  const dest = { kind: 'course', course };
  check(`${t}: Go there marks the course and closes the book`, s.mark?.kind === 'course' && s.mark.course === course && closed, JSON.stringify(s.mark));
  // The way there goes by itself with the button quiet; a step of the kid's own takes over and brings the button back.
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', key: 'w', bubbles: true })));
  await settle(page, 400);
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', key: 'w', bubbles: true })));
  await settle(page, 1200);
  s = await page.evaluate(state);
  check(`${t}: the kid takes over and the big button names it`, !!s.flag, s.flag);
  check(`${t}: legFor from the hub = gate to the course`, same(s.leg, { kind: 'gate', to: course }), JSON.stringify(s.leg));
  await page.screenshot({ path: join(out, `compass-hub-${rig}.png`) });
  // A reload keeps it.
  const mark = s.mark;
  await page.close();
  page = await open(ctx, hubUrl, errors);
  s = await page.evaluate(state);
  check(`${t}: a reload keeps the mark`, same(s.mark, mark) && s.mark?.course === dest.course, JSON.stringify(s.mark));
  results.memory[t] = await page.evaluate(memory);
  return { ctx, page, errors, marked: true };
}

/** Hub → arch → portal → island → pad in one runtime, then the course's own ways to mark and the crossings' memory peak. */
async function voyage(rig, page) {
  const t = `voyage ${rig}`;
  await page.evaluate(() => (window.__runtime = 1));
  await page.evaluate(watchCrossing);
  const g = await page.evaluate(() => ({ raised: window.mooblox.gate?.raised, course: window.mooblox.gate?.course }));
  check(`${t}: one arch stands at the marked course`, g.raised === 1 && g.course === course, JSON.stringify(g));
  check(`${t}: the autopilot heads under it`, await page.evaluate(() => window.mooblox.gate.autopilot()));
  let glow = 0;
  const shot = { before: false, inside: false };
  const until = Date.now() + 240000;
  while (Date.now() < until) {
    const p = await page.evaluate(() => {
      const v = window.mooblox;
      if (!v?.boat) return { phase: window.moobloxShell.travelling, place: null, glow: 0, d: null };
      const a = v.hub?.horizon?.arches?.spot?.(v.gate?.course);
      return { phase: window.moobloxShell.travelling, place: v.place, glow: v.gate && v.gate.portal.course === v.gate.course ? v.gate.portal.glow : 0, d: a ? Math.hypot(v.boat.x - a.x, v.boat.z - a.z) : null };
    });
    if (p.place === 'hub') glow = Math.max(glow, p.glow);
    if (!shot.before && p.place === 'hub' && p.d !== null && p.d < 26 && p.glow > 0.5) shot.before = !!(await page.screenshot({ path: join(out, `voyage-${rig}-1-before.png`) }));
    if (!shot.inside && p.phase === 'tunnel') shot.inside = !!(await page.screenshot({ path: join(out, `voyage-${rig}-2-inside.png`) }));
    if (p.phase === 'idle' && String(p.place).startsWith('course')) break;
    await settle(page, 60);
  }
  await page.waitForFunction(ready, null, { timeout: 30000 }).catch(() => undefined);
  await settle(page, 300);
  await page.screenshot({ path: join(out, `voyage-${rig}-3-arrival.png`) });
  const w = await page.evaluate(() => ({
    ...window.__crossing,
    runtime: window.__runtime,
    place: window.mooblox.place,
    url: location.pathname + location.search,
    gate: window.mooblox.arrivalGate?.() ?? null,
    mode: window.mooblox.mode,
    speed: window.mooblox.boat.speed,
  }));
  const steps = w.steps.map((s) => s[1]);
  const from = w.steps.find((s) => s[1] === 'swallow')?.[0];
  const to = w.steps.findLast((s) => s[1] === 'idle')?.[0];
  const seconds = from !== undefined && to !== undefined ? +((to - from) / 1000).toFixed(2) : null;
  check(`${t}: the portal lights as the boat sails at it`, glow > 0.8, `glow ${glow.toFixed(2)}`);
  check(`${t}: crossing steps swallow → tunnel → emerge, in one runtime`, same(steps.slice(-4), ['swallow', 'tunnel', 'emerge', 'idle']) && w.runtime === 1, `${steps.join(' → ')}, runtime ${w.runtime}`);
  check(`${t}: the crossing takes about a second and a half`, seconds !== null && seconds <= 2, `${seconds} s`);
  check(`${t}: never black: the veil and the light behind its glass cover the swap, its tunnel light`, w.veilMin >= 0.99 && w.skyMin >= 0.99 && w.tunnelLight > 0.6, `cover ${w.veilMin}, light behind ${w.skyMin}, light ${w.tunnelLight}`);
  check(`${t}: lands in course ${course}`, w.place === `course:${course}` && (!live || w.url.endsWith(`play.php?id=${course}`)), `${w.place} ${w.url}`);
  check(`${t}: sails out of the course's portal arch`, !!w.gate && w.mode === 'sail' && w.speed > 4, `${JSON.stringify(w.gate)} ${w.mode} ${w.speed?.toFixed(1)}`);
  await settle(page, 2500);
  await inCourse(rig, page);
  await memoryPeak(rig, page);
}

/** Course, in the runtime the crossing landed in: Go there's legs, holding E at the pad, the spyglass, the compass's clear. */
async function inCourse(rig, page) {
  const t = `course ${rig}`;
  await openBook(page, rig, '.mooblox-book');
  const pick = await page.evaluate(() => {
    const here = window.mooblox.marks.where().section;
    const row = [...document.querySelectorAll('.mooblox-book-section')].filter((s) => Number(s.dataset['section']) !== here).flatMap((s) => [...s.querySelectorAll('.mooblox-book-row:not(.locked)')])[0];
    return row ? { cmid: Number(row.dataset['cmid']), name: row.querySelector('.mooblox-book-name').textContent } : null;
  });
  check(`${t}: an open activity on another island`, !!pick, JSON.stringify(pick));
  if (!pick) return;
  await page.$eval(`.mooblox-book-row[data-cmid="${pick.cmid}"] .mooblox-book-go`, (b) => b.scrollIntoView());
  await page.click(`.mooblox-book-row[data-cmid="${pick.cmid}"] .mooblox-book-go`);
  await settle(page, 1200);
  let s = await page.evaluate(state);
  check(`${t}: Go there marks the activity, the button quiet on the way`, s.mark?.kind === 'activity' && s.mark.activity === pick.cmid && s.flag === null, JSON.stringify(s));
  const seen = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 150000) {
    s = await page.evaluate(state);
    const kind = s.mark === null ? 'cleared' : (s.leg?.kind ?? 'none');
    if (seen.at(-1) !== kind) seen.push(kind);
    if (kind === 'arrived' || kind === 'cleared') break;
    await settle(page, 400);
  }
  check(`${t}: legs on the way: port → pad → arrived`, seen.includes('port') && seen.includes('pad') && seen.indexOf('port') < seen.indexOf('pad') && ['arrived', 'cleared'].includes(seen.at(-1)), seen.join(' → '));
  // Holding E (long press on touch) at the pad marks it, nothing opens (standing there, arriving clears it again at once).
  await page.evaluate(clearMark);
  await settle(page, 600);
  const near = await page.evaluate(() => window.mooblox.interaction.nearId);
  await page.evaluate(() => {
    const w = (window.__held = { mark: null });
    const i = window.mooblox.interaction;
    const mark = i.markHold;
    i.markHold = (a) => {
      mark?.(a);
      w.mark = window.mooblox.marks.mark;
    };
    i.refreshPrompt();
  });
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
  const held = await page.evaluate(() => window.__held.mark);
  const panel = await page.evaluate(() => !!document.querySelector('.mooblox-panel-backdrop:not([hidden]), .mooblox-panel:not([hidden]) iframe'));
  check(`${t}: holding ${rig === 'low' ? 'the prompt' : 'E'} at the pad marks it, nothing opens`, near === pick.cmid && held?.activity === pick.cmid && !panel, `near ${near}, ${JSON.stringify(held)}`);
  // The spyglass: Q (or the bag's). Ashore it only says to sail out; afloat it zooms and marks the island in its lens.
  const raise = () => (rig === 'low' ? page.evaluate(() => document.querySelector('.mooblox-bag [data-item="spyglass"]').click()) : page.keyboard.press('KeyQ'));
  const spyState = () => page.evaluate(() => ({ open: !document.querySelector('.mooblox-spy').hidden, ashore: document.querySelector('.mooblox-spy').classList.contains('ashore'), fov: window.mooblox.view.stage.camera.fov, target: window.mooblox.marks.spyglass.target }));
  const fov0 = (await spyState()).fov;
  await raise();
  await settle(page, 300);
  let spy = await spyState();
  check(`${t}: ashore the spyglass says to sail out and does not zoom`, spy.open && spy.ashore && spy.fov === fov0, JSON.stringify(spy));
  await settle(page, 2600);
  // Go there to an activity on another island and raise the spyglass once afloat: the island ahead comes into the lens.
  await openBook(page, rig, '.mooblox-book');
  const other = await page.evaluate(() => {
    const here = window.mooblox.marks.where().section;
    const row = [...document.querySelectorAll('.mooblox-book-section')].filter((s) => Number(s.dataset['section']) !== here).flatMap((s) => [...s.querySelectorAll('.mooblox-book-row:not(.locked)')])[0];
    return row ? Number(row.dataset['cmid']) : null;
  });
  if (other === null) {
    skip(`${t}: the spyglass marks an island`, 'no open activity on another island');
    return;
  }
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
  results.memory[t] = await page.evaluate(memory);
  const before = await page.evaluate(state);
  await page.evaluate(clearMark);
  await settle(page, 800);
  s = await page.evaluate(state);
  check(`${t}: the compass's clear empties the mark (the course's Next may show)`, before.mark !== null && s.mark === null, `${JSON.stringify(before.mark)} → ${JSON.stringify(s)}`);
}

/** Hub ↔ course crossings in the one runtime (the arch's and the return portal's way), the memory after each, its peak. */
async function memoryPeak(rig, page) {
  const t = `crossings ${rig}`;
  const samples = [];
  let landed = 0;
  for (let i = 0; i < crossings; i++) {
    const toHub = i % 2 === 0;
    await page.evaluate(({ c, hub }) => void window.moobloxShell.travel(hub ? { kind: 'hub', from: c } : { kind: 'course', course: c }), { c: course, hub: toHub });
    const ok = await page
      .waitForFunction((want) => window.moobloxShell.travelling === 'idle' && window.mooblox?.place === want && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', toHub ? 'hub' : `course:${course}`, { timeout: 60000 })
      .then(() => true, () => false);
    if (ok) landed++;
    await settle(page, 1500);
    samples.push(await page.evaluate(memory));
  }
  const peak = Math.max(...samples);
  results.memory[t] = peak;
  check(`${t}: ${crossings} crossings land, one runtime`, landed === crossings && (await page.evaluate(() => window.__runtime)) === 1, `${landed}/${crossings}`);
  check(`${t}: memory peak ≤ ${PEAK_MB} MB`, peak <= PEAK_MB, samples.join(', '));
  if (!live) return;
  // Back (the browser's) crosses to the place before, in the same runtime.
  await page.goBack();
  const back = await page
    .waitForFunction(() => window.moobloxShell.travelling === 'idle' && window.mooblox?.place === 'hub' && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 60000 })
    .then(() => true, () => false);
  check(`${t}: Back crosses to the hub, one runtime`, back && (await page.evaluate(() => window.__runtime)) === 1, await page.evaluate(() => location.pathname + location.search));
}

for (const rig of rigs) {
  const { ctx, page, errors, marked } = await hub(rig);
  if (full && marked) await voyage(rig, page);
  else skip(`voyage ${rig}: hub → arch → island → pad`, full ? 'the course could not be marked' : 'run with --full');
  await page.close();
  check(`${rig}: no page errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// A course locked by a path says Path flow's reason and offers no Go there.
if (live && lockedUser) {
  const ctx = await context('medium', lockedUser, lockedPassword);
  const errors = [];
  const page = await open(ctx, hubUrl, errors);
  await openBook(page, 'medium');
  const r = await page.$eval('.mooblox-gbook', (b) => {
    const row = b.querySelector('.mooblox-gbook-course.locked');
    return row ? { go: !!row.querySelector('.mooblox-gbook-go:not(:disabled)'), why: row.querySelector('.mooblox-gbook-meta')?.textContent ?? '' } : null;
  });
  check(`path student: a locked course says Path flow's reason, no Go there`, r && !r.go && /finished/.test(r.why), r?.why ?? 'no locked course');
  await page.screenshot({ path: join(out, 'book-locked-course-1366.png') });
  await ctx.close();
}

writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
console.log(`${results.checks.length - fails}/${results.checks.length} passed, ${results.skipped.length} skipped; MB ${JSON.stringify(results.memory)}`);
await browser.close();
await server?.close();
process.exit(fails ? 1 : 0);
