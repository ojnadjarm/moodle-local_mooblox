// Live load (T2806, T2807), on the sandbox as the Path flow student: node tools/no-reload.mjs <outdir> --live <site>
//   --user agent-fx-path --password <pw> --course <Voyage 1 id> [--rigs medium,low] [--steps reveal,unlock,shape] [--where land,sea]
//   [--fixtures <sandbox-fixtures>] [--dist <dir>] (a local client build served in place of the site's)
// Needs the sandbox fixture (tools/sandbox-fixtures, enrol lock). Each change runs with the kid standing on the home island (land)
// or sailing (sea, W held), and passes only when its one visible sign is the in-game notification: no page reload (window
// marker), no veil, white-out, loading or fallback screen, no blank canvas frame, the same canvas, player and audio context,
// the music deck neither swapped nor restarted, and no avatar or camera jump between two frames.
// reveal: "Treasure cove" hidden until "Finish voyage 1" is done: ticking it reveals the island and finishes the course (Sail on),
//   whose Go starts the voyage out.
// unlock: the cove shown locked: the tick opens it in place (its activity appears) and finishes the course.
// shape: an open section added to the course (--bonus=add) and taken away again: a new island, then one less.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadChromium, noPointerLock } from './playwright.mjs';

const args = process.argv.slice(2);
const out = args[0];
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const live = flag('--live', '');
const user = flag('--user', '');
const password = flag('--password', process.env.MOOBLOX_PASSWORD ?? '');
const course = Number(flag('--course', 0));
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
const steps = flag('--steps', 'reveal,unlock,shape').split(',').filter(Boolean);
const wheres = flag('--where', 'land,sea').split(',').filter(Boolean);
const dist = flag('--dist', '');
const fixtures = flag('--fixtures', join(dirname(fileURLToPath(import.meta.url)), '../../tools/sandbox-fixtures/sandbox-fixtures'));
if (!out || !live || !user || !course) {
  console.error('usage: node tools/no-reload.mjs <outdir> --live site --user u --password p --course id [--rigs ..] [--steps ..] [--where ..]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });

const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-domain-blocking-for-3d-apis'] });
const results = { checks: [], memory: {} };
let fails = 0;
const check = (name, ok, detail = '') => {
  results.checks.push({ name, ok: !!ok, detail });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};
const settle = (page, ms) => page.waitForTimeout(ms);
const fixture = (...a) => execFileSync(fixtures, a, { stdio: ['ignore', 'ignore', 'inherit'] });

async function context(rig) {
  const ctx = await browser.newContext({ deviceScaleFactor: 1, ...RIGS[rig] });
  await noPointerLock(ctx);
  if (dist) {
    await ctx.route('**/local/mooblox/client/dist/**', (route) => {
      const path = new URL(route.request().url()).pathname.split('/client/dist/')[1];
      try {
        route.fulfill({ body: readFileSync(join(dist, path)), contentType: extname(path) === '.js' ? 'text/javascript' : 'application/octet-stream' });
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
  await page.close();
  return ctx;
}

async function world(ctx, errors) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  let loads = 0;
  page.on('load', () => loads++);
  await page.goto(`${live}/local/mooblox/play.php?id=${course}`);
  await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 180000 });
  return { page, loads: () => loads };
}

/** In-page: heap after a full GC plus the scene's GPU estimate (as tools/voyage-beats.mjs), and the renderer's live geometries. */
function memory() {
  window.gc?.();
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
  return { mb: +((performance.memory.usedJSHeapSize + bytes) / 1048576).toFixed(1), geometries: r.info.memory.geometries };
}

/** In-page: the marker, where the kid is, the islands (name and centre) and which activities have a prop. */
function snapshot() {
  const v = window.mooblox;
  const p = v.player.avatar.root.position;
  const ids = v.store.world.sections.flatMap((s) => s.activities).map((a) => a.id);
  return {
    marker: window.__t2807?.marker ?? null,
    at: { x: p.x, z: p.z },
    mode: v.mode,
    islands: v.islands.filter((i) => i.section || i.index === 0).map((i) => i.section?.name ?? null),
    spots: v.islands.filter((i) => i.section).map((i) => `${i.section.name}@${Math.round(i.x)},${Math.round(i.z)}`),
    activities: v.store.world.sections.flatMap((s) => s.activities).map((a) => a.name),
    props: ids.filter((id) => v.view.props.get(id)).length,
    plots: v.view.layout.zones.flatMap((z) => z.plots).length,
    count: ids.length,
  };
}

/**
 * In-page: arms the watch that every frame looks for anything but a notification: a reload (marker), a veil, white-out,
 * loading or fallback screen, a blank canvas frame, a new canvas, player or audio context, the music deck swapped or
 * restarted, an avatar or camera jump.
 */
function arm() {
  const v = window.mooblox;
  const stage = v.view.stage;
  const gl = stage.renderer.getContext();
  const deck = v.sound.music.deck;
  const w = (window.__t2807 = {
    marker: 'kept',
    canvas: stage.renderer.domElement,
    player: v.player,
    audio: v.sound.engine.context,
    deck: deck?.element ?? null,
    music: deck?.element.currentTime ?? 0,
    bad: [],
    jumps: [],
    frames: 0,
    blank: 0,
  });
  const once = new Set();
  const bad = (what) => {
    if (once.has(what)) return;
    once.add(what);
    w.bad.push(what);
  };
  const shown = (sel) => [...document.querySelectorAll(sel)].some((e) => !e.hidden && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.01 && e.getClientRects().length);
  const render = stage.render.bind(stage);
  const px = new Uint8Array(4);
  stage.render = () => {
    render();
    if (++w.frames % 3) return;
    // A blank frame: (nearly) every sample white, or every sample the same flat colour.
    const W = gl.drawingBufferWidth;
    const H = gl.drawingBufferHeight;
    let white = 0;
    const seen = new Set();
    for (let i = 1; i <= 5; i++) {
      for (let j = 1; j <= 5; j++) {
        gl.readPixels(Math.floor((W * i) / 6), Math.floor((H * j) / 6), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        if (px[0] > 246 && px[1] > 246 && px[2] > 246) white++;
        seen.add(`${px[0] >> 3},${px[1] >> 3},${px[2] >> 3}`);
      }
    }
    if (white >= 23 || seen.size === 1) {
      w.blank++;
      bad(`blank frame (${white}/25 white, ${seen.size} colours)`);
    }
  };
  let last = null;
  const tick = () => {
    const m = window.mooblox;
    if (window.__t2807 !== w) return;
    requestAnimationFrame(tick);
    if (shown('.mooblox-veil.on')) bad('crossing veil');
    if (shown('.mooblox-white-out')) bad('white-out');
    if (shown('.local-mooblox-loading')) bad('loading screen');
    if (shown('.mooblox-fallback')) bad('fallback screen');
    if (!m || m.player !== w.player) return bad('a new place (player)');
    if (m.view.stage.renderer.domElement !== w.canvas || !w.canvas.isConnected) bad('a new canvas');
    if (m.sound.engine.context !== w.audio) bad('a new audio context');
    const d = m.sound.music.deck;
    if ((d?.element ?? null) !== w.deck) bad('music deck swapped');
    else if (d) {
      // Back to the start without having reached the loop's end is a restart.
      const t = d.element.currentTime;
      const looped = w.music > (d.element.duration || Infinity) - 1.5;
      if (t + 0.25 < w.music && !looped) bad(`music restarted (${w.music.toFixed(1)} -> ${t.toFixed(1)} s)`);
      w.music = t;
    }
    const a = m.player.avatar.root.position;
    const c = m.view.stage.camera.position;
    if (last) {
      const da = Math.hypot(a.x - last.a.x, a.z - last.a.z);
      const dc = Math.hypot(c.x - last.c.x, c.y - last.c.y, c.z - last.c.z);
      if (da > 2.5 || dc > 4) w.jumps.push({ avatar: +da.toFixed(2), camera: +dc.toFixed(2), mode: m.mode });
    }
    last = { a: { x: a.x, z: a.z }, c: { x: c.x, y: c.y, z: c.z } };
  };
  requestAnimationFrame(tick);
  return { deck: !!deck, audio: !!w.audio };
}

/** In-page: what the watch saw since it was armed. */
const watched = () => {
  const w = window.__t2807;
  return w ? { bad: w.bad, jumps: w.jumps, frames: w.frames, blank: w.blank } : null;
};

/** Ticks the activity named `name` done as the kid, then the world re-reads the course as after an activity closes. */
async function tick(page, name) {
  return page.evaluate(async (n) => {
    const a = window.mooblox.store.world.sections.flatMap((s) => s.activities).find((x) => x.name === n);
    if (!a) return false;
    const url = `${M.cfg.wwwroot}/lib/ajax/service.php?sesskey=${M.cfg.sesskey}&info=core_completion_update_activity_completion_status_manually`;
    const body = JSON.stringify([{ index: 0, methodname: 'core_completion_update_activity_completion_status_manually', args: { cmid: a.id, completed: true } }]);
    const r = await (await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body })).json();
    for (const l of window.mooblox.interaction.closed) l(a);
    return r[0]?.error === false;
  }, name);
}

/** The world re-reads the course (as after any activity closes). */
const reread = (page) => page.evaluate(() => {
  const a = window.mooblox.store.world.sections.flatMap((s) => s.activities)[0];
  for (const l of window.mooblox.interaction.closed) l(a);
});

/** Waits until `ok(snapshot)` holds (or the time is up); null when the page went away. */
async function until(page, ok, ms = 30000) {
  const end = Date.now() + ms;
  for (;;) {
    const s = await page.evaluate(snapshot).catch(() => null);
    if ((s && ok(s)) || Date.now() > end) return s;
    await settle(page, 400);
  }
}

/** Opens the world, starts the sound (a key press is the gesture), puts the kid a few metres off the start or under sail, arms the watch. */
async function begin(rig, where, errors) {
  const ctx = await context(rig);
  const { page, loads } = await world(ctx, errors);
  await settle(page, 5000);
  await page.keyboard.press('Shift');
  await settle(page, 1500);
  if (where === 'sea') {
    // Off the home port, heading out to open water with W held: the boat keeps sailing through the change.
    await page.evaluate(() => {
      const h = window.mooblox.ports[0];
      const yaw = h.yaw;
      Object.getPrototypeOf(window.mooblox).place(h.mouth.x + Math.sin(yaw) * 25, h.mouth.z + Math.cos(yaw) * 25, yaw, 3);
    });
    await settle(page, 600);
    await page.keyboard.down('KeyW');
  } else {
    await page.evaluate(() => {
      const p = window.mooblox.player.body.position;
      window.mooblox.player.teleport(p.x + 3, p.z + 2, 1);
    });
  }
  await settle(page, 1500);
  const armed = await page.evaluate(arm);
  check(`${rig} ${where}: the music is playing before the change`, armed.deck && armed.audio, JSON.stringify(armed));
  return { ctx, page, loads };
}

/** The change's one visible sign was the notification: nothing the watch looks for, the same page. */
async function steady(tag, page, loads, castOff = false) {
  const w = await page.evaluate(watched).catch(() => null);
  check(`${tag}: the page did not reload (marker kept, one load)`, w && loads() === 1 && (await page.evaluate(() => window.__t2807?.marker)) === 'kept', `loads ${loads()}`);
  check(`${tag}: no flash, veil, loading screen, new canvas or place, music restart`, w && w.bad.length === 0, w ? w.bad.join('; ') : 'gone');
  // Casting off swings the camera behind the boat (every cast-off does): only the avatar counts then.
  const jumps = w ? w.jumps.filter((j) => !(castOff && j.mode === 'cast' && j.avatar < 2.5)) : [];
  check(`${tag}: no avatar or camera jump`, w && jumps.length === 0, w ? JSON.stringify(jumps.slice(0, 3)) : 'gone');
}

const shot = (page, name, rig) => page.screenshot({ path: join(out, `${name}-${rig === 'medium' ? 1366 : 400}.png`) });
const moved = (a, b) => Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z);
/** Islands that were there before keep their place. */
const kept = (a, b) => a.spots.every((s) => b.spots.includes(s) || !b.islands.includes(s.split('@')[0]));

/** "Treasure cove", hidden until it opens, revealed by the tick that also finishes the course; Sail on's Go starts the voyage out. */
async function reveal(rig, where) {
  const tag = `${rig} ${where} reveal`;
  fixture('--reset-path', '--bonus=remove', '--cove=hidden');
  const errors = [];
  const { ctx, page, loads } = await begin(rig, where, errors);
  const before = await page.evaluate(snapshot);
  const mem0 = await page.evaluate(memory);
  check(`${tag}: Treasure cove is hidden`, !before.islands.includes('Treasure cove'), before.islands.join('|'));
  check(`${tag}: the page is ticked in the world`, await tick(page, 'Finish voyage 1'));
  const after = await until(page, (s) => s.islands.includes('Treasure cove'));
  check(`${tag}: Treasure cove is revealed`, !!after?.islands.includes('Treasure cove'), after?.islands.join('|'));
  check(`${tag}: every activity has its prop and plot`, after && after.props === after.count && after.plots === after.count, after ? `${after.props}/${after.plots}/${after.count}` : 'gone');
  check(`${tag}: the other islands keep their place`, after && kept(before, after), after?.spots.join(' '));
  if (where === 'land') check(`${tag}: the kid stays put`, after && moved(before, after) < 0.5 && after.mode === before.mode, after ? `${moved(before, after).toFixed(2)} m, ${after.mode}` : 'gone');
  else check(`${tag}: the boat sails on`, after && after.mode === 'sail' && moved(before, after) > 2, after ? `${moved(before, after).toFixed(1)} m, ${after.mode}` : 'gone');
  await shot(page, `reveal-${where}`, rig);
  // The island's card, then Sail on's (the course is done): Go on it starts the way out (on land the walk to the port, at sea the voyage).
  const go = await page.evaluate(async () => {
    const u = window.mooblox.unlocks;
    let closed = false;
    for (let i = 0; i < 100 && u().shown !== 'Voyage 2'; i++) {
      if (!closed && u().shown === 'Treasure cove') (u().close(), (closed = true));
      await new Promise((r) => setTimeout(r, 300));
    }
    if (u().shown !== 'Voyage 2') return false;
    u().go();
    return true;
  });
  const p = await page.evaluate(() => window.mooblox.unlocks());
  check(`${tag}: the island, then Sail on (course done), are told`, p.told.join('|') === 'Treasure cove|Voyage 2', p.told.join('|'));
  check(`${tag}: Sail on's Go is offered`, go);
  await page.keyboard.up('KeyW');
  await steady(tag, page, loads);
  const mem1 = await page.evaluate(memory);
  results.memory[`${rig} ${where} reveal`] = { before: mem0, after: mem1 };
  check(`${tag}: memory (MB before/after)`, mem1.mb - mem0.mb < 40 && mem1.mb < 800, `${mem0.mb} -> ${mem1.mb} MB, geometries ${mem0.geometries} -> ${mem1.geometries}`);
  await settle(page, 4000);
  const sailing = await page.evaluate(snapshot);
  check(`${tag}: Sail on heads out`, go && (sailing.mode !== 'walk' || moved(after, sailing) > 1), `${sailing.mode}, ${moved(after, sailing).toFixed(1)} m`);
  await steady(`${tag} sail on`, page, loads, true);
  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

/** The cove shown locked opens in place: its activity appears, the islands stay, the course is finished. */
async function unlock(rig, where) {
  const tag = `${rig} ${where} unlock`;
  fixture('--reset-path', '--bonus=remove', '--cove=shown');
  const errors = [];
  const { ctx, page, loads } = await begin(rig, where, errors);
  const before = await page.evaluate(snapshot);
  const mem0 = await page.evaluate(memory);
  check(`${tag}: Treasure cove is locked, no activity of it yet`, before.islands.includes('Treasure cove') && !before.activities.includes('Treasure map'), before.activities.join('|'));
  check(`${tag}: the page is ticked in the world`, await tick(page, 'Finish voyage 1'));
  const after = await until(page, (s) => s.activities.includes('Treasure map'));
  check(`${tag}: Treasure map is in the world`, !!after?.activities.includes('Treasure map'));
  check(`${tag}: every activity has its prop and plot`, after && after.props === after.count && after.plots === after.count, after ? `${after.props}/${after.plots}/${after.count}` : 'gone');
  check(`${tag}: the same islands in the same places`, after && after.spots.join('|') === before.spots.join('|'), after?.spots.join(' '));
  if (where === 'land') check(`${tag}: the kid stays put`, after && moved(before, after) < 0.5 && after.mode === before.mode, after ? `${moved(before, after).toFixed(2)} m, ${after.mode}` : 'gone');
  else check(`${tag}: the boat sails on`, after && after.mode === 'sail' && moved(before, after) > 2, after ? `${moved(before, after).toFixed(1)} m, ${after.mode}` : 'gone');
  const told = await page.waitForFunction(() => window.mooblox.unlocks().told.length >= 2, null, { timeout: 30000 }).then(() => true, () => false);
  const p = await page.evaluate(() => window.mooblox.unlocks());
  check(`${tag}: the island, then Sail on, are told`, told && p.told.join('|') === 'Treasure cove|Voyage 2', p.told.join('|'));
  await settle(page, 1500);
  if (where === 'land') await shot(page, 'course-done', rig);
  await steady(tag, page, loads);
  const mem1 = await page.evaluate(memory);
  results.memory[`${rig} ${where} unlock`] = { before: mem0, after: mem1 };
  check(`${tag}: memory (MB before/after)`, mem1.mb - mem0.mb < 40 && mem1.mb < 800, `${mem0.mb} -> ${mem1.mb} MB, geometries ${mem0.geometries} -> ${mem1.geometries}`);
  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

/** The course changes shape (a section added, then taken away): an island more, then one less, live. */
async function shape(rig, where) {
  const tag = `${rig} ${where} shape`;
  fixture('--reset-path', '--bonus=remove', '--cove=shown');
  const errors = [];
  const { ctx, page, loads } = await begin(rig, where, errors);
  const before = await page.evaluate(snapshot);
  const mem0 = await page.evaluate(memory);
  fixture('--bonus=add');
  await reread(page);
  const added = await until(page, (s) => s.islands.includes('Bonus bay'), 60000);
  check(`${tag}: a new island for the new section`, !!added?.islands.includes('Bonus bay'), added?.islands.join('|'));
  check(`${tag}: the other islands keep their place`, added && kept(before, added), added?.spots.join(' '));
  check(`${tag}: every activity has its prop and plot`, added && added.props === added.count && added.plots === added.count, added ? `${added.props}/${added.plots}/${added.count}` : 'gone');
  if (where === 'land') check(`${tag}: the kid stays put`, added && moved(before, added) < 0.5, added ? `${moved(before, added).toFixed(2)} m` : 'gone');
  else check(`${tag}: the boat sails on`, added && added.mode === 'sail' && moved(before, added) > 2, added ? `${moved(before, added).toFixed(1)} m, ${added.mode}` : 'gone');
  await shot(page, `shape-added-${where}`, rig);
  await steady(`${tag} added`, page, loads);
  fixture('--bonus=remove');
  await reread(page);
  const gone = await until(page, (s) => !s.islands.includes('Bonus bay'), 60000);
  check(`${tag}: the island goes with its section`, !!gone && !gone.islands.includes('Bonus bay'), gone?.islands.join('|'));
  check(`${tag}: the other islands keep their place`, gone && kept(before, gone), gone?.spots.join(' '));
  if (where === 'land') check(`${tag}: the kid stays put after the removal`, gone && moved(before, gone) < 0.5, gone ? `${moved(before, gone).toFixed(2)} m` : 'gone');
  await steady(`${tag} removed`, page, loads);
  const mem1 = await page.evaluate(memory);
  results.memory[`${rig} ${where} shape`] = { before: mem0, after: mem1 };
  check(`${tag}: memory (MB before/after)`, mem1.mb - mem0.mb < 40 && mem1.mb < 800, `${mem0.mb} -> ${mem1.mb} MB, geometries ${mem0.geometries} -> ${mem1.geometries}`);
  check(`${tag}: no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
  await ctx.close();
}

const CASES = { reveal, unlock, shape };
try {
  for (const rig of rigs) for (const s of steps) for (const where of wheres) await CASES[s](rig, where);
} finally {
  fixture('--reset-path', '--bonus=remove', '--cove=shown');
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
  await browser.close();
}
console.log(`${results.checks.length - fails}/${results.checks.length} ok; MB ${JSON.stringify(results.memory)}`);
process.exit(fails ? 1 : 0);
