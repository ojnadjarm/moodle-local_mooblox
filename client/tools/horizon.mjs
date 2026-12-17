// Horizon placeholder checks (hub plan LH): node tools/horizon.mjs <outdir> [--n 3,10,12,40,100] [--rigs medium,low]
//   [--shots 10,100] [--widths 400,768,1366,1920,2560] [--prefix horizon] [--live <site> --users a,b --password <pw>]
// Per student and rig: one placeholder per course in 1 instanced mesh (1 draw call), each card's name and trophy count equal to
// local_mooblox_get_courses (dev: the page's data), finished courses gold flag + 2 cups, 0 rainbow gates with no pick, every card
// up to 10 courses and at most 3 over 10, no two cards overlapping (quay and 3 boat views), heap + GPU <= 150 MB, no page errors.
// Dev only: holding the bow on a placeholder picks it up to 10 courses; over 10 it raises the "Pick a course" chip instead.
// Shots: quay and boat per rig; the quay at every width for the --shots counts. Exit 0 = all pass.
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
const shotCounts = flag('--shots', live ? counts.filter((u) => /c(10|100)$/.test(u)).join(',') : '10,100').split(',').filter(Boolean);
const widths = flag('--widths', '400,768,1366,1920,2560').split(',').filter(Boolean).map(Number);
const prefix = flag('--prefix', 'horizon');
mkdirSync(out, { recursive: true });
const HEIGHT = { 400: 860, 768: 1024, 1366: 768, 1920: 1080, 2560: 1440 };
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const MAX_MB = 150;
const GOLD = 0xffc21a;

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
  await page.goto(live ? `${live}/local/mooblox/index.php` : `${base}hub.html?n=${n}&done=${Math.min(2, n)}`);
  await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 120000 });
  await page.waitForTimeout(1500);
  return { page, errors };
}

