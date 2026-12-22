// Go there and the next step on a live course: node tools/sea-goto.mjs <outdir> --live <site> --user <u> --password <pw> [--course 90] [--rigs medium,low] [--dist <dir>]
// Per rig: the quest card and the Next mark name the same next step (at start, after completing one activity, after a reload);
// the Book's Go there to another island walks to the port, boards, sails and docks there, then walks to the activity (T2737); E skips a voyage;
// during a trip the big button names the trip's island, after arrival and after Skip the next step again; the island tag never sits under the HUD;
// Full sail (T2772: F, or a tap on the phone rig) shows at sea, turns on, sails the trip in and is gone on arrival, off on the next trip;
// a camera drag leaves a voyage sailing, a steer (W, or the stick on the phone rig) cancels it with full sail kept on, the boat free sailing and the Go there mark left on the compass (T2774).
// Completing moves the next step on only under a guide (Path flow or "Guide to activities", T2729): a course without one skips that check. Writes results.json.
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
const password = flag('--password', process.env.MOOBLOX_PASSWORD ?? '');
const course = flag('--course', '90');
const dist = flag('--dist', '');
const rigs = flag('--rigs', 'medium,low').split(',');
if (!out || !live || !user) {
  console.error('usage: node tools/sea-goto.mjs <outdir> --live <site> --user <u> --password <pw> [--course 90] [--rigs medium,low] [--dist dir]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const TYPES = { '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.gz': 'application/gzip', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webm': 'audio/webm', '.m4a': 'audio/mp4', '.wasm': 'application/wasm' };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--enable-precise-memory-info', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-domain-blocking-for-3d-apis'] });
const results = {};
const play = `${live}/local/mooblox/play.php?id=${course}`;
const ready = (page) => page.waitForFunction(() => window.mooblox?.view && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 120000 }).then(() => true, () => false);
const settle = (page, ms) => page.waitForTimeout(ms);

/** In-page: the next step as the course's guide says (the flow's, or the first open, tracked, unfinished activity; none without a guide) and what the quest card and the big button show. */
function agreement() {
  const m = window.mooblox;
  const w = m.store.world;
  const done = (c) => c.state === 1 || c.state === 2 || (c.state === 3 && c.done === true);
  const acts = w.sections.flatMap((s) => s.activities);
  const act = !w.guide ? null : w.guide.source === 'flow' ? (acts.find((a) => a.id === w.guide.next) ?? null) : (acts.find((a) => a.available && a.completion.tracking !== 0 && !done(a.completion)) ?? null);
  const card = document.querySelector('.mooblox-hud-quest');
  // Rewards off (T2735): no quest card, the big button alone names the step.
  const shown = !!card && !card.closest('.mooblox-hud-rewards[hidden]') && !card.hidden;
  const quest = shown ? (card.querySelector('span')?.textContent ?? '') : '';
  const mark = m.pointing.step?.step.name ?? '';
  // Without a guide the button offers anything still to do.
  if (!act) return { ok: mark === '' || (!w.guide && w.sections.some((s) => s.name === mark || s.activities.some((a) => a.name === mark && a.available && !done(a.completion)))), act: null, quest, mark };
  const sec = w.sections.find((s) => s.id === act.sectionId);
  const ok = (!shown || quest === `Finish ${sec.name}`) && [sec.name, act.name].includes(mark);
  return { ok, act: act.name, section: sec.name, quest: shown ? quest : '(no card)', mark };
}

/** In-page: heap and the GPU estimate of sea-perf (geometry, textures, canvas, shadow map). */
function memory() {
  const v = window.mooblox;
  const r = v.stage.renderer;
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
  const samples = r.getContext().getContextAttributes().antialias ? 4 : 1;
  const shadow = v.stage.sun.castShadow ? v.stage.sun.shadow.mapSize.x : 0;
  bytes += r.domElement.width * r.domElement.height * 8 * samples + shadow * shadow * 4;
  return { heapMb: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), gpuMb: +(bytes / 1048576).toFixed(1) };
}

