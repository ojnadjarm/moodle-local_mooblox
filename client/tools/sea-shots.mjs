#!/usr/bin/env node
// Sea HUD and port stills at 400/768/1366/1920/2560: the Next mark under sail, the map, the journal, an island port and the
// hub port; reports horizontal overflow per width. Usage: node tools/sea-shots.mjs <outdir> [--only map,journal] [--widths 400,1366]
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';
import { loadChromium } from './playwright.mjs';

const out = process.argv[2];
if (!out) throw new Error('usage: sea-shots.mjs <outdir>');
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const only = arg('only')?.split(',') ?? ['next', 'map', 'journal', 'port', 'hub'];
const widths = (arg('widths') ?? '400,768,1366,1920,2560').split(',').map(Number);
mkdirSync(out, { recursive: true });
const dist = mkdtempSync(join(tmpdir(), 'mooblox-sea-shots-'));
await build({ logLevel: 'error', build: { outDir: dist, emptyOutDir: true, rolldownOptions: { input: 'sea.html' } } });
const server = await preview({ logLevel: 'error', build: { outDir: dist }, preview: { port: 0, host: '127.0.0.1' } });
const url = server.resolvedUrls.local[0];
const chromium = await loadChromium();
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function open(w, h, touch) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: touch });
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await page.goto(`${url}sea.html?quality=medium&fresh=1&done=41,42`);
  await page.waitForFunction(() => document.getElementById('mooblox-root')?.dataset.ready === '1' && window.mooblox, null, { timeout: 180000, polling: 100 });
  return page;
}

/** In-page: a spot `back` m off island i's port (or its old jetty), facing it, `side` m to the right. */
function portView([i, back, side]) {
  const v = window.mooblox;
  const isl = v.islands;
  let p = v.ports?.find((q) => q.island === i);
  if (!p) {
    // The prototype's jetties: on the rim facing the lane's other end (the hub faces island 1).
    const o = isl[i === 0 ? 1 : 0];
    const a = Math.atan2(o.x - isl[i].x, o.z - isl[i].z);
    p = { x: isl[i].x + Math.sin(a) * isl[i].radius, z: isl[i].z + Math.cos(a) * isl[i].radius, yaw: a };
  }
  const x = p.x + Math.sin(p.yaw) * back + Math.cos(p.yaw) * side;
  const z = p.z + Math.cos(p.yaw) * back - Math.sin(p.yaw) * side;
  v.place(x, z, Math.atan2(p.x - x, p.z - z));
}

const report = {};
try {
  for (const w of widths) {
    const h = w === 400 ? 800 : w === 768 ? 1024 : Math.round((w * 9) / 16);
    const page = await open(w, h, w <= 768);
    const shot = async (name) => {
      await page.screenshot({ path: join(out, `${name}-w${w}.png`) });
      const o = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (o > 0) (report[w] ??= []).push(`${name}: ${o}px overflow`);
    };
    const settle = (ms) => page.waitForTimeout(ms);
    for (const what of only) {
      if (what === 'next') {
        // Afloat a little off the hub, the next step off to one side: the mark has somewhere to point.
        await page.evaluate(portView, [0, 60, 25]);
        await page.evaluate(() => {
          const v = window.mooblox;
          v.place(v.boat.x, v.boat.z, v.boat.yaw + 0.9);
        });
        await settle(5000);
        await shot('next');
      } else if (what === 'map') {
        await page.evaluate(portView, [0, 70, 0]);
        await settle(1500);
        await page.evaluate(() => window.mooblox.openMap(true));
        await settle(700);
        await shot('map');
        await page.evaluate(() => window.mooblox.openMap(false));
      } else if (what === 'journal') {
        await page.evaluate(() => {
          const e = window.mooblox.events;
          for (const what of ['Dolphins', 'Sea turtle', 'Palm Sandbar']) e.emit({ kind: 'spot', what, x: 0, z: 0 });
          for (const [fish, size] of [['Sunny Sprat', 0.31], ['Golden Guppy', 0.62], ['Old Boot', 0]]) e.emit({ kind: 'catch', fish, size });
          e.emit({ kind: 'pickup', what: 'star', x: 0, z: 0, payload: {} });
        });
        await settle(3200);
        if (await page.evaluate(() => typeof window.mooblox.openJournal === 'function')) await page.evaluate(() => window.mooblox.openJournal(true));
        else {
          await page.keyboard.press('KeyJ');
          await page.evaluate(() => document.exitPointerLock());
        }
        await settle(700);
        await shot('journal');
        if (await page.evaluate(() => typeof window.mooblox.openJournal === 'function')) await page.evaluate(() => window.mooblox.openJournal(false));
        else await page.keyboard.press('KeyJ');
      } else if (what === 'port') {
        await page.evaluate(portView, [2, 34, 9]);
        await settle(7000);
        await shot('port');
      } else if (what === 'hub') {
        await page.evaluate(portView, [0, 42, 12]);
        await settle(6000);
        await shot('hub');
      }
    }
    await page.close();
    console.log(w, report[w] ?? 'no overflow');
  }
} finally {
  await browser.close();
  await new Promise((res) => server.httpServer.close(res));
  rmSync(dist, { recursive: true, force: true });
}
