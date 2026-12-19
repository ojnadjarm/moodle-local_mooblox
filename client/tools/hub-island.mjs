// Hub island vs a course's central island, shot from the same cameras: node tools/hub-island.mjs <outdir> <target>...
//   target: dev:<n> (hub.html with n courses) | sea (sea.html, the demo course) | hub:<user> (live index.php) | course:<id>:<user> (live play.php)
//   [--live <site> --password <pw>] [--widths 1366] [--rigs medium,low] [--shots quay,aerial,top,front,shops]
// Per target, width and rig: the start view, an aerial (H m up, D m out, 40° off the harbour axis, aimed at island 0) and a
// top view at the same height for every target; prints island 0's radius, heap + GPU MB, page errors.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { loadChromium, noPointerLock } from './playwright.mjs';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i < 0 ? dflt : args.splice(i, 2)[1];
};
const live = flag('--live', '');
const password = flag('--password', '');
const widths = flag('--widths', '1366').split(',').map(Number);
const rigs = flag('--rigs', 'medium').split(',');
const shots = flag('--shots', 'quay,aerial,top').split(',');
const [out, ...targets] = args;
if (!out || !targets.length) {
  console.error('usage: node tools/hub-island.mjs <outdir> dev:<n>|hub:<user>|course:<id>:<user> ...');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const HEIGHT = { 400: 800, 768: 1024, 1366: 768, 1920: 1080, 2560: 1440 };
/** Aerial: metres up and out from island 0's centre, turned off the harbour axis; top: straight over it. */
const AERIAL = { up: 58, out: 96, turn: 0.7 };
const TOP = { up: 120 };
/** Front: from the sea on the harbour axis, as a kid sailing in sees the island (metres out past the port, up). */
const FRONT = { up: 24, out: 48 };
/** Shops: from over the quay looking up the walk at the main island's two small shops and its name gateway (m past the rim, up; m short of the rim looked at). */
const SHOPS = { out: 7, up: 9.5, at: 9 };

let server = null;
let base = '';
if (targets.some((t) => t.startsWith('dev:') || t === 'sea')) {
  server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  base = server.resolvedUrls.local[0];
}
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = [];

async function open(target, w, rig) {
  const [kind, a, b] = target.split(':');
  const mobile = rig === 'low';
  const ctx = await browser.newContext({ viewport: { width: w, height: mobile ? 800 : HEIGHT[w] ?? 900 }, deviceScaleFactor: 1, hasTouch: mobile || w < 800, isMobile: mobile });
  await noPointerLock(ctx);
  const user = kind === 'hub' ? a : kind === 'course' ? b : '';
  if (user) {
    const login = await ctx.newPage();
    await login.goto(`${live}/login/index.php`);
    await login.fill('#username', user);
    await login.fill('#password', password);
    await Promise.all([login.waitForNavigation(), login.click('#loginbtn')]);
    await login.close();
  }
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  const url = kind === 'dev' ? `${base}hub.html?n=${a}${mobile ? '&touch=1' : ''}` : kind === 'sea' ? `${base}sea.html${mobile ? '?touch=1' : ''}` : kind === 'hub' ? `${live}/local/mooblox/index.php` : `${live}/local/mooblox/play.php?id=${a}`;
  await page.goto(url);
  await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 180000 });
  await page.waitForTimeout(2500);
  return { ctx, page, errors };
}

/** In-page: stops the loop, puts the camera at `pose` over island 0 (fog pushed back alike for every target), renders. */
function frame(pose) {
  const m = window.mooblox;
  const c = m.islands[0];
  const p = m.ports[0];
  const stage = m.view.stage;
  m.view.gate.stop();
  const cam = stage.camera;
  if (pose.kind === 'aerial') {
    const a = p.yaw + pose.turn;
    cam.position.set(c.x + Math.sin(a) * pose.out, pose.up, c.z + Math.cos(a) * pose.out);
  } else if (pose.kind === 'front') cam.position.set(p.x + Math.sin(p.yaw) * pose.out, pose.up, p.z + Math.cos(p.yaw) * pose.out);
  else if (pose.kind === 'shops') {
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    const [ux, uz] = [(p.x - c.x) / d, (p.z - c.z) / d];
    cam.position.set(c.x + ux * (c.radius + pose.out), pose.up, c.z + uz * (c.radius + pose.out));
    cam.lookAt(c.x + ux * (c.radius - pose.at), 1.6, c.z + uz * (c.radius - pose.at));
  } else cam.position.set(c.x + Math.sin(p.yaw) * 0.01, pose.up, c.z + Math.cos(p.yaw) * 0.01);
  if (pose.kind !== 'shops') cam.lookAt(pose.kind === 'front' ? (c.x + p.x) / 2 : c.x, 0, pose.kind === 'front' ? (c.z + p.z) / 2 : c.z);
  cam.updateMatrixWorld(true);
  const fog = stage.scene.fog;
  if (fog) {
    fog.near = 400;
    fog.far = 900;
  }
  stage.render();
  return { radius: c.radius, x: c.x, z: c.z };
}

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

try {
  for (const target of targets) {
    const tag = target.replace(/:/g, '-');
    for (const rig of rigs) {
      for (const w of widths) {
        const { ctx, page, errors } = await open(target, w, rig);
        const name = `${tag}-${rig}-${w}`;
        const mem = await page.evaluate(memory);
        if (shots.includes('quay')) await page.screenshot({ path: join(out, `${name}-quay.png`) });
        let island = null;
        for (const kind of ['aerial', 'top', 'front', 'shops'].filter((k) => shots.includes(k))) {
          island = await page.evaluate(frame, kind === 'aerial' ? { kind, ...AERIAL } : kind === 'front' ? { kind, ...FRONT } : kind === 'shops' ? { kind, ...SHOPS } : { kind, ...TOP });
          await page.waitForTimeout(150);
          await page.screenshot({ path: join(out, `${name}-${kind}.png`) });
        }
        const r = { target, rig, w, island, mb: +(mem.heapMb + mem.gpuMb).toFixed(1), ...mem, errors: errors.slice(0, 3) };
        results.push(r);
        console.log(`${name}: island r ${island?.radius ?? '?'}, ${r.mb} MB (heap ${mem.heapMb} + GPU ${mem.gpuMb}), errors ${errors.length}`);
        await ctx.close();
      }
    }
  }
} finally {
  writeFileSync(join(out, 'hub-island.json'), JSON.stringify(results, null, 1));
  await browser.close();
  await server?.close();
}