/** In-page: an open activity on an island other than the kid's and the next step's, preferring `prefer` (activity id). */
function farActivity(prefer) {
  const m = window.mooblox;
  const zones = m.view.layout.zones;
  const islandOf = (sectionId) => m.view.layout.hubs.length + zones.findIndex((z) => z.sectionId === sectionId);
  const done = (c) => c.state === 1 || c.state === 2 || (c.state === 3 && c.done === true);
  const all = m.store.world.sections.filter((s) => s.available).flatMap((s) => s.activities);
  const next = all.find((a) => a.available && a.completion.tracking !== 0 && !done(a.completion));
  const acts = all.filter((a) => a.available && islandOf(a.sectionId) >= m.view.layout.hubs.length && islandOf(a.sectionId) !== m.view.island && a.sectionId !== next?.sectionId);
  const a = acts.find((x) => x.id === prefer) ?? acts[acts.length - 1];
  const sec = a ? m.store.world.sections.find((s) => s.id === a.sectionId) : null;
  return a ? { id: a.id, name: a.name, island: islandOf(a.sectionId), sectionId: a.sectionId, section: sec.name } : null;
}

/** In-page: where the big button says the trip goes ("Reading" of "Sailing to Reading"), else the step it offers. */
function flagName() {
  const trip = document.querySelector('.mooblox-prompt[data-kind="sea"]:not([hidden]) small')?.textContent.match(/^Sailing to (.*)$/);
  return trip?.[1] ?? window.mooblox.pointing.step?.step.name ?? '';
}

/** In-page: a written name against every HUD box it must not sit under; '' when clear. */
function tagClash() {
  for (const tag of document.querySelectorAll('.mooblox-point-tag.named:not([hidden]) span')) {
    const t = tag.getBoundingClientRect();
    for (const el of document.querySelectorAll('.mooblox-corner-button, .mooblox-prompt:not([hidden]) .mooblox-prompt-go, .mooblox-sea-hud .full-sail')) {
      const r = el.getBoundingClientRect();
      if (r.width && t.left < r.right && r.left < t.right && t.top < r.bottom && r.top < t.bottom) return `${tag.textContent} under ${el.className}`;
    }
  }
  return '';
}

/** In-page: the Full sail control, '' when hidden, else 'on' or 'off'. */
function fullSail() {
  const b = document.querySelector('.mooblox-sea-hud .full-sail');
  return !b || b.hidden ? '' : b.getAttribute('aria-pressed') === 'true' ? 'on' : 'off';
}

/** Opens the Book (B) and presses the activity's Go there; returns whether the button was there. */
async function goThere(page, id) {
  await page.keyboard.press('KeyB');
  await settle(page, 900);
  const clicked = await page.evaluate((cmid) => {
    const tabs = [...document.querySelectorAll('.mooblox-book-tabs [role=tab], .mooblox-book-tabs button')];
    const row = () => document.querySelector(`.mooblox-book-row[data-cmid="${cmid}"] .mooblox-book-go`);
    if (!row()) tabs.find((t) => /activit|course|book/i.test(t.textContent))?.click();
    const b = row();
    b?.scrollIntoView();
    return b ? b.textContent : null;
  }, id);
  if (!clicked) return false;
  await page.click(`.mooblox-book-row[data-cmid="${id}"] .mooblox-book-go`);
  return true;
}

