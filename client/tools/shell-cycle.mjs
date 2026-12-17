// The world shell on a live course: node tools/shell-cycle.mjs <outdir> --live <site> --user <u> --password <pw> [--course 90] [--rigs medium,low] [--cycles 5] [--dist <dir>]
// Per rig: Moodle's course button (course page -> Mooblox) lands on the course's central island (island 0, Home) with no hub
// and 0 gates; then the shell disposes and enters the course again `--cycles` times: heap (after a GC) + GPU MB of
// every entry within 10% of the first, the same canvases and root nodes, no growing window/document listeners. Shots; writes results.json.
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
const course = Number(flag('--course', '90'));
const dist = flag('--dist', '');
const cycles = Number(flag('--cycles', '5'));
const rigs = flag('--rigs', 'medium,low').split(',');
if (!out || !live || !user) {
  console.error('usage: node tools/shell-cycle.mjs <outdir> --live <site> --user <u> --password <pw> [--course 90] [--rigs medium,low] [--cycles 5] [--dist dir]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const TYPES = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webm': 'audio/webm', '.m4a': 'audio/mp4', '.wasm': 'application/wasm' };
const results = {};

const ready = (page) => page.waitForFunction(() => window.mooblox?.view && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 120000 });
const settle = (page, ms) => page.waitForTimeout(ms);

/** In-page: GPU estimate of sea-perf (geometry, textures, canvas, shadow map), the renderer's counts, canvases and scene facts. */
function probe() {
  const v = window.mooblox;
  const r = v.stage.renderer;
  const geos = new Set();
  const textures = new Set();
  const named = [];
  v.stage.scene.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    for (const m of [o.material].flat()) if (m?.map) textures.add(m.map);
    if (/gate|portal/i.test(o.name) && !/^return-portal-/.test(o.name)) named.push(o.name);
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
  const p = v.player.body.position;
  const home = v.islands[0];
  return {
    gpuMb: +(bytes / 1048576).toFixed(1),
    geometries: r.info.memory.geometries,
    textures: r.info.memory.textures,
    canvases: document.querySelectorAll('#mooblox-root canvas').length,
    rootNodes: document.getElementById('mooblox-root').childElementCount,
    island: v.view.island,
    mode: v.mode,
    onHome: Math.hypot(p.x - home.x, p.z - home.z) <= home.radius + 2,
    gates: named,
    hub: !!v.hub || !!document.querySelector('.mooblox-hub'),
    place: window.moobloxShell?.place?.id ?? null,
  };
}

/** Heap after a full GC (MB) and the page's window + document listeners. */
async function heap(page, cdp) {
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('HeapProfiler.collectGarbage');
  const used = await page.evaluate(() => performance.memory.usedJSHeapSize);
  let listeners = 0;
  for (const expr of ['window', 'document']) {
    const { result } = await cdp.send('Runtime.evaluate', { expression: expr });
    listeners += (await cdp.send('DOMDebugger.getEventListeners', { objectId: result.objectId })).listeners.length;
  }
  return { heapMb: +(used / 1048576).toFixed(1), listeners };
}

const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const name of rigs) {
  const checks = [];
  const errors = [];
  const check = (what, ok, detail = '') => {
    checks.push({ what, ok, detail });
    console.log(`${name} ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
  };
  const ctx = await browser.newContext({ ...RIGS[name], deviceScaleFactor: 1 });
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
  const cdp = await ctx.newCDPSession(page);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !page.url().includes('/login/') && errors.push(`${m.text().slice(0, 300)} ${m.location().url}`.trim()));
  await page.goto(`${live}/login/index.php`);
  await page.fill('#username', user);
  await page.fill('#password', password);
  await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);

  // 1. Moodle's course button: the course page's Mooblox link lands on the central island.
  await page.goto(`${live}/course/view.php?id=${course}`);
  const link = page.locator('a[href*="local/mooblox/play.php"]').first();
  // On a narrow page the course nav folds the Mooblox tab into its "More" menu.
  if (!(await link.isVisible())) {
    await link.evaluate((a) => a.closest('.dropdown-menu')?.parentElement?.querySelector(':scope > [data-bs-toggle="dropdown"], :scope > .dropdown-toggle')?.click());
    await link.waitFor({ state: 'visible' });
  }
  await Promise.all([page.waitForNavigation(), link.click()]);
  await ready(page);
  await settle(page, 5000);
  const first = { ...(await page.evaluate(probe)), ...(await heap(page, cdp)) };
  await page.evaluate(() => (window.__sameDocument = true));
  check('course button lands on the central island (island 0, Home)', first.island === 0 && first.onHome && first.mode === 'walk', `island ${first.island}, on home ${first.onHome}, ${first.mode}`);
  const gates = first.gates.filter((n) => /gate/i.test(n));
  check('no hub and 0 gates in the scene', !first.hub && gates.length === 0, `gates ${gates.length}; today's hub return portal (goes in L6): ${first.gates.filter((n) => /portal/i.test(n)).join(',') || 'none'}`);
  check('the shell hosts the course', first.place === `course:${course}`, String(first.place));
  await page.screenshot({ path: join(out, `${name}-entry-1.png`) });

  // 2. Dispose and enter the same course again, `cycles` times.
  const entries = [first];
  for (let i = 0; i < cycles; i++) {
    await page.evaluate((id) => window.moobloxShell.enterCourse(id), course);
    await ready(page);
    await settle(page, 5000);
    const m = { ...(await page.evaluate(probe)), ...(await heap(page, cdp)) };
    entries.push(m);
    console.log(`${name} entry ${i + 2}: heap ${m.heapMb} MB, GPU ${m.gpuMb} MB, geometries ${m.geometries}, textures ${m.textures}, canvases ${m.canvases}, listeners ${m.listeners}`);
  }
  await page.screenshot({ path: join(out, `${name}-entry-${cycles + 1}.png`) });
  const last = entries.at(-1);
  const pct = (a, b) => ((b - a) / a) * 100;
  const worstHeap = Math.max(...entries.map((e) => pct(first.heapMb, e.heapMb)));
  const worstGpu = Math.max(...entries.map((e) => pct(first.gpuMb, e.gpuMb)));
  check(`${cycles} disposes + entries: heap within 10% of the first entry`, worstHeap <= 10, `${first.heapMb} → ${last.heapMb} MB, worst ${worstHeap.toFixed(1)}%`);
  check(`${cycles} disposes + entries: GPU within 10% of the first entry`, worstGpu <= 10, `${first.gpuMb} → ${last.gpuMb} MB, worst ${worstGpu.toFixed(1)}%; geometries ${first.geometries} → ${last.geometries}, textures ${first.textures} → ${last.textures}`);
  check('the same canvases, root nodes and no more page listeners after every entry', entries.every((e) => e.canvases === first.canvases && e.listeners <= first.listeners && e.rootNodes === first.rootNodes), entries.map((e) => `${e.canvases}c/${e.listeners}l/${e.rootNodes}n`).join(' '));
  check('every entry on the central island, 0 page loads', entries.every((e) => e.island === 0 && e.onHome) && (await page.evaluate(() => window.__sameDocument === true)));
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  results[name] = { checks, entries, errors };
  await ctx.close();
}
await browser.close();
writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
const failed = Object.values(results).flatMap((r) => r.checks).filter((c) => !c.ok).length;
console.log(failed ? `${failed} FAILED` : 'all ok');
process.exit(failed ? 1 : 0);
