// Rainbow keeper on a live course (as a student): node tools/keeper-live.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--rigs medium,low] [--dist <dir>] [--hops 10] [--video]
// Per rig: one keeper per island; the menu's Hop to a far island not yet built lands the kid beside its keeper, the boat moored
// there, 0 page loads and no loading screen; a locked island's row says Moodle's reason and does not hop; walking away cancels a
// cast; heap + GPU after N hops within 10% of before. Writes results.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { loadChromium, noPointerLock } from './playwright.mjs';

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
const nHops = Number(flag('--hops', '10'));
const video = process.argv.includes('--video');
if (!out || !live || !user) {
  console.error('usage: node tools/keeper-live.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--rigs medium,low] [--dist dir] [--hops 10] [--video]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const TYPES = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webm': 'audio/webm', '.m4a': 'audio/mp4', '.wasm': 'application/wasm' };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = {};
const play = `${live}/local/mooblox/play.php?id=${course}`;
const settle = (page, ms) => page.waitForTimeout(ms);

/** In-page: heap after a GC and the GPU estimate of sea-perf (geometry, textures, canvas, shadow map). */
function memory() {
  window.gc?.();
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
  const built = v.islands.map((s) => s.index).filter((i) => v.keepers.built(i));
  return { heapMb: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), gpuMb: +(bytes / 1048576).toFixed(1), built: built.join(','), geos: geos.size };
}

/** In-page: where the kid stands against island k's keeper and berth, and what shows. */
function where(k) {
  const v = window.mooblox;
  const p = v.player.body.position;
  let keeper = null;
  v.stage.scene.traverse((o) => {
    if (o.name === 'rainbow-keeper' && Math.hypot(o.position.x - v.ports[k].x, o.position.z - v.ports[k].z) < 30) keeper = o;
  });
  const b = v.ports[k].berth;
  const loading = document.querySelector('.mooblox-loading');
  return {
    island: v.view.island,
    mode: v.mode,
    keeper: keeper ? +Math.hypot(keeper.position.x - p.x, keeper.position.z - p.z).toFixed(2) : -1,
    keeperShown: keeper?.visible ?? false,
    boat: +Math.hypot(v.boat.x - b.x, v.boat.z - b.z).toFixed(2),
    loading: !!loading && !loading.hidden && getComputedStyle(loading).display !== 'none' && getComputedStyle(loading).opacity !== '0',
    sky: !document.querySelector('.mooblox-sky-fade:not([hidden])') ? 0 : 1,
  };
}

