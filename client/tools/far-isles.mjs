// Far isles checks (plan LD, T2782): node tools/far-isles.mjs <outdir> [--rigs medium,low] [--widths 400,768,1366,1920,2560]
// Dev pages, per rig: the hub at 3 courses: exactly 1 `far-isles` mesh, 16 instances, 1 draw call, <= 1,920 triangles, 0 textures,
// no child (name, card, flag, cup); no standing isle inside the course arc ± 10° (over 10 courses, no arch before a pick: all 16 stand); decoration only: a tap on
// an isle, E and holding the bow on it leave the mark and the arches unchanged; the board, chart and keeper list the courses and
// nothing else; heap + GPU with `?farisles=0` and without differ by <= 1 MB. Then by boat through an arch into a course: the same
// 16 stand (same plan, all up with no gate); a raised arch lowers every isle within 15° of it; 3 min of straight sailing at an
// isle (stepped at cruise) keeps it >= 360 m off with no dock prompt. Shots: hub horizon at 3 and 100 courses, mid-lane in a
// course, a gate approach, per rig and (medium) at every width. Exit 0 = all pass.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { loadChromium, noPointerLock } from './playwright.mjs';

const args = process.argv.slice(2);
const out = args.shift();
if (!out) {
  console.error('usage: node tools/far-isles.mjs <outdir> [--rigs medium,low] [--widths ..]');
  process.exit(2);
}
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i < 0 ? dflt : args.splice(i, 2)[1];
};
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
const widths = flag('--widths', '400,768,1366,1920,2560').split(',').filter(Boolean).map(Number);
mkdirSync(out, { recursive: true });
setTimeout(() => {
  console.error('FAIL watchdog: the run took over 10 min');
  process.exit(3);
}, 10 * 60 * 1000).unref();
const HEIGHT = { 400: 860, 768: 1024, 1366: 768, 1920: 1080, 2560: 1440 };
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const DEG = Math.PI / 180;

const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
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
  await page.waitForFunction(ready, 'hub', { timeout: 120000 });
  await page.waitForTimeout(1500);
}

/** In-page: the mesh facts and the isles standing, with each one's yaw from the ring centre and its spot. */
function facts() {
  const m = window.mooblox;
  const r = m.view.stage.renderer;
  const scene = m.view.stage.scene;
  const meshes = [];
  scene.traverse((o) => o.name === 'far-isles' && meshes.push(o));
  const f = (typeof m.far === 'function' ? Object.getPrototypeOf(m).far : m.far);
  const calls = () => {
    const auto = r.info.autoReset;
    r.info.autoReset = false;
    r.info.reset();
    r.render(scene, m.view.stage.camera);
    const c = r.info.render.calls;
    r.info.autoReset = auto;
    return c;
  };
  const withMesh = calls();
  f.mesh.visible = false;
  const without = calls();
  f.mesh.visible = true;
  const g = f.mesh.geometry;
  const tris = ((g.index ? g.index.count : g.getAttribute('position').count) / 3) * f.mesh.count;
  const mat = f.mesh.material;
  const textures = Object.entries(mat).filter(([k, v]) => v?.isTexture).length;
  const boat = m.boat;
  const at = (id) => {
    const e = f.mesh.instanceMatrix.array;
    return { x: e[id * 16 + 12], y: e[id * 16 + 13], z: e[id * 16 + 14] };
  };
  const standing = f.standing.map((id) => ({ id, ...at(id) }));
  return {
    meshes: meshes.length,
    count: f.mesh.count,
    calls: withMesh - without,
    tris,
    textures,
    children: f.mesh.children.length,
    plan: f.isles.map((i) => [i.id, +i.yaw.toFixed(6), +i.distance.toFixed(3)]),
    standing,
    boat: { x: boat.x, z: boat.z, yaw: boat.yaw },
  };
}

