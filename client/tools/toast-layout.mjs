// Class goal toast vs the HUD on the dev rewards page (goal reached): node tools/toast-layout.mjs <outdir> [--widths 400,768,1366,1920,2560]
// Writes toast-<w>.png and toast-layout.json; exit 1 when the toast covers a HUD control or never shows at any width (T2704).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { loadChromium } from './playwright.mjs';

const out = process.argv[2];
const at = process.argv.indexOf('--widths');
const widths = (at > 0 ? process.argv[at + 1] : '400,768,1366,1920,2560').split(',').map(Number);
const HEIGHT = { 400: 800, 768: 1024, 1366: 768, 1920: 1080, 2560: 1440 };
const HUD = '.mooblox-hud-book, .mooblox-hud-avatar, .mooblox-sound, .mooblox-hud-rewards, .mooblox-next .strip, .mooblox-next .flag, .mooblox-sea-hud .tools button, .mooblox-sea-hud .count';
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const rows = [];
try {
  for (const w of widths) {
    const touch = w <= 768;
    const page = await browser.newPage({ viewport: { width: w, height: HEIGHT[w] ?? 900 }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
    page.on('pageerror', (e) => console.error('pageerror:', e.message));
    await page.goto(`${server.resolvedUrls.local[0]}rewards.html?goal=6/6${touch ? '&touch' : ''}`);
    await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 120000 });
    const shown = await page.waitForSelector('.mooblox-collect-toast.is-on', { timeout: 20000 }).then(() => true, () => false);
    await page.waitForTimeout(400);
    const m = await page.evaluate((hud) => {
      const t = document.querySelector('.mooblox-collect-toast.is-on').getBoundingClientRect();
      const covers = [];
      for (const el of document.querySelectorAll(hud)) {
        const o = el.getBoundingClientRect();
        if (o.width && Math.min(o.right, t.right) > Math.max(o.left, t.left) && Math.min(o.bottom, t.bottom) > Math.max(o.top, t.top)) covers.push(el.className);
      }
      return { toast: { x: t.left, y: t.top, w: t.width, h: t.height }, covers, scrollW: document.documentElement.scrollWidth };
    }, HUD);
    await page.screenshot({ path: join(out, `toast-${w}.png`) });
    rows.push({ width: w, shown, ...m });
    console.log(`${w}: shown ${shown}, toast y ${Math.round(m.toast.y)} h ${Math.round(m.toast.h)}, covers [${m.covers}], scrollW ${m.scrollW}`);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
writeFileSync(join(out, 'toast-layout.json'), JSON.stringify(rows, null, 1));
process.exit(rows.some((r) => !r.shown || r.covers.length > 0) ? 1 : 0);
