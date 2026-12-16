// Sea finds on a live course: node tools/sea-finds.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--rigs medium,low] [--dist <dir>]
// Per rig: cast off at the hub, then for one flat star, one raised star, a chest and a bottle: put the boat 12 m short of it,
// sail in (W, or the touch stick on the low rig) and hop (Space, or the touch jump button) when it is raised; checks it is
// taken and counted; then reloads and reads the saved sea progress. Writes results.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
const rigs = flag('--rigs', 'medium,low').split(',');
if (!out || !live || !user) {
  console.error('usage: node tools/sea-finds.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--rigs medium,low] [--dist dir]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const TYPES = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webm': 'audio/webm', '.m4a': 'audio/mp4', '.wasm': 'application/wasm' };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = {};
const play = `${live}/local/mooblox/play.php?id=${course}`;
const ready = (page) => page.waitForFunction(() => window.mooblox?.view && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 120000 });
const settle = (page, ms) => page.waitForTimeout(ms);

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

/** In-page: presses or releases the touch stick (pushed up = ahead) or the jump button with a touch pointer. */
function touch([what, on]) {
  const el = document.querySelector(what === 'stick' ? '.mooblox-stick' : '.mooblox-jump');
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const opts = (dy) => ({ pointerId: what === 'stick' ? 41 : 42, pointerType: 'touch', isPrimary: what === 'stick', bubbles: true, clientX: x, clientY: y + dy, buttons: 1 });
  if (!on) return void el.dispatchEvent(new PointerEvent('pointerup', opts(0)));
  el.dispatchEvent(new PointerEvent('pointerdown', opts(0)));
  if (what === 'stick') el.dispatchEvent(new PointerEvent('pointermove', opts(-r.height)));
}

async function rig(name) {
  const checks = [];
  const errors = [];
  const check = (what, ok, detail = '') => {
    checks.push({ what, ok: !!ok, detail });
    console.log(`${name} ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
  };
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
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  await page.goto(`${live}/login/index.php`);
  await page.fill('#username', user);
  await page.fill('#password', password);
  await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
  await page.goto(play);
  await ready(page);
  await settle(page, 4000);
  if (name === 'low') await page.touchscreen.tap(200, 300);
  const kinds = await page.evaluate(() => {
    const f = window.mooblox.finds;
    return { star: f.filter((x) => x.what === 'star' && x.y < 2).length, raised: f.filter((x) => x.what === 'star' && x.y >= 2).length, chest: f.filter((x) => x.what === 'chest').length, bottle: f.filter((x) => x.what === 'bottle').length };
  });
  console.log(name, 'finds', JSON.stringify(kinds));

  // One of each kind, the boat 12 m short of it on the clearest side, then sail (and hop) through it.
  for (const kind of ['star', 'raised', 'chest', 'bottle']) {
    const go = await page.evaluate((kind) => {
      const m = window.mooblox;
      const i = m.finds.findIndex((f) => !f.taken && (kind === 'star' ? f.what === 'star' && f.y < 2 : kind === 'raised' ? f.what === 'star' && f.y >= 2 : f.what === kind));
      if (i < 0) return null;
      const f = m.finds[i];
      let best = { a: 0, clear: -Infinity };
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const x = f.x + Math.sin(a) * 12;
        const z = f.z + Math.cos(a) * 12;
        const clear = Math.min(...m.islands.map((s) => Math.hypot(s.x - x, s.z - z) - s.radius));
        if (clear > best.clear) best = { a, clear };
      }
      m.place(f.x + Math.sin(best.a) * 12, f.z + Math.cos(best.a) * 12, best.a + Math.PI);
      return { i, y: f.y, before: { ...m.counts } };
    }, kind);
    if (!go) {
      check(`${kind}: one floats on the sea`, false, 'none laid');
      continue;
    }
    await settle(page, 800);
    if (name === 'low') await page.evaluate(touch, ['stick', true]);
    else await page.keyboard.down('KeyW');
    const near = await page.waitForFunction((i) => {
      const m = window.mooblox;
      const f = m.finds[i];
      return f.taken || Math.hypot(f.x - m.boat.x, f.z - m.boat.z) < 5.5;
    }, go.i, { timeout: 8000 }).then(() => true, () => false);
    if (near && kind === 'raised') {
      if (name === 'low') {
        await page.evaluate(touch, ['jump', true]);
        await settle(page, 120);
        await page.evaluate(touch, ['jump', false]);
      } else await page.keyboard.press('Space');
    }
    const closest = await page.evaluate(async (i) => {
      const m = window.mooblox;
      const f = m.finds[i];
      let d = Infinity;
      let hop = 0;
      for (let t = 0; t < 2200; t += 50) {
        d = Math.min(d, Math.hypot(f.x - m.boat.x, f.z - m.boat.z));
        hop = Math.max(hop, m.boat.hop ?? 0);
        await new Promise((r) => setTimeout(r, 50));
      }
      return { d: +d.toFixed(2), hop: +hop.toFixed(2) };
    }, go.i);
    if (name === 'low') await page.evaluate(touch, ['stick', false]);
    else await page.keyboard.up('KeyW');
    const after = await page.evaluate((i) => ({ taken: window.mooblox.finds[i].taken, counts: { ...window.mooblox.counts }, toast: document.querySelector('.mooblox-sea-hud .toast')?.textContent ?? '' }), go.i);
    const counted = kind === 'star' || kind === 'raised' ? after.counts.star > go.before.star : kind === 'chest' ? after.counts.gem > go.before.gem || after.counts.chest > go.before.chest : true;
    check(`${kind}: sailing into it takes it`, after.taken && counted, `y ${go.y.toFixed(1)}, closest ${closest.d} m, hop ${closest.hop} m, counts ${JSON.stringify(after.counts)}`);
  }
  results[name] = { memory: await page.evaluate(memory), kinds };
  const before = await page.evaluate(() => ({ ...window.mooblox.counts }));
  await settle(page, 1500);

  // A reload keeps the catch: the HUD counts and the logbook.
  await page.reload();
  await ready(page);
  await settle(page, 3000);
  const kept = await page.evaluate(() => {
    const m = window.mooblox;
    const hud = [...document.querySelectorAll('.mooblox-sea-hud .counts span')].map((e) => e.textContent).join(' ');
    return { counts: { ...m.counts }, taken: m.finds.filter((f) => f.taken).length, hud };
  });
  await page.screenshot({ path: join(out, `${name}-reload.png`), timeout: 60000 }).catch((e) => console.log('shot', e.message.split('\n')[0]));
  check('a reload keeps the catch (counts, taken finds)', kept.counts.star >= before.star && kept.taken > 0, `before ${JSON.stringify(before)}, after ${JSON.stringify(kept.counts)}, taken ${kept.taken}, hud ${kept.hud}`);
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' / '));
  results[name] = { ...results[name], checks, errors };
  await ctx.close();
}

try {
  for (const r of rigs) await rig(r);
} finally {
  await browser.close();
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
}
const all = Object.values(results).flatMap((r) => r.checks ?? []);
console.log(`${all.filter((c) => c.ok).length}/${all.length} checks`);
process.exit(all.every((c) => c.ok) ? 0 : 1);
