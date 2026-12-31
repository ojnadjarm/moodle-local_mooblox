// Rough town stills on the dev pages: node tools/town-rough.mjs <outdir> [--shots plaza,arrive] [--night 1] [--lit 1] [--size 1200x900] [--tag new]
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';
import { loadChromium, noPointerLock } from './playwright.mjs';

const args = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i < 0 ? dflt : args.splice(i, 2)[1];
};
const root = resolve(flag('--root', '.'));
const shots = flag('--shots', 'plaza').split(',');
const night = flag('--night', '') === '1';
const [w, h] = flag('--size', '1600x1000').split('x').map(Number);
const tag = flag('--tag', 'new');
const mark = flag('--mark', '');
const island = Number(flag('--island', '1'));
const lit = flag('--lit', '') === '1';
const custom = flag('--rig', '');
const out = args[0];
if (!out) throw new Error('usage: town-rough.mjs <outdir>');
mkdirSync(out, { recursive: true });
/** Cameras in the port's frame: eye [u, v, height], aim [u, v, height]; kid [u, v, face] stands in the picture. */
const RIGS = {
  plaza: { eye: [-2, 5.5, 4.2], at: [-54, -4, 7.8], kid: [-12.6, 6] },
  head: { eye: [-34, 5, 17], at: [-54, -4, 23.5] },
  tower: { eye: [-36, -14, 5], at: [-55, -4, 13] },
  close: { eye: [-30, 6, 14], at: [-55, -4, 16] },
  far: { eye: [72, 0, 5], at: [-40, 0, 8] },
  air: { eye: [104, 58, 72], at: [-10, -2, -4] },
  town: { eye: [6, 16, 24], at: [-34, 0, 2] },
  fish: { eye: [22, -8, 5], at: [2, -33, 1] },
  shell: { eye: [22, 24, 4], at: [17, 40, 2] },
  egg: { eye: [70, 10, 5], at: [49, 24, 2] },
  story: { eye: [-14, 6, 3.4], at: [-28, 14, 3.4] },
  weather: { eye: [-26, 4, 3.4], at: [-39, 12, 4] },
  kettle: { eye: [-22, -5, 3.4], at: [-31, -17, 3] },
  arrive: { eye: [80, 5, 9], at: [34, -0.6, 3.6], sea: true, boat: 60 },
  harbour: { eye: [84, 4, 6.2], at: [10, 0, 9], boat: 75 },
  arrival: null,
};
if (custom) RIGS.custom = JSON.parse(custom);

const server = await createServer({ root, configFile: join(root, 'vite.config.ts'), server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  for (const kind of ['hub', 'sea']) {
    const names = shots.filter((s) => (kind === 'sea') === !!RIGS[s]?.sea);
    if (!names.length) continue;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await noPointerLock(ctx);
    if (mark) await ctx.addInitScript((m) => localStorage.setItem('mooblox-dev-mark', m), mark);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.error(kind, e.message));
    page.on('console', (m) => m.type() === 'error' && console.error(kind, m.text().slice(0, 900)));
    await page.goto(kind === 'hub' ? `${base}hub.html?n=5${night ? '&night=1' : ''}` : `${base}sea.html?fresh=1&done=41,42&quality=medium${night ? '&night=1' : ''}${lit ? '&lit=1' : ''}`);
    await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 60000 });
    await page.waitForTimeout(1500);
    await page.addStyleTag({ content: '#mooblox-root > :not(canvas):not(:has(canvas)) { visibility: hidden !important }' });
    if (night) await page.evaluate(async ([i, sea, lit]) => (await import('/src/hub/hub-rough-night.ts')).roughNight(window.mooblox, i, sea, lit), [kind === 'hub' ? 0 : island, kind === 'sea', lit]);
    let settled = false;
    for (const name of names) {
      const rig = RIGS[name];
      const info = await page.evaluate(async ([i, { eye, at, kid, boat }, settle]) => {
        const m = window.mooblox;
        const h = m.ports[i];
        const stage = m.view?.stage ?? m.stage;
        const p = (u, v) => [h.x + Math.sin(h.yaw) * u + Math.cos(h.yaw) * v, h.z + Math.cos(h.yaw) * u - Math.sin(h.yaw) * v];
        if (m.islands?.[i]) m.islands[i].awake = true;
        const sea = typeof m.place === 'function' ? m : Object.getPrototypeOf(m);
        if (boat) sea.place(h.x + Math.sin(h.yaw) * boat, h.z + Math.cos(h.yaw) * boat, h.yaw + Math.PI, 0);
        const pl = m.player ?? m.rig?.player;
        if (kid && pl) pl.teleport(...p(kid[0], kid[1]), h.yaw + Math.PI + (kid[2] ?? 0));
        if (settle) await new Promise((r) => setTimeout(r, 2200));
        (m.view?.gate ?? m.gate)?.stop();
        await new Promise((r) => setTimeout(r, 60));
        const [ex, ez] = p(eye[0], eye[1]);
        const [ax, az] = p(at[0], at[1]);
        const c = stage.camera;
        c.position.set(ex, eye[2], ez);
        c.lookAt(ax, at[2], az);
        c.updateMatrixWorld(true);
        Object.assign(stage.scene.fog, { near: 400, far: 900 });
        const q = p((eye[0] + at[0]) / 2, (eye[1] + at[1]) / 2);
        stage.focusShadow(q[0], q[1], 46);
        stage.renderer.info.reset();
        stage.render();
        const r = stage.renderer.info.render;
        const seen = new Set();
        let bytes = 0;
        const size = (b) => (b.data ? b.data.count * b.data.stride * (b.data.array.BYTES_PER_ELEMENT ?? 4) : b.count * b.itemSize * (b.array?.BYTES_PER_ELEMENT ?? 4));
        stage.scene.traverse((o) => { for (const b of o.geometry ? [...Object.values(o.geometry.attributes), o.geometry.index, o.instanceMatrix] : []) { const k = b?.data ?? b; if (k && !seen.has(k)) seen.add(k), (bytes += size(b)); } });
        return { tris: r.triangles, calls: r.calls, geoMB: +(bytes / 1048576).toFixed(2), heap: Math.round(performance.memory.usedJSHeapSize / 1048576), geos: stage.renderer.info.memory.geometries, player: !!pl };
      }, [kind === 'hub' ? 0 : island, rig, !settled || !!rig.kid || !!rig.boat]);
      settled = true;
      console.log(tag, name, JSON.stringify(info));
      await page.screenshot({ path: join(out, `${tag}-${name}${night ? '-night' : ''}.png`) });
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  await server.close();
}
