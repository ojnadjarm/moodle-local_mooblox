// Course arch checks (hub horizon, T2757): node tools/horizon.mjs <outdir> [--n 3,10,12,40,100] [--rigs medium,low]
//   [--shots 3,10,100] [--widths 400,768,1366,1920,2560] [--prefix horizon] [--live <site> --users a,b --password <pw>]
// Per student and rig: up to 10 courses an arch per course, over 10 none until a pick and then exactly 1 (the pick is the
// open first-row course nearest dead ahead); bands, clouds and names in 3 instanced, depth-tested meshes (3 draw calls); each name
// equal to local_mooblox_get_courses (dev: the page's data); finished courses gold with 2 cups, locked grey; draw order: the hub
// island covers an arch behind it, a nearer (glass) arch shows it dimmer (pixel compare with that arch hidden), a clear line shows it; heap + GPU
// <= 220 MB; no page errors; live, the student's mark is cleared before and after. Dev only: holding the bow on an arch
// picks it up to 10 courses, over 10 nothing. Landmark (T2769): 500 m out behind the hub (the arches' gap), facing it, the hub island
// is still built and drawn (never streamed out or hidden in the haze); heap + GPU there in the detail.
// Shots: quay, far, close and under the arch per rig, plus the landmark view; the same at every width for the --shots counts. Exit 0 = all pass.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { loadChromium, noPointerLock } from './playwright.mjs';

const args = process.argv.slice(2);
const out = args.shift();
if (!out) {
  console.error('usage: node tools/horizon.mjs <outdir> [--n ..] [--rigs ..] [--shots ..] [--widths ..] [--live site --users a,b --password p]');
  process.exit(2);
}
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i < 0 ? dflt : args.splice(i, 2)[1];
};
const live = flag('--live', '');
const password = flag('--password', '');
const counts = flag(live ? '--users' : '--n', live ? '' : '3,10,12,40,100').split(',').filter(Boolean);
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
const shotCounts = flag('--shots', live ? counts.filter((u) => /c(3|10|100)$/.test(u)).join(',') : '3,10,100').split(',').filter(Boolean);
const widths = flag('--widths', '400,768,1366,1920,2560').split(',').filter(Boolean).map(Number);
const prefix = flag('--prefix', 'horizon');
mkdirSync(out, { recursive: true });
const HEIGHT = { 400: 860, 768: 1024, 1366: 768, 1920: 1080, 2560: 1440 };
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
// T2813: the T2809/T2810 harbour town lifts the medium rig to ~170 MB; the owner's budget is 800.
const MAX_MB = 220;
const MESHES = ['rainbow-arches', 'arch-clouds', 'arch-names'];

let server = null;
let base = live;
if (!live) {
  server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  base = server.resolvedUrls.local[0];
}
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = [];
let fails = 0;
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};

async function context(opts, user) {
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

async function open(ctx, n) {
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  if (!live) {
    await page.goto(`${base}hub.html?n=${n}&done=${Math.min(2, n)}&locked=${n > 3 ? 1 : 0}`);
    await page.evaluate(() => localStorage.removeItem('mooblox-dev-mark'));
  }
  await page.goto(live ? `${live}/local/mooblox/index.php` : `${base}hub.html?n=${n}&done=${Math.min(2, n)}&locked=${n > 3 ? 1 : 0}`);
  await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 120000 });
  await page.waitForTimeout(1500);
  return { page, errors };
}

