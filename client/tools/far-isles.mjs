// Horizon checks: node tools/far-isles.mjs <outdir> [--rigs medium,low]
// Dev pages, per rig. The Lobby at 3 and 100 courses: one instanced `far-*` mesh per kind, no textures, no child (name, card, flag);
// no sight behind an arch seen from the helm at the mouth. Decoration only: a tap on a sight, E and the bow held on it leave the
// mark and the arches unchanged; the board, chart and keeper list the courses and nothing else. Then by boat through an arch into a
// course: 3 min of straight sailing at a sight keeps it 360 m off with no dock prompt; a raised arch sinks the sights behind it.
// Shots: lobby-3, lobby-100, midlane, gate. Exit 0 = all pass.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { loadChromium, noPointerLock } from './playwright.mjs';

const args = process.argv.slice(2);
const out = args.shift();
if (!out) {
  console.error('usage: node tools/far-isles.mjs <outdir> [--rigs medium,low]');
  process.exit(2);
}
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i < 0 ? dflt : args.splice(i, 2)[1];
};
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
mkdirSync(out, { recursive: true });
setTimeout(() => {
  console.error('FAIL watchdog: the run took over 4 min');
  process.exit(3);
}, 4 * 60 * 1000).unref();
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const DEG = Math.PI / 180;

const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};
const ready = (place) => window.mooblox?.place === place && document.querySelector('#mooblox-root')?.dataset['ready'] === '1' && (window.moobloxShell?.travelling ?? 'idle') === 'idle';

async function open(page, n, more = '') {
  await page.goto(`${base}hub.html?n=${n}${more}`);
  await page.waitForFunction(ready, 'hub', { timeout: 40000 });
  await page.waitForTimeout(1500);
}

/** In-page: the meshes, the sights and balloons standing with their spots, the arches up, the boat. */
function facts() {
  const m = window.mooblox;
  const f = typeof m.far === 'function' ? Object.getPrototypeOf(m).far : m.far;
  const boat = m.boat;
  const c = f.centre;
  return {
    meshes: f.meshes.map((x) => ({ name: x.name, count: x.count, tris: ((x.geometry.index ?? x.geometry.getAttribute('position')).count / 3) * x.count, textures: Object.values(x.material).filter((v) => v?.isTexture).length, children: x.children.length })),
    standing: f.standing.map((s) => ({ kind: s.kind, x: c.x + Math.sin(s.yaw) * s.distance, z: c.z + Math.cos(s.yaw) * s.distance, half: s.half })),
    arches: m.hub ? m.hub.horizon.arches.standing.map((a) => m.hub.horizon.slots.find((s) => s.course === a.course)).map(({ x, z }) => ({ x, z })) : [],
    boat: { x: boat.x, z: boat.z, yaw: boat.yaw },
  };
}

/** The sights (ridges and balloons left out) that overlap an arch at `spots` seen from `eye`. */
function behind(f, spots, eye) {
  const yaw = (p) => Math.atan2(p.x - eye.x, p.z - eye.z);
  return f.standing.filter((s) => !/range|balloon/.test(s.kind) && spots.some((a) => gap(yaw(s), yaw(a)) < Math.atan2(17, Math.hypot(a.x - eye.x, a.z - eye.z)) + Math.atan2(s.half * 0.85, Math.hypot(s.x - eye.x, s.z - eye.z))));
}

/** Smallest angle between two yaws. */
const gap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** Places the boat (afloat) at x, z heading yaw, and lets the camera settle. */
async function placeBoat(page, x, z, yaw, ms = 1500) {
  await page.evaluate(([x, z, yaw]) => Object.getPrototypeOf(window.mooblox).place(x, z, yaw), [x, z, yaw]);
  await page.waitForTimeout(ms);
}

/** In-page: the screen spot (px) of a point 20 m over the sea at (x, z), or null when off screen. */
function screenOf({ x, z }) {
  const m = window.mooblox;
  const cam = m.view.stage.camera;
  const v = cam.position.clone().set(x, 20, z).project(cam);
  if (v.z > 1 || Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.9) return null;
  const c = m.view.stage.renderer.domElement.getBoundingClientRect();
  return { x: c.left + ((v.x + 1) / 2) * c.width, y: c.top + ((1 - v.y) / 2) * c.height };
}

/** In-page: what a pick would have changed (the mark, the hub pick, the arches standing). */
function pickState() {
  const m = window.mooblox;
  return { mark: JSON.stringify(m.marks.mark ?? null), picked: m.hub?.picked ?? null, arches: m.hub ? m.hub.horizon.arches.standing.map((a) => a.course).sort().join(',') : String(m.out().raised) };
}

