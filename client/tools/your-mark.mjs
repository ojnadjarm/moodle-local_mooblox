// The student's own mark (L9, T2777): node tools/your-mark.mjs <outdir> [--live <site> --user <u> --password <pw> --course <flow course>
//   --other <second course> [--hub-user <u> --hub-password <pw> --voyage <open course>]] [--rigs medium,low] [--steps course,hub] [--shots]
// course (the course world, a guided flow course): mark an activity on another island, an island, another course, the hub and the
//   activity again in turn: always 1 mark (1 own flag or 1 arch, the preference holds the newest); the own flag stands on the
//   island's port, the trail leads there; ashore on its island the flag moves onto the activity; standing at the pad clears it
//   (flag, trail, compass, preference ''; "You made it!"), still empty after a reload. Holding E at the pad underfoot plants a
//   mark that stays until the student walks away and comes back (T2745). --shots: own flag beside the guide's orange Next, and
//   the spot just arrived.
// hub (the Path flow student): a locked voyage refuses the mark with Path flow's reason; marking a voyage raises its arch and the
//   lighthouse beam; an island of it keeps that arch; the keeper's hop into the voyage clears a course mark on arriving; the
//   hub marked from the course clears on the hop back, and after a reload.
// Without --live: the dev hub (hub.html) and its dev courses; the guide's Next shot needs a live flow course.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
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
const course = Number(flag('--course', live ? 0 : 101));
const other = Number(flag('--other', live ? 0 : 102));
const hubUser = flag('--hub-user', user);
const hubPassword = flag('--hub-password', password);
const voyage = Number(flag('--voyage', live ? 0 : 101));
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
const steps = flag('--steps', 'course,hub').split(',').filter(Boolean);
const shots = args.includes('--shots');
if (!out || (live && (!user || !course || !other))) {
  console.error('usage: node tools/your-mark.mjs <outdir> [--live site --user u --password p --course id --other id [--hub-user u --voyage id]] [--rigs ..] [--steps course,hub] [--shots]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });

let server = null;
let base = live;
if (!live) {
  const { createServer } = await import('vite');
  server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  base = server.resolvedUrls.local[0].replace(/\/$/, '');
}
const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-domain-blocking-for-3d-apis'] });
const results = { checks: [] };
let fails = 0;
const check = (name, ok, detail = '') => {
  results.checks.push({ name, ok: !!ok, detail });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};
const settle = (page, ms) => page.waitForTimeout(ms);
const shot = (page, name, rig) => page.screenshot({ path: join(out, `${name}-${rig === 'medium' ? 1366 : 400}.png`) });

async function context(rig, who, pw) {
  const ctx = await browser.newContext({ deviceScaleFactor: 1, ...RIGS[rig] });
  await noPointerLock(ctx);
  if (live) {
    const page = await ctx.newPage();
    await page.goto(`${live}/login/index.php`);
    await page.fill('#username', who);
    await page.fill('#password', pw);
    await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
    await page.close();
  }
  return ctx;
}

const ready = () => !!window.mooblox?.marks && document.querySelector('#mooblox-root')?.dataset['ready'] === '1';
async function open(ctx, url, errors) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource|WebGL|GPU stall/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  await page.addInitScript(() => {
    // Every toast the sea HUD shows, in order (one slot: a later toast replaces an earlier one).
    window.__toasts = [];
    new MutationObserver(() => {
      for (const t of document.querySelectorAll('.mooblox-sea-hud .toast')) if (t.textContent && window.__toasts.at(-1) !== t.textContent.trim()) window.__toasts.push(t.textContent.trim());
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  await page.goto(url);
  await page.waitForFunction(ready, null, { timeout: 180000 });
  await settle(page, 2000);
  return page;
}
const courseUrl = (id) => (live ? `${live}/local/mooblox/play.php?id=${id}` : `${base}/hub.html?n=6&locked=1&course=${id}`);
const hubUrl = live ? `${live}/local/mooblox/index.php` : `${base}/hub.html?n=6&locked=1`;

/** In-page: the saved preference (Moodle's, or the dev page's localStorage). */
async function pref(page) {
  return page.evaluate(async () => {
    if (!window.M?.cfg?.sesskey) return localStorage.getItem('mooblox-dev-mark') ?? '';
    const url = `${M.cfg.wwwroot}/lib/ajax/service.php?sesskey=${M.cfg.sesskey}&info=core_user_get_user_preferences`;
    const body = JSON.stringify([{ index: 0, methodname: 'core_user_get_user_preferences', args: { name: 'local_mooblox_mark' } }]);
    const r = await (await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body })).json();
    return r[0]?.data?.preferences?.[0]?.value ?? '';
  });
}

/** In-page: the store behind this place's marks. */
const STORE = `(window.mooblox.marks.marks ?? window.mooblox.marks.book.marks)`;
/** In-page: what stands for the mark now: own flags shown, arches standing, the beam, the trail, the compass's own pennant. */
function signs() {
  const v = window.mooblox;
  let flags = 0;
  v.view.stage.scene.traverse((o) => {
    if (o.name === 'own-flag' && o.visible) flags++;
  });
  const pennant = document.querySelector('.mooblox-next .flag.own');
  const gate = v.out ? v.out().raised : (v.gate?.raised ?? 0);
  return {
    mark: v.marks.mark,
    flags,
    flag: v.own.flag,
    trail: v.own.trail,
    gate,
    to: v.out ? v.out().to : (v.gate?.course ?? null),
    beam: v.hub?.horizon?.beam ?? null,
    pennant: !!pennant && !pennant.closest('[hidden]') && getComputedStyle(pennant).display !== 'none' ? pennant.textContent.trim() : null,
    toast: (window.__toasts ?? []).join('|'),
  };
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** In-page: offers a mark the way the book, chart or keeper do; returns whether it took. */
async function offer(page, target) {
  return page.evaluate(([t, s]) => eval(s).offer(t), [target, STORE]);
}
async function clearAll(page) {
  await page.evaluate((s) => eval(s).clear(), STORE);
  await settle(page, 600);
}
/** Waits for `fn(signs)` to hold (or the time is up); returns the last signs. */
async function until(page, fn, ms = 8000) {
  const end = Date.now() + ms;
  for (;;) {
    const s = await page.evaluate(signs);
    if (fn(s) || Date.now() > end) return s;
    await settle(page, 250);
  }
}

/** The course world: a guided flow course. */
async function inCourse(rig) {
  const t = `${rig} course`;
  const ctx = await context(rig, user, password);
  const errors = [];
  let page = await open(ctx, courseUrl(course), errors);
  if (!live) {
    await page.evaluate((id) => window.moobloxShell.travel({ kind: 'course', course: id, foot: true }), course);
    await page.waitForFunction((id) => window.mooblox?.place === `course:${id}` && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', course, { timeout: 120000 });
    await settle(page, 2500);
  }
  await clearAll(page);
  // Two islands other than the one underfoot, each with an open activity.
  const plan = await page.evaluate(() => {
    const v = window.mooblox;
    const here = v.marks.where().section;
    const w = v.store.world;
    const isl = (sec) => v.islands.findIndex((i) => i.section?.id === sec);
    const open = w.sections.filter((s) => s.available && s.id !== here && isl(s.id) >= 0);
    // Not the guide's Next: the arrival shot shows the student's own mark gone, not the guide's.
    const own = (x) => x.available && x.id !== w.guide?.next;
    const a = open.find((s) => s.activities.some(own));
    const act = a?.activities.find(own);
    const b = open.find((s) => s.id !== a?.id) ?? null;
    return a && act ? { course: w.courseId, act: { id: act.id, name: act.name, section: a.id, island: isl(a.id) }, island: b ? { id: b.id, name: b.name, island: isl(b.id) } : null, guide: w.guide ?? null, here } : null;
  });
  check(`${t}: an open activity on another island`, !!plan, JSON.stringify(plan));
  if (!plan) return ctx.close();
  const act = { dest: { kind: 'activity', course: plan.course, section: plan.act.section, activity: plan.act.id }, name: plan.act.name, locked: '' };
  const steps = [
    ['an activity on another island', act, (s) => s.flags === 1 && s.flag && !s.flag.pad && s.gate === 0],
    ...(plan.island ? [['an island', { dest: { kind: 'island', course: plan.course, section: plan.island.id }, name: plan.island.name, locked: '' }, (s) => s.flags === 1 && s.gate === 0]] : []),
    // Beyond this sea the flag stands beside the raised arch (T2783).
    ['another course', { dest: { kind: 'course', course: other }, name: 'other', locked: '' }, (s) => s.flags === 1 && s.gate === 1 && s.to === other],
    ['the hub', { dest: { kind: 'hub' }, name: 'Hub', locked: '' }, (s) => s.flags === 1 && s.gate === 1 && s.to === 'hub'],
    ['the activity again', act, (s) => s.flags === 1 && s.gate === 0],
  ];
  for (const [name, target, ok] of steps) {
    const took = await offer(page, target);
    const s = await until(page, ok);
    await settle(page, 400);
    const p = await pref(page);
    check(`${t}: marking ${name} leaves 1 mark (1 flag, beside 1 arch beyond this sea) and the preference holds it`, took && ok(s) && same(JSON.parse(p || 'null'), target.dest) && same(s.mark, target.dest), `flags ${s.flags}, arch ${s.gate} ${s.to}, pref ${p}`);
  }
  let s = await page.evaluate(signs);
  check(`${t}: the trail and the compass's own pennant lead to it`, s.trail && !!s.pennant, `trail ${s.trail}, pennant ${s.pennant}`);
  // Ashore on its island the flag moves onto the activity.
  await page.evaluate((i) => window.mooblox.keepers.hop(i), plan.act.island);
  await page.waitForFunction(() => window.mooblox.keepers.running === null, null, { timeout: 60000 }).catch(() => undefined);
  await settle(page, 1500);
  s = await until(page, (x) => x.flag?.pad);
  check(`${t}: on its island the own flag stands at the activity, the trail leads there`, s.flags === 1 && s.flag?.pad && s.trail, JSON.stringify(s.flag));
  if (shots) await shot(page, 'own-trail', rig);
  const pad = await page.evaluate((id) => {
    const p = window.mooblox.view.layout.zones.flatMap((z) => z.plots).find((x) => x.activityId === id);
    return p ? { x: p.x, z: p.z, facing: p.facing } : null;
  }, plan.act.id);
  if (shots && rig === 'medium' && plan.guide) await sideBySide(page, plan, pad);
  // Standing at the pad: arrival clears everything.
  await page.evaluate(() => (window.__toasts.length = 0));
  await page.evaluate((p) => window.mooblox.player.teleport(p.x + Math.sin(p.facing) * 1.4, p.z + Math.cos(p.facing) * 1.4, p.facing + Math.PI), pad);
  s = await until(page, (x) => x.mark === null);
  // "You made it!" waits its turn behind a toast already up (one toast slot).
  await until(page, (x) => /You made it/.test(x.toast), 10000);
  if (shots) {
    await page.waitForFunction(() => /You made it/.test(document.querySelector('.mooblox-sea-hud .toast.on')?.textContent ?? ''), null, { timeout: 10000 }).catch(() => undefined);
    await settle(page, 350);
    await shot(page, 'arrived', rig);
  }
  const after = await pref(page);
  s = await page.evaluate(signs);
  check(`${t}: arriving clears flag, trail, compass and the preference, with "You made it!"`, s.mark === null && s.flags === 0 && !s.trail && !s.pennant && after === '' && /You made it/.test(s.toast), `${JSON.stringify(s)} pref '${after}'`);
  await page.reload();
  await page.waitForFunction(ready, null, { timeout: 180000 });
  await settle(page, 2000);
  s = await page.evaluate(signs);
  check(`${t}: still no mark after a reload`, s.mark === null && s.flags === 0 && (await pref(page)) === '', JSON.stringify(s.mark));
  // Holding E on the pad underfoot (T2745): the mark stays while standing there; walking away and back clears it.
  if (live) {
    await page.evaluate((p) => window.mooblox.player.teleport(p.x + Math.sin(p.facing) * 1.4, p.z + Math.cos(p.facing) * 1.4, p.facing + Math.PI), pad);
    await settle(page, 1200);
    const near = await page.evaluate(() => window.mooblox.interaction.nearId);
    await page.evaluate(() => window.mooblox.interaction.markHold?.(window.mooblox.interaction.activity));
    await settle(page, 2000);
    s = await page.evaluate(signs);
    check(`${t}: holding E at the pad underfoot plants the mark: it stays while standing there`, near === plan.act.id && s.mark?.activity === plan.act.id && s.flags === 1, `near ${near}, ${JSON.stringify(s.mark)}`);
    await page.evaluate((p) => window.mooblox.player.teleport(p.x + Math.sin(p.facing) * 14, p.z + Math.cos(p.facing) * 14, p.facing + Math.PI), pad);
    await settle(page, 1200);
    s = await page.evaluate(signs);
    const kept = s.mark?.activity === plan.act.id;
    await page.evaluate((p) => window.mooblox.player.teleport(p.x + Math.sin(p.facing) * 1.4, p.z + Math.cos(p.facing) * 1.4, p.facing + Math.PI), pad);
    s = await until(page, (x) => x.mark === null);
    check(`${t}: walking away keeps it, coming back clears it`, kept && s.mark === null && s.flags === 0, `kept ${kept}, ${JSON.stringify(s.mark)}`);
  }
  check(`${t}: no page errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

/** Shot: the student's own flag beside the guide's orange Next on the same island. */
async function sideBySide(page, plan, pad) {
  const guide = await page.evaluate(([next, sec]) => {
    const v = window.mooblox;
    const w = v.store.world;
    const s = w.sections.find((x) => x.activities.some((a) => a.id === next));
    if (!s) return null;
    // The own mark: an open activity on the guide's island near the Next one.
    const plots = v.view.layout.zones.flatMap((z) => z.plots);
    const n = plots.find((p) => p.activityId === next);
    const mine = s.activities
      .filter((a) => a.id !== next && a.available)
      .map((a) => ({ a, p: plots.find((p) => p.activityId === a.id) }))
      .filter((x) => x.p)
      .sort((x, y) => Math.hypot(x.p.x - n.x, x.p.z - n.z) - Math.hypot(y.p.x - n.x, y.p.z - n.z))[0];
    return mine ? { next, section: s.id, island: v.islands.findIndex((i) => i.section?.id === s.id), own: mine.a.id, ownName: mine.a.name, n: { x: n.x, z: n.z }, o: { x: mine.p.x, z: mine.p.z } } : null;
  }, [plan.guide.next, plan.act.section]);
  if (!guide) return check('shot: an own mark beside the guide’s Next', false, 'no second activity on the Next island');
  if ((await page.evaluate(() => window.mooblox.marks.where().section)) !== guide.section) {
    await page.evaluate((i) => window.mooblox.keepers.hop(i), guide.island);
    await page.waitForFunction(() => window.mooblox.keepers.running === null, null, { timeout: 60000 }).catch(() => undefined);
    await settle(page, 1500);
  }
  await offer(page, { dest: { kind: 'activity', course: plan.course, section: guide.section, activity: guide.own }, name: guide.ownName, locked: '' });
  await page.evaluate((id) => window.mooblox.marker.mark(id), guide.next);
  // The kid stands back from the midpoint of the two, facing it, so both stand in view.
  await page.evaluate((g) => {
    const mx = (g.n.x + g.o.x) / 2;
    const mz = (g.n.z + g.o.z) / 2;
    const dx = g.o.x - g.n.x;
    const dz = g.o.z - g.n.z;
    const len = Math.hypot(dx, dz) || 1;
    // Perpendicular to the line between them, on the side away from the island's port (its arch and keeper).
    const port = window.mooblox.ports[g.island];
    const back = Math.max(10, len * 1.05);
    let px = -dz / len;
    let pz = dx / len;
    if (Math.hypot(mx + px * back - port.x, mz + pz * back - port.z) < Math.hypot(mx - px * back - port.x, mz - pz * back - port.z)) [px, pz] = [-px, -pz];
    // On the ground, never a roof (T2813): the lowest landing of a few distances, either side, the first among equals.
    const p = window.mooblox.player;
    let best = null;
    for (const side of [1, -1]) for (const k of [1, 0.8, 0.6, 1.3]) {
      const x = mx + px * side * back * k;
      const z = mz + pz * side * back * k;
      p.teleport(x, z, Math.atan2(mx - x, mz - z));
      const y = p.body.position.y;
      if (!best || y < best.y - 0.3) best = { x, z, y };
    }
    p.teleport(best.x, best.z, Math.atan2(mx - best.x, mz - best.z));
  }, guide);
  await settle(page, 2500);
  const s = await page.evaluate(signs);
  const beam = await page.evaluate(() => window.mooblox.marker.shown);
  check('shot: own flag (teal, the student’s drawing) and the orange guide beam stand side by side', s.flags === 1 && s.flag?.pad && beam, `flag ${JSON.stringify(s.flag)}, beam ${beam}`);
  await shot(page, 'own-vs-guide', 'medium');
  await page.evaluate(() => window.mooblox.marker.mark(-1));
  // Back to the test's own mark.
  await offer(page, { dest: { kind: 'activity', course: plan.course, section: plan.act.section, activity: plan.act.id }, name: plan.act.name, locked: '' });
  if ((await page.evaluate(() => window.mooblox.marks.where().section)) !== plan.act.section) {
    await page.evaluate((i) => window.mooblox.keepers.hop(i), plan.act.island);
    await page.waitForFunction(() => window.mooblox.keepers.running === null, null, { timeout: 60000 }).catch(() => undefined);
    await settle(page, 1500);
  }
}

/** The hub, as the Path flow student. */
async function inHub(rig) {
  const t = `${rig} hub`;
  const ctx = await context(rig, hubUser, hubPassword);
  const errors = [];
  let page = await open(ctx, hubUrl, errors);
  await clearAll(page);
  const rows = await page.evaluate(() => window.mooblox.hub.data.courses.map((c) => ({ id: c.id, fullname: c.fullname, state: c.state, reason: c.reason })));
  const locked = rows.find((r) => r.state === 'locked');
  const go = rows.find((r) => r.id === voyage) ?? rows.find((r) => r.state !== 'locked');
  if (locked) {
    const took = await offer(page, { dest: { kind: 'course', course: locked.id }, name: locked.fullname, locked: locked.reason || 'Locked' });
    await settle(page, 400);
    const chip = await page.evaluate(() => window.mooblox.marks.chip.dataset['refused'] ?? '');
    const s = await page.evaluate(signs);
    check(`${t}: a locked voyage refuses the mark with Path flow's reason`, !took && s.mark === null && chip === (locked.reason || 'Locked') && (await pref(page)) === '', `chip "${chip}"`);
  } else check(`${t}: a locked voyage to refuse`, false, 'none in the hub payload');
  await offer(page, { dest: { kind: 'course', course: go.id }, name: go.fullname, locked: '' });
  let s = await until(page, (x) => x.to === go.id && x.beam);
  check(`${t}: marking a voyage raises its arch and the lighthouse beam; compass on it`, s.to === go.id && s.beam && !!s.pennant && same(JSON.parse((await pref(page)) || 'null'), { kind: 'course', course: go.id }), JSON.stringify(s));
  if (shots && rig === 'medium') await settle(page, 800).then(() => shot(page, 'hub-beam', rig));
  // An island of that voyage: its arch stays the way there.
  const island = await page.evaluate(async (id) => (await window.mooblox.marks.book.d?.world?.(id)) ?? null, go.id).catch(() => null);
  const sec = island?.sections?.find((x) => x.available && x.number > 0) ?? null;
  if (sec) {
    await offer(page, { dest: { kind: 'island', course: go.id, section: sec.id }, name: sec.name, locked: '' });
    s = await until(page, (x) => x.mark?.kind === 'island');
    check(`${t}: an island of the voyage keeps its arch and beam`, s.to === go.id && s.beam, JSON.stringify(s));
  }
  // The keeper's hop into the voyage with the voyage marked: arriving clears it.
  await offer(page, { dest: { kind: 'course', course: go.id }, name: go.fullname, locked: '' });
  await settle(page, 600);
  await page.evaluate(() => (window.__toasts.length = 0));
  await page.evaluate((id) => window.moobloxShell.travel({ kind: 'course', course: id, foot: true }), go.id);
  await page.waitForFunction((id) => window.mooblox?.place === `course:${id}` && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', go.id, { timeout: 120000 });
  s = await until(page, (x) => x.mark === null && /You made it/.test(x.toast), 12000);
  check(`${t}: the hop into the marked voyage clears the mark on arriving, "You made it!"`, s.mark === null && (await pref(page)) === '' && /You made it/.test(s.toast), JSON.stringify(s));
  // The hub marked from the course: its arch; the hop back clears it.
  await offer(page, { dest: { kind: 'hub' }, name: 'Hub', locked: '' });
  s = await until(page, (x) => x.to === 'hub');
  check(`${t}: in the voyage, marking the hub raises its arch`, s.gate === 1 && s.to === 'hub' && (await pref(page)) === '{"kind":"hub"}', JSON.stringify(s));
  await page.evaluate(() => (window.__toasts.length = 0));
  await page.evaluate(() => window.moobloxShell.travel({ kind: 'hub', foot: true }));
  await page.waitForFunction(() => window.mooblox?.place === 'hub' && document.querySelector('#mooblox-root')?.dataset['ready'] === '1', null, { timeout: 120000 });
  s = await until(page, (x) => x.mark === null && /You made it/.test(x.toast), 12000);
  check(`${t}: back at the hub the hub mark is cleared: no arch picked, no beam, preference '', "You made it!"`, s.mark === null && s.to === null && !s.beam && (await pref(page)) === '' && /You made it/.test(s.toast), JSON.stringify(s));
  await page.reload();
  await page.waitForFunction(ready, null, { timeout: 180000 });
  await settle(page, 2000);
  s = await page.evaluate(signs);
  check(`${t}: still no mark after a reload`, s.mark === null && !s.beam, JSON.stringify(s.mark));
  check(`${t}: no page errors`, errors.length === 0, errors.slice(0, 3).join(' | '));
  await ctx.close();
}

try {
  for (const rig of rigs) {
    if (steps.includes('course')) await inCourse(rig);
    if (steps.includes('hub')) await inHub(rig);
  }
} catch (e) {
  check('run', false, String(e?.stack ?? e).slice(0, 600));
} finally {
  writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
  await browser.close();
  await server?.close();
  console.log(`${results.checks.length - fails}/${results.checks.length} checks passed`);
  process.exit(fails ? 1 : 0);
}