/** In-page: heap and the GPU estimate (geometry, textures, canvas, shadow map), as tools/horizon.mjs. */
function memory() {
  window.gc?.();
  const v = window.mooblox;
  const r = v.view.stage.renderer;
  const geos = new Set();
  const textures = new Set();
  v.view.stage.scene.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    for (const m of [o.material].flat()) {
      if (m?.map) textures.add(m.map);
      for (const u of Object.values(m?.uniforms ?? {})) if (u?.value?.isTexture) textures.add(u.value);
    }
  });
  let b = 0;
  for (const g of geos) {
    for (const a of Object.values(g.attributes)) b += a.array?.byteLength ?? a.count * a.itemSize * 4;
    if (g.index) b += g.index.array.byteLength;
  }
  for (const o of geos) void o;
  v.view.stage.scene.traverse((o) => o.isInstancedMesh && (b += o.instanceMatrix.array.byteLength));
  for (const t of textures) if (t.image?.width) b += t.image.width * t.image.height * 4 * 1.33;
  const samples = r.getContext().getContextAttributes().antialias ? 4 : 1;
  const shadow = v.view.stage.sun.castShadow ? v.view.stage.sun.shadow.mapSize.x : 0;
  b += r.domElement.width * r.domElement.height * 8 * samples + shadow * shadow * 4;
  return { heapMb: performance.memory.usedJSHeapSize / 1048576, gpuMb: b / 1048576 };
}

/** Heap + GPU, the lowest of 3 settled samples (heap noise). */
async function settledMemory(page) {
  let best = null;
  for (let k = 0; k < 3; k++) {
    await page.waitForTimeout(800);
    const s = await page.evaluate(memory);
    if (!best || s.heapMb + s.gpuMb < best.heapMb + best.gpuMb) best = s;
  }
  return best;
}

/** Smallest angle between two yaws. */
const gap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** Places the boat (afloat) at x, z heading yaw, and lets the camera settle. */
async function placeBoat(page, x, z, yaw, ms = 1500) {
  await page.evaluate(([x, z, yaw]) => Object.getPrototypeOf(window.mooblox).place(x, z, yaw), [x, z, yaw]);
  await page.waitForTimeout(ms);
}

/** In-page: the screen spot (px) of a standing isle's crest, or null when off screen. */
function screenOf(id) {
  const m = window.mooblox;
  const f = (typeof m.far === 'function' ? Object.getPrototypeOf(m).far : m.far);
  const e = f.mesh.instanceMatrix.array;
  const isle = f.isles[id];
  const cam = m.view.stage.camera;
  const v = cam.position.clone().set(e[id * 16 + 12], -3 + isle.height * 0.4, e[id * 16 + 14]).project(cam);
  if (v.z > 1 || Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.9) return null;
  const c = m.view.stage.renderer.domElement.getBoundingClientRect();
  return { x: c.left + ((v.x + 1) / 2) * c.width, y: c.top + ((1 - v.y) / 2) * c.height };
}

/** In-page: what a pick would have changed (the mark, the hub pick, the arches standing). */
function pickState() {
  const m = window.mooblox;
  return { mark: JSON.stringify(m.marks.mark ?? null), picked: m.hub?.picked ?? null, arches: m.hub ? m.hub.horizon.arches.standing.map((a) => a.course).sort().join(',') : String(m.out().raised) };
}

/** Widths for the plan's 5-width set (medium rig only). */
async function widthShots(page, label, name, restore) {
  if (name !== 'medium') return;
  for (const w of widths) {
    await page.setViewportSize({ width: w, height: HEIGHT[w] ?? Math.round(w * 0.5625) });
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(out, `${label}-${w}.png`) });
  }
  await page.setViewportSize(restore);
  await page.waitForTimeout(500);
}