/** The boat just off the mouth, bow out to sea; `aside` (rad) turns it off the arches (a bow held on one marks it). */
async function horizonView(page, aside = 0) {
  const [x, z, yaw] = await page.evaluate(() => {
    const mo = window.mooblox.hub.horizon.mouth;
    return [mo.x + Math.sin(mo.yaw) * 8, mo.z + Math.cos(mo.yaw) * 8, mo.yaw];
  });
  await placeBoat(page, x, z, yaw + aside, 2500);
}

async function rig(name) {
  const tag = (s) => `${name} ${s}`;
  const ctx = await browser.newContext({ ...RIGS[name], deviceScaleFactor: 1 });
  await noPointerLock(ctx);
  await ctx.addInitScript(() => localStorage.removeItem('mooblox-dev-mark'));
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 300)));

  let f;
  for (const n of [100, 3]) {
    await open(page, n);
    await horizonView(page);
    f = await page.evaluate(facts);
    const tris = f.meshes.reduce((sum, m) => sum + m.tris, 0);
    check(tag(`${n} courses: one mesh a kind, no texture, no child, <= 20,000 triangles`), f.meshes.length === 10 && new Set(f.meshes.map((m) => m.name)).size === 10 && f.meshes.every((m) => !m.textures && !m.children) && tris <= 20000, `${f.meshes.length} meshes, ${tris} triangles`);
    const hit = behind(f, f.arches, f.boat);
    check(tag(`${n} courses: no sight behind an arch`), hit.length === 0 && f.standing.length >= 20 && (n === 3 ? f.arches.length === 3 : f.arches.length === 0), `${f.standing.length} standing, ${f.arches.length} arches, behind: ${hit.map((s) => s.kind)}`);
    await page.screenshot({ path: join(out, `lobby-${n}-${name}.png`) });
  }

  // Decoration only: tap, E and the bow held on a sight change nothing.
  await open(page, 3);
  const lists = await page.evaluate(async () => {
    const m = window.mooblox;
    const n = m.hub.data.courses.length;
    m.openMap(true);
    await new Promise((r) => setTimeout(r, 800));
    const chart = m.chart.probe.stops;
    m.openMap(false);
    return { n, board: m.hub.rows().length, chart };
  });
  await page.evaluate(() => window.mooblox.keepers.open());
  await page.waitForSelector('.mooblox-keeper [data-away="course"]', { timeout: 15000 }).catch(() => null);
  await page.waitForTimeout(400);
  lists.away = await page.evaluate(() => document.querySelectorAll('.mooblox-keeper [data-away="course"]').length);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  check(tag('board, chart and keeper list the courses only'), lists.board === lists.n && lists.chart === lists.n && lists.away === lists.n, JSON.stringify(lists));
  const before = await page.evaluate(pickState);
  await horizonView(page, 1.4);
  f = await page.evaluate(facts);
  let target = null;
  let spot = null;
  for (const s of f.standing.filter((q) => q.kind !== 'range')) {
    spot = await page.evaluate(screenOf, s);
    if (spot) {
      target = s;
      break;
    }
  }
  if (!target) check(tag('a sight on screen to tap'), false, JSON.stringify(f.standing.map((s) => s.kind)));
  else {
    if (RIGS[name].hasTouch) await page.touchscreen.tap(spot.x, spot.y);
    else await page.mouse.click(spot.x, spot.y);
    await page.waitForTimeout(1200);
    const tapped = await page.evaluate(pickState);
    await page.evaluate(([x, z]) => {
      const m = window.mooblox;
      Object.getPrototypeOf(m).place(m.boat.x, m.boat.z, Math.atan2(x - m.boat.x, z - m.boat.z));
    }, [target.x, target.z]);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(3000);
    const held = await page.evaluate(pickState);
    check(tag('tap, E and the bow held on a sight: mark, pick and arches unchanged, 0 gates raised'), JSON.stringify(tapped) === JSON.stringify(before) && JSON.stringify(held) === JSON.stringify(before), JSON.stringify({ before, tapped, held }));
  }

  // By boat through the middle arch into a course.
  await open(page, 3);
  const course = await page.evaluate(() => {
    const h = window.mooblox.hub.horizon;
    const c = [...h.slots].sort((a, b) => Math.abs(a.bearing) - Math.abs(b.bearing))[0].course;
    h.pick(c);
    return c;
  });
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.mooblox.gate.autopilot());
  await page.waitForFunction(ready, `course:${course}`, { timeout: 40000 });
  // The voyage ends ashore: the boat is free once the kid stands on the quay.
  await page.waitForFunction(() => window.mooblox.mode === 'walk', null, { timeout: 60000 });
  await page.waitForTimeout(500);
  const ports = await page.evaluate(() => window.mooblox.ports.map((p) => ({ x: p.mouth.x, z: p.mouth.z, yaw: p.mouth.yaw })));
  const p0 = ports[0];
  const p1 = ports[1] ?? { x: p0.x + Math.sin(p0.yaw) * 200, z: p0.z + Math.cos(p0.yaw) * 200 };
  const mid = { x: (p0.x + p1.x) / 2, z: (p0.z + p1.z) / 2 };
  await placeBoat(page, mid.x, mid.z, Math.atan2(p1.x - mid.x, p1.z - mid.z), 2500);
  f = await page.evaluate(facts);
  check(tag('the whole horizon stands in a course with no arch up'), f.standing.length === 29, `${f.standing.length} standing in course ${course}`);
  await page.screenshot({ path: join(out, `midlane-${name}.png`) });

  // 3 min straight at a sight, stepped at cruise (10 m/s): it stays >= 360 m off, no dock prompt.
  // The sight whose line keeps clearest of every island: a boat that meets a harbour docks.
  const yaw = await page.evaluate(([sights, boat]) => {
    const clear = (yaw) => Math.min(...window.mooblox.islands.map((i) => {
      const dx = i.x - boat.x, dz = i.z - boat.z, along = Math.max(0, dx * Math.sin(yaw) + dz * Math.cos(yaw));
      return Math.hypot(dx - Math.sin(yaw) * along, dz - Math.cos(yaw) * along) - i.radius;
    }));
    return sights.map((s) => Math.atan2(s.x - boat.x, s.z - boat.z)).sort((a, b) => clear(b) - clear(a))[0];
  }, [f.standing.filter((s) => s.kind !== 'balloon'), f.boat]);
  const run = await page.evaluate(async (yaw) => {
    const m = window.mooblox;
    const place = Object.getPrototypeOf(m).place;
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    let x = m.boat.x, z = m.boat.z, least = Infinity, prompt = 0, modes = new Set();
    for (let t = 0; t < 180; t++) {
      x += Math.sin(yaw) * 10;
      z += Math.cos(yaw) * 10;
      place(x, z, yaw, 10);
      await frame();
      await frame();
      const f = typeof m.far === 'function' ? Object.getPrototypeOf(m).far : m.far;
      for (const s of f.standing) if (s.kind !== 'balloon') least = Math.min(least, Math.hypot(f.centre.x + Math.sin(s.yaw) * s.distance - m.boat.x, f.centre.z + Math.cos(s.yaw) * s.distance - m.boat.z));
      const p = document.querySelector('.mooblox-prompt');
      // The way may pass a harbour, which offers its own dock.
      const harbour = m.ports.some((q) => Math.hypot(q.mouth.x - x, q.mouth.z - z) < 30);
      if (p && !harbour && !p.hidden && p.offsetParent !== null && /dock/i.test(p.textContent)) prompt++;
      modes.add(m.mode);
    }
    return { least: +least.toFixed(1), prompt, modes: [...modes] };
  }, yaw);
  check(tag('3 min straight at a sight: >= 360 m off all the way, no dock prompt'), run.least >= 360 && run.prompt === 0 && run.modes.every((x) => x === 'sail'), JSON.stringify(run));

  // A gate approach: the hub picked, its arch up; the sights behind it go down.
  await placeBoat(page, mid.x, mid.z, Math.atan2(p1.x - mid.x, p1.z - mid.z), 800);
  await page.evaluate(() => window.mooblox.marks.marks.offer({ dest: { kind: 'hub' }, name: '', locked: '' }));
  await page.waitForTimeout(2500);
  const gate = await page.evaluate(() => window.mooblox.out().spot);
  if (!gate) check(tag('the hub pick raises an arch'), false);
  else {
    // On the boat's own side of the arch: a teleport through it would cross.
    const side = Math.sign(Math.sin(gate.yaw) * (mid.x - gate.x) + Math.cos(gate.yaw) * (mid.z - gate.z)) || -1;
    const bx = gate.x + side * Math.sin(gate.yaw) * 70, bz = gate.z + side * Math.cos(gate.yaw) * 70;
    await placeBoat(page, bx, bz, Math.atan2(gate.x - bx, gate.z - bz), 5000);
    f = await page.evaluate(facts);
    const near = behind(f, [gate], f.boat);
    const place = await page.evaluate(() => window.mooblox.place);
    check(tag('a raised arch: no sight behind it'), place !== 'hub' && near.length === 0 && f.standing.length < 29, `${f.standing.length} standing, behind: ${near.map((s) => s.kind)}`);
    await page.screenshot({ path: join(out, `gate-${name}.png`) });
    await page.evaluate(() => window.mooblox.marks.marks.clear());
  }
  check(tag('no page errors'), errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

try {
  for (const name of rigs) {
    try {
      await rig(name);
    } catch (e) {
      check(`${name} run`, false, String(e).slice(0, 400));
    }
  }
} finally {
  writeFileSync(join(out, 'results.json'), JSON.stringify({ fails, results }, null, 2));
  await browser.close();
  await server.close();
}
console.log(fails ? `${fails} FAIL` : 'all passed');
process.exit(fails ? 1 : 0);
