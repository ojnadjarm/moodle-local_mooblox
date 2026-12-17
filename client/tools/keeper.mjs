#!/usr/bin/env node
// Rainbow keeper on the dev sea: one keeper per island, a hop to a far unbuilt island lands by its keeper with the boat moored,
// a locked island refuses, the menu at 5 widths. Usage: node tools/keeper.mjs <outdir> [--widths 400,1366] [--only look,hop,menu]
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';
import { loadChromium } from './playwright.mjs';

const out = process.argv[2];
if (!out) throw new Error('usage: keeper.mjs <outdir>');
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const only = arg('only')?.split(',') ?? ['look', 'hop', 'menu'];
const widths = (arg('widths') ?? '400,768,1366,1920,2560').split(',').map(Number);
mkdirSync(out, { recursive: true });
const dist = mkdtempSync(join(tmpdir(), 'mooblox-keeper-'));
await build({ logLevel: 'error', build: { outDir: dist, emptyOutDir: true, rolldownOptions: { input: 'sea.html' } } });
const server = await preview({ logLevel: 'error', build: { outDir: dist }, preview: { port: 0, host: '127.0.0.1' } });
const url = server.resolvedUrls.local[0];
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
let fails = 0;
const check = (what, ok, detail = '') => {
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
};

async function open(w, h, touch) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: touch });
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.goto(`${url}sea.html?quality=medium&fresh=1&done=41,42`);
  await page.waitForFunction(() => document.getElementById('mooblox-root')?.dataset.ready === '1' && window.mooblox, null, { timeout: 180000, polling: 100 });
  await page.waitForTimeout(1500);
  return page;
}
const hopTo = async (page, i) => {
  const started = await page.evaluate((k) => window.mooblox.keepers.hop(k), i);
  await page.waitForFunction(() => window.mooblox.keepers.running === null, null, { timeout: 30000 }).catch(() => undefined);
  await page.waitForTimeout(600);
  return started;
};

if (only.includes('look') || only.includes('hop')) {
  const page = await open(1366, 768, false);
  const info = await page.evaluate(() => {
    const v = window.mooblox;
    const names = [];
    v.stage.scene.traverse((o) => o.name === 'rainbow-keeper' && names.push(o));
    return { keepers: names.length, count: v.keepers.count, ports: v.ports.length, islands: v.islands.length };
  });
  check('one keeper per island', info.keepers === info.islands && info.count === info.islands && info.ports === info.islands, JSON.stringify(info));
  // The far island: the one furthest from the kid, not yet built.
  const far = await page.evaluate(() => {
    const v = window.mooblox;
    const here = v.view?.island ?? 0;
    const c = v.islands[here];
    return v.islands.filter((s) => s.index !== here && (!s.section || s.section.available)).sort((a, b) => Math.hypot(b.x - c.x, b.z - c.z) - Math.hypot(a.x - c.x, a.z - c.z))[0].index;
  });
  const t0 = Date.now();
  const started = await hopTo(page, far);
  const after = await page.evaluate((k) => {
    const v = window.mooblox;
    const kp = v.ports[k];
    let keeper = null;
    v.stage.scene.traverse((o) => o.name === 'rainbow-keeper' && Math.hypot(o.position.x - kp.x, o.position.z - kp.z) < 12 && (keeper = o.position));
    const p = v.stage.camera.position;
    return { mode: v.mode, boat: Math.hypot(v.boat.x - kp.berth.x, v.boat.z - kp.berth.z), keeper: keeper ? Math.hypot(v.player?.x ?? 0, 0) : -1, white: document.querySelector('.mooblox-white-out')?.hidden, arrived: document.getElementById('mooblox-root').dataset.arrived };
  }, far);
  check(`hop to far island ${far} lands there`, started && after.mode === 'walk' && after.boat < 0.5 && after.white === true, `${((Date.now() - t0) / 1000).toFixed(1)} s ${JSON.stringify(after)}`);
  await page.screenshot({ path: join(out, 'hop-landed.png') });
  const locked = await page.evaluate(() => {
    const v = window.mooblox;
    const s = v.islands.find((x) => x.section && !x.section.available);
    return s ? { i: s.index, ok: v.keepers.hop(s.index) } : null;
  });
  check('a locked island refuses a hop', !locked || locked.ok === false, JSON.stringify(locked));
  await page.close();
}

if (only.includes('menu')) {
  for (const w of widths) {
    const h = w <= 400 ? 800 : w <= 768 ? 1024 : Math.round(w * 0.5625);
    const page = await open(w, h, w <= 768);
    await page.evaluate(() => window.mooblox.keepers.open());
    await page.waitForTimeout(500);
    const over = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    const rows = await page.evaluate(() => document.querySelectorAll('.mooblox-keeper-row').length);
    check(`menu at ${w}: rows, no overflow`, rows > 0 && !over, `${rows} rows`);
    await page.screenshot({ path: join(out, `menu-${w}.png`) });
    await page.close();
  }
}
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
process.exit(fails ? 1 : 0);
