// UI coherence audit (T2751): node tools/ui-audit.mjs <outdir> --live <site> --user <u> --password <pw> [--course 90] [--rigs medium,low] [--checks]
// Per rig and place (hub quay, hub sea, course island, course sea): a shot, the book's shot, and every visible HUD element (class, text,
// box) into inventory.json. --checks adds the T2751 checks: the hub book lists courses only with "Go to"; the course book's "Go to"
// sails to another island and marks it; the compass shows the mark and clears on arrival. Exit 0 = every check passed.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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
const course = Number(flag('--course', '90'));
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
const checks = args.includes('--checks');
if (!out || !live || !user) {
  console.error('usage: node tools/ui-audit.mjs <outdir> --live site --user u --password p [--course 90] [--rigs medium,low] [--checks]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-domain-blocking-for-3d-apis'] });
const results = { checks: [], inventory: {}, memory: {}, errors: {} };
let fails = 0;
const check = (name, ok, detail = '') => {
  results.checks.push({ name, ok: !!ok, detail });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};
const settle = (page, ms) => page.waitForTimeout(ms);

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
  await page.waitForFunction(() => window.mooblox && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 120000 });
  await settle(page, 2500);
  return page;
}

/** In-page: every visible HUD element over the canvas (the root's own overlays), with its words and box. */
function inventory() {
  const root = document.querySelector('#mooblox-root');
  const seen = [];
  const walk = (el, depth) => {
    for (const c of el.children) {
      if (c.tagName === 'CANVAS' || c.tagName === 'STYLE') continue;
      const r = c.getBoundingClientRect();
      const st = getComputedStyle(c);
      const visible = r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.05 && !c.hidden;
      if (!visible) continue;
      const own = (c.className && typeof c.className === 'string' ? c.className : c.tagName.toLowerCase()).split(/\s+/)[0];
      const words = (c.innerText || c.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (depth === 0 || /hud|tools|counts|count|pill|chip|mark|next|sound|avatar|book|prompt|toast|hint|legend|banner|flag/.test(own)) {
        seen.push({ el: own, depth, words, box: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] });
      }
      if (depth < 2) walk(c, depth + 1);
    }
  };
  walk(root, 0);
  return seen;
}

/** In-page: the compass pennant (null when hidden) and the mark. */
function compass() {
  const step = window.mooblox?.pointing?.step?.step;
  return { flag: step?.rank === 0 ? step.name : null, mark: window.mooblox?.marks?.mark ?? null };
}

/** In-page: heap and the GPU estimate (as tools/marks.mjs). */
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

async function openBook(page, rig) {
  if (rig === 'low') await page.evaluate(() => document.querySelector('.mooblox-bag [data-item="book"]').click());
  else await page.keyboard.press('KeyB');
  await page.waitForSelector('.mooblox-panel, .mooblox-gbook, .mooblox-book', { timeout: 8000 }).catch(() => undefined);
  await settle(page, 700);
}

async function closeBook(page) {
  await page.keyboard.press('Escape');
  await settle(page, 500);
}

async function shoot(page, rig, place, withBook = true) {
  const key = `${place}-${rig}`;
  await page.screenshot({ path: join(out, `${key}.png`) });
  results.inventory[key] = await page.evaluate(inventory);
  if (!withBook) return;
  await openBook(page, rig);
  await page.screenshot({ path: join(out, `${key}-book.png`) });
  results.inventory[`${key}-book`] = await page.evaluate(() =>
    [...document.querySelectorAll('.mooblox-gbook-course, .mooblox-book-row, .mooblox-book-section h3, .mooblox-gbook-row, .mooblox-gbook-island')].slice(0, 30).map((e) => ({
      el: e.className.split(/\s+/).slice(0, 2).join('.'),
      words: e.innerText.replace(/\s+/g, ' ').trim().slice(0, 100),
      buttons: [...e.querySelectorAll('button')].map((b) => b.innerText.trim()).filter(Boolean),
    })),
  );
  await closeBook(page);
}