/** Sea spot 150 m out from the mouth, bow on the rightmost arch: arches on the left of the view, isles on the right. */
async function horizonView(page) {
  const [x, z, yaw] = await page.evaluate(() => {
    const h = window.mooblox.hub.horizon;
    const mo = h.mouth;
    const x = mo.x + Math.sin(mo.yaw) * 40, z = mo.z + Math.cos(mo.yaw) * 40;
    const right = [...h.slots].sort((a, b) => b.bearing - a.bearing)[0];
    return [x, z, Math.atan2(right.x - x, right.z - z) - 0.35];
  });
  await placeBoat(page, x, z, yaw, 2500);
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

  // Memory without the isles, then the hub at 3 courses with them.
  await open(page, 3, '&farisles=0');
  const off = await page.evaluate(() => window.mooblox.far === null);
  const memOff = await settledMemory(page);
  await open(page, 3);
  const memOn = await settledMemory(page);
  const d = memOn.heapMb + memOn.gpuMb - (memOff.heapMb + memOff.gpuMb);
  check(tag('?farisles=0 leaves them out; heap + GPU differ <= 1 MB'), off && Math.abs(d) <= 1, `off ${(memOff.heapMb + memOff.gpuMb).toFixed(1)} MB (heap ${memOff.heapMb.toFixed(1)} + GPU ${memOff.gpuMb.toFixed(2)}), on ${(memOn.heapMb + memOn.gpuMb).toFixed(1)} MB (heap ${memOn.heapMb.toFixed(1)} + GPU ${memOn.gpuMb.toFixed(2)}), diff ${d.toFixed(2)} MB`);

  let f = await page.evaluate(facts);
  check(tag('1 far-isles mesh, 16 instances, 1 draw call, <= 1,920 triangles, 0 textures, no child'), f.meshes === 1 && f.count === 16 && f.calls === 1 && f.tris <= 1920 && f.textures === 0 && f.children === 0, `${f.meshes} mesh, ${f.count} instances, ${f.calls} call, ${f.tris} triangles, ${f.textures} textures, ${f.children} children`);
  for (const n of [3, 100]) {
    if (n === 100) await open(page, 100);
    const arc = await page.evaluate(() => {
      const m = window.mooblox;
      const h = m.hub.horizon;
      const mo = h.mouth;
      const offs = h.slots.map((s) => Math.atan2(Math.sin(Math.atan2(s.x - mo.x, s.z - mo.z) - mo.yaw), Math.cos(Math.atan2(s.x - mo.x, s.z - mo.z) - mo.yaw)));
      const isles = (typeof m.far === 'function' ? Object.getPrototypeOf(m).far : m.far).standing.map((id) => (typeof m.far === 'function' ? Object.getPrototypeOf(m).far : m.far).isles[id]);
      return { lo: Math.min(...offs), hi: Math.max(...offs), yaw: mo.yaw, offs: isles.map((i) => Math.atan2(Math.sin(i.yaw - mo.yaw), Math.cos(i.yaw - mo.yaw))) };
    });
    const inside = arc.offs.filter((o) => o >= arc.lo - 10 * DEG && o <= arc.hi + 10 * DEG);
    // Over 10 courses no arch stands before a pick (T2813): all 16 stand, the course arc is not kept clear.
    if (n <= 10) check(tag(`${n} courses: 0 isles inside the course arc ± 10°`), inside.length === 0 && arc.offs.length > 0, `${arc.offs.length} standing, arc ${(arc.lo / DEG).toFixed(0)}..${(arc.hi / DEG).toFixed(0)}°, ${inside.length} inside`);
    else check(tag(`${n} courses, no pick: all 16 isles stand`), arc.offs.length === 16, `${arc.offs.length} standing, ${inside.length} inside the course arc`);
    await horizonView(page);
    await page.screenshot({ path: join(out, `hub-${n}-${name}.png`) });
    await widthShots(page, `hub-${n}`, name, RIGS[name].viewport);
  }

  // Decoration only (3 courses): tap, E and the bow held on an isle change nothing.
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
  await horizonView(page);
  f = await page.evaluate(facts);
  let target = null;
  let spot = null;
  for (const s of f.standing) {
    spot = await page.evaluate(screenOf, s.id);
    if (spot) {
      target = s;
      break;
    }
  }
  if (!target) check(tag('an isle on screen to tap'), false, JSON.stringify(f.standing.map((s) => s.id)));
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
    check(tag('tap, E and the bow held on an isle: mark, pick and arches unchanged, 0 gates raised'), JSON.stringify(tapped) === JSON.stringify(before) && JSON.stringify(held) === JSON.stringify(before), JSON.stringify({ before, tapped, held }));
  }

  // By boat through the middle arch into a course: the same 16.
  const hubPlan = f.plan;
  const course = await page.evaluate(() => {
    const h = window.mooblox.hub.horizon;
    const c = [...h.slots].sort((a, b) => Math.abs(a.bearing) - Math.abs(b.bearing))[0].course;
    h.pick(c);
    return c;
  });
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.mooblox.gate.autopilot());
  await page.waitForFunction(ready, `course:${course}`, { timeout: 120000 });
  await page.waitForTimeout(2000);
  const ports = await page.evaluate(() => window.mooblox.ports.map((p) => ({ x: p.mouth.x, z: p.mouth.z, yaw: p.mouth.yaw })));
  const p0 = ports[0];
  const p1 = ports[1] ?? { x: p0.x + Math.sin(p0.yaw) * 200, z: p0.z + Math.cos(p0.yaw) * 200 };
  const mid = { x: (p0.x + p1.x) / 2, z: (p0.z + p1.z) / 2 };
  await placeBoat(page, mid.x, mid.z, Math.atan2(p1.x - mid.x, p1.z - mid.z), 2500);
  f = await page.evaluate(facts);
  check(tag('the same 16 stand after the crossing (same plan, all up with no gate)'), JSON.stringify(f.plan) === JSON.stringify(hubPlan) && f.standing.length === 16 && f.meshes === 1, `${f.standing.length} standing in course ${course}, plan ${JSON.stringify(f.plan) === JSON.stringify(hubPlan) ? 'equal' : 'differs'}`);
  await page.screenshot({ path: join(out, `midlane-${name}.png`) });
  await widthShots(page, 'midlane', name, RIGS[name].viewport);

  // 3 min straight at an isle, stepped at cruise (10 m/s): it stays >= 360 m off, no dock prompt.
  const aim = f.standing[0];
  const yaw = Math.atan2(aim.x - f.boat.x, aim.z - f.boat.z);
  const run = await page.evaluate(async ([id, yaw]) => {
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
      const e = (typeof m.far === 'function' ? Object.getPrototypeOf(m).far : m.far).mesh.instanceMatrix.array;
      least = Math.min(least, Math.hypot(e[id * 16 + 12] - m.boat.x, e[id * 16 + 14] - m.boat.z));
      const p = document.querySelector('.mooblox-prompt');
      if (p && !p.hidden && p.offsetParent !== null && /dock/i.test(p.textContent)) prompt++;
      modes.add(m.mode);
    }
    return { least: +least.toFixed(1), prompt, modes: [...modes] };
  }, [aim.id, yaw]);
  check(tag('3 min straight at an isle: >= 360 m off all the way, no dock prompt'), run.least >= 360 && run.prompt === 0 && run.modes.every((x) => x === 'sail'), JSON.stringify(run));

  // A gate approach: the hub picked, its arch up; every isle within 15° of it lowers.
  await placeBoat(page, mid.x, mid.z, Math.atan2(p1.x - mid.x, p1.z - mid.z), 800);
  await page.evaluate(() => window.mooblox.marks.marks.offer({ dest: { kind: 'hub' }, name: '', locked: '' }));
  await page.waitForTimeout(2500);
  const gate = await page.evaluate(() => window.mooblox.out().spot);
  if (!gate) check(tag('the hub pick raises an arch'), false);
  else {
    // On the boat's own side of the arch: a teleport through it would cross.
    const side = Math.sign(Math.sin(gate.yaw) * (mid.x - gate.x) + Math.cos(gate.yaw) * (mid.z - gate.z)) || -1;
    const bx = gate.x + side * Math.sin(gate.yaw) * 70, bz = gate.z + side * Math.cos(gate.yaw) * 70;
    await placeBoat(page, bx, bz, Math.atan2(gate.x - bx, gate.z - bz), 3000);
    f = await page.evaluate(facts);
    const toGate = Math.atan2(gate.x - f.boat.x, gate.z - f.boat.z);
    const near = f.standing.filter((s) => gap(Math.atan2(s.x - f.boat.x, s.z - f.boat.z), toGate) < 15 * DEG);
    const place = await page.evaluate(() => window.mooblox.place);
    check(tag('a raised arch: 0 isles within 15° of it'), place !== 'hub' && near.length === 0 && f.standing.length < 16 && f.standing.length >= 12, `${f.standing.length} standing, ${near.length} within 15° (nearest ${(Math.min(...f.standing.map((s) => gap(Math.atan2(s.x - f.boat.x, s.z - f.boat.z), toGate))) / DEG).toFixed(1)}°), in ${place}`);
    await page.screenshot({ path: join(out, `gate-${name}.png`) });
    await widthShots(page, 'gate', name, RIGS[name].viewport);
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
