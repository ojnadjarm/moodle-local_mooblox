// Flag editor e2e on the sea dev page: node tools/flag-editor.mjs [outdir] -> PASS/FAIL lines, shots in outdir; exit 1 on a failure
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { loadChromium } from './playwright.mjs';

const out = process.argv[2] ?? null;
if (out) mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};

/** The editor: open, its box against the viewport, the flag canvas box. */
const editor = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('.mooblox-yard');
    const c = el?.querySelector('canvas.flag');
    const r = el?.getBoundingClientRect();
    return {
      open: !!el && !el.hidden && getComputedStyle(el).visibility !== 'hidden',
      cover: r ? (Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * (Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / (innerWidth * innerHeight) : 0,
      canvas: c ? (({ left, top, width, height }) => ({ left, top, width, height }))(c.getBoundingClientRect()) : null,
      locked: document.pointerLockElement !== null,
    };
  });

/** Colour index of every flag cell, read off the editor canvas. */
const cells = (page) =>
  page.evaluate(() => {
    const c = document.querySelector('.mooblox-yard canvas.flag');
    const ctx = c.getContext('2d');
    const w = 16;
    const h = 12;
    const out = [];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const d = ctx.getImageData(Math.floor(((x + 0.5) / w) * c.width), Math.floor(((y + 0.5) / h) * c.height), 1, 1).data;
        out.push(`${d[0]},${d[1]},${d[2]}`);
      }
    return out;
  });

/** Viewport point of flag cell (x, y). */
const at = (box, x, y) => ({ x: box.left + ((x + 0.5) / 16) * box.width, y: box.top + ((y + 0.5) / 12) * box.height });

async function rig(name, options, open, stroke) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && console.error('page:', m.text()));
  await page.goto(`${server.resolvedUrls.local[0]}sea.html?fresh=1`);
  await page.waitForFunction(() => window.mooblox, null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  await open(page);
  await page.waitForTimeout(300);
  const e = await editor(page);
  check(`${name}: editor opens`, e.open);
  check(`${name}: editor fills the viewport`, e.cover > 0.99, `${(e.cover * 100).toFixed(1)}%`);
  check(`${name}: cursor free with no key held`, !e.locked);
  check(`${name}: big flag canvas`, !!e.canvas && e.canvas.width >= 0.8 * Math.min(options.viewport.width, 600), e.canvas ? `${Math.round(e.canvas.width)} px wide` : 'none');
  if (e.canvas) {
    await page.keyboard.up('Tab');
    const before = await cells(page);
    await stroke(page, at(e.canvas, 1, 10), at(e.canvas, 12, 10));
    await page.waitForTimeout(200);
    const after = await cells(page);
    const changed = after.filter((c, i) => c !== before[i]).length;
    const row = after.slice(10 * 16 + 1, 10 * 16 + 13);
    check(`${name}: a plain drag draws a line`, changed > 0 && new Set(row).size === 1, `${changed} cells changed, row colours ${new Set(row).size}`);
    check(`${name}: editor stays open while drawing`, (await editor(page)).open);
    if (out) await page.screenshot({ path: join(out, `${name}.png`) });
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  check(`${name}: Esc closes`, !(await editor(page)).open);
  await context.close();
}

try {
  await rig(
    'medium-1366',
    { viewport: { width: 1366, height: 768 } },
    async (page) => {
      // A kid at the keyboard: clicked into the world (mouse-look on), then pressed Y.
      await page.mouse.click(683, 300);
      await page.waitForTimeout(300);
      await page.keyboard.press('KeyY');
    },
    async (page, a, b) => {
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.move(b.x, b.y, { steps: 3 });
      await page.mouse.up();
    },
  );
  await rig(
    'low-400-touch',
    { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
    async (page) => {
      await page.getByRole('button', { name: /Boat/ }).first().tap();
    },
    async (page, a, b) => {
      const cdp = await page.context().newCDPSession(page);
      const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y }] : [] });
      await touch('touchStart', a);
      for (let k = 1; k <= 3; k++) await touch('touchMove', { x: a.x + ((b.x - a.x) * k) / 3, y: a.y + ((b.y - a.y) * k) / 3 });
      await touch('touchEnd', null);
    },
  );
} finally {
  await browser.close();
  await server.close();
}
console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
