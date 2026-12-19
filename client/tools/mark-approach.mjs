// Next-mark approach probe (as a student): node tools/mark-approach.mjs <outdir> --live <site> --user <u> [--course 90, guide on] [--rigs medium,low] [--dist <dir>]
// Per rig: the pennant's x, text and edge every frame while the kid walks up to the marked activity (keys, the guide's walk,
// circling close by, walking off) and while the boat sails up to the marked port. Counts jumps (> JUMP px in a frame, teleports aside), edge
// flips and text flips (a label back to the one it showed under a second ago); writes samples.json, results.json and a frame strip per case. Password: MOOBLOX_PASSWORD.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { loadChromium, noPointerLock } from './playwright.mjs';

const out = process.argv[2];
const flag = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const live = flag('--live', '');
const user = flag('--user', '');
const password = process.env.MOOBLOX_PASSWORD ?? '';
const course = flag('--course', '90');
const dist = flag('--dist', '');
const rigs = flag('--rigs', 'medium,low').split(',');
if (!out || !live || !user) {
  console.error('usage: node tools/mark-approach.mjs <outdir> --live <site> --user <u> [--course 90] [--rigs medium,low] [--dist dir]');
  process.exit(2);
}
/** A frame-to-frame move of the pennant above this (px) is a jump; above this many jumps or flips a case fails. */
const JUMP = 24;
const ALLOWED = { jumps: 0, edgeFlips: 1, textFlips: 0 };
mkdirSync(out, { recursive: true });
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const TYPES = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webm': 'audio/webm', '.m4a': 'audio/mp4', '.wasm': 'application/wasm' };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = {};
const samples = {};
const settle = (page, ms) => page.waitForTimeout(ms);

/** In-page: starts recording the pennant every frame. */
function record() {
  const m = window.mooblox;
  const rec = (window.__mark = { on: true, rows: [] });
  const f = document.querySelector('.mooblox-next .flag');
  const t0 = performance.now();
  const step = () => {
    if (!rec.on) return;
    const k = m.mode === 'walk' ? m.player.body.position : m.boat;
    rec.rows.push({
      t: Math.round(performance.now() - t0),
      x: f.hidden ? null : parseFloat(f.style.left),
      text: f.hidden ? '' : f.textContent,
      edge: f.classList.contains('edge') ? (f.textContent.includes('◀') ? -1 : 1) : 0,
      ahead: f.classList.contains('ahead'),
      kid: [+k.x.toFixed(2), +k.z.toFixed(2)],
      yaw: +(m.mode === 'walk' ? m.player.camera.yaw + Math.PI : m.boat.yaw).toFixed(3),
    });
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** In-page: the marked activity's plot (by the pennant's name) on the island the kid stands on. */
function markedPlot() {
  const v = window.mooblox.view;
  const name = document.querySelector('.mooblox-next .flag span')?.textContent ?? '';
  const act = v.world.sections.flatMap((s) => s.activities).find((a) => a.name === name);
  const plot = act && v.layout.zones.flatMap((z) => z.plots).find((p) => p.activityId === act.id);
  return plot ? { x: plot.x, z: plot.z, facing: plot.facing, name, id: act.id } : null;
}

/** Jumps, edge flips and text flips in a run of rows. */
function judge(rows) {
  let jumps = 0;
  let edgeFlips = 0;
  let textFlips = 0;
  let worst = 0;
  const changes = [];
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1];
    const b = rows[i];
    const cut = Math.hypot(b.kid[0] - a.kid[0], b.kid[1] - a.kid[1]) > 3;
    if (a.x !== null && b.x !== null && !cut) {
      const d = Math.abs(b.x - a.x);
      worst = Math.max(worst, d);
      if (d > JUMP) jumps++;
    }
    if (a.edge !== b.edge) edgeFlips++;
    if (a.text !== b.text) {
      const back = changes.at(-1);
      if (back && back.from === b.text && b.t - back.t < 1000) textFlips++;
      changes.push({ from: a.text, t: b.t });
    }
  }
  return { frames: rows.length, jumps, edgeFlips, textFlips, worstPx: +worst.toFixed(1) };
}

