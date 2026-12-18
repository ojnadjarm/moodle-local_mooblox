// Voyage beats (plan L11): node tools/voyage-beats.mjs <outdir> [--live <site> --user <u> --password <pw>] [--rigs medium,low]
//   [--crossings 5] [--widths 400,768,1366,1920,2560]
// Per rig, from the hub (each voyage started by the book's Go there to another course, Skip pressed with E once offered, as a student
// would): hub → course A, then course → course for the rest of --crossings. Each crossing tells each of its beats once, in order (reveal,
// beam, skip on the way out; tint, card, port after the arch; nothing at the arch: the boat ≥ 30 m from it and the arrival arch gone),
// the arrival card queues with the unlock card, the port carries its pennants and lit lanterns; steering still takes the
// helm from the autopilot and Full sail still toggles on a voyage (medium). Heap + GPU after the last crossing within 10% of the
// first (MB only). Shots: the reveal and the arrival card on a grown port, at 1366 and at --widths. Writes results.json.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { loadChromium, noPointerLock } from './playwright.mjs';

const args = process.argv.slice(2);
const out = args.shift();
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i < 0 ? dflt : args.splice(i, 2)[1];
};
const live = flag('--live', '');
const user = flag('--user', '');
const password = flag('--password', process.env.MOOBLOX_PASSWORD ?? '');
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
const crossings = Number(flag('--crossings', '5'));
const widths = flag('--widths', '').split(',').filter(Boolean).map(Number);
if (!out || (live && !user)) {
  console.error('usage: node tools/voyage-beats.mjs <outdir> [--live site --user u --password p] [--rigs medium,low] [--crossings 5] [--widths ..]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
setTimeout(() => {
  console.error('FAIL watchdog: the run took over 25 min');
  process.exit(3);
}, 25 * 60 * 1000).unref();
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const OUT = ['reveal', 'beam', 'skip'];
const IN = ['tint', 'card', 'port'];

let server = null;
let base = live;
if (!live) {
  server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  base = server.resolvedUrls.local[0].replace(/\/$/, '');
}
const hubUrl = live ? `${live}/local/mooblox/index.php` : `${base}/hub.html?n=6`;
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-domain-blocking-for-3d-apis'] });
const results = { checks: [], memory: {}, beats: {} };
let fails = 0;
const settle = (page, ms) => page.waitForTimeout(ms);

/** In-page: heap and the GPU estimate (as tools/marks.mjs). */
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
  return +((performance.memory.usedJSHeapSize + bytes) / 1048576).toFixed(1);
}

/** In-page: every beat told, with where the boat was from the voyage's arch and the arrival arch, once per frame. */
function watch() {
  const w = (window.__beats = { told: [], seen: 0, phases: [] });
  const tick = () => {
    const shell = window.moobloxShell;
    const v = window.mooblox;
    const p = shell?.travelling ?? 'idle';
    if (w.phases.at(-1) !== p) w.phases.push(p);
    const log = shell?.beats.log ?? [];
    while (w.seen < log.length) {
      const e = log[w.seen++];
      let arch = null;
      if (v?.place === 'hub' && v.hub.picked !== null) arch = v.hub.horizon.arches.spot(v.hub.picked);
      else if (typeof v?.out === 'function') arch = v.out().spot;
      const d = arch && v ? Math.hypot(v.boat.x - arch.x, v.boat.z - arch.z) : null;
      const gate = typeof v?.arrivalGate === 'function' ? v.arrivalGate() : null;
      w.told.push({ ...e, place: v?.place ?? null, arch: d === null ? null : +d.toFixed(1), gate: gate !== null, travelling: p });
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

const ready = (place) => window.mooblox?.place === place && document.querySelector('#mooblox-root')?.dataset['ready'] === '1' && window.moobloxShell?.travelling === 'idle';

async function rig(name) {
  const check = (what, ok, detail = '') => {
    results.checks.push({ rig: name, what, ok: !!ok, detail });
    if (!ok) fails++;
    console.log(`${name} ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''} [${Math.round(performance.now() / 1000)} s]`);
  };
  const shot = (page, label) => page.screenshot({ path: join(out, `${name}-${label}.png`) });
  const ctx = await browser.newContext({ ...RIGS[name], deviceScaleFactor: 1 });
  await noPointerLock(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  if (live) {
    await page.goto(`${live}/login/index.php`);
    await page.fill('#username', user);
    await page.fill('#password', password);
    await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
    // A mark left by an earlier run would start the hub on a standing pick.
    await page.goto(`${live}/local/mooblox/index.php`);
    await page.waitForFunction(ready, 'hub', { timeout: 120000 });
    await page.evaluate(() => window.mooblox.marks.book.marks.clear());
    await settle(page, 1500);
  }
  await page.goto(hubUrl);
  await page.waitForFunction(ready, 'hub', { timeout: 120000 });
  await page.evaluate(watch);
  const landings = [];
  const mem = [];
  let places = ['hub'];
  for (let i = 0; i < crossings; i++) {
    const from = places.at(-1);
    const start = await page.evaluate(() => window.__beats.told.length);
    await goThere(page, from);
    let skipped = false;
    let shotReveal = name === 'medium' && i < 2;
    let shotCard = name === 'medium' && i < 2;
    const t0 = Date.now();
    let done = false;
    while (!done && Date.now() - t0 < 150000) {
      await settle(page, 250);
      const told = await page.evaluate((s) => window.__beats.told.slice(s), start);
      const beats = told.map((t) => t.beat);
      if (!skipped && beats.includes('skip')) {
        skipped = true;
        await settle(page, 600);
        await page.keyboard.press('KeyE');
      }
      if (shotReveal && beats.includes('reveal')) {
        shotReveal = false;
        await settle(page, 1300);
        await shot(page, `${i}-reveal`);
      }
      if (shotCard && beats.includes('port')) {
        shotCard = false;
        await settle(page, 2600);
        await shot(page, `${i}-arrival-card`);
        await portShot(page, `${i}-arrival-port`, shot);
        if (widths.length) await layoutShots(page, `${i}-arrival-card`);
      }
      done = beats.includes('port');
    }
    await settle(page, 1500);
    const told = await page.evaluate((s) => window.__beats.told.slice(s), start);
    const here = await page.evaluate(() => ({ place: window.mooblox.place, card: window.mooblox.unlocks?.() ?? null, port: window.mooblox.port?.() ?? null }));
    places.push(here.place);
    landings.push(here.place);
    const beats = told.map((t) => t.beat);
    results.beats[`${name}-${i}`] = told;
    const kind = from === 'hub' ? 'hub → course' : 'course → course';
    check(`${kind} ${i + 1}: lands in a course`, here.place.startsWith('course:') && here.place !== from, `${from} → ${here.place}`);
    check(`${kind} ${i + 1}: each beat once, in crossing order`, beats.join() === [...OUT, ...IN].join(), beats.join());
    const outs = told.filter((t) => OUT.includes(t.beat));
    const ins = told.filter((t) => IN.includes(t.beat));
    check(
      `${kind} ${i + 1}: none at the arch (boat ≥ 30 m off it, arrival arch gone, no crossing running)`,
      outs.every((t) => t.place === from && (t.arch === null || t.arch >= 30) && t.travelling === 'idle') && ins.every((t) => t.place === here.place && !t.gate && t.travelling === 'idle'),
      told.map((t) => `${t.beat}@${t.place}:${t.arch}${t.gate ? ':gate' : ''}`).join(' '),
    );
    check(`${kind} ${i + 1}: the port is dressed to the course done`, here.port && here.port.pennants === here.port.want.pennants && here.port.lanterns === here.port.want.lanterns, JSON.stringify(here.port));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('HeapProfiler.collectGarbage');
    await cdp.send('HeapProfiler.collectGarbage');
    await cdp.detach();
    mem.push(await page.evaluate(memory));
  }
  results.memory[name] = mem;
  check(`heap + GPU after ${crossings} crossings within 10% of the first`, mem.at(-1) <= mem[0] * 1.1, mem.join(', '));
  if (name === 'medium') await controls(page, check);
  const phases = await page.evaluate(() => window.__beats.phases);
  check('one runtime, 0 console errors', errors.length === 0, `phases ${phases.join('>')}; ${errors.slice(0, 3).join(' | ')}`);
  if (name === 'medium') await revealShot(page, check, shot);
  await ctx.close();
}

/** The book's Go there to the first open course other than `from`. */
async function goThere(page, from) {
  await page.evaluate((hub) => void (hub ? window.mooblox.marks.book.open() : window.mooblox.interaction.book.open('courses')), from === 'hub');
  const here = from.startsWith('course:') ? from.slice(7) : '';
  const go = `.mooblox-gbook-course:not(.locked):not([data-course="${here}"]) .mooblox-gbook-go:not([disabled])`;
  // Clicked in the page: a Playwright handle on the button would keep the place it leaves alive (DevTools holds it).
  await page.waitForFunction((sel) => !!document.querySelector(sel), go, { timeout: 10000 });
  await page.evaluate((sel) => document.querySelector(sel).click(), go);
}

/** Steering takes the helm from a voyage's autopilot and Full sail toggles on it. */
async function controls(page, check) {
  await page.evaluate(() => window.mooblox.marks.marks.clear());
  await settle(page, 800);
  // A Go there to another course: wait for the autopilot, then Full sail and a steer.
  await page.evaluate(() => void window.mooblox.interaction.book.open('courses'));
  await page.waitForSelector('.mooblox-gbook-course .mooblox-gbook-go:not([disabled])', { timeout: 10000 });
  console.log('controls: Go there');
  await page.click('.mooblox-gbook-course .mooblox-gbook-go:not([disabled])', { timeout: 10000 });
  await page.waitForFunction(() => window.mooblox.autopilot && window.mooblox.mode === 'sail', null, { timeout: 60000 });
  await settle(page, 600);
  const before = await page.evaluate(() => document.querySelector('.mooblox-sea-hud .full-sail')?.getAttribute('aria-pressed') ?? null);
  await page.keyboard.press('KeyF');
  await settle(page, 400);
  const after = await page.evaluate(() => document.querySelector('.mooblox-sea-hud .full-sail')?.getAttribute('aria-pressed') ?? null);
  await page.keyboard.down('KeyA');
  await settle(page, 900);
  await page.keyboard.up('KeyA');
  const helm = await page.evaluate(() => window.mooblox.autopilot);
  check('on a voyage: Full sail toggles and steering takes the helm from the autopilot', before !== after && helm === false, `full sail ${before} → ${after}, autopilot ${helm}`);
}

/** The reveal framed for the review: the boat 120 m off a course's arch, facing it; the pick, then a shot as its flag is up and the beam has swung. */
async function revealShot(page, check, shot) {
  await page.goto(hubUrl);
  await page.waitForFunction(ready, 'hub', { timeout: 120000 });
  await page.evaluate(() => window.mooblox.marks.book.marks.clear());
  const c = await page.evaluate(() => {
    const v = window.mooblox;
    const slots = v.hub.horizon.slots;
    const s = slots[Math.floor(slots.length / 2)];
    const a = v.hub.horizon.arches.spot(s.course);
    Object.getPrototypeOf(v).place(a.x + Math.sin(a.yaw) * 120, a.z + Math.cos(a.yaw) * 120, a.yaw + Math.PI, 0);
    return s.course;
  });
  await settle(page, 2500);
  await page.evaluate((course) => window.mooblox.hub.horizon.pick(course), c);
  await settle(page, 2600);
  const st = await page.evaluate(() => ({ flag: window.mooblox.own.flag, beam: window.mooblox.hub.horizon.beam, beats: window.moobloxShell.beats.log.map((l) => l.beat) }));
  await shot(page, 'review-reveal');
  if (widths.length) await layoutShots(page, 'review-reveal');
  check('reveal: the flag up beside the arch, the lighthouse beam on it', st.flag && st.flag.up === 1 && st.beam && st.beats.includes('reveal'), JSON.stringify(st));
}

/** The grown port up close with the arrival card still up (the boat set 24 m off the quay, bow in), then back where it was. */
async function portShot(page, label, shot) {
  const back = await page.evaluate(() => {
    const v = window.mooblox;
    const sea = Object.getPrototypeOf(v);
    const p = sea.ports[0];
    const b = { x: v.boat.x, z: v.boat.z, yaw: v.boat.yaw };
    sea.place(p.x + Math.sin(p.yaw) * 24, p.z + Math.cos(p.yaw) * 24, p.yaw + Math.PI, 0);
    return b;
  });
  await settle(page, 1200);
  await shot(page, label);
  await page.evaluate((b) => Object.getPrototypeOf(window.mooblox).place(b.x, b.z, b.yaw, 0), back);
}

/** The arrival card at the layout widths (the medium rig resized). */
async function layoutShots(page, label) {
  const size = page.viewportSize();
  for (const w of widths) {
    await page.setViewportSize({ width: w, height: w <= 400 ? 800 : Math.round(w * 0.5625) });
    await settle(page, 500);
    await page.screenshot({ path: join(out, `w${w}-${label}.png`) });
  }
  await page.setViewportSize(size);
}

for (const r of rigs) await rig(r);
await browser.close();
await server?.close();
writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
console.log(`${results.checks.length - fails}/${results.checks.length} passed; MB ${JSON.stringify(results.memory)}`);
process.exit(fails ? 1 : 0);
