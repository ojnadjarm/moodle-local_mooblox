// Rough keeper's-berth stills on the dev sea page: node tools/keeper-rough.mjs <outdir> [--root dir] [--tag new] [--size 1200x900] [--shots dock,...] [--hop 1] [--page sea.html] [--rig json]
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
const shots = flag('--shots', 'dock').split(',');
const [w, h] = flag('--size', '1200x900').split('x').map(Number);
const tag = flag('--tag', 'new');
const island = Number(flag('--island', '1'));
const custom = flag('--rig', '');
const hub = flag('--page', 'sea') === 'hub';
const out = args[0];
if (!out) throw new Error('usage: keeper-rough.mjs <outdir>');
mkdirSync(out, { recursive: true });
/** Port space: eye and aim [u, v, height]; `kid` [u, v, yaw from out to sea]; `boat` its u; `hop` stands the rainbow; `follow` keeps the game's own camera. */
const RIGS = {
  dock: { eye: [39.5, 0.6, 5.6], at: [6, -4.2, -0.4], boat: 26 },
  far: { eye: [84, 4, 6.2], at: [10, 0, 9], boat: 75 },
  close: { eye: [8.6, -2.6, 0.9], at: [16.2, -14.6, 1.7], kid: [12.0, -9.0, -0.75], hop: true },
  rest: { eye: [7.2, -6.2, 1.6], at: [17.4, -13.6, 1.1], kid: [11.4, -8.6, -0.75] },
  play: { kid: [12.7, -9.9, -0.8], hop: true },
  land: { land: true, hop: true },
  top: { eye: [14, -4, 46], at: [13.9, -4, 0], boat: 15.9 },
};
if (custom) RIGS.custom = JSON.parse(custom);

const server = await createServer({ root, configFile: join(root, 'vite.config.ts'), server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await noPointerLock(ctx);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error(e.message));
  page.on('console', (m) => m.type() === 'error' && console.error(m.text().slice(0, 900)));
  await page.goto(hub ? `${base}hub.html?n=5` : `${base}sea.html?fresh=1&done=41,42&quality=medium`);
  await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.addStyleTag({ content: '#mooblox-root > :not(canvas):not(:has(canvas)) { visibility: hidden !important }' });
  for (const name of shots) {
    const info = await page.evaluate(async ([i, rig]) => {
      const m = window.mooblox;
      const port = m.ports[i];
      const stage = m.view?.stage ?? m.stage;
      const p = (u, v) => [port.x + Math.sin(port.yaw) * u + Math.cos(port.yaw) * v, port.z + Math.cos(port.yaw) * u - Math.sin(port.yaw) * v];
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      if (m.islands?.[i]) m.islands[i].awake = true;
      const sea = typeof m.place === 'function' ? m : Object.getPrototypeOf(m);
      const gate = m.view?.gate ?? m.gate;
      gate?.start();
      if (!rig.kid && !rig.land) sea.place(...p(rig.boat ?? 60, 0), port.yaw + Math.PI, 0);
      await wait(sea.mode === 'walk' ? 300 : 2200);
      const player = m.player?.player ?? m.player ?? m.rig?.player;
      if (rig.kid || rig.land) {
        sea.keepers.hop(i);
        for (let k = 0; k < 80 && (k < 5 || sea.keepers.running); k++) await wait(100);
        await wait(600);
      }
      if (rig.kid) player.teleport(...p(rig.kid[0], rig.kid[1]), port.yaw + rig.kid[2]);
      if (rig.kid) await wait(1600);
      await wait(rig.kid || rig.land ? 900 : 100);
      const old = stage.scene.getObjectByName('hop-rainbow');
      old?.removeFromParent();
      if (rig.hop) stage.scene.add((await import('/src/sea/rainbow-landing.ts')).hopRainbow(port));
      if (rig.land) await wait(200);
      gate?.stop();
      await wait(60);
      Object.assign(stage.scene.fog ?? {}, { near: 400, far: 900 });
      const c = stage.camera;
      if (rig.eye) {
        const [ex, ez] = p(rig.eye[0], rig.eye[1]);
        const [ax, az] = p(rig.at[0], rig.at[1]);
        c.position.set(ex, rig.eye[2], ez);
        if (rig.fov) c.fov = rig.fov, c.updateProjectionMatrix();
        c.lookAt(ax, rig.at[2], az);
        c.updateMatrixWorld(true);
        const q = p((rig.eye[0] + rig.at[0]) / 2, (rig.eye[1] + rig.at[1]) / 2);
        stage.focusShadow(q[0], q[1], 46);
      }
      stage.renderer.info.reset();
      stage.render();
      const r = stage.renderer.info.render;
      const b = player?.body?.position;
      return { tris: r.triangles, calls: r.calls, radius: port.radius, fov: c.fov, mode: sea.mode, kid: b && [b.x - port.x, b.y, b.z - port.z].map((v) => +v.toFixed(2)), heap: Math.round(performance.memory.usedJSHeapSize / 1048576) };
    }, [island, RIGS[name]]);
    console.log(tag, name, JSON.stringify(info));
    await page.screenshot({ path: join(out, `${tag}-${name}.png`) });
  }
} finally {
  await browser.close();
  await server.close();
}
