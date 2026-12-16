#!/usr/bin/env node
// Runs a steps module against the dev sea page and saves its stills. Usage: node tools/sea-look.mjs <outdir> <steps.mjs>
// [--widths 1366,400] [--query fresh=1]; steps.mjs exports `default async (page, shot, settle, width)`. Touch below 769 px.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build, preview } from 'vite';
import { loadChromium } from './playwright.mjs';

const [out, stepsFile] = process.argv.slice(2);
if (!out || !stepsFile) throw new Error('usage: sea-look.mjs <outdir> <steps.mjs>');
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const widths = (arg('widths') ?? '1366').split(',').map(Number);
const query = arg('query') ?? 'fresh=1&done=41,42';
const steps = (await import(pathToFileURL(resolve(stepsFile)).href)).default;
mkdirSync(out, { recursive: true });
const dist = mkdtempSync(join(tmpdir(), 'mooblox-sea-look-'));
await build({ logLevel: 'error', build: { outDir: dist, emptyOutDir: true, rolldownOptions: { input: 'sea.html' } } });
const server = await preview({ logLevel: 'error', build: { outDir: dist }, preview: { port: 0, host: '127.0.0.1' } });
const url = server.resolvedUrls.local[0];
const chromium = await loadChromium();
const browser = await chromium.launch({ headless: true, args: ['--mute-audio', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  for (const w of widths) {
    const h = w === 400 ? 800 : w === 768 ? 1024 : Math.round((w * 9) / 16);
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w <= 768 });
    page.on('pageerror', (e) => console.error('pageerror:', e.message));
    page.on('console', (m) => m.type() === 'error' && console.error('console:', m.text()));
    await page.goto(`${url}sea.html?quality=${w <= 400 ? 'low' : 'medium'}&${query}${w <= 768 ? '&touch=1' : ''}`);
    await page.waitForFunction(() => document.getElementById('mooblox-root')?.dataset.ready === '1' && window.mooblox, null, { timeout: 180000, polling: 100 });
    const shot = (name) => page.screenshot({ path: join(out, `${name}-w${w}.png`), timeout: 180000 });
    const settle = (ms) => page.waitForTimeout(ms);
    await steps(page, shot, settle, w);
    await page.close();
  }
} finally {
  await browser.close();
  await new Promise((res) => server.httpServer.close(res));
  rmSync(dist, { recursive: true, force: true });
}
