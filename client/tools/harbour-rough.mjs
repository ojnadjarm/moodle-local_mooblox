// Rough harbour stills on the dev pages: node tools/harbour-rough.mjs <outdir> [--shots air,quay,arrive,port,top] [--island 1] [--widths 1366] [--u 58]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { loadChromium, noPointerLock } from './playwright.mjs';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i < 0 ? dflt : args.splice(i, 2)[1];
};
const shots = flag('--shots', 'air,quay,arrive,port').split(',');
const widths = flag('--widths', '1366').split(',').map(Number);
const island = Number(flag('--island', '1'));
const from = Number(flag('--u', '58'));
const out = args[0];
if (!out) throw new Error('usage: harbour-rough.mjs <outdir>');
mkdirSync(out, { recursive: true });
/** Cameras in the port's frame: eye [u, v, height], aim [u, v, height]. */
const RIGS = { air: { eye: [104, 58, 72], at: [-10, -2, -4] }, top: { eye: [-14.1, 0, 190], at: [-14, 0, 0] }, port: { eye: [62, 30, 26], at: [8, 0, 0] }, quay: null, arrive: null, wall: { eye: [16, 3, 3.2], at: [60, -14, 1] }, inside: { eye: [8, 0, 4.5], at: [60, 0, 0] } };

const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });

async function run(kind, w) {
  const low = w < 800;
  const ctx = await browser.newContext({ viewport: { width: w, height: low ? 800 : 768 }, deviceScaleFactor: 2, hasTouch: low, isMobile: low });
  await noPointerLock(ctx);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error(`${kind} ${w}:`, e.message));
  page.on('console', (m) => m.type() === 'error' && console.error(`${kind} ${w}:`, m.text().slice(0, 900)));
  await page.goto(kind === 'hub' ? `${base}hub.html?n=5${low ? '&touch=1' : ''}` : `${base}sea.html?fresh=1&done=41,42&quality=${low ? 'low' : 'medium'}${low ? '&touch=1' : ''}`);
  await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 40000 });
  await page.waitForTimeout(1500);
  const hide = () => page.addStyleTag({ content: '#mooblox-root > :not(canvas):not(:has(canvas)) { visibility: hidden !important }' });
  const index = kind === 'hub' ? 0 : island;
  const names = kind === 'hub' ? shots.filter((s) => ['air', 'top', 'quay', 'wall', 'inside', 'arrive'].includes(s)) : shots.filter((s) => ['arrive', 'port'].includes(s));
  for (const name of names.sort((a) => (RIGS[a] ? 1 : -1))) {
    if (name === 'arrive') {
      await page.evaluate(([i, u]) => {
        const m = window.mooblox;
        const h = m.ports[i];
        // An island sleeps grey until its first visit: shown awake.
        if (m.islands[i]) m.islands[i].awake = true;
        const s = typeof m.place === 'function' ? m : Object.getPrototypeOf(m);
        s.place(h.x + Math.sin(h.yaw) * u, h.z + Math.cos(h.yaw) * u, h.yaw + Math.PI, 0);
      }, [index, from + 14]);
      await page.waitForTimeout(3500);
      await page.evaluate(([i, u]) => {
        const m = window.mooblox;
        const h = m.ports[i];
        (typeof m.place === 'function' ? m : Object.getPrototypeOf(m)).place(h.x + Math.sin(h.yaw) * u, h.z + Math.cos(h.yaw) * u, h.yaw + Math.PI, 3);
      }, [index, from]);
      await page.waitForTimeout(1200);
    }
    await hide();
    if (RIGS[name]) {
      const info = await page.evaluate(([i, { eye, at }]) => {
        const m = window.mooblox;
        const h = m.ports[i];
        const stage = m.view?.stage ?? m.stage;
        (m.view?.gate ?? m.gate)?.stop();
        const p = (u, v) => [h.x + Math.sin(h.yaw) * u + Math.cos(h.yaw) * v, h.z + Math.cos(h.yaw) * u - Math.sin(h.yaw) * v];
        const [ex, ez] = p(eye[0], eye[1]);
        const [ax, az] = p(at[0], at[1]);
        stage.camera.position.set(ex, eye[2], ez);
        stage.camera.lookAt(ax, at[2], az);
        stage.camera.updateMatrixWorld(true);
        if (stage.scene.fog) Object.assign(stage.scene.fog, { near: 400, far: 900 });
        stage.render();
        const r = stage.renderer.info.render;
        return { tris: r.triangles, calls: r.calls, r: m.islands?.[i]?.radius };
      }, [index, RIGS[name]]);
      console.log(kind, w, name, JSON.stringify(info));
    } else {
      const info = await page.evaluate(() => {
        const m = window.mooblox;
        const r = (m.view?.stage ?? m.stage).renderer.info;
        return { tris: r.render.triangles, calls: r.render.calls, heap: Math.round(performance.memory.usedJSHeapSize / 1048576), geos: r.memory.geometries };
      });
      console.log(kind, w, name, JSON.stringify(info));
    }
    await page.screenshot({ path: join(out, `${kind}-${name}-${w}.png`) });
  }
  if (kind === 'sea') console.log('islands', JSON.stringify(await page.evaluate(() => window.mooblox.islands.map((c) => +c.radius.toFixed(1)))));
  await ctx.close();
}

try {
  const kinds = [shots.some((s) => ['air', 'top', 'quay', 'wall', 'inside'].includes(s)) && 'hub', shots.some((s) => ['arrive', 'port'].includes(s)) && 'sea'].filter(Boolean);
  await Promise.all(widths.flatMap((w) => kinds.map((k) => run(k, w))));
} finally {
  await browser.close();
  await server.close();
}