async function rig(name) {
  const checks = [];
  const skipped = [];
  const errors = [];
  const check = (what, ok, detail = '') => {
    checks.push({ what, ok: !!ok, detail });
    console.log(`${name} ${ok ? 'ok  ' : 'FAIL'} ${what}${detail ? ` (${detail})` : ''}`);
  };
  const skip = (what, why) => {
    skipped.push({ what, why });
    console.log(`${name} skip ${what} (${why})`);
  };
  const shot = (page, label) => page.screenshot({ path: join(out, `${name}-${label}.png`) });
  const ctx = await browser.newContext({ ...RIGS[name], deviceScaleFactor: 1 });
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
  // Errors count from the course page on (the login page's theme background is the site's, not Mooblox's).
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 300)));
  const agree = async (label) => {
    await page.waitForFunction(() => {
      const card = document.querySelector('.mooblox-hud-quest');
      return !card || card.closest('[hidden]') || card.querySelector('span')?.textContent;
    }, null, { timeout: 15000 }).catch(() => undefined);
    await settle(page, 800);
    const a = await page.evaluate(agreement);
    check(`quest card and big button agree ${label}`, a.ok, `next "${a.act}" (${a.section}); card "${a.quest}", mark "${a.mark}"`);
    return a;
  };

  // 1. At the start.
  await page.goto(play);
  if (!(await ready(page))) throw new Error(`${name}: the world did not open`);
  // A mark another tool left (saved to Moodle) would stand in the button for the Next step.
  await page.evaluate(() => {
    const m = window.mooblox.marks;
    if (m?.mark) (m.marks ?? m.book?.marks)?.clear();
  });
  await settle(page, 4000);
  const start = await agree('at start');
  const guided = await page.evaluate(() => !!window.mooblox.store.world.guide);
  await shot(page, '1-start');

  // 2. Go there (Book) to an activity on another island: board, sail, dock, walk up to it.
  const far = await page.evaluate(farActivity, null);
  const t0 = Date.now();
  const pressed = far ? await goThere(page, far.id) : false;
  await settle(page, 1500);
  const leaving = await page.evaluate((f) => ({ mode: window.mooblox.mode, island: window.mooblox.view.island, sail: new Function(`return (${f})()`)() }), fullSail.toString());
  const sailed = await page.waitForFunction(() => window.mooblox.mode === 'sail', null, { timeout: 60000 }).then(() => true, () => false);
  const sailS = (Date.now() - t0) / 1000;
  await settle(page, 2500);
  const sailing = await page.evaluate(flagName);
  check('the big button names the trip during the voyage', far && sailing === far.section, `sailing to ${far?.section}: flag "${sailing}"`);
  const offered = await page.evaluate(fullSail);
  if (RIGS[name].hasTouch) await page.tap('.mooblox-sea-hud .full-sail').catch(() => undefined);
  else await page.keyboard.press('KeyF');
  await settle(page, 1200);
  const pressed1 = await page.evaluate(fullSail);
  check('Full sail shows at sea, not ashore, and turns on', (leaving.mode !== 'walk' || leaving.sail === '') && offered === 'off' && pressed1 === 'on', `${leaving.mode} "${leaving.sail}", voyage "${offered}", after ${RIGS[name].hasTouch ? 'a tap' : 'F'} "${pressed1}"`);
  await shot(page, '2-voyage');
  const clashes = [];
  for (let k = 0; k < 12; k++) {
    const c = await page.evaluate(tagClash);
    if (c) clashes.push(c);
    await settle(page, 250);
  }
  check('island names clear the HUD while sailing', clashes.length === 0, clashes.slice(0, 2).join(' / '));
  await page.waitForFunction((k) => window.mooblox.mode === 'walk' && window.mooblox.view.island === k, far?.island, { timeout: 60000 }).catch(() => undefined);
  const landedS = (Date.now() - t0) / 1000;
  await page.waitForFunction((id) => window.mooblox.interaction.nearId === id, far?.id, { timeout: 45000 }).catch(() => undefined);
  const there = await page.evaluate(() => ({ mode: window.mooblox.mode, island: window.mooblox.view.island, near: window.mooblox.interaction.nearId }));
  const totalS = (Date.now() - t0) / 1000;
  await settle(page, 4000);
  await shot(page, '3-arrived');
  const arrivedSail = await page.evaluate(fullSail);
  check('Full sail is gone on arrival', arrivedSail === '', `"${arrivedSail}"`);
  check('Go there to another island walks to the port and sails there', pressed && sailed && leaving.island !== far.island && there.island === far.island && there.near === far.id, `${far?.name} on island ${far?.island}: left as ${leaving.mode}, sailing ${sailS.toFixed(1)} s, landed ${landedS.toFixed(1)} s, at the activity ${totalS.toFixed(1)} s`);
  await agree('after the trip arrives');

  // 2b. Go there again, to an island off the next step, and Skip it (E): the big button names the trip, then the next step.
  const far2 = await page.evaluate(farActivity, null);
  const pressed2 = far2 ? await goThere(page, far2.id) : false;
  await page.waitForFunction(() => window.mooblox.mode === 'sail', null, { timeout: 60000 }).catch(() => undefined);
  await settle(page, 1500);
  const sailing2 = await page.evaluate(flagName);
  const offered2 = await page.evaluate(fullSail);
  check('the next voyage starts at normal pace', offered2 === 'off', `"${offered2}"`);
  check('the big button names the trip before a Skip', pressed2 && sailing2 === far2.section, `sailing to ${far2?.section}: flag "${sailing2}"`);
  await shot(page, '3b-voyage');
  await page.keyboard.press('KeyE');
  await page.waitForFunction((k) => window.mooblox.mode === 'walk' && window.mooblox.view.island === k, far2?.island, { timeout: 30000 }).catch(() => undefined);
  await agree('after a Skip');
  await shot(page, '3c-skipped');

  // 2c. Go there once more, full sail on: a camera drag keeps the autopilot, a steer takes the helm and full sail stays on (T2774).
  const far3 = await page.evaluate(farActivity, null);
  const pressed3 = far3 ? await goThere(page, far3.id) : false;
  await page.waitForFunction(() => window.mooblox.mode === 'sail' && window.mooblox.autopilot, null, { timeout: 60000 }).catch(() => undefined);
  await settle(page, 1500);
  if (RIGS[name].hasTouch) await page.tap('.mooblox-sea-hud .full-sail').catch(() => undefined);
  else await page.keyboard.press('KeyF');
  const vp = RIGS[name].viewport;
  const cdp = await ctx.newCDPSession(page);
  const finger = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await page.mouse.move(vp.width * 0.6, vp.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(vp.width * 0.8, vp.height * 0.45, { steps: 8 });
  await page.mouse.up();
  await settle(page, 600);
  const dragged = await page.evaluate(() => window.mooblox.autopilot);
  check('a camera drag leaves the voyage sailing', pressed3 && dragged, `autopilot ${dragged}`);
  if (RIGS[name].hasTouch) {
    // The stick answers a finger only.
    const [x, y] = [vp.width * 0.2, vp.height * 0.7];
    await finger('touchStart', [{ x, y }]);
    for (let k = 1; k <= 4; k++) await finger('touchMove', [{ x: x + k * 3, y: y - k * 14 }]);
  } else await page.keyboard.down('KeyW');
  await settle(page, 2500);
  const helm = await page.evaluate(([f, n]) => ({ mode: window.mooblox.mode, autopilot: window.mooblox.autopilot, sail: new Function(`return (${f})()`)(), flag: new Function(`return (${n})()`)(), toast: document.querySelector('.mooblox-sea-hud .toast')?.textContent ?? '' }), [fullSail.toString(), flagName.toString()]);
  await shot(page, '3d-free-full-sail');
  if (RIGS[name].hasTouch) await finger('touchEnd', []);
  else await page.keyboard.up('KeyW');
  check('a steer cancels the voyage, full sail stays on at the helm', helm.mode === 'sail' && !helm.autopilot && helm.sail === 'on' && /Autopilot off/.test(helm.toast), JSON.stringify(helm));
  // The Book's Go there marked the activity: the mark stays as a plain mark; cleared so the next checks see the guide's Next alone.
  check('the cancelled trip leaves its mark on the big button', helm.flag === far3?.section, `flag "${helm.flag}", trip to ${far3?.section}`);
  await page.evaluate(() => window.mooblox.marks.marks.clear());

  // 3. Complete the next activity (opening it; a manual one ticked), close, and the two still agree.
  const before = start.act;
  const target = await page.evaluate(() => {
    const m = window.mooblox;
    const done = (c) => c.state === 1 || c.state === 2 || (c.state === 3 && c.done === true);
    const a = m.store.world.sections.flatMap((s) => s.activities).find((x) => x.available && x.completion.tracking !== 0 && !done(x.completion));
    return a ? { id: a.id, name: a.name, manual: a.completion.tracking === 1 } : null;
  });
  if (target) {
    await page.evaluate((id) => {
      const m = window.mooblox;
      m.view.travel?.(m.view.layout.zones.flatMap((z) => z.plots).find((p) => p.activityId === id));
    }, target.id);
    // Skips the voyage (E) when there is one (after the walk to the port): the kid lands by the activity.
    await page.waitForFunction((id) => window.mooblox.mode === 'sail' || window.mooblox.interaction.nearId === id, target.id, { timeout: 60000 }).catch(() => undefined);
    const afloat = await page.evaluate(() => window.mooblox.mode !== 'walk');
    if (afloat) await page.keyboard.press('KeyE');
    await page.waitForFunction((id) => window.mooblox.mode === 'walk' && window.mooblox.interaction.nearId === id, target.id, { timeout: 30000 }).catch(() => undefined);
    const landed = await page.evaluate((id) => window.mooblox.interaction.nearId === id, target.id);
    if (afloat) check('E skips a voyage and lands by the activity', landed);
    await page.evaluate(() => void window.mooblox.interaction.openCurrent());
    await settle(page, 5000);
    // A book completes on its last chapter: page on inside the panel's frame.
    for (let k = 0; k < 6; k++) {
      const frame = page.frames().find((f) => f.url().includes('/mod/'));
      const next = frame ? await frame.evaluate(() => {
        const a = document.querySelector('a.booknext, a[title*="Next" i]');
        a?.click();
        return !!a;
      }).catch(() => false) : false;
      if (!next) break;
      await settle(page, 2500);
    }
    if (target.manual) {
      await page.evaluate(() => document.querySelector('.mooblox-done')?.click());
      await settle(page, 2500);
    }
    await shot(page, '4-activity');
    await page.keyboard.press('Escape');
    await page.waitForFunction((n) => {
      const done = (c) => c.state === 1 || c.state === 2 || (c.state === 3 && c.done === true);
      const a = window.mooblox.store.world.sections.flatMap((s) => s.activities).find((x) => x.available && x.completion.tracking !== 0 && !done(x.completion));
      return (a?.name ?? null) !== n;
    }, target.name, { timeout: 20000 }).catch(() => undefined);
    await settle(page, 3000);
    const after = await agree('after completing one activity');
    if (guided) check('completing it moves the next step on', after.act !== before, `"${before}" -> "${after.act}"`);
    else skip('completing it moves the next step on', `course ${course} has no guide (Path flow or "Guide to activities")`);
    await shot(page, '5-completed');
  }

  // 4. After a reload.
  await page.reload();
  const reopened = await ready(page);
  check('the world opens again after a reload', reopened, reopened ? '' : `card: ${await page.evaluate(() => document.querySelector('#mooblox-root')?.innerText.slice(0, 80) ?? '')}`);
  if (!reopened) {
    await shot(page, '6-reload');
    results[name] = { checks, skipped, errors };
    await ctx.close();
    return;
  }
  await settle(page, 4000);
  await agree('after a reload');
  await shot(page, '6-reload');
  results[name] = { memory: await page.evaluate(memory) };
  check('no page errors', errors.length === 0, errors.slice(0, 3).join(' / '));
  results[name] = { ...results[name], checks, skipped, errors };
  await ctx.close();
}

try {
  for (const r of rigs) await rig(r);
} finally {
  await browser.close();
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
}
const all = Object.values(results).flatMap((r) => r.checks ?? []);
const skips = Object.values(results).flatMap((r) => r.skipped ?? []).length;
console.log(`${all.filter((c) => c.ok).length}/${all.length} checks${skips ? `, ${skips} skipped` : ''}`);
process.exit(all.every((c) => c.ok) ? 0 : 1);
