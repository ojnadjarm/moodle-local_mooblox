// Hub island checks: node tools/hub.mjs <outdir> [--n 0,1,3,12,40] [--widths 400,768,1366,1920,2560] [--rigs medium,low] [--prefix hub]
//   [--live <site> --user <name> --password <pw> [--badges <Moodle's count>]]  (live: the site's index.php; exit 0 = all pass)
// Per student and rig: 1 port with the boat moored, no pad/lift/portal/warp beam, the hall's badges, the 4 totals (live: equal to
// today's hub, local_mooblox_get_courses), a board row per course with the card's 4 values (search past 10), the start on the quay
// facing the town, heap + GPU MB <= 220; a shot per width.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { loadChromium, noPointerLock } from './playwright.mjs';

const args = process.argv.slice(2);
const out = args.shift();
if (!out) {
  console.error('usage: node tools/hub.mjs <outdir> [--n ..] [--widths ..] [--rigs ..] [--live site --user u --password p [--badges n]]');
  process.exit(2);
}
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i < 0 ? dflt : args.splice(i, 2)[1];
};
const live = flag('--live', '');
const user = flag('--user', '');
const password = flag('--password', '');
const badges = flag('--badges', '');
const counts = flag('--n', live ? user : '0,1,3,12,40').split(',').filter(Boolean);
const widths = flag('--widths', '400,768,1366,1920,2560').split(',').filter(Boolean).map(Number);
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
const prefix = flag('--prefix', 'hub');
mkdirSync(out, { recursive: true });
const HEIGHT = { 400: 860, 768: 1024, 1366: 768, 1920: 1080, 2560: 1440 };
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
// T2813: the T2809/T2810 harbour town (shops, groves, avenues) lifts the medium rig to ~165 MB; the owner's budget is 800.
const MAX_MB = 220;
const QUAY = { u: [-4, 3.5], v: 7.5 };

let server = null;
let base = live;
if (!live) {
  server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  base = server.resolvedUrls.local[0];
}
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};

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

async function open(ctx, n) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  await page.goto(live ? `${live}/local/mooblox/index.php` : `${base}hub.html?n=${n}`);
  await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 120000 });
  await page.waitForTimeout(1500);
  return { page, errors };
}

/** In-page: the scene facts the checks read. */
function facts() {
  const m = window.mooblox;
  const p = m.ports[0];
  const b = m.player.body.position;
  const dx = b.x - p.x;
  const dz = b.z - p.z;
  const turn = m.player.avatar.root.rotation.y - p.yaw;
  const banned = [];
  m.view.stage.scene.traverse((o) => /^(pads?|lifts?|portals?|portal-fluid|portal-arch|arch-cups|warp-beam)$/i.test(o.name) && banned.push(o.name));
  return {
    place: m.place,
    ports: m.ports.length,
    islands: m.islands.length,
    mode: m.mode,
    berth: Math.hypot(m.boat.x - p.berth.x, m.boat.z - p.berth.z),
    banned,
    oldHud: document.querySelectorAll('.mooblox-hub-floor, .mooblox-hub-flash').length,
    quay: { u: dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw), v: dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw) },
    facing: Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))),
    courses: m.hub.data.courses.length,
    badges: m.hub.data.badges.length,
    hall: m.hub.hall,
    totals: m.hub.totals,
    scrollW: document.documentElement.scrollWidth,
  };
}

/** In-page: heap and the GPU estimate (geometry, textures, canvas, shadow map), as tools/sea-live.mjs. */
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
  return { heapMb: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), gpuMb: +(bytes / 1048576).toFixed(1) };
}

