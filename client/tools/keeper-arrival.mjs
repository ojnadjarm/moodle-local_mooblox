// Rainbow keeper on arrival (as a student): node tools/keeper-arrival.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--rigs medium,low] [--dist <dir>] [--islands 1,2]
// Per rig and island: sail in and dock; the view turns until the keeper is on screen once ashore, and he is from the arm out to his rainbow's
// landing (T3306); the island's entry does not offer his Hop; before him on the landing it shows (E on PC, the prompt's button on
// touch) and opens his menu. Writes results.json and shots.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { loadChromium } from './playwright.mjs';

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
const only = flag('--islands', '');
if (!out || !live || !user) {
  console.error('usage: node tools/keeper-arrival.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--rigs medium,low] [--dist dir] [--islands 1,2]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const TYPES = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webm': 'audio/webm', '.m4a': 'audio/mp4', '.wasm': 'application/wasm' };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = {};
const settle = (page, ms) => page.waitForTimeout(ms);

/** In-page: island k's keeper against the camera (on screen, unhidden by the land), the kid and the boat. */
function seen(k) {
  const v = window.mooblox;
  const h = v.ports[k];
  let keeper = null;
  v.stage.scene.traverse((o) => {
    if (o.name === 'rainbow-keeper' && Math.hypot(o.position.x - h.x, o.position.z - h.z) < 22) keeper = o;
  });
  if (!keeper) return { found: false };
  const cam = v.stage.camera;
  cam.updateMatrixWorld();
  const Vec = cam.position.constructor;
  const marks = [0.3, 1.4, 2.4].map((up) => {
    const p = new Vec(keeper.position.x, keeper.position.y + up, keeper.position.z);
    const d = p.distanceTo(cam.position);
    const s = p.clone().project(cam);
    return { x: +s.x.toFixed(2), y: +s.y.toFixed(2), d };
  });
  const kid = v.player.body.position;
  return {
    found: true,
    shown: keeper.visible,
    onScreen: marks.every((m) => Math.abs(m.x) < 0.95 && Math.abs(m.y) < 0.95),
    marks: marks.map(({ x, y }) => [x, y]),
    kid: +Math.hypot(keeper.position.x - kid.x, keeper.position.z - kid.z).toFixed(2),
    boat: +Math.hypot(keeper.position.x - h.berth.x, keeper.position.z - h.berth.z).toFixed(2),
  };
}

/** In-page: heap after a GC (MB). */
const heap = () => (window.gc?.(), +(performance.memory.usedJSHeapSize / 1048576).toFixed(1));

async function rig(name) {
  const checks = [];
  const check = (what, ok, detail = '') => {
    checks.push({ what, ok: !!ok, detail });
    console.log(`${name} ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
  };
  const ctx = await browser.newContext({ ...RIGS[name], deviceScaleFactor: 1 });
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
  await page.goto(`${live}/local/mooblox/play.php?id=${course}`);
  await page.waitForFunction(() => window.mooblox?.view && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 120000 });
  await settle(page, 3000);
  const islands = only ? only.split(',').map(Number) : await page.evaluate(() => window.mooblox.islands.filter((s) => s.section && s.section.available).map((s) => s.index).slice(0, 2));
  for (const k of islands) {
    await page.evaluate((i) => {
      const m = window.mooblox;
      const h = m.ports[i];
      Object.getPrototypeOf(m).place(h.mouth.x + Math.sin(h.mouth.yaw) * 6, h.mouth.z + Math.cos(h.mouth.yaw) * 6, h.mouth.yaw + Math.PI);
    }, k);
    await settle(page, 2500);
    await page.keyboard.press('KeyE');
    await page.evaluate(() => document.exitPointerLock());
    await page.waitForFunction(() => window.mooblox.mode === 'land', null, { timeout: 30000, polling: 'raf' }).catch(() => undefined);
    await page.waitForFunction(() => window.mooblox.mode === 'walk', null, { timeout: 30000 }).catch(() => undefined);
    await settle(page, 2000);
    const arrive = await page.evaluate(seen, k);
    await page.screenshot({ path: join(out, `${name}-island${k}-arrival.png`) });
    check(`island ${k}: once ashore the keeper is on screen, the kid not touching a thing`, arrive.found && arrive.shown && arrive.onScreen, JSON.stringify(arrive));

    // Along the arm to the landing, to the island's entry (the ashore walk's end), then before him (`keeperPoint().talk`) and ask.
    const walkTo = (u, v = 0, turn = Math.PI) => page.evaluate(([i, at, side, turn]) => {
      const m = window.mooblox;
      const h = m.ports[i];
      m.player.teleport(h.x + Math.sin(h.yaw) * at + Math.cos(h.yaw) * side, h.z + Math.cos(h.yaw) * at - Math.sin(h.yaw) * side, h.yaw + turn);
    }, [k, u, v, turn]);
    const prompts = () => page.evaluate(() => [...document.querySelectorAll('.mooblox-prompt')].filter((p) => !p.hidden).map((p) => p.textContent).join(' | '));
    await walkTo(10.5, -5, -Math.PI / 2 + 0.4);
    await settle(page, 1200);
    const arm = await page.evaluate(seen, k);
    await page.screenshot({ path: join(out, `${name}-island${k}-arm.png`) });
    check(`island ${k}: from the arm the keeper is on screen`, arm.found && arm.shown && arm.onScreen, JSON.stringify(arm));
    await walkTo(-3);
    await settle(page, 1200);
    const entry = await prompts();
    check(`island ${k}: the island's entry is free of the keeper (no Hop there)`, !/hop/i.test(entry), `prompt "${entry}"`);
    await walkTo(14.8, -11.7, 0.9);
    await settle(page, 1200);
    const prompt = await prompts();
    await page.screenshot({ path: join(out, `${name}-island${k}-prompt.png`) });
    if (name === 'low') await page.click('.mooblox-prompt:not([hidden]) .mooblox-prompt-go').catch(() => undefined);
    else {
      await page.keyboard.press('KeyE');
      await page.evaluate(() => document.exitPointerLock());
    }
    await settle(page, 800);
    const menu = await page.evaluate(() => !!document.querySelector('.mooblox-keeper-say') && document.querySelector('.mooblox-keeper-say').offsetParent !== null);
    await page.screenshot({ path: join(out, `${name}-island${k}-talk.png`) });
    check(`island ${k}: before the keeper his Hop shows and opens his menu (${name === 'low' ? 'tap' : 'E'})`, /hop/i.test(prompt) && menu, `prompt "${prompt}"`);
    await page.keyboard.press('Escape');
    await settle(page, 600);
  }
  results[name] = { checks, heapMb: await page.evaluate(heap) };
  await ctx.close();
}

for (const r of rigs) await rig(r);
await browser.close();
writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
const failed = Object.values(results).flatMap((r) => r.checks).filter((c) => !c.ok).length;
console.log(`${failed ? 'FAIL' : 'ok'}: ${failed} failed; heap ${Object.entries(results).map(([k, r]) => `${k} ${r.heapMb} MB`).join(', ')}`);
process.exit(failed ? 1 : 0);