async function rig(name) {
  const checks = [];
  const errors = [];
  const check = (what, ok, detail = '') => {
    checks.push({ what, ok: !!ok, detail });
    console.log(`${name} ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
  };
  const shot = (page, label) => page.screenshot({ path: join(out, `${name}-${label}.png`) });
  const ctx = await browser.newContext({ ...RIGS[name], deviceScaleFactor: 1, ...(video ? { recordVideo: { dir: out, size: RIGS[name].viewport } } : {}) });
  await noPointerLock(ctx);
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
  await page.goto(`${live}/login/index.php`);
  await page.fill('#username', user);
  await page.fill('#password', password);
  await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  await page.goto(play);
  await page.waitForFunction(() => window.mooblox?.view && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 120000 });
  let loads = 0;
  page.on('framenavigated', (f) => f === page.mainFrame() && loads++);
  await settle(page, 4000);

  // 1. One keeper per island.
  const count = await page.evaluate(() => {
    const v = window.mooblox;
    let n = 0;
    v.stage.scene.traverse((o) => o.name === 'rainbow-keeper' && n++);
    return { scene: n, count: v.keepers.count, islands: v.islands.length, ports: v.ports.length };
  });
  check('one keeper per island (count = islands)', count.scene === count.islands && count.count === count.islands && count.ports === count.islands, JSON.stringify(count));

  // 2. The menu's Hop to the farthest open island, not yet built.
  const far = await page.evaluate(() => {
    const v = window.mooblox;
    const c = v.islands[v.view.island];
    const open = v.islands.filter((s) => s.index !== v.view.island && (!s.section || s.section.available));
    open.sort((a, b) => Math.hypot(b.x - c.x, b.z - c.z) - Math.hypot(a.x - c.x, a.z - c.z));
    const unbuilt = open.find((s) => !v.keepers.built(s.index)) ?? open[0];
    return { i: unbuilt.index, built: v.keepers.built(unbuilt.index), m: Math.round(Math.hypot(unbuilt.x - c.x, unbuilt.z - c.z)) };
  });
  const start = await page.evaluate(() => window.mooblox.view.island);
  await page.evaluate(() => window.mooblox.keepers.open());
  await settle(page, 600);
  await shot(page, '1-menu');
  const t0 = Date.now();
  await page.click(`.mooblox-keeper-row[data-island="${far.i}"][data-kind="island"] .mooblox-keeper-go`);
  await settle(page, 700);
  await shot(page, '2-cast');
  const phases = new Set();
  let maxLoading = false;
  for (let k = 0; k < 80; k++) {
    const s = await page.evaluate(() => ({ hop: window.mooblox.keepers.running, load: !!document.querySelector('.mooblox-loading:not([hidden])') }));
    if (s.hop) phases.add(s.hop.phase);
    maxLoading ||= s.load;
    if (!s.hop) break;
    await settle(page, 100);
  }
  const hopS = (Date.now() - t0) / 1000;
  await settle(page, 600);
  const landed = await page.evaluate(where, far.i);
  await shot(page, '3-landed');
  // Memory is compared on the same island: here, and back here after the hops.
  await settle(page, 3000);
  const before = await page.evaluate(memory);
  check(
    'menu Hop to a far island not yet built lands beside its keeper, boat moored there, 0 page loads, no loading screen',
    !far.built && landed.island === far.i && landed.mode === 'walk' && landed.keeper > 0 && landed.keeper < 3 && landed.boat < 0.5 && loads === 0 && !maxLoading && !landed.loading && landed.sky === 0,
    `island ${far.i} ${far.m} m off, built before ${far.built}, ${hopS.toFixed(1)} s, phases ${[...phases].join('>')}, ${JSON.stringify(landed)}, loads ${loads}`,
  );

  // 3. A locked island: its row says Moodle's reason, no hop.
  const locked = await page.evaluate(() => window.mooblox.islands.find((s) => s.section && !s.section.available)?.index ?? null);
  if (locked !== null) {
    await page.evaluate(() => window.mooblox.keepers.open());
    await settle(page, 500);
    await page.click(`.mooblox-keeper-row[data-island="${locked}"] .mooblox-keeper-go`);
    await settle(page, 400);
    const said = await page.evaluate(() => ({ say: document.querySelector('.mooblox-keeper-say')?.textContent ?? '', meta: document.querySelector('.mooblox-keeper-row.locked .mooblox-keeper-meta')?.textContent ?? '', hop: window.mooblox.keepers.running }));
    await shot(page, '4-locked');
    await page.keyboard.press('Escape');
    await settle(page, 400);
    const api = await page.evaluate((k) => window.mooblox.keepers.hop(k), locked);
    check("a locked island refuses with Moodle's reason", said.hop === null && !api && /not available/i.test(said.say) && said.say === said.meta, `island ${locked}: "${said.say}"`);
  } else check('a locked island refuses (none in this course)', true);

  // 4. Walking away during the cast cancels it.
  const other = await page.evaluate(() => window.mooblox.islands.find((s) => s.index !== window.mooblox.view.island && (!s.section || s.section.available)).index);
  const started = await page.evaluate(([k, here]) => {
    const v = window.mooblox, p = v.player.body.position, s = v.ports[here].step;
    v.player.teleport(p.x, p.z, Math.atan2(s.x - p.x, s.z - p.z));
    return v.keepers.hop(k);
  }, [other, far.i]);
  console.log(`${name} walk-away hop to ${other}: ${started}`);
  // A real key hold past the 2.5 m cancel radius before the 1.2 s cast ends: along the landing's arm, toward the boat.
  await page.keyboard.down('KeyW');
  await settle(page, 1000);
  await page.keyboard.up('KeyW');
  // Long enough to be back on the quay when the step went into the sea.
  await settle(page, 2000);
  const after = await page.evaluate(() => ({ hop: window.mooblox.keepers.running, island: window.mooblox.view.island }));
  check('walking away cancels the cast', started && after.hop === null && after.island === far.i, JSON.stringify(after));

  // 5. N hops round the open islands: heap + GPU within 10% of before.
  const open = await page.evaluate(() => window.mooblox.islands.filter((s) => !s.section || s.section.available).map((s) => s.index));
  let done = 0;
  for (let k = 0; k < nHops; k++) {
    const here = await page.evaluate(() => window.mooblox.view.island);
    const others = open.filter((i) => i !== here && i !== far.i && i !== start);
    // The last two hops repeat the first (start, then far): both measures see the same islands streamed in.
    const to = k === nHops - 1 ? far.i : k === nHops - 2 ? start : others[k % others.length];
    const ok = await page.evaluate((i) => window.mooblox.keepers.hop(i), to);
    console.log(`${name} hop ${k + 1} ${here} -> ${to}: ${ok ? 'started' : 'refused'} ${JSON.stringify(await page.evaluate(() => window.mooblox.keepers.running))}`);
    if (ok) {
      await page.waitForFunction(() => window.mooblox.keepers.running === null, null, { timeout: 30000 }).catch(() => undefined);
      if ((await page.evaluate(() => window.mooblox.view.island)) === to) done++;
    }
    await settle(page, 400);
  }
  await settle(page, 4000);
  const afterMem = await page.evaluate(memory);
  const heapPct = ((afterMem.heapMb - before.heapMb) / before.heapMb) * 100;
  const gpuPct = ((afterMem.gpuMb - before.gpuMb) / before.gpuMb) * 100;
  check(`${nHops} hops land, heap + GPU within 10% of before`, done === nHops && heapPct <= 10 && gpuPct <= 10, `${done}/${nHops} landed; heap ${before.heapMb} → ${afterMem.heapMb} MB (${heapPct.toFixed(1)}%), GPU ${before.gpuMb} → ${afterMem.gpuMb} MB (${gpuPct.toFixed(1)}%); built ${before.built} → ${afterMem.built}; geometries ${before.geos} → ${afterMem.geos}`);
  check('page loads 0 across all hops', loads === 0, `${loads}`);
  const bad = errors.filter((e) => !/favicon|ERR_ABORTED/.test(e));
  check('no console errors', bad.length === 0, bad.slice(0, 2).join(' / '));
  results[name] = { checks, before, after: afterMem, far, hopS };
  await ctx.close();
}

/** The menu at each width (fresh, then after a locked row's tap); fails on horizontal overflow. */
async function menuShots(widths) {
  const checks = [];
  for (const w of widths) {
    const h = w <= 400 ? 800 : w <= 768 ? 1024 : Math.round(w * 0.5625);
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w <= 768, isMobile: w <= 400 });
    if (dist) await ctx.route('**/local/mooblox/client/dist/**', (route) => {
      const path = new URL(route.request().url()).pathname.split('/client/dist/')[1];
      try {
        route.fulfill({ body: readFileSync(join(dist, path)), contentType: TYPES[extname(path)] ?? 'application/octet-stream' });
      } catch {
        route.fulfill({ status: 404, body: '' });
      }
    });
    const page = await ctx.newPage();
    await page.goto(`${live}/login/index.php`);
    await page.fill('#username', user);
    await page.fill('#password', password);
    await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
    await page.goto(play);
    await page.waitForFunction(() => window.mooblox?.view && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 120000 });
    await settle(page, 2500);
    await page.evaluate(() => window.mooblox.keepers.open());
    await settle(page, 600);
    const over = await page.evaluate(() => [...document.querySelectorAll('.mooblox-keeper-row')].some((r) => r.scrollWidth > r.clientWidth + 1) || document.documentElement.scrollWidth > window.innerWidth);
    await page.screenshot({ path: join(out, `menu-${w}.png`) });
    const locked = await page.$('.mooblox-keeper-row.locked .mooblox-keeper-go');
    if (locked) {
      await locked.scrollIntoViewIfNeeded();
      await locked.click();
      await settle(page, 400);
      await page.screenshot({ path: join(out, `menu-${w}-locked.png`) });
    }
    const sayShown = await page.evaluate(() => {
      const r = document.querySelector('.mooblox-keeper-say').getBoundingClientRect();
      return r.top >= 0 && r.bottom <= window.innerHeight;
    });
    const ok = !over && (!locked || sayShown);
    checks.push({ what: `menu at ${w}`, ok, detail: `overflow ${over}, reason in view ${sayShown}` });
    console.log(`menu ${ok ? 'ok  ' : 'FAIL'} ${w}: overflow ${over}, reason in view ${sayShown}`);
    await ctx.close();
  }
  results.menu = { checks };
}

const menu = flag('--menu', '');
if (menu) await menuShots(menu.split(',').map(Number));
else for (const r of rigs) await rig(r);
await browser.close();
writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
const failed = Object.values(results).flatMap((r) => r.checks).filter((c) => !c.ok);
console.log(failed.length ? `${failed.length} FAILED` : 'all ok');
process.exit(failed.length ? 1 : 0);