/** Puts the boat out at sea, `ahead` m off the place's first port mouth. */
async function toSea(page, ahead = 60) {
  await page.evaluate((a) => {
    const v = window.mooblox;
    const m = v.ports[0].mouth;
    // The hub's handle names its place 'hub'; the sea's place() is one step down.
    const place = typeof v.place === 'function' ? v.place : Object.getPrototypeOf(v).place;
    place(m.x + Math.sin(m.yaw) * a, m.z + Math.cos(m.yaw) * a, m.yaw);
  }, ahead);
  await settle(page, 3000);
}

for (const rig of rigs) {
  const errors = [];
  const ctx = await context(rig);
  // Hub: quay and sea.
  let page = await open(ctx, `${live}/local/mooblox/index.php`, errors);
  if (await page.evaluate(() => !!window.mooblox.marks?.mark)) {
    await page.evaluate(() => window.mooblox.marks.book?.marks?.clear?.());
    await settle(page, 500);
  }
  await shoot(page, rig, 'hub');
  results.memory[`hub-${rig}`] = await page.evaluate(memory);
  if (checks) {
    await openBook(page, rig);
    const rows = await page.evaluate(() => ({
      courses: document.querySelectorAll('.mooblox-gbook-course').length,
      hub: window.mooblox.hub.data.courses.length,
      activities: document.querySelectorAll('.mooblox-gbook-row, .mooblox-gbook-island, .mooblox-book-row').length,
      go: [...document.querySelectorAll('.mooblox-gbook-course:not(.locked) .mooblox-gbook-go')].length,
      open: document.querySelectorAll('.mooblox-gbook-course:not(.locked)').length,
      islandsButton: document.querySelectorAll('.mooblox-gbook-open').length,
    }));
    check(`hub ${rig}: book lists courses only`, rows.courses === rows.hub && rows.activities === 0 && rows.islandsButton === 0, JSON.stringify(rows));
    check(`hub ${rig}: every open course has Go to`, rows.go === rows.open && rows.open > 0, `${rows.go}/${rows.open}`);
    const go = await page.$(`.mooblox-gbook-course[data-course="${course}"] .mooblox-gbook-go`);
    if (go) await go.click();
    await settle(page, 1200);
    const s = await page.evaluate(() => ({ ...(() => { const step = window.mooblox.pointing.step?.step; return { flag: step?.rank === 0 ? step.name : null }; })(), mark: window.mooblox.marks.mark, book: !!document.querySelector('.mooblox-gbook') }));
    check(`hub ${rig}: Go to marks the course, closes the book, the button quiet on the way`, s.mark?.kind === 'course' && s.mark.course === course && !s.book && s.flag === null, JSON.stringify(s));
    await page.screenshot({ path: join(out, `hub-goto-${rig}.png`) });
    // The walk to the port, the boarding and the sail out end afloat, short of the course's placeholder, the helm the kid's.
    const sailed = await page
      .waitForFunction((id) => {
        const v = window.mooblox;
        const slot = v.hub.horizon.slots.find((p) => p.course === id);
        return document.querySelector('#mooblox-root').dataset['arrived'] === '1' && v.mode === 'sail' && Math.hypot(v.boat.x - slot.x, v.boat.z - slot.z) < 45;
      }, course, { timeout: 120000 })
      .then(() => true, () => false);
    const where = await page.evaluate((id) => {
      const v = window.mooblox;
      const slot = v.hub.horizon.slots.find((p) => p.course === id);
      return { mode: v.mode, metres: Math.round(Math.hypot(v.boat.x - slot.x, v.boat.z - slot.z)) };
    }, course);
    check(`hub ${rig}: Go to walks to the port, boards and sails out to the course`, sailed, JSON.stringify(where));
    await page.screenshot({ path: join(out, `hub-sailed-${rig}.png`) });
    await page.evaluate(() => window.mooblox.marks.book.marks.clear());
    await settle(page, 600);
    const c = await page.evaluate(compass);
    check(`hub ${rig}: clearing the mark takes it off the big button`, c.flag === null && c.mark === null, JSON.stringify(c));
  }
  await toSea(page);
  await shoot(page, rig, 'hub-sea', false);
  await page.close();

  // Course: home island and sea.
  page = await open(ctx, `${live}/local/mooblox/play.php?id=${course}`, errors);
  if (await page.evaluate(() => !!window.mooblox.marks?.mark)) {
    await page.evaluate(() => window.mooblox.marks.marks.clear());
    await settle(page, 500);
  }
  await shoot(page, rig, 'course');
  results.memory[`course-${rig}`] = await page.evaluate(memory);
  if (checks) {
    await openBook(page, rig);
    const b = await page.evaluate(() => ({
      rows: document.querySelectorAll('.mooblox-book-row').length,
      open: document.querySelectorAll('.mooblox-book-row:not(.locked)').length,
      go: document.querySelectorAll('.mooblox-book-row:not(.locked) .mooblox-book-go:not(:disabled)').length,
      markButtons: document.querySelectorAll('.mooblox-book .mooblox-gbook-mark').length,
      lockedReasons: [...document.querySelectorAll('.mooblox-book-row.locked')].every((r) => /\S/.test(r.querySelector('.mooblox-book-meta')?.textContent ?? '')),
    }));
    check(`course ${rig}: one Go to per open row, no second Mark button`, b.go === b.open && b.open > 0 && b.markButtons === 0, JSON.stringify(b));
    check(`course ${rig}: locked rows keep their reason`, b.lockedReasons, '');
    // Go to an open activity on another island: it marks, sails, and the compass names it.
    const target = await page.evaluate(() => {
      const here = window.mooblox.marks.where().section;
      const row = [...document.querySelectorAll('.mooblox-book-section')].filter((s) => Number(s.dataset['section']) !== here).flatMap((s) => [...s.querySelectorAll('.mooblox-book-row:not(.locked)')])[0];
      return row ? { cmid: Number(row.dataset['cmid']), name: row.querySelector('.mooblox-book-name').textContent } : null;
    });
    check(`course ${rig}: an open activity on another island`, !!target, JSON.stringify(target));
    if (target) {
      await page.click(`.mooblox-book-row[data-cmid="${target.cmid}"] .mooblox-book-go`);
      await settle(page, 1500);
      const s = await page.evaluate(compass);
      check(`course ${rig}: Go to marks the activity, the button quiet on the way`, s.mark?.kind === 'activity' && s.mark.activity === target.cmid && s.flag === null, JSON.stringify(s));
      await page.screenshot({ path: join(out, `course-goto-${rig}.png`) });
      // Skip the voyage (E on a keyboard, the prompt on touch): the kid lands by the activity, the mark clears on arrival.
      const arrived = await page
        .waitForFunction(() => window.mooblox.marks.leg()?.kind === 'pad' || window.mooblox.marks.mark === null, null, { timeout: 90000 })
        .then(() => true, () => false);
      if (arrived) {
        await page.evaluate((id) => window.mooblox.walkTo?.(id), target.cmid);
        await page.waitForFunction(() => window.mooblox.marks.mark === null, null, { timeout: 60000 }).catch(() => undefined);
      }
      await settle(page, 800);
      const e = await page.evaluate(compass);
      check(`course ${rig}: arriving clears the mark everywhere`, e.mark === null && e.flag === null, JSON.stringify(e));
      await page.screenshot({ path: join(out, `course-arrived-${rig}.png`) });
    }
  }
  await toSea(page);
  await shoot(page, rig, 'course-sea', false);
  await page.close();
  results.errors[rig] = errors;
  await ctx.close();
}
await browser.close();
writeFileSync(join(out, 'inventory.json'), JSON.stringify(results, null, 1));
if (checks) console.log(`${results.checks.length - fails}/${results.checks.length} passed`);
console.log('memory MB', JSON.stringify(results.memory));
process.exit(fails ? 1 : 0);
