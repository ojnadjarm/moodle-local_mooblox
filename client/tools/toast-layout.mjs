// Collect toast vs the HUD on the dev rewards page (a gem picked up): node tools/toast-layout.mjs <outdir> [--widths 400,768,1366,1920,2560]
// Writes toast-<w>.png and toast-layout.json; exit 1 when the toast covers a HUD control (T2704), cuts its text short or wraps past 2 lines (T2705), or never shows at any width.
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
    await page.goto(`${server.resolvedUrls.local[0]}rewards.html?collect=all${touch ? '&touch' : ''}`);
    await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 120000 });
    await page.waitForFunction(() => window.mooblox.rewards.collectibles?.spots.length > 0, null, { timeout: 20000 });
    await page.evaluate(() => {
      const s = window.mooblox.rewards.collectibles.spots.find((x) => x.kind === 'gem');
      window.mooblox.player.teleport(s.x, s.z, 0);
    });
    const shown = await page.waitForSelector('.mooblox-collect-toast.is-on', { timeout: 20000 }).then(() => true, () => false);
    await page.waitForTimeout(400);
    const m = await page.evaluate((hud) => {
      const el = document.querySelector('.mooblox-collect-toast.is-on');
      const t = el.getBoundingClientRect();
      const cut = [el, ...el.querySelectorAll('*')].filter((c) => c.scrollWidth > c.clientWidth).map((c) => c.tagName);
      const range = document.createRange();
      range.selectNodeContents(el.querySelector('span'));
      const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.bottom))).size;
      const covers = [];
      for (const h of document.querySelectorAll(hud)) {
        const o = h.getBoundingClientRect();
        if (o.width && Math.min(o.right, t.right) > Math.max(o.left, t.left) && Math.min(o.bottom, t.bottom) > Math.max(o.top, t.top)) covers.push(h.className);
      }
      return { toast: { x: t.left, y: t.top, w: t.width, h: t.height }, covers, cut, lines, scrollW: document.documentElement.scrollWidth };
    }, HUD);
    await page.screenshot({ path: join(out, `toast-${w}.png`) });
    rows.push({ width: w, shown, ...m });
    console.log(`${w}: shown ${shown}, toast y ${Math.round(m.toast.y)} h ${Math.round(m.toast.h)}, covers [${m.covers}], cut [${m.cut}], lines ${m.lines}, scrollW ${m.scrollW}`);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
writeFileSync(join(out, 'toast-layout.json'), JSON.stringify(rows, null, 1));
process.exit(rows.some((r) => !r.shown || r.covers.length > 0 || r.cut.length > 0 || r.lines > 2) ? 1 : 0);
