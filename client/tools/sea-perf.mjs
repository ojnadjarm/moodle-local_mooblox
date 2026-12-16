#!/usr/bin/env node
// The sea scene (sea.html) on the two gate rigs: an autopiloted crossing from the plaza's jetty to an island, measuring heap +
// GPU estimate, draw calls, triangles, programs and the hidden load (pops, inline builds); no frame timing (owner, T2651). `--shots <dir>` also
// takes the layout shots at 400/768/1366/1920/2560; `--probe <dir>` takes a few stills of one query and prints page errors.
// Usage: node tools/sea-perf.mjs [--shots dir] [--probe dir --query 'to=2'] [--dist dir]
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';
import { loadChromium } from './playwright.mjs';

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const shots = arg('shots');
const probe = arg('probe');
const keep = arg('dist');
const dist = keep ?? mkdtempSync(join(tmpdir(), 'mooblox-sea-'));
await build({ logLevel: 'error', build: { outDir: dist, emptyOutDir: true, rolldownOptions: { input: 'sea.html' } } });
const server = await preview({ logLevel: 'error', build: { outDir: dist }, preview: { port: 0, host: '127.0.0.1' } });
const url = server.resolvedUrls.local[0];
const chromium = await loadChromium();
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const RIGS = { low: { w: 400, h: 800, touch: true }, medium: { w: 1366, h: 768, touch: false } };

async function open(w, h, touch, q) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: touch });
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  page.on('console', (m) => m.type() === 'error' && console.error('page:', m.text().slice(0, 300)));
  const failed = new Promise((_, reject) => page.on('console', (m) => m.text().includes('sea failed') && reject(new Error(m.text().slice(0, 400)))));
  await page.goto(`${url}sea.html?${q}`);
  await Promise.race([failed, page.waitForFunction(() => document.getElementById('mooblox-root')?.dataset.ready === '1' && window.mooblox, null, { timeout: 180000, polling: 100 })]);
  return page;
}

/** In-page: sails until the autopilot goes ashore (or `ms`), the peak counts on the way, then memory. */
function crossing(ms) {
  return new Promise((resolve) => {
    const v = window.mooblox;
    const r = v.stage.renderer;
    const root = document.getElementById('mooblox-root');
    let calls = 0;
    let tris = 0;
    const t0 = performance.now();
    const tick = (t) => {
      calls = Math.max(calls, r.info.render.calls);
      tris = Math.max(tris, r.info.render.triangles);
      if (root.dataset.arrived !== '1' && t - t0 < ms) return requestAnimationFrame(tick);
      const geos = new Set();
      const textures = new Set();
      v.stage.scene.traverse((o) => {
        if (o.geometry) geos.add(o.geometry);
        for (const m of [o.material].flat()) if (m?.map) textures.add(m.map);
      });
      let geoBytes = 0;
      for (const g of geos) {
        for (const a of Object.values(g.attributes)) geoBytes += a.array?.byteLength ?? a.count * a.itemSize * 4;
        if (g.index) geoBytes += g.index.array.byteLength;
      }
      let texBytes = 0;
      for (const t of textures) if (t.image?.width) texBytes += t.image.width * t.image.height * 4 * 1.33;
      const w = r.domElement.width;
      const h = r.domElement.height;
      const samples = r.getContext().getContextAttributes().antialias ? 4 : 1;
      const shadow = v.stage.sun.castShadow ? v.stage.sun.shadow.mapSize.x : 0;
      const gpu = geoBytes + texBytes + w * h * 8 * samples + shadow * shadow * 4;
      resolve({
        seconds: +((performance.now() - t0) / 1000).toFixed(1),
        arrived: root.dataset.arrived === '1',
        calls,
        tris,
        programs: r.info.programs.length,
        heapMb: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1),
        gpuMb: +(gpu / 1048576).toFixed(1),
        hallway: v.hallway.summary(),
        pops: v.pops,
        built: v.built,
        spotted: v.counts.spot,
        stars: v.counts.star,
      });
    };
    requestAnimationFrame(tick);
  });
}

const out = { rigs: {}, when: new Date().toISOString() };
try {
  if (probe) {
    mkdirSync(probe, { recursive: true });
    const q = arg('query') ?? 'to=2&fresh=1';
    const page = await open(1366, 768, false, `quality=medium&${q}`);
    let at = 0;
    // `--press 20:KeyE,24:KeyM` presses keys at those seconds; stills come at `--times`.
    const steps = [...(arg('times') ?? '1,4,8').split(',').map((t) => ({ s: Number(t), key: null })), ...(arg('press') ?? '').split(/,(?=[\d.]+:)/).filter(Boolean).map((p) => ({ s: Number(p.split(':')[0]), key: p.slice(p.indexOf(':') + 1) }))].sort((a, b) => a.s - b.s);
    for (const { s, key } of steps) {
      await page.waitForTimeout((s - at) * 1000);
      at = s;
      if (key) {
        // `js=<expr>` runs in the page; a key press takes the pointer lock, which stalls headless rendering: let it go.
        if (key.startsWith('js=')) await page.evaluate(key.slice(3));
        else await page.keyboard.press(key);
        await page.evaluate(() => document.exitPointerLock());
        continue;
      }
      await page.screenshot({ path: join(probe, `probe-${s}s.png`) });
      console.log(JSON.stringify(await page.evaluate((s) => {
        const m = window.mooblox;
        const c = m.stage.camera.position;
        return { s, mode: m.mode, camToBoat: Math.round(Math.hypot(c.x - m.boat.x, c.z - m.boat.z) * 10) / 10, camY: Math.round(c.y * 10) / 10 };
      }, s)));
    }
    console.log(JSON.stringify(await page.evaluate(() => ({ mode: window.mooblox.mode, boat: { ...window.mooblox.boat }, counts: window.mooblox.counts, islands: window.mooblox.islands.map((i) => `${i.index}:${i.section?.name ?? 'home'}:b${i.bloom}${i.awake ? ':awake' : ''}`), hall: window.mooblox.hallway.summary(), events: window.mooblox.hallway.events.filter((e) => e.kind !== 'ready') }))));
  } else {
    for (const [tier, rig] of Object.entries(RIGS)) {
      const page = await open(rig.w, rig.h, rig.touch, `quality=${tier}&autosail=1&to=2&fresh=1`);
      out.rigs[tier] = await page.evaluate(crossing, 120000);
      console.log(tier, JSON.stringify(out.rigs[tier]));
      await page.close();
    }
    if (shots) {
      mkdirSync(shots, { recursive: true });
      for (const w of [400, 768, 1366, 1920, 2560]) {
        const h = w === 400 ? 800 : w === 768 ? 1024 : Math.round((w * 9) / 16);
        const page = await open(w, h, w <= 768, `quality=medium&to=3&fresh=1&autosail=1`);
        await page.waitForTimeout(9000);
        await page.screenshot({ path: join(shots, `w${w}-sail.png`) });
        await page.evaluate(() => window.mooblox.openYard(true));
        await page.waitForTimeout(400);
        await page.screenshot({ path: join(shots, `w${w}-yard.png`) });
        await page.evaluate(() => {
          window.mooblox.openYard(false);
          window.mooblox.openMap(true);
        });
        await page.waitForTimeout(400);
        await page.screenshot({ path: join(shots, `w${w}-map.png`) });
        await page.close();
      }
    }
    if (shots) writeFileSync(join(shots, 'measure.json'), JSON.stringify(out, null, 2));
  }
} finally {
  await browser.close();
  await new Promise((res) => server.httpServer.close(res));
  if (!keep) rmSync(dist, { recursive: true, force: true });
}