async function rig(name) {
  const checks = [];
  const check = (what, ok, detail = '') => {
    checks.push({ what, ok: !!ok, detail });
    console.log(`${name} ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
  };
  const ctx = await browser.newContext({ ...RIGS[name], deviceScaleFactor: 1, ignoreHTTPSErrors: true });
  await noPointerLock(ctx);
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
  const strip = async (label) => {
    const box = await page.evaluate(() => {
      const r = document.querySelector('.mooblox-next').getBoundingClientRect();
      return { x: Math.max(0, r.left - 8), y: Math.max(0, r.top - 4), width: r.width + 16, height: 80 };
    });
    await page.screenshot({ path: join(out, `${name}-${label}.png`), clip: box });
  };
  /** Records `ms` of play driven by `drive`, shooting the bar every `every` ms. */
  const run = async (label, ms, drive, every = 400) => {
    await page.evaluate(record);
    const shots = (async () => {
      for (let t = 0, k = 0; t < ms; t += every, k++) {
        await strip(`${label}-${String(k).padStart(2, '0')}`);
        if (k % 5 === 0) await page.screenshot({ path: join(out, `${name}-${label}-full-${String(k).padStart(2, '0')}.jpg`), quality: 70 });
        await settle(page, every);
      }
    })();
    await drive();
    await shots;
    const rows = await page.evaluate(() => ((window.__mark.on = false), window.__mark.rows));
    samples[`${name}/${label}`] = rows;
    return judge(rows);
  };
  const ok = (j) => j.frames > 10 && j.jumps <= ALLOWED.jumps && j.edgeFlips <= ALLOWED.edgeFlips && j.textFlips <= ALLOWED.textFlips;

  // Afloat: sail up to the marked port from 140 m out, bow on its mouth, throttle held past the mouth.
  const port = await page.evaluate(() => {
    const m = window.mooblox;
    // The island of the guide's Next (the course needs Guide to activities on): ashore there the pennant names it.
    const w = m.store.world;
    const done = (c) => c.state === 1 || c.state === 2 || (c.state === 3 && c.done === true);
    const acts = w.sections.flatMap((s) => s.activities);
    const next = !w.guide ? undefined : w.guide.source === 'flow' ? w.guide.next : acts.find((a) => a.available && a.completion.tracking !== 0 && !done(a.completion))?.id;
    const k = (m.islands.find((s) => s.section?.activities?.some((a) => a.id === next)) ?? m.islands.find((s) => s.section && s.section.available && s.section.activities?.length)).index;
    const h = m.ports[k];
    const back = 140;
    (typeof m.place === 'function' ? m.place : Object.getPrototypeOf(m).place)(h.mouth.x + Math.sin(h.mouth.yaw) * back, h.mouth.z + Math.cos(h.mouth.yaw) * back, h.mouth.yaw + Math.PI);
    return k;
  });
  await settle(page, 2500);
  const sail = await run('boat', 16000, async () => {
    await page.keyboard.down('KeyW');
    await settle(page, 16000);
    await page.keyboard.up('KeyW');
  });
  check(`boat up to port ${port}: pennant calm`, ok(sail), JSON.stringify(sail));

  // Ashore on that island: the pennant names its next activity.
  await page.evaluate((i) => {
    const m = window.mooblox;
    const h = m.ports[i];
    (typeof m.place === 'function' ? m.place : Object.getPrototypeOf(m).place)(h.mouth.x + Math.sin(h.mouth.yaw) * 6, h.mouth.z + Math.cos(h.mouth.yaw) * 6, h.mouth.yaw + Math.PI);
  }, port);
  await settle(page, 2500);
  await page.keyboard.press('KeyE');
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForFunction(() => window.mooblox.mode === 'walk', null, { timeout: 30000 }).catch(() => undefined);
  await settle(page, 2500);
  const plot = await page.evaluate(markedPlot);
  if (!plot) await page.screenshot({ path: join(out, `${name}-ashore.jpg`), quality: 70 });
  check('ashore, the pennant marks an activity', plot, JSON.stringify(plot ?? (await page.evaluate(() => ({ mode: window.mooblox.mode, flag: document.querySelector('.mooblox-next .flag')?.textContent })))));
  if (plot) {
    const land = { x: plot.x + Math.sin(plot.facing) * 22, z: plot.z + Math.cos(plot.facing) * 22 };
    /** The kid at `at`, camera turned to look `turn` rad off the plot. */
    const stand = (at, turn = 0) =>
      page.evaluate(([p, a, t]) => {
        const m = window.mooblox;
        const face = Math.atan2(p.x - a.x, p.z - a.z);
        m.player.teleport(a.x, a.z, face);
        m.player.camera.yaw = face + Math.PI + t;
      }, [plot, at, turn]);
    const hold = (keys, ms) => async () => {
      for (const k of keys) await page.keyboard.down(k);
      await settle(page, ms);
      for (const k of keys) await page.keyboard.up(k);
    };

    // On foot by keys: from 22 m in front straight at it, camera behind.
    await stand(land);
    await settle(page, 1200);
    // Keys up at the activity: an open plot (no building to stop at) would walk the kid on past it, off a small island.
    const keys = await run('foot-keys', 7000, async () => {
      await page.keyboard.down('KeyW');
      await page.waitForFunction((p) => Math.hypot(window.mooblox.player.body.position.x - p.x, window.mooblox.player.body.position.z - p.z) < 2.5, plot, { timeout: 7000 }).catch(() => undefined);
      await page.keyboard.up('KeyW');
    });
    check('on foot by keys up to the activity: pennant calm', ok(keys), JSON.stringify(keys));

    // Arrived: turn away from it and walk off, the activity behind the kid.
    const near = await page.evaluate(() => {
      const k = window.mooblox.player.body.position;
      return { x: k.x, z: k.z };
    });
    await stand(near, Math.PI);
    await settle(page, 600);
    const away = await run('foot-away', 4000, hold(['KeyW'], 4000));
    check('on foot walking off with the activity behind: pennant calm', ok(away), JSON.stringify(away));

    // Close by: circle round it (strafe), camera on it.
    await stand(near);
    await settle(page, 600);
    const round = await run('foot-round', 5000, hold(['KeyD'], 5000));
    check('on foot circling close by the activity: pennant calm', ok(round), JSON.stringify(round));

    // The guide's Show me from 22 m in front (when the page has the guide).
    if (await page.evaluate(() => !!window.mooblox.guide?.showMe)) {
      await stand(land, 0.6);
      await settle(page, 1200);
      const guided = await run('foot-guide', 6000, async () => {
        await page.evaluate(() => window.mooblox.guide.showMe());
        await settle(page, 6000);
      });
      check('on foot by the guide up to the activity: pennant calm', ok(guided), JSON.stringify(guided));
    }
  }
  const heap = await page.evaluate(() => (window.gc?.(), +(performance.memory.usedJSHeapSize / 1048576).toFixed(1)));
  results[name] = { checks, heapMb: heap };
  await ctx.close();
}

for (const r of rigs) await rig(r);
await browser.close();
writeFileSync(join(out, 'samples.json'), JSON.stringify(samples));
writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
const failed = Object.values(results).flatMap((r) => r.checks).filter((c) => !c.ok).length;
console.log(`${failed ? 'FAIL' : 'ok'}: ${failed} failed; heap ${Object.entries(results).map(([k, r]) => `${k} ${r.heapMb} MB`).join(', ')}`);
process.exit(failed ? 1 : 0);
