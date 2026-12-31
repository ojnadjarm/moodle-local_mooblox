// The view that follows the mouse + guided walk e2e on the dev page: node tools/mouselook.mjs <outdir> [--pre] -> stills, numbers.json; --pre measures only
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { loadChromium } from './playwright.mjs';

const out = process.argv[2];
const pre = process.argv.includes('--pre');
if (!out) {
  console.error('usage: node tools/mouselook.mjs <outdir> [--pre]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const size = { width: 1366, height: 768 };
const checks = [];
const numbers = {};
const check = (name, ok, detail = '') => {
  checks.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};
const yaw = (page) => page.evaluate(() => window.mooblox.player.camera.yaw);
/** A hand that moves the mouse from a to b in `ms`. */
const glide = async (page, [x0, y0], [x1, y1], ms) => {
  const n = Math.max(2, Math.round(ms / 16));
  for (let i = 1; i <= n; i++) {
    await page.mouse.move(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n);
    await page.waitForTimeout(12);
  }
};

/** Opens the dev page; returns the page and a stop() that closes it. */
async function open() {
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && console.error('page:', m.text()));
  await page.goto(server.resolvedUrls.local[0]);
  await page.waitForFunction(() => window.mooblox?.probe?.ready, null, { timeout: 90000 });
  await page.waitForTimeout(800);
  return { page, stop: () => context.close() };
}

/** Stands the kid at the port of the island activity `cm` is on, so Go there walks instead of sailing. */
const ashore = async (page, cm) => {
  await page.evaluate((id) => {
    const { layout, dressing } = window.mooblox.view;
    const at = dressing.landings[layout.hubs.length + layout.zones.findIndex((z) => z.plots.some((p) => p.activityId === id))];
    window.mooblox.player.teleport(at.x, at.z, 0);
  }, cm);
  await page.waitForTimeout(500);
};

/** Player positions sampled every 100 ms for `seconds`: the fastest speed over any half second (m/s), metres moved, the end point. */
async function track(page, seconds, from = null) {
  return page.evaluate(async ([seconds, from]) => {
    const p = window.mooblox.player.body.position;
    const start = from ?? { x: p.x, z: p.z };
    const samples = [{ x: start.x, z: start.z, t: performance.now() }];
    for (let k = 0; k < seconds * 10; k++) {
      await new Promise((r) => setTimeout(r, 100));
      samples.push({ x: p.x, z: p.z, t: performance.now() });
    }
    let jump = 0;
    let metres = 0;
    for (let k = 1; k < samples.length; k++) {
      const [a, b] = [samples[k - 1], samples[k]];
      metres += Math.hypot(b.x - a.x, b.z - a.z);
      // Over half a second, so samples that straddle a slow frame do not read as a burst.
      const w = samples[Math.max(0, k - 5)];
      jump = Math.max(jump, Math.hypot(b.x - w.x, b.z - w.z) / ((b.t - w.t) / 1000));
    }
    return { jump, metres, end: samples.at(-1) };
  }, [seconds, from]);
}

try {
  // 1. The view follows the mouse by itself, as far as a drag does (a held pointer: tools/pointer-hold.mjs).
  if (!pre) {
    const { page, stop } = await open();
    const turned = async (f, rest = 900) => {
      const from = await yaw(page);
      await f();
      await page.waitForTimeout(rest);
      return (await yaw(page)) - from;
    };
    const mid = [size.width / 2, size.height * 0.45];
    await page.mouse.move(...mid);
    await page.waitForTimeout(500);
    numbers.sweep = await turned(() => glide(page, mid, [mid[0] + 400, mid[1]], 250), 0);
    numbers.rest = await turned(() => page.waitForTimeout(400), 0);
    numbers.slow = await turned(() => glide(page, [mid[0] + 400, mid[1]], mid, 2000));
    await page.mouse.move(...mid);
    await page.waitForTimeout(600);
    await page.keyboard.press('KeyB');
    await page.waitForTimeout(600);
    numbers.book = await turned(() => glide(page, mid, [300, 300], 250));
    await page.keyboard.press('Escape');
    await stop();
    check('a sweep turns the view as far as a drag does', Math.abs(numbers.sweep + 3.2) < 0.01, numbers.sweep.toFixed(3));
    check('it stops with the hand', Math.abs(numbers.rest) < 0.001, numbers.rest.toFixed(3));
    check('a slow move turns it as far', Math.abs(numbers.slow - 3.2) < 0.01, numbers.slow.toFixed(3));
    check('an open Book holds it still', Math.abs(numbers.book) < 0.01, numbers.book.toFixed(3));
  }
  // 2. Book: Go there on the Next row, then the trip to the next step.
  {
    const { page, stop } = await open();
    await ashore(page, 41);
    const from = await page.evaluate(() => ({ x: window.mooblox.player.body.position.x, z: window.mooblox.player.body.position.z }));
    await page.keyboard.press('KeyB');
    await page.locator('.mooblox-book-row.next .mooblox-book-go').click();
    const trip = await track(page, 14, from);
    const prompt = await page.locator('.mooblox-prompt:not([hidden])').first().innerText().catch(() => '');
    Object.assign(numbers, { fastestMps: trip.jump, walkMetres: trip.metres, walkPrompt: prompt.replace(/\s+/g, ' ') });
    await page.screenshot({ path: join(out, 'walk-end-1366.png') });
    await stop();
    if (!pre) {
      check('Book Next walks (never faster than 14 m/s; run is 10)', trip.jump < 14 && trip.metres > 5, `fastest ${trip.jump.toFixed(1)} m/s, ${trip.metres.toFixed(1)} m walked`);
      check('the walk ends at the next step', prompt.includes('How volcanoes work'), numbers.walkPrompt);
    }
  }
  // 3. Book: Go there walks too.
  {
    const { page, stop } = await open();
    await ashore(page, 44);
    await page.keyboard.press('KeyB');
    const from = await page.evaluate(() => ({ x: window.mooblox.player.body.position.x, z: window.mooblox.player.body.position.z }));
    await page.locator('.mooblox-book-row[data-cmid="44"] .mooblox-book-go').click();
    const trip = await track(page, 14, from);
    const prompt = (await page.locator('.mooblox-prompt:not([hidden])').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
    Object.assign(numbers, { bookFastestMps: trip.jump, bookMetres: trip.metres, bookPrompt: prompt });
    await stop();
    if (!pre) check('Book Go there walks (never faster than 14 m/s) to the quiz', trip.jump < 14 && trip.metres > 5 && prompt.includes('Volcano quiz'), `fastest ${trip.jump.toFixed(1)} m/s, ${trip.metres.toFixed(1)} m, ${prompt}`);
  }
  // 4. A movement key cancels the walk.
  if (!pre) {
    const { page, stop } = await open();
    await ashore(page, 41);
    await page.keyboard.press('KeyB');
    await page.locator('.mooblox-book-row.next .mooblox-book-go').click();
    await page.waitForTimeout(1500);
    const walking = await page.evaluate(() => window.mooblox.player.guided.active);
    await page.keyboard.down('KeyS');
    await page.waitForTimeout(150);
    await page.keyboard.up('KeyS');
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => window.mooblox.player.guided.active);
    const still = await track(page, 1.5);
    await stop();
    check('a movement key cancels the walk', walking && !after && still.metres < 1.5, `walking ${walking} -> ${after}, then ${still.metres.toFixed(2)} m`);
  }
} finally {
  await browser.close();
  await server.close();
}
writeFileSync(join(out, 'numbers.json'), JSON.stringify(numbers, null, 2));
console.log(JSON.stringify(numbers));
const ok = pre || (checks.length > 0 && checks.every(Boolean));
console.log(`mouselook: ${checks.filter(Boolean).length}/${checks.length} ${ok ? 'PASS' : 'FAIL'}`);
process.exit(ok ? 0 : 1);
