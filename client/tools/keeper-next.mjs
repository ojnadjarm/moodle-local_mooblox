// Keeper Next on a live course (as a student): node tools/keeper-next.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--rigs medium,low] [--expect guide|none] [--dist dir]
// guide: the keeper's menu has one Next activity row; picking it hops to its island (or marks it here) and stands the orange beam
// on that activity; walking up clears it; the Book shows one Next entry and its Go there marks it again; the beam shows from the sea.
// none: no Next row, no Next entry, marking refused. Both: no Guide NPC in the scene. Heap + GPU MB at start and end. Writes results.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { loadChromium } from './playwright.mjs';

const out = process.argv[2];
const flag = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const live = flag('--live', '');
const user = flag('--user', '');
const password = flag('--password', process.env.MOOBLOX_PASSWORD ?? '');
const course = flag('--course', '90');
const rigs = flag('--rigs', 'medium,low').split(',');
const expect = flag('--expect', 'guide');
const dist = flag('--dist', '');
const TYPES = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.png': 'image/png', '.json': 'application/json', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.wasm': 'application/wasm' };
if (!out || !live || !user) {
  console.error('usage: node tools/keeper-next.mjs <outdir> --live <site> --user <u> [--password <pw>] [--course 90] [--rigs medium,low] [--expect guide|none]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--js-flags=--expose-gc', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
const results = {};
const settle = (page, ms) => page.waitForTimeout(ms);

/** In-page: heap after a GC and the scene's geometry + texture bytes. */
function memory() {
  window.gc?.();
  const v = window.mooblox;
  const geos = new Set();
  const textures = new Set();
  v.stage.scene.traverse((o) => {
    if (o.geometry) geos.add(o.geometry);
    for (const m of [o.material].flat()) if (m?.map) textures.add(m.map);
  });
  let bytes = 0;
  for (const g of geos) {
    for (const a of Object.values(g.attributes)) bytes += a.array?.byteLength ?? a.count * a.itemSize * 4;
    if (g.index) bytes += g.index.array.byteLength;
  }
  for (const t of textures) if (t.image?.width) bytes += t.image.width * t.image.height * 4 * 1.33;
  return { heapMb: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), gpuMb: +(bytes / 1048576).toFixed(1) };
}

/** In-page: the guide's next activity, its island, the kid's island, the marker and whether any Guide NPC is left. */
function state() {
  const v = window.mooblox;
  const w = v.store.world;
  const done = (c) => c.state === 1 || c.state === 2 || (c.state === 3 && c.done === true);
  const acts = w.sections.flatMap((s) => s.activities);
  const act = !w.guide ? null : w.guide.source === 'flow' ? (acts.find((a) => a.id === w.guide.next) ?? null) : (acts.find((a) => a.available && a.completion.tracking !== 0 && !done(a.completion)) ?? null);
  const plot = act ? v.view.layout.zones.flatMap((z) => z.plots).find((p) => p.activityId === act.id) : null;
  const zone = act ? v.view.layout.zones.findIndex((z) => z.sectionId === act.sectionId) : -1;
  let guideNpc = 0;
  v.stage.scene.traverse((o) => o.name === 'guide' && guideNpc++);
  const beam = v.stage.scene.getObjectByName('next-marker');
  return {
    guide: w.guide, next: act ? { id: act.id, name: act.name, island: zone < 0 ? -1 : v.view.layout.hubs.length + zone, x: plot?.x, z: plot?.z } : null,
    here: v.view.island, mode: v.mode, marker: v.marker.activity, shown: v.marker.shown, beam: beam ? [beam.position.x, beam.position.y, beam.position.z].map((n) => +n.toFixed(1)) : null,
    guideNpc, bubble: !!document.querySelector('.mooblox-bubble'), toast: document.querySelector('.mooblox-sea-hud .toast')?.textContent ?? '',
    at: [v.player.body.position.x, v.player.body.position.z],
  };
}

async function rig(name) {
  const checks = [];
  const errors = [];
  const check = (what, ok, detail = '') => {
    checks.push({ what, ok: !!ok, detail });
    console.log(`${name} ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
  };
  const shot = (page, label) => page.screenshot({ path: join(out, `${name}-${label}.png`) });
  const ctx = await browser.newContext({ ...RIGS[name], deviceScaleFactor: 1 });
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
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  await page.goto(`${live}/local/mooblox/play.php?id=${course}`);
  await page.waitForFunction(() => window.mooblox?.view && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 120000 });
  await settle(page, 4000);
  const before = await page.evaluate(memory);
  const s0 = await page.evaluate(state);
  check('no Guide NPC in the scene and no Guide bubble', s0.guideNpc === 0 && !s0.bubble, JSON.stringify({ npc: s0.guideNpc, bubble: s0.bubble }));
  check(`guide is ${expect}`, expect === 'none' ? s0.guide === null : s0.guide !== null && s0.next !== null, JSON.stringify(s0.guide));

  // The keeper's menu.
  await page.evaluate(() => window.mooblox.keepers.open());
  await settle(page, 700);
  await shot(page, '1-keeper-menu');
  const rows = await page.evaluate(() => [...document.querySelectorAll('.mooblox-keeper-row[data-kind="next"]')].map((r) => ({ text: r.innerText.replace(/\s+/g, ' '), island: +r.dataset['island'] })));
  if (expect === 'none') {
    check('no guide: no Next row in the keeper menu', rows.length === 0, JSON.stringify(rows));
    await page.keyboard.press('Escape');
    await settle(page, 400);
    await page.keyboard.press('KeyB');
    await settle(page, 900);
    await shot(page, '2-book-no-next');
    const marks = await page.evaluate(() => document.querySelectorAll('.mooblox-book-row.next, .mooblox-next-pill').length);
    check('no guide: no Next mark in the Book', marks === 0, String(marks));
    await page.keyboard.press('Escape');
    await settle(page, 400);
    const first = await page.evaluate(() => window.mooblox.store.world.sections.flatMap((s) => s.activities)[0]?.id ?? 0);
    const refused = await page.evaluate((id) => !window.mooblox.marker.mark(id) && window.mooblox.marker.activity === null, first);
    check('no guide: marking is refused, no beam', refused && !(await page.evaluate(() => window.mooblox.marker.shown)));
  } else {
    await page.keyboard.press('Escape');
    await settle(page, 400);
    // The Book from another island names the island the next activity is on.
    if (s0.next.island !== s0.here) {
      await page.keyboard.press('KeyB');
      await settle(page, 900);
      await page.evaluate(() => document.querySelector('.mooblox-book-row.next')?.scrollIntoView({ block: 'center' }));
      await settle(page, 300);
      await shot(page, '0-book-next-elsewhere');
      const where = await page.evaluate(() => document.querySelector('.mooblox-book-row.next .mooblox-book-meta.where')?.textContent ?? '');
      check('the Book says the next activity is on another island', where.includes('rainbow keeper'), where);
      await page.keyboard.press('Escape');
      await settle(page, 400);
    }
    await page.evaluate(() => window.mooblox.keepers.open());
    await settle(page, 700);
    check('guide: one Next activity row naming the next activity', rows.length === 1 && rows[0].text.includes(s0.next.name) && rows[0].island === s0.next.island, JSON.stringify(rows));
    await page.click('.mooblox-keeper-row[data-kind="next"] .mooblox-keeper-go');
    await settle(page, 500);
    await page.waitForFunction(() => window.mooblox.keepers.running === null, null, { timeout: 60000 }).catch(() => undefined);
    await settle(page, 2500);
    const s1 = await page.evaluate(state);
    await shot(page, '2-marker-after-pick');
    check(s0.next.island === s0.here ? 'Next here: the beam stands on the activity' : 'Next elsewhere: the keeper hops there, the beam waits on landing',
      s1.here === s0.next.island && s1.marker === s0.next.id && s1.shown && s1.beam && Math.hypot(s1.beam[0] - s0.next.x, s1.beam[2] - s0.next.z) < 0.1,
      JSON.stringify({ from: s0.here, to: s1.here, marker: s1.marker, beam: s1.beam }));
    // Walking up to it clears it.
    await page.evaluate(({ x, z }) => window.mooblox.player.teleport(x + 1.5, z, 0), { x: s0.next.x, z: s0.next.z });
    await settle(page, 900);
    const s2 = await page.evaluate(state);
    await shot(page, '3-arrived');
    check('arriving clears the marker', s2.marker === null && !s2.shown, JSON.stringify({ marker: s2.marker, toast: s2.toast }));
    // Back where the hop landed, then the Book.
    await page.evaluate(([x, z]) => window.mooblox.player.teleport(x, z, 0), s1.at);
    await settle(page, 600);
    // The Book's Next entry.
    await page.keyboard.press('KeyB');
    await settle(page, 900);
    await page.evaluate(() => document.querySelector('.mooblox-book-row.next')?.scrollIntoView({ block: 'center' }));
    await settle(page, 300);
    await shot(page, '4-book-next');
    const book = await page.evaluate(() => [...document.querySelectorAll('.mooblox-book-row.next')].map((r) => ({ cmid: +r.dataset['cmid'], text: r.innerText.replace(/\s+/g, ' ') })));
    check('the Book marks one entry Next: the next activity', book.length === 1 && book[0].cmid === s0.next.id && /Next/.test(book[0].text), JSON.stringify(book));
    await page.click('.mooblox-book-row.next .mooblox-book-go');
    await settle(page, 500);
    await shot(page, '4b-walking-to-marker');
    const s3 = await page.evaluate(state);
    check('picking it from the Book marks it again', s3.marker === s0.next.id, JSON.stringify({ marker: s3.marker }));
    // From afar: the boat 70 m off the island's shore, facing the beam.
    await page.evaluate((id) => {
      const v = window.mooblox;
      v.player.guided?.cancel?.();
      const isl = v.islands[v.view.island];
      const b = v.stage.scene.getObjectByName('next-marker').position;
      const dx = b.x - isl.x;
      const dz = b.z - isl.z;
      const d = Math.hypot(dx, dz) || 1;
      const r = isl.radius + 70;
      const x = isl.x + (dx / d) * r;
      const z = isl.z + (dz / d) * r;
      (typeof v.place === 'function' ? v.place : Object.getPrototypeOf(v).place)(x, z, Math.atan2(b.x - x, b.z - z));
      if (v.marker.activity === null) v.marker.mark(id);
    }, s0.next.id);
    await settle(page, 3000);
    const s4 = await page.evaluate(state);
    await shot(page, '5-marker-from-sea');
    check('the beam shows from the sea', s4.shown && s4.mode !== 'walk', JSON.stringify({ mode: s4.mode, shown: s4.shown }));
  }
  // The chart: "Next port" in the legend only with a Next mark (wide screens show the legend).
  await page.evaluate(() => window.mooblox.openMap(true));
  await settle(page, 1200);
  await shot(page, '6-chart');
  await page.evaluate(() => window.mooblox.openMap(false));
  await settle(page, 400);
  const after = await page.evaluate(memory);
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  results[name] = { checks, before, after };
  console.log(`${name} memory start ${JSON.stringify(before)} end ${JSON.stringify(after)}`);
  await ctx.close();
}

try {
  for (const r of rigs) await rig(r);
} finally {
  await browser.close();
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
}
const failed = Object.values(results).flatMap((r) => r.checks).filter((c) => !c.ok);
console.log(failed.length ? `FAILED ${failed.length}` : 'ALL PASS');
process.exit(failed.length ? 1 : 0);