/** In-page: the course list the names must match (live: `local_mooblox_get_courses`; dev: the page's own data). */
async function wanted(isLive) {
  if (!isLive) return window.mooblox.hub.data.courses.map((c) => ({ id: c.id, fullname: c.fullname, completed: c.completed }));
  const cfg = JSON.parse(document.getElementById('mooblox-config').textContent);
  const res = await fetch(`${cfg.wwwroot}/lib/ajax/service.php?sesskey=${cfg.sesskey}&info=local_mooblox_get_courses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify([{ index: 0, methodname: 'local_mooblox_get_courses', args: {} }]),
  });
  const [r] = await res.json();
  if (r.error) return { error: JSON.stringify(r.exception) };
  return r.data.map((c) => ({ id: c.id, fullname: c.fullname, completed: c.completed }));
}

/** In-page: the arch facts. */
function facts(names) {
  const m = window.mooblox;
  const h = m.hub.horizon;
  const r = m.view.stage.renderer;
  const scene = m.view.stage.scene;
  const cam = m.view.stage.camera;
  const meshes = [];
  scene.traverse((o) => names.includes(o.name) && meshes.push(o));
  const calls = () => {
    const auto = r.info.autoReset;
    r.info.autoReset = false;
    r.info.reset();
    r.render(scene, cam);
    const c = r.info.render.calls;
    r.info.autoReset = auto;
    return c;
  };
  const withMesh = calls();
  // The 3 arch meshes only: the group also holds the L5 portal (sheet and motes) in a raised arch.
  meshes.forEach((x) => (x.visible = false));
  const without = calls();
  meshes.forEach((x) => (x.visible = true));
  const states = h.arches.bands.geometry.getAttribute('state');
  const standing = h.arches.standing.map((a, k) => ({ id: a.course, name: h.name(a.course), state: ['open', 'locked', 'done'][states.getX(k)] }));
  const depth = meshes.every((x) => x.material.depthTest && x.material.depthWrite && x.material.transparent === (x === h.arches.bands) && x.renderOrder === (x === h.arches.bands ? -1 : 0) && x.isInstancedMesh);
  return { courses: m.hub.data.courses.length, meshes: meshes.length, counts: meshes.map((x) => x.count), drawCalls: withMesh - without, standing, depth, mark: m.hub.picked, shown: [...h.courses] };
}

/**
 * In-page: the canvas's centre pixel seen from `eye` at `target`, with `course`'s arch shown and with it scaled to nothing;
 * `control` renders the same with the cover gone (`island`: everything but the arches, the other arches hidden; a course: that arch too).
 */
function pixelPair([course, eye, target, cover]) {
  const m = window.mooblox;
  const h = m.hub.horizon;
  const r = m.view.stage.renderer;
  const gl = r.getContext();
  const scene = m.view.stage.scene;
  const cam = m.view.stage.camera.clone();
  cam.fov = 3;
  cam.position.set(eye.x, eye.y, eye.z);
  cam.lookAt(target.x, target.y, target.z);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  const meshes = [h.arches.bands, h.arches.clouds, h.arches.names];
  // The glass arches are drawn far to near: sorted once for this eye, then held while probing (a sort would undo the hiding).
  const sort = h.arches.bands.onBeforeRender;
  sort.call(h.arches.bands, r, scene, cam);
  h.arches.bands.onBeforeRender = () => undefined;
  const index = (c) => h.arches.standing.findIndex((x) => x.course === c);
  const px = (hide) => {
    const saved = hide.map((k) => meshes.map((x) => { const s = x.matrix.clone(); x.getMatrixAt(k, s); return s; }));
    for (const k of hide) for (const x of meshes) x.setMatrixAt(k, x.matrix.clone().makeScale(0, 0, 0));
    for (const x of meshes) x.instanceMatrix.needsUpdate = true;
    const was = r.getRenderTarget();
    r.setRenderTarget(null);
    r.render(scene, cam);
    const buf = new Uint8Array(4);
    gl.readPixels(gl.drawingBufferWidth >> 1, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    r.setRenderTarget(was);
    hide.forEach((k, j) => meshes.forEach((x, i) => x.setMatrixAt(k, saved[j][i])));
    for (const x of meshes) x.instanceMatrix.needsUpdate = true;
    return [...buf];
  };
  const pair = (also) => {
    const shown = px(also);
    const hidden = px([...also, index(course)]);
    return { shown, hidden, differs: shown.some((v, i) => Math.abs(v - hidden[i]) > 6) };
  };
  // Behind the island only the island may cover it: the other (glass) arches are gone.
  const others = cover === 'island' ? h.arches.standing.map((_, k) => k).filter((k) => k !== index(course)) : [];
  const seen = pair(others);
  let control = null;
  if (cover === 'island') {
    const off = scene.children.filter((o) => o !== h.arches.group && o.visible);
    for (const o of off) o.visible = false;
    control = pair(others);
    for (const o of off) o.visible = true;
  } else if (cover !== null) control = pair([index(cover)]);
  h.arches.bands.onBeforeRender = sort;
  return { ...seen, control };
}

/** In-page: three draw-order cases for an arch: behind the hub island, behind a nearer arch, and in the clear. */
function orderCases() {
  const m = window.mooblox;
  const h = m.hub.horizon;
  const arches = h.arches.standing;
  const legY = -3 + 9;
  const crestY = -3 + 14.5;
  const cases = [];
  const a = arches[Math.floor(arches.length / 2)];
  if (a) {
    // From behind the dragon's tower, in line with it and the arch.
    const p = m.ports[0], s = Math.sin(p.yaw), c = Math.cos(p.yaw), [u, v] = [-45.5, 0];
    const tower = { x: p.x + s * u + c * v, z: p.z + c * u - s * v };
    const dx = a.x - tower.x, dz = a.z - tower.z, l = Math.hypot(dx, dz);
    cases.push({ label: 'behind the hub island', course: a.course, eye: { x: tower.x - (dx / l) * 25, y: 8, z: tower.z - (dz / l) * 25 }, target: { x: a.x, y: legY + 3, z: a.z }, cover: 'island' });
    const ax = Math.sin(a.yaw), az = Math.cos(a.yaw);
    cases.push({ label: 'in the clear', course: a.course, eye: { x: a.x + ax * 90, y: 6, z: a.z + az * 90 }, target: { x: a.x, y: crestY, z: a.z }, cover: null });
  }
  if (arches.length >= 2) {
    // Two neighbours in line: from beyond the nearer one, along the line through both, at leg height.
    const [p, q] = [arches[0], arches[1]];
    const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz);
    cases.push({ label: 'behind a nearer arch', course: q.course, eye: { x: p.x - (dx / l) * 60, y: legY, z: p.z - (dz / l) * 60 }, target: { x: q.x, y: legY, z: q.z }, cover: p.course });
  }
  return cases;
}

/** The draw-order cases that `keep` selects, each a pixel compare. */
async function order(page, tag, keep) {
  for (const k of (await page.evaluate(orderCases)).filter(keep)) {
    const p = await page.evaluate(pixelPair, [k.course, k.eye, k.target, k.cover]);
    // An island hides an arch; a nearer arch is glass: the one behind shows through it, dimmer than with it gone.
    const delta = (q) => q.shown.slice(0, 3).reduce((a, v, i) => a + Math.abs(v - q.hidden[i]), 0);
    const glass = k.cover !== null && k.cover !== 'island';
    const ok = k.cover === null ? p.differs : glass ? p.differs && delta(p) < delta(p.control) : !p.differs && p.control.differs;
    const px = (q) => `${q.shown.slice(0, 3).join('.')} vs ${q.hidden.slice(0, 3).join('.')}`;
    check(`${tag} draw order: ${k.label} ${k.cover === null ? 'shows it' : glass ? 'shows it through the glass, dimmer' : 'hides it'}`, ok, `arch on/off ${px(p)}${p.control ? `; cover gone ${px(p.control)}` : ''}`);
  }
}

/** In-page: heap and the GPU estimate (geometry, textures, canvas, shadow map), as tools/hub.mjs. */
function memory() {
  window.gc?.();
  const v = window.mooblox;
  const r = v.view.stage.renderer;
  const gpu = (root) => {
    const geos = new Set();
    const textures = new Set();
    root.traverse((o) => {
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
    for (const t of textures) if (t.image?.width) b += t.image.width * t.image.height * 4 * 1.33;
    return b;
  };
  let bytes = gpu(v.view.stage.scene);
  const arches = gpu(v.hub.horizon.arches.group);
  const samples = r.getContext().getContextAttributes().antialias ? 4 : 1;
  const shadow = v.view.stage.sun.castShadow ? v.view.stage.sun.shadow.mapSize.x : 0;
  bytes += r.domElement.width * r.domElement.height * 8 * samples + shadow * shadow * 4;
  return { heapMb: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), gpuMb: +(bytes / 1048576).toFixed(1), archMb: +(arches / 1048576).toFixed(1) };
}

/** In-page: the open course nearest straight out from the harbour mouth (first row), for picks and shots. */
function middleCourse() {
  const h = window.mooblox.hub.horizon;
  const open = new Set(window.mooblox.hub.data.courses.filter((c) => c.state !== 'locked').map((c) => c.id));
  return [...h.slots].filter((s) => s.row === 0 && open.has(s.course)).sort((a, b) => Math.abs(a.bearing) - Math.abs(b.bearing))[0]?.course ?? null;
}

/** Puts the boat `short` m short of `course`'s arch on the line from the mouth, bow at the arch, and waits for the look-up to settle. */
async function boatAt(page, course, short) {
  await page.evaluate(([c, o]) => {
    const m = window.mooblox;
    const h = m.hub.horizon;
    const a = h.arches.spot(c);
    const mo = h.mouth;
    const dx = a.x - mo.x, dz = a.z - mo.z, l = Math.hypot(dx, dz);
    Object.getPrototypeOf(m).place(a.x - (dx / l) * o, a.z - (dz / l) * o, Math.atan2(dx, dz));
  }, [course, short]);
  await page.waitForTimeout(2500);
}

/** Clears the student's mark (live marks are saved to Moodle) and lets a standing arch sink. */
async function unmark(page) {
  if (!(await page.evaluate(() => window.mooblox.marks.mark !== null))) return;
  await page.evaluate(() => window.mooblox.marks.book.marks.clear());
  await page.waitForTimeout(2000);
}

/** 500 m out behind the hub (no arch on the way: a teleport through one crosses), bow at the hub: the island stays built and drawn (T2769). */
async function landmark(page, tag) {
  await page.evaluate(() => {
    const m = window.mooblox;
    const hub = m.islands[0];
    const mo = m.hub.horizon.mouth;
    const dx = mo.x - hub.x, dz = mo.z - hub.z, l = Math.hypot(dx, dz);
    const x = hub.x - (dx / l) * 500, z = hub.z - (dz / l) * 500;
    Object.getPrototypeOf(m).place(x, z, Math.atan2(hub.x - x, hub.z - z));
  });
  await page.waitForTimeout(5000);
  const mem = await page.evaluate(memory);
  check(`${tag} the hub island is drawn from 500 m out`, await page.evaluate(() => window.mooblox.drawn(0)), `heap ${mem.heapMb} + GPU ${mem.gpuMb} MB`);
  await page.screenshot({ path: join(out, `${prefix}-${tag}-landmark.png`) });
}

async function views(page, tag) {
  const c = await page.evaluate(middleCourse);
  if (c === null) return;
  for (const [label, short] of [['far', 120], ['close', 45], ['under', 10]]) {
    await boatAt(page, c, short);
    await page.screenshot({ path: join(out, `${prefix}-${tag}-${label}.png`) });
  }
}

try {
  for (const n of counts) {
    for (const name of rigs) {
      const tag = `${live ? n : `n${n}`}-${name}`;
      const ctx = await context(RIGS[name], n);
      const { page, errors } = await open(ctx, n);
      if (live) await unmark(page);
      // A visit starts facing the town: turn round to the arches.
      await page.evaluate(() => {
        const m = window.mooblox, p = m.player.body.position;
        m.player.teleport(p.x, p.z, m.ports[0].yaw);
      });
      await page.waitForTimeout(1500);
      await page.screenshot({ path: join(out, `${prefix}-${tag}-quay.png`) });
      const want = await page.evaluate(wanted, !!live);
      let f = await page.evaluate(facts, MESHES);
      const c = f.courses;
      const mem = await page.evaluate(memory);
      const few = c <= 10;
      check(`${tag} ${few ? 'an arch per course' : 'no arch before a pick'}`, few ? f.standing.length === c : f.standing.length === 0, `${f.standing.length} arches, ${c} courses, mark ${f.mark ?? 'none'}`);
      // Behind the island while on the quay: out at sea the hub island is no longer on that line.
      if (few) await order(page, tag, (k) => k.cover === 'island');
      if (!live && c > 0) {
        const s = await page.evaluate(async (few) => {
          const m = window.mooblox;
          const h = m.hub.horizon;
          const target = h.slots[Math.floor(h.slots.length / 2)];
          const mo = h.mouth;
          const x = mo.x + Math.sin(mo.yaw) * 120;
          const z = mo.z + Math.cos(mo.yaw) * 120;
          Object.getPrototypeOf(m).place(x, z, Math.atan2(target.x - x, target.z - z));
          await new Promise((r) => setTimeout(r, 2400));
          return { few, picked: m.hub.picked, target: target.course };
        }, few);
        if (s.few) check(`${tag} the bow held on an arch picks it`, s.picked === s.target, `picked ${s.picked}, aimed ${s.target}`);
        else check(`${tag} over 10: heading picks nothing`, s.picked === null, `picked ${s.picked}`);
      }
      const middle = await page.evaluate(middleCourse);
      if (!few && middle !== null) {
        await page.evaluate((id) => {
          const m = window.mooblox, p = m.player.body.position;
          m.hub.horizon.pick(id);
          const a = m.hub.horizon.arches.spot(id);
          if (a) m.player.teleport(p.x, p.z, Math.atan2(a.x - p.x, a.z - p.z));
        }, middle);
        await page.waitForTimeout(1800);
        f = await page.evaluate(facts, MESHES);
        check(`${tag} a pick raises exactly 1 arch, at the pick`, f.standing.length === 1 && f.standing[0].id === middle, `${f.standing.map((s) => s.id).join(',')} for pick ${middle}`);
      }
      check(`${tag} 3 instanced depth-tested meshes, 3 draw calls`, f.meshes === 3 && f.depth && (f.standing.length ? f.drawCalls === 3 : f.drawCalls === 0), `${f.meshes} meshes, depth ${f.depth}, ${f.drawCalls} call(s)`);
      if (want.error) check(`${tag} get_courses`, false, want.error);
      else {
        const byId = new Map(want.map((w) => [w.id, w]));
        const bad = f.standing.filter((s) => byId.get(s.id)?.fullname !== s.name);
        check(`${tag} arch names = get_courses`, f.standing.length > 0 && bad.length === 0, `${f.standing.length} named, ${bad.length} differ${bad.length ? `: ${bad.slice(0, 3).map((b) => b.id).join(',')}` : ''}`);
        const goldOk = f.standing.every((s) => (s.state === 'done') === !!byId.get(s.id)?.completed);
        check(`${tag} finished = gold name + 2 cups, the rest not`, goldOk, `${f.standing.filter((s) => s.state === 'done').length} gold of ${f.standing.length}`);
      }
      await order(page, tag, (k) => !few || k.cover !== 'island');
      await views(page, tag);
      const sail = await page.evaluate(memory);
      check(`${tag} heap + GPU <= ${MAX_MB} MB`, sail.heapMb + sail.gpuMb <= MAX_MB, `settled under the arch: heap ${sail.heapMb} + GPU ${sail.gpuMb} = ${(sail.heapMb + sail.gpuMb).toFixed(1)} MB (arches ${sail.archMb}); at load on the quay ${(mem.heapMb + mem.gpuMb).toFixed(1)} MB`);
      await landmark(page, tag);
      check(`${tag} no page errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
      if (live) await unmark(page);
      await ctx.close();
    }
  }
  for (const n of shotCounts) {
    for (const w of widths) {
      const ctx = await context({ viewport: { width: w, height: HEIGHT[w] ?? 900 }, hasTouch: w < 800 }, n);
      const { page } = await open(ctx, n);
      const tag = `${live ? n : `n${n}`}-${w}`;
      const middle = await page.evaluate(middleCourse);
      if (middle !== null && (await page.evaluate(() => window.mooblox.hub.data.courses.length)) > 10) {
        await page.evaluate((id) => window.mooblox.hub.horizon.pick(id), middle);
        await page.waitForTimeout(1500);
      }
      await page.screenshot({ path: join(out, `${prefix}-${tag}-quay.png`) });
      await views(page, tag);
      if (live) await unmark(page);
      await ctx.close();
    }
  }
} finally {
  writeFileSync(join(out, `${prefix}-checks.json`), JSON.stringify(results, null, 1));
  await browser.close();
  await server?.close();
}
console.log(`${results.filter((r) => r.ok).length} ok, ${fails} failed`);
process.exit(fails ? 1 : 0);