/** In-page: the course list the cards must match (live: `local_mooblox_get_courses`; dev: the page's own data). */
async function wanted(isLive) {
  if (!isLive) return window.mooblox.hub.data.courses.map((c) => ({ id: c.id, fullname: c.fullname, trophies: c.trophies.length, completed: c.completed }));
  const cfg = JSON.parse(document.getElementById('mooblox-config').textContent);
  const res = await fetch(`${cfg.wwwroot}/lib/ajax/service.php?sesskey=${cfg.sesskey}&info=local_mooblox_get_courses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify([{ index: 0, methodname: 'local_mooblox_get_courses', args: {} }]),
  });
  const [r] = await res.json();
  if (r.error) return { error: JSON.stringify(r.exception) };
  return r.data.map((c) => ({ id: c.id, fullname: c.fullname, trophies: c.trophies.length, completed: c.completed }));
}

/** In-page: the horizon facts. */
function facts() {
  const m = window.mooblox;
  const h = m.hub.horizon;
  const r = m.view.stage.renderer;
  const scene = m.view.stage.scene;
  const cam = m.view.stage.camera;
  let instanced = 0;
  const gates = [];
  scene.traverse((o) => {
    if (o.name === 'placeholders') instanced++;
    if (/rainbow-gate|^gate-arch$/i.test(o.name) && o.visible) gates.push(o.name);
  });
  const calls = () => {
    r.info.autoReset = false;
    r.info.reset();
    r.render(scene, cam);
    const c = r.info.render.calls;
    r.info.autoReset = true;
    return c;
  };
  const withMesh = calls();
  h.placeholders.mesh.visible = false;
  const without = calls();
  h.placeholders.mesh.visible = true;
  const entries = h.slots.map((s) => {
    const e = h.entry(s.course);
    return { id: s.course, name: e.name, trophies: e.trophies, state: h.placeholders.stateOf(s.course), flag: h.placeholders.flagOf(s.course) };
  });
  return {
    courses: m.hub.data.courses.length,
    count: h.placeholders.count,
    instancedCount: h.placeholders.mesh.count,
    instanced,
    drawCalls: withMesh - without,
    entries,
    gates,
    mark: m.hub.picked,
    shown: [...h.courses],
    rects: h.rects.map((x) => ({ ...x })),
    cups: h.cups,
  };
}

function overlapping(rects) {
  const bad = [];
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i];
    const b = rects[j];
    if (Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2) bad.push(`${a.course}/${b.course}`);
  }
  return bad;
}

/** In-page: heap and the GPU estimate (geometry, textures, canvas, shadow map), as tools/hub.mjs. */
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

/** Puts the boat `out` m past the harbour mouth, `turn` rad off straight out, and waits two frames. */
async function boatAt(page, out, turn) {
  await page.evaluate(([o, t]) => {
    const m = window.mooblox;
    const mo = m.hub.horizon.mouth;
    Object.getPrototypeOf(m).place(mo.x + Math.sin(mo.yaw) * o, mo.z + Math.cos(mo.yaw) * o, mo.yaw + t);
  }, [out, turn]);
  await page.waitForTimeout(900);
}

try {
  for (const n of counts) {
    for (const name of rigs) {
      const tag = `${live ? n : `n${n}`}-${name}`;
      const ctx = await context(RIGS[name], n);
      const { page, errors } = await open(ctx, n);
      await page.screenshot({ path: join(out, `${prefix}-${tag}-quay.png`) });
      const want = await page.evaluate(wanted, !!live);
      const f = await page.evaluate(facts);
      const c = f.courses;
      const mem = await page.evaluate(memory);
      check(`${tag} a placeholder per course, 1 instanced mesh`, f.count === c && f.instancedCount === c && f.instanced === 1, `${f.count} placeholders, ${c} courses, ${f.instanced} mesh`);
      check(`${tag} placeholders in 1 draw call`, c === 0 ? f.drawCalls === 0 : f.drawCalls === 1, `${f.drawCalls} call(s)`);
      if (want.error) check(`${tag} get_courses`, false, want.error);
      else {
        const byId = new Map(f.entries.map((e) => [e.id, e]));
        const bad = want.filter((w) => !byId.get(w.id) || byId.get(w.id).name !== w.fullname || byId.get(w.id).trophies !== w.trophies);
        check(`${tag} card name + trophies = get_courses`, want.length === c && bad.length === 0, `${want.length} courses, ${bad.length} differ${bad.length ? `: ${bad.slice(0, 3).map((b) => b.id).join(',')}` : ''}, trophies ${want.reduce((k, w) => k + w.trophies, 0)}`);
        const done = want.filter((w) => w.completed);
        const gold = done.filter((w) => byId.get(w.id)?.state === 'done' && byId.get(w.id)?.flag === GOLD);
        const wrong = f.entries.filter((e) => e.state === 'done' && !done.some((w) => w.id === e.id));
        check(`${tag} finished courses: gold flag + ${f.cups} cups`, gold.length === done.length && wrong.length === 0 && f.cups === 2, `${gold.length}/${done.length} finished gold${done.length ? '' : ' (none finished)'}`);
      }
      check(`${tag} 0 rainbow gates with no pick`, f.gates.length === 0, `mark ${f.mark ?? 'none'}, gates ${f.gates.join(',') || 0}`);
      const cardsOk = c <= 10 ? f.shown.length === c : f.shown.length <= 3;
      check(`${tag} cards: ${c <= 10 ? 'all' : 'at most 3'}`, cardsOk, `${f.shown.length} shown of ${c}`);
      const views = [['quay', f.rects]];
      for (const [label, o, t] of [['boat-ahead', 60, 0], ['boat-left', 60, -0.7], ['boat-right', 60, 0.7]]) {
        await boatAt(page, o, t);
        if (label !== 'boat-right') await page.screenshot({ path: join(out, `${prefix}-${tag}-${label}.png`) });
        const g = await page.evaluate(facts);
        views.push([label, g.rects]);
        if (c > 10) check(`${tag} ${label}: at most 3 cards`, g.shown.length <= 3, `${g.shown.length}`);
      }
      const clash = views.map(([label, rects]) => [label, rects.length, overlapping(rects)]);
      check(`${tag} no two cards overlap`, clash.every(([, , b]) => b.length === 0), clash.map(([l, k, b]) => `${l} ${k} cards${b.length ? ` x ${b.join(' ')}` : ''}`).join('; '));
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
          return { few, picked: m.hub.picked, target: target.course, hint: h.hint, chip: !document.querySelector('[data-fixture="pick-hint"]').hidden };
        }, c <= 10);
        if (s.few) check(`${tag} the bow held on a placeholder picks it`, s.picked === s.target, `picked ${s.picked}, aimed ${s.target}`);
        else check(`${tag} over 10: heading picks nothing, the chip asks`, s.picked === null && s.hint && s.chip, `picked ${s.picked}, hint ${s.hint}, chip ${s.chip}`);
      }
      check(`${tag} heap + GPU <= ${MAX_MB} MB`, mem.heapMb + mem.gpuMb <= MAX_MB, `heap ${mem.heapMb} + GPU ${mem.gpuMb} = ${(mem.heapMb + mem.gpuMb).toFixed(1)} MB`);
      check(`${tag} no page errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
      await ctx.close();
    }
  }
  for (const n of shotCounts) {
    for (const w of widths) {
      const ctx = await context({ viewport: { width: w, height: HEIGHT[w] ?? 900 }, hasTouch: w < 800 }, n);
      const { page } = await open(ctx, n);
      const tag = `${live ? n : `n${n}`}-${w}`;
      await page.screenshot({ path: join(out, `${prefix}-${tag}.png`) });
      const f = await page.evaluate(facts);
      const bad = overlapping(f.rects);
      check(`${tag} no two cards overlap`, bad.length === 0, `${f.rects.length} cards on screen${bad.length ? `, ${bad.join(' ')}` : ''}`);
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