/** In-page: today's hub totals for the same student (`local_mooblox_get_courses`, summed as the old hub did). */
async function todayTotals() {
  const cfg = JSON.parse(document.getElementById('mooblox-config').textContent);
  const res = await fetch(`${cfg.wwwroot}/lib/ajax/service.php?sesskey=${cfg.sesskey}&info=local_mooblox_get_courses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify([{ index: 0, methodname: 'local_mooblox_get_courses', args: {} }]),
  });
  const [r] = await res.json();
  if (r.error) return { error: JSON.stringify(r.exception) };
  const sum = (k) => r.data.reduce((n, c) => n + c[k], 0);
  return { gems: sum('gems'), crystals: sum('crystals'), stars: sum('stars'), xp: sum('xp') };
}

/** Opens the board; every course a row with its name, progress, gems and trophies; past 10 the search narrows it. */
async function board(page, tag) {
  await page.evaluate(() => window.mooblox.hub.openBoard());
  await page.waitForSelector('.mooblox-board', { timeout: 10000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(out, `${prefix}-${tag}-board.png`) });
  const r = await page.evaluate(() => {
    const want = window.mooblox.hub.rows();
    const rows = [...document.querySelectorAll('.mooblox-board-row')];
    const bad = want.filter((w, i) => {
      const li = rows[i];
      return !li || li.dataset.course !== String(w.id) || !li.querySelector('.mooblox-board-name').textContent.startsWith(w.name) || li.querySelector('.mooblox-board-bar span').textContent !== w.status || li.querySelector('.gems span').textContent !== w.gems || li.querySelector('.trophies span').textContent !== String(w.trophies);
    });
    return { want: want.length, rows: rows.length, bad: bad.map((w) => w.id), search: !!document.querySelector('.mooblox-board-search input'), first: want[0]?.name ?? '' };
  });
  const empty = r.want === 0 ? await page.locator('.mooblox-board-empty').count() : 1;
  check(`${tag} a board row per course with its 4 values`, r.rows === r.want && r.bad.length === 0 && empty === 1, `${r.rows}/${r.want} rows, bad ${r.bad.join(',') || 'none'}`);
  check(`${tag} search only past 10`, r.search === r.want > 10, `${r.want} courses, search ${r.search}`);
  if (r.search) {
    const word = r.first.split(/\s+/).pop();
    await page.fill('.mooblox-board-search input', word);
    await page.waitForTimeout(200);
    const hit = await page.evaluate((q) => ({ shown: document.querySelectorAll('.mooblox-board-row').length, want: window.mooblox.hub.rows(q).length }), word);
    await page.screenshot({ path: join(out, `${prefix}-${tag}-search.png`) });
    check(`${tag} search narrows the board`, hit.shown === hit.want && hit.shown >= 1 && hit.shown < r.want, `"${word}": ${hit.shown}/${r.want}`);
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
}

try {
  for (const n of counts) {
    for (const name of rigs) {
      const tag = `${live ? n : `n${n}`}-${name}`;
      const ctx = await context(RIGS[name]);
      const { page, errors } = await open(ctx, n);
      await page.screenshot({ path: join(out, `${prefix}-${tag}-start.png`) });
      const f = await page.evaluate(facts);
      check(`${tag} the hub place`, f.place === 'hub' && f.islands === 1, `${f.place}, ${f.islands} island`);
      check(`${tag} 1 port, the boat moored`, f.ports === 1 && f.mode === 'walk' && f.berth < 1.5, `${f.ports} port, ${f.mode}, boat ${f.berth.toFixed(2)} m from the berth`);
      check(`${tag} 0 pads, lifts, portal arches, warp beams`, f.banned.length === 0 && f.oldHud === 0, f.banned.join(',') || 'none');
      check(`${tag} starts on the quay facing the town`, f.quay.u >= QUAY.u[0] && f.quay.u <= QUAY.u[1] && Math.abs(f.quay.v) <= QUAY.v && Math.PI - f.facing < 0.1, `u ${f.quay.u.toFixed(1)} v ${f.quay.v.toFixed(1)}, ${f.facing.toFixed(2)} rad from the sea`);
      const cap = f.hall.capacity;
      check(`${tag} the hall shows the student's badges`, (badges === '' || f.badges === +badges) && f.hall.shown === (f.badges <= cap ? f.badges : cap - 1), `${f.badges} badges${badges === '' ? '' : ` (Moodle ${badges})`}, ${f.hall.shown} shown, ${cap} places`);
      if (live) {
        const t = await page.evaluate(todayTotals);
        const same = ['gems', 'crystals', 'stars', 'xp'].every((k) => t[k] === f.totals[k]);
        check(`${tag} the 4 totals equal today's hub`, same, `gems ${f.totals.gems}/${t.gems}, crystals ${f.totals.crystals}/${t.crystals}, stars ${f.totals.stars}/${t.stars}, level ${f.totals.level} (xp ${f.totals.xp}/${t.xp})${t.error ?? ''}`);
      } else check(`${tag} the 4 totals`, f.totals.level >= (f.totals.xp >= 50 ? 1 : 0), JSON.stringify({ gems: f.totals.gems, crystals: f.totals.crystals, stars: f.totals.stars, level: f.totals.level, xp: f.totals.xp }));
      await board(page, tag);
      const mem = await page.evaluate(memory);
      check(`${tag} heap + GPU <= ${MAX_MB} MB`, mem.heapMb + mem.gpuMb <= MAX_MB, `heap ${mem.heapMb} + GPU ${mem.gpuMb} = ${(mem.heapMb + mem.gpuMb).toFixed(1)} MB`);
      check(`${tag} no page errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
      await ctx.close();
    }
    for (const w of widths) {
      const ctx = await context({ viewport: { width: w, height: HEIGHT[w] ?? 900 }, hasTouch: w < 800 });
      const { page } = await open(ctx, n);
      const tag = `${live ? n : `n${n}`}-${w}`;
      await page.screenshot({ path: join(out, `${prefix}-${tag}.png`) });
      const f = await page.evaluate(facts);
      check(`${tag} no horizontal scroll`, f.scrollW <= w, `scrollW ${f.scrollW}`);
      await ctx.close();
    }
  }
} finally {
  writeFileSync(join(out, `${prefix}-checks.json`), JSON.stringify(results, null, 1));
  await browser.close();
  await server?.close();
}
console.log(`${results.filter((r) => r.ok).length} ok, ${fails} failed`);
process.exit(fails ? 1 : 0);
