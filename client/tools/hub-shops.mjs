// Hub shops checks (T2809): node tools/hub-shops.mjs <outdir> [--rigs medium,low] [--n 4] [--live <site> --user <name> --password <pw>]
// Per rig and shop (boatyard, tailor): walked up to, the door's prompt shows; E (touch: a tap) opens the boat or look customiser and
// it closes; walking into the back and side walls keeps the kid out; facing away 3 m from the back wall the camera stays out; from the door
// Go there walks the kid to the boat and sails. Heap + GPU MB, page errors, and an approach shot per shop with the kid in frame.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { loadChromium, noPointerLock } from './playwright.mjs';

const args = process.argv.slice(2);
const out = args.shift();
if (!out) {
  console.error('usage: node tools/hub-shops.mjs <outdir> [--rigs medium,low] [--n 4] [--live site --user u --password p]');
  process.exit(2);
}
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i < 0 ? dflt : args.splice(i, 2)[1];
};
const live = flag('--live', '');
const user = flag('--user', '');
const password = flag('--password', '');
const n = flag('--n', '4');
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
/** Each shop: its prompt's name, the customiser it opens, its walls in its own frame (x ±half, z back..front, height), the approach shot's pose. */
const SHOPS = {
  boatyard: { name: 'Boatyard', panel: '.mooblox-yard', half: 3.2, back: -3.1, front: 1.1, wall: 3.8, shot: { from: [-3.5, 4], to: [-3.5, -1] } },
  tailor: { name: 'Tailor', panel: '.mooblox-creator', half: 3.3, back: -2.4, front: 2.0, wall: 6.2, shot: { from: [-0.6, 6.2], to: [-1.6, 0] } },
};

let server = null;
let base = live;
if (!live) {
  server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  base = server.resolvedUrls.local[0];
}
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};

async function context(opts) {
  const ctx = await browser.newContext({ deviceScaleFactor: 1, ...opts });
  await noPointerLock(ctx);
  if (live) {
    const page = await ctx.newPage();
    await page.goto(`${live}/login/index.php`);
    await page.fill('#username', user);
    await page.fill('#password', password);
    await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
    await page.close();
  }
  return ctx;
}

async function open(ctx) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  await page.goto(live ? `${live}/local/mooblox/index.php` : `${base}hub.html?n=${n}`);
  await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 120000 });
  await page.waitForTimeout(1500);
  return { page, errors };
}

/** In-page: puts the kid at (x, z) in a shop's frame facing the second point. */
function pose([id, from, to]) {
  const m = window.mooblox;
  const s = m.hub.spots.shops[id];
  const w = ([x, z]) => ({ x: s.x + x * Math.cos(s.yaw) + z * Math.sin(s.yaw), z: s.z - x * Math.sin(s.yaw) + z * Math.cos(s.yaw) });
  const a = w(from);
  const b = w(to);
  m.player.teleport(a.x, a.z, Math.atan2(b.x - a.x, b.z - a.z));
}

/** In-page: the kid and the camera in a shop's frame. */
function where(id) {
  const m = window.mooblox;
  const s = m.hub.spots.shops[id];
  const local = (p) => ({ x: (p.x - s.x) * Math.cos(s.yaw) - (p.z - s.z) * Math.sin(s.yaw), y: p.y, z: (p.x - s.x) * Math.sin(s.yaw) + (p.z - s.z) * Math.cos(s.yaw) });
  const door = m.hub.spots[id];
  const b = m.player.body.position;
  return { kid: local(b), cam: local(m.view.stage.camera.position), door: Math.hypot(b.x - door.x, b.z - door.z), mode: m.mode };
}

/** In-page: heap and the GPU estimate, as tools/hub.mjs. */
function memory() {
  const v = window.mooblox;
  const r = v.view.stage.renderer;
  const geos = new Set();
  const textures = new Set();
  v.view.stage.scene.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    for (const m of [o.material].flat()) if (m?.map) textures.add(m.map);
  });
  let bytes = 0;
  for (const g of geos) {
    for (const a of Object.values(g.attributes)) bytes += a.array?.byteLength ?? a.count * a.itemSize * 4;
    if (g.index) bytes += g.index.array.byteLength;
  }
  for (const t of textures) if (t.image?.width) bytes += t.image.width * t.image.height * 4 * 1.33;
  const samples = r.getContext().getContextAttributes().antialias ? 4 : 1;
  const shadow = v.view.stage.sun.castShadow ? v.view.stage.sun.shadow.mapSize.x : 0;
  bytes += r.domElement.width * r.domElement.height * 8 * samples + shadow * shadow * 4;
  return { heapMb: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), gpuMb: +(bytes / 1048576).toFixed(1) };
}

const walk = async (page, ms) => {
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(ms);
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(400);
};
const inside = (s, p, pad) => Math.abs(p.x) < s.half - pad && p.z > s.back + pad && p.z < s.front - pad && p.y < s.wall;

