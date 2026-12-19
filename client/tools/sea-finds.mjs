// Sea finds on a live course: node tools/sea-finds.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--rig medium|low]
//   [--kinds star,raised,chest,bottle] [--slot 0-5] [--lane k] [--from 0] [--count 99] [--reload] [--shot] [--dist <dir>]
// One rig, one fresh page: for each chosen find (by id, from..from+count) put the boat a few metres short of it, sail in
// (W, or the touch stick on the low rig), hop (Space, or the touch jump button) when it is raised; checks it is taken and
// counted (HUD; logbook for chests and bottles). --reload then reloads and checks the catch is still there.
// --slot n keeps only the n-th find of each lane; --lane k only lane k's finds (one page per lane keeps the boat's jumps short).
// CHROME_BIN=<full chromium> runs it in new-headless Chromium (the headless shell draws this page at a few frames a second).
// Each check is appended to <outdir>/checks.jsonl as it lands, so a cut-short run keeps what it found.
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { loadChromium } from './playwright.mjs';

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
const name = flag('--rig', 'medium');
const kinds = flag('--kinds', 'star,raised,chest,bottle').split(',');
const slot = flag('--slot', '');
const lane = flag('--lane', '');
const from = Number(flag('--from', '0'));
const count = Number(flag('--count', '99'));
const reload = process.argv.includes('--reload');
const shot = process.argv.includes('--shot');
if (!out || !live || !user) {
  console.error('usage: node tools/sea-finds.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--rig medium|low] [--kinds ...] [--slot n] [--lane k] [--from n] [--count n] [--reload] [--shot] [--dist dir]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const TYPES = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webm': 'audio/webm', '.m4a': 'audio/mp4', '.wasm': 'application/wasm' };
const play = `${live}/local/mooblox/play.php?id=${course}`;
const ready = (page) => page.waitForFunction(() => window.mooblox?.view && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 120000 });
/** `p`, or null when it has not settled in `ms` (a page that stopped drawing frames). */
const stalls = (p, ms = 120000) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms).unref())]);
const checks = [];
const check = (what, ok, detail = '') => {
  const c = { rig: name, what, ok: !!ok, detail };
  checks.push(c);
  appendFileSync(join(out, 'checks.jsonl'), `${JSON.stringify(c)}\n`);
  console.log(`${name} ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
};
const kindOf = (f) => (f.what === 'star' ? (f.y >= 2 ? 'raised' : 'star') : f.what);

/** In-page: heap and the GPU estimate of sea-perf (geometry, textures, canvas, shadow map). */
function memory() {
  const v = window.mooblox;
  const r = v.stage.renderer;
  const geos = new Set();
  const textures = new Set();
  v.stage.scene.traverse((o) => {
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
  const shadow = v.stage.sun.castShadow ? v.stage.sun.shadow.mapSize.x : 0;
  bytes += r.domElement.width * r.domElement.height * 8 * samples + shadow * shadow * 4;
  return { heapMb: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), gpuMb: +(bytes / 1048576).toFixed(1) };
}

/** In-page: what the HUD counters and the logbook show now. */
function shown() {
  const m = window.mooblox;
  const hud = Object.fromEntries([...document.querySelectorAll('.mooblox-sea-hud .count')].map((c) => [c.title, Number(c.querySelector('span')?.textContent)]));
  m.openJournal(true);
  const journal = document.body.innerText.includes('Message in a bottle') ? ['bottle'] : [];
  if (/\bGem\b/.test(document.body.innerText)) journal.push('gem');
  m.openJournal(false);
  return { hud, journal, counts: { ...m.counts }, taken: m.finds.filter((f) => f.taken).map((f) => f.id) };
}

/**
 * In-page: puts the boat `back` m short of find `i` (`side` m off its line; null: where it is), sails in (hopping for a
 * raised one) until taken or passed.
 */
async function sailInto({ i, back, touch, budgetMs, side = 0 }) {
  const m = window.mooblox;
  const f = m.finds[i];
  if (back !== null) {
    // A star is met across its lane (its arc neighbours, 3.2 m along the lane, stay out of reach); other finds from the clearest side.
    const arc = f.what === 'star' ? m.finds.filter((g) => g.what === 'star' && Math.floor(g.id / 6) === Math.floor(f.id / 6)) : [];
    const lane = arc.length > 1 ? Math.atan2(arc.at(-1).x - arc[0].x, arc.at(-1).z - arc[0].z) : null;
    let best = { a: 0, clear: -Infinity };
    for (let k = 0; k < 16; k++) {
      const a = lane === null ? (k / 16) * Math.PI * 2 : lane + (k % 2 ? 1 : -1) * (Math.PI / 2);
      const clear = Math.min(...m.islands.map((s) => Math.hypot(s.x - (f.x + Math.sin(a) * back), s.z - (f.z + Math.cos(a) * back)) - s.radius));
      if (clear > best.clear) best = { a, clear };
    }
    (typeof m.place === 'function' ? m.place : Object.getPrototypeOf(m).place)(f.x + Math.sin(best.a) * back + Math.cos(best.a) * side, f.z + Math.cos(best.a) * back - Math.sin(best.a) * side, best.a + Math.PI);
  }
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  for (let k = 0; k < 8; k++) await frame();
  // The rig's synthetic touch pointers (ids 41, 42) are not real, so the browser refuses to capture them.
  if (touch && !Element.prototype.setPointerCapture.rig) {
    const capture = Element.prototype.setPointerCapture;
    Element.prototype.setPointerCapture = Object.assign(
      function (id) {
        if (id !== 41 && id !== 42) capture.call(this, id);
      },
      { rig: true },
    );
  }
  const press = (what, on) => {
    if (!touch) return window.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: what === 'stick' ? 'KeyW' : 'Space', key: what === 'stick' ? 'w' : ' ' }));
    const el = document.querySelector(what === 'stick' ? '.mooblox-stick' : '.mooblox-jump');
    const r = el.getBoundingClientRect();
    const opts = (dy) => ({ pointerId: what === 'stick' ? 41 : 42, pointerType: 'touch', isPrimary: what === 'stick', bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 + dy, buttons: 1 });
    if (!on) return el.dispatchEvent(new PointerEvent('pointerup', opts(0)));
    el.dispatchEvent(new PointerEvent('pointerdown', opts(0)));
    if (what === 'stick') el.dispatchEvent(new PointerEvent('pointermove', opts(-r.height)));
  };
  const raised = f.y >= 2;
  press('stick', true);
  let d = Infinity;
  let hop = 0;
  let hopped = -1;
  let frames = 0;
  const t0 = performance.now();
  while (!f.taken && performance.now() - t0 < budgetMs) {
    await frame();
    frames++;
    const now = Math.hypot(f.x - m.boat.x, f.z - m.boat.z);
    if (now < d) {
      d = now;
      hop = m.boat.hop ?? 0;
    }
    // A kid hops about a boat length short: the hop peaks (0.36 s up) as the bow reaches the star.
    if (raised && hopped < 0 && now < 2.6 + Math.max(1, m.boat.speed) * 0.3) {
      press('jump', true);
      hopped = frames;
    }
    if (hopped > 0 && frames === hopped + 2) press('jump', false);
    if (d < 6 && now > d + 4) break;
  }
  press('stick', false);
  if (hopped > 0) press('jump', false);
  return { taken: f.taken, d: +d.toFixed(2), hop: +hop.toFixed(2), hopped: hopped > 0, frames, s: +((performance.now() - t0) / 1000).toFixed(1) };
}

const browser = await (await loadChromium()).launch({ headless: true, executablePath: process.env.CHROME_BIN, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const result = { rig: name, kinds, slot, lane, from, count };
try {
  const ctx = await browser.newContext({ ...RIGS[name], deviceScaleFactor: 1 });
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
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  await page.goto(`${live}/login/index.php`);
  await page.fill('#username', user);
  await page.fill('#password', password);
  await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
  await page.goto(play);
  await ready(page);
  await page.waitForTimeout(3000);
  if (name === 'low') await page.touchscreen.tap(200, 300);
  const finds = (await page.evaluate(() => window.mooblox.finds.map((f, i) => ({ i, id: f.id, what: f.what, y: f.y, taken: f.taken })))).map((f) => ({ ...f, kind: kindOf(f) }));
  const targets = finds.filter((f) => kinds.includes(f.kind) && (slot === '' || f.id % 6 === Number(slot)) && (lane === '' || Math.floor(f.id / 6) === Number(lane))).slice(from, from + count);
  result.targets = targets.length;
  for (const t of targets) {
    if (t.taken) {
      check(`${t.kind} #${t.id}: floats untaken at the start`, false, 'already taken');
      continue;
    }
    const before = await page.evaluate(shown);
    const touch = name === 'low';
    let r;
    if (shot && t === targets[0]) {
      // Shots: the find ahead, just off the bow so the sail does not hide it, then the frame it is taken.
      await stalls(page.evaluate(sailInto, { i: t.i, back: 9, touch, budgetMs: 0, side: 1.8 }));
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(out, `${name}-${t.kind}-ahead.png`) });
      r = await stalls(page.evaluate(sailInto, { i: t.i, back: null, touch, budgetMs: 60000 }));
      await page.screenshot({ path: join(out, `${name}-${t.kind}-taken.png`) });
    } else r = await stalls(page.evaluate(sailInto, { i: t.i, back: 5, touch, budgetMs: 60000 }));
    if (!r) {
      check(`${t.kind} #${t.id}: sailing into it takes it`, false, 'page stalled 120 s (no frames); batch cut here');
      break;
    }
    let retried = '';
    if (!r.taken && r.d >= 2.6) {
      retried = `missed by the rig at ${r.d} m, again from 3 m; `;
      r = (await stalls(page.evaluate(sailInto, { i: t.i, back: 3, touch, budgetMs: 60000 }))) ?? r;
    }
    const after = await page.evaluate(shown);
    const fresh = after.taken.filter((id) => !before.taken.includes(id));
    const freshStars = fresh.filter((id) => finds.find((f) => f.id === id)?.what === 'star').length;
    const hudKey = t.what === 'star' ? 'star' : t.kind === 'chest' ? (after.counts.gem > (before.counts.gem ?? 0) ? 'gem' : 'chest') : null;
    const counted = hudKey === 'star' ? freshStars > 0 && after.hud.star - (before.hud.star ?? 0) === freshStars : hudKey ? after.hud[hudKey] === (before.hud[hudKey] ?? 0) + 1 : true;
    const logged = t.kind === 'bottle' ? after.journal.includes('bottle') : hudKey === 'gem' ? after.journal.includes('gem') : true;
    check(
      `${t.kind} #${t.id}: sailing into it takes it, the HUD${t.kind === 'bottle' || hudKey === 'gem' ? ' and the logbook' : ''} show it`,
      r.taken && counted && logged,
      `${retried}y ${t.y.toFixed(1)}, closest ${r.d} m, hop ${r.hop} m${r.hopped ? ' (hopped)' : ''}, ${r.frames} frames in ${r.s} s, also took ${fresh.filter((id) => id !== t.id).join(',') || '-'}, hud ${JSON.stringify(after.hud)}, logbook ${after.journal.join('+') || '-'}`,
    );
  }
  result.memory = await page.evaluate(memory);
  console.log(name, 'memory', JSON.stringify(result.memory));
  if (reload) {
    const before = await page.evaluate(shown);
    await page.waitForTimeout(1500);
    await page.reload();
    await ready(page);
    await page.waitForTimeout(2000);
    const kept = await page.evaluate(shown);
    const same = before.taken.every((id) => kept.taken.includes(id)) && Object.entries(before.hud).every(([k, n]) => kept.hud[k] === n) && before.journal.every((j) => kept.journal.includes(j));
    check('a reload keeps the catch (taken finds, HUD counts, logbook)', same, `taken ${before.taken.length} -> ${kept.taken.length}, hud ${JSON.stringify(before.hud)} -> ${JSON.stringify(kept.hud)}, logbook ${before.journal.join('+') || '-'} -> ${kept.journal.join('+') || '-'}`);
  }
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' / '));
  await ctx.close();
} finally {
  await browser.close();
  result.checks = checks;
  writeFileSync(join(out, `results-${name}-${lane || 'all'}-${from}.json`), JSON.stringify(result, null, 2));
}
console.log(`${checks.filter((c) => c.ok).length}/${checks.length} checks`);
process.exit(checks.every((c) => c.ok) ? 0 : 1);
