// Path order in the hub (L10, T2779), live on the sandbox: node tools/path-order.mjs <outdir> --live <site> --password <pw>
//   [--user agent-fx-path] [--nopath agent-fx-c3] [--locks open,enrol,hidden] [--rigs medium,low] [--fixtures <sandbox-fixtures>]
// Per lock (fixture switched, path reset: the student on Voyage 1) and rig: placeholders and board rows in path order, Next =
// Voyage 1 (pill, Continue row), open: 6 lit and 2-6 Later; enrol: 5 grey with Path flow's reason, a tap on one refuses the
// mark and says why; hidden: 1 placeholder, 0 grey. Then --finish=1: Next moves to Voyage 2 (hidden: its placeholder and row
// appear). A student on no path: 0 grey, no Next, no Continue row. Ends on the enrol lock, path reset. Exit 0 = all pass.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadChromium, noPointerLock } from './playwright.mjs';

const args = process.argv.slice(2);
const out = args[0];
const flag = (name, dflt) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
};
const live = flag('--live', '');
const password = flag('--password', process.env.MOOBLOX_PASSWORD ?? '');
const user = flag('--user', 'agent-fx-path');
const nopath = flag('--nopath', 'agent-fx-c3');
const locks = flag('--locks', 'open,enrol,hidden').split(',').filter(Boolean);
const rigs = flag('--rigs', 'medium,low').split(',').filter(Boolean);
const fixtures = flag('--fixtures', join(dirname(fileURLToPath(import.meta.url)), '../../tools/sandbox-fixtures/sandbox-fixtures'));
if (!out || !live || !password) {
  console.error('usage: node tools/path-order.mjs <outdir> --live site --password p [--user u] [--nopath u] [--locks ..] [--rigs ..]');
  process.exit(2);
}
mkdirSync(out, { recursive: true });

const RIGS = { medium: { viewport: { width: 1366, height: 768 }, hasTouch: false }, low: { viewport: { width: 400, height: 800 }, hasTouch: true, isMobile: true } };
const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-domain-blocking-for-3d-apis'] });
const results = { checks: [] };
let fails = 0;
const check = (name, ok, detail = '') => {
  results.checks.push({ name, ok: !!ok, detail });
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};
const fixture = (...a) => execFileSync(fixtures, a, { stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, MOOBLOX_FIXTURES_PASSWORD: password } });

/** Logs `who` in on `rig`, opens the hub, reads what the hub shows of the path; the board is opened for its Continue rows. */
async function hub(rig, who, shot) {
  const ctx = await browser.newContext({ deviceScaleFactor: 1, ...RIGS[rig] });
  await noPointerLock(ctx);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  await page.goto(`${live}/login/index.php`);
  await page.fill('#username', who);
  await page.fill('#password', password);
  await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
  await page.goto(`${live}/local/mooblox/index.php`);
  await page.waitForSelector('#mooblox-root[data-ready="1"]', { timeout: 180000 });
  const seen = await page.evaluate(() => {
    const h = window.mooblox.hub;
    const rows = h.rows();
    const slots = [...h.horizon.slots].sort((a, b) => a.bearing - b.bearing).map((s) => s.course);
    return { rows: rows.map((r) => ({ id: r.id, name: r.name, state: r.state, tag: r.tag, reason: r.reason })), slots, arches: h.horizon.courses.length, path: h.path, mark: window.mooblox.marks.mark };
  });
  const grey = seen.rows.find((r) => r.state === 'locked');
  if (grey) {
    seen.refused = await page.evaluate((id) => {
      const before = JSON.stringify(window.mooblox.marks.mark);
      window.mooblox.hub.horizon.pick(id);
      const chip = window.mooblox.marks.chip;
      return { kept: JSON.stringify(window.mooblox.marks.mark) === before, says: chip.classList.contains('refused') ? chip.textContent : '' };
    }, grey.id);
  }
  await page.evaluate(() => window.mooblox.hub.openBoard());
  await page.waitForTimeout(500);
  seen.continues = await page.$$eval('.mooblox-board-continue', (els) => els.map((e) => Number(e.dataset.course)));
  if (shot) await page.screenshot({ path: join(out, `${shot}.png`) });
  seen.errors = errors;
  await ctx.close();
  return seen;
}

const name = (seen, id) => seen.rows.find((r) => r.id === id)?.name ?? String(id);
for (const lock of locks) {
  fixture(`--lock=${lock}`, '--reset-path');
  for (const rig of rigs) {
    const at = `${lock} ${rig}`;
    const s = await hub(rig, user, `${lock}-${rig}-board`);
    const path = s.rows.filter((r) => /^Voyage \d$/.test(r.name));
    const grey = s.rows.filter((r) => r.state === 'locked');
    check(`${at}: board rows in path order`, path.map((r) => r.name).join() === (lock === 'hidden' ? 'Voyage 1' : [1, 2, 3, 4, 5, 6].map((k) => `Voyage ${k}`).join()), path.map((r) => r.name).join());
    check(`${at}: placeholders left to right in path order`, s.slots.slice(0, path.length).map((c) => name(s, c)).join() === path.map((r) => r.name).join(), s.slots.map((c) => name(s, c)).join());
    check(`${at}: placeholders`, s.arches === (lock === 'hidden' ? 1 : 6), String(s.arches));
    check(`${at}: Next = Voyage 1, its Continue row`, s.path.next.length === 1 && name(s, s.path.next[0]) === 'Voyage 1' && s.continues.join() === s.path.next.join(), `${s.path.next} / ${s.continues}`);
    if (lock === 'open') {
      check(`${at}: 6 lit, 0 grey`, grey.length === 0);
      check(`${at}: 2-6 tagged Later`, path.slice(1).every((r) => r.tag === 'later') && path[0].tag === 'next', path.map((r) => r.tag).join());
    } else if (lock === 'enrol') {
      check(`${at}: 5 grey with Path flow's reason`, grey.length === 5 && grey.every((r, k) => r.reason === `After “Voyage ${k + 1}” is finished`), grey.map((r) => r.reason).join(' | '));
      check(`${at}: a tap on a grey one refuses the mark and says why`, s.refused?.kept && s.refused.says.includes('After “Voyage 1” is finished'), JSON.stringify(s.refused));
    } else {
      check(`${at}: 0 grey`, grey.length === 0);
    }
    check(`${at}: no console error`, !s.errors.length, s.errors.join(' | '));
  }
  fixture('--finish=1');
  const f = await hub(rigs[0], user, `${lock}-finished`);
  check(`${lock} finished Voyage 1: Next moves to Voyage 2`, f.path.next.length === 1 && name(f, f.path.next[0]) === 'Voyage 2' && f.continues.join() === f.path.next.join(), `${f.path.next}`);
  if (lock === 'hidden') check(`${lock} finished Voyage 1: Voyage 2's placeholder and row appear`, f.arches === 2 && f.rows.some((r) => r.name === 'Voyage 2' && r.state === 'open'), `${f.arches}`);
}
fixture('--lock=enrol', '--reset-path');

for (const rig of rigs) {
  const s = await hub(rig, nopath, `nopath-${rig}`);
  check(`no path ${rig}: every course lit, no Next, no Continue row`, s.rows.length > 0 && s.rows.every((r) => r.state !== 'locked' && !r.tag) && !s.path.next.length && !s.continues.length, `${s.rows.length} rows`);
  check(`no path ${rig}: no console error`, !s.errors.length, s.errors.join(' | '));
}

await browser.close();
writeFileSync(join(out, 'path-order.json'), JSON.stringify(results, null, 2));
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