async function shop(page, rig, id) {
  const s = SHOPS[id];
  const tag = `${rig}-${id}`;
  const prompt = page.locator(`.mooblox-prompt[data-fixture="${s.name}"]`);
  // Walked up from 7 m out in front of the door: the prompt shows.
  const front = await page.evaluate((id) => {
    const m = window.mooblox;
    const s = m.hub.spots.shops[id];
    const t = m.hub.spots[id];
    return (t.x - s.x) * Math.sin(s.yaw) + (t.z - s.z) * Math.cos(s.yaw);
  }, id);
  await page.evaluate(pose, [id, [0, front + 7], [0, 0]]);
  await page.waitForTimeout(600);
  const before = await prompt.isVisible();
  await walk(page, 1100);
  const at = await page.evaluate(where, id);
  const shown = await prompt.isVisible();
  check(`${tag} walked up, the door's prompt shows`, !before && shown && at.door < 3.2, `${at.door.toFixed(1)} m from the door, prompt ${before} -> ${shown}`);
  // E (or a tap on the prompt) opens the customiser; it closes again.
  if (rig === 'low') await prompt.locator('.mooblox-prompt-go').tap();
  else await page.keyboard.press('KeyE');
  await page.waitForTimeout(900);
  const opened = await page.locator(s.panel).isVisible();
  await page.screenshot({ path: join(out, `shops-${tag}-open.png`) });
  if (id === 'boatyard') await page.locator('.mooblox-yard .pill.done').click();
  else await page.locator('.mooblox-creator-cancel').click();
  await page.waitForTimeout(700);
  const closed = !(await page.locator(s.panel).isVisible());
  check(`${tag} ${rig === 'low' ? 'a tap' : 'E'} opens the ${id === 'boatyard' ? 'boat' : 'look'} customiser, it closes`, opened && closed, `open ${opened}, closed ${closed}`);
  // Into the back wall and both side walls: the kid stays out; facing away from the back wall the camera stays out too.
  const walls = [
    ['back', [0, s.back - 3], [0, 0]],
    ['left', [-s.half - 3, (s.back + s.front) / 2 - 0.5], [0, (s.back + s.front) / 2 - 0.5]],
    ['right', [s.half + 3, (s.back + s.front) / 2 - 0.5], [0, (s.back + s.front) / 2 - 0.5]],
  ];
  const hits = [];
  for (const [side, from, to] of walls) {
    await page.evaluate(pose, [id, from, to]);
    await page.waitForTimeout(300);
    await walk(page, 1500);
    const w = await page.evaluate(where, id);
    if (inside(s, w.kid, -0.2)) hits.push(`${side} (${w.kid.x.toFixed(1)}, ${w.kid.z.toFixed(1)})`);
  }
  check(`${tag} walls keep the kid out`, hits.length === 0, hits.join(', ') || '3 walls');
  // 3 m out: past the camera's nearest pull-in (2.2 m, follow-camera NEAREST), which any wall right behind the kid gets inside.
  await page.evaluate(pose, [id, [0, s.back - 3], [0, s.back - 8]]);
  await page.waitForTimeout(1500);
  const cam = await page.evaluate(where, id);
  check(`${tag} camera stays out of the shop`, !inside(s, cam.cam, 0.05), `camera at (${cam.cam.x.toFixed(1)}, ${cam.cam.y.toFixed(1)}, ${cam.cam.z.toFixed(1)})`);
}

/** From the shop's door Go there walks the kid to the boat (no teleport) and the boat sails. */
async function goThere(page, rig, id) {
  const tag = `${rig}-${id}`;
  await page.evaluate((id) => {
    const t = window.mooblox.hub.spots[id];
    window.mooblox.player.teleport(t.x, t.z, t.yaw ?? 0);
  }, id);
  await page.waitForTimeout(500);
  const ok = await page.evaluate(() => {
    const m = window.mooblox;
    const p = m.ports[0];
    return m.sailTo(p.x + Math.sin(p.yaw) * 60, p.z + Math.cos(p.yaw) * 60, 0, 'the test buoy');
  });
  await page.waitForTimeout(400);
  const first = await page.evaluate(where, id);
  let mode = first.mode;
  for (let i = 0; i < 60 && mode !== 'sail'; i++) {
    await page.waitForTimeout(500);
    mode = (await page.evaluate(where, id)).mode;
  }
  check(`${tag} Go there walks from the door to the boat and sails`, ok && first.mode === 'walk' && first.door < 4 && mode === 'sail', `walking ${first.mode}, ${first.door.toFixed(1)} m from the door at 0.4 s, then ${mode}`);
}

try {
  for (const rig of rigs) {
    for (const [i, id] of Object.keys(SHOPS).entries()) {
      const ctx = await context(RIGS[rig]);
      const { page, errors } = await open(ctx);
      if (i === 0) {
        const mem = await page.evaluate(memory);
        check(`${rig} hub heap + GPU MB (budget 800)`, mem.heapMb + mem.gpuMb <= 800, `heap ${mem.heapMb} + GPU ${mem.gpuMb} = ${(mem.heapMb + mem.gpuMb).toFixed(1)} MB`);
      }
      const { from, to } = SHOPS[id].shot;
      await page.evaluate(pose, [id, from, to]);
      await page.waitForTimeout(2200);
      await page.screenshot({ path: join(out, `${id}-${rig === 'medium' ? 1366 : 400}.png`) });
      await shop(page, rig, id);
      await goThere(page, rig, id);
      check(`${rig}-${id} no page errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
      await ctx.close();
    }
  }
} finally {
  writeFileSync(join(out, 'shops-checks.json'), JSON.stringify(results, null, 1));
  await browser.close();
  await server?.close();
}
console.log(`${results.filter((r) => r.ok).length} ok, ${fails} failed`);
process.exit(fails ? 1 : 0);
