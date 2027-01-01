// Live e2e on the sandbox, never on 5.2 (the live site): MOOBLOX_ENV=52sandbox MOOBLOX_MOODLE=http://<host>:8054 node tools/moodle.mjs <video|quiz|avatar|rewards> [outdir]
// Plugin and demo courses are already there; reset the demo student first (.research/testdata).
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { loadChromium } from './playwright.mjs';

const scenario = process.argv[2];
const out = process.argv[3];
const site = process.env.MOOBLOX_MOODLE ?? 'http://localhost:8052';
const env = process.env.MOOBLOX_ENV ?? '5.2';
const mdbPath = process.env.MDB ?? join(homedir(), '.claude/skills/moodle-ci/scripts/mdb');
const scenarios = { video, quiz, avatar, rewards };
if (!scenarios[scenario]) {
  console.error('usage: node tools/moodle.mjs <video|quiz|avatar|rewards> [outdir]');
  process.exit(2);
}
if (out) {
  mkdirSync(out, { recursive: true });
}

const checks = [];
const check = (name, ok, detail = '') => {
  checks.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
};

/** One value from the env DB (first column of the first row). */
function sql(query, ...params) {
  const rows = execFileSync(mdbPath, ['--env', env, query, ...params.map(String)], { encoding: 'utf8' }).trim().split('\n');
  return rows.length > 1 ? rows[1].split('\t')[0] : null;
}

async function waitFor(fn, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v || Date.now() > end) {
      return v;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
}

const [shortname, username] = scenario === 'rewards' ? ['mooblox_rewards', 'rewards_kid1'] : ['mooblox_demo', 'mooblox_student'];
const courseid = Number(sql('SELECT id FROM {course} WHERE shortname = ?', shortname));
const userid = Number(sql('SELECT id FROM {user} WHERE username = ?', username));
const cmid = (modname) => Number(sql('SELECT cm.id FROM {course_modules} cm JOIN {modules} m ON m.id = cm.module WHERE cm.course = ? AND m.name = ?', courseid, modname));
const completion = (id) => sql('SELECT completionstate FROM {course_modules_completion} WHERE coursemoduleid = ? AND userid = ?', id, userid);

const browser = await (await loadChromium()).launch({ headless: true, args: ['--mute-audio', '--use-angle=vulkan', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('console', (m) => m.type() === 'error' && console.error('page:', m.text()));
  page.on('pageerror', (e) => console.error('pageerror:', e.message));
  await login(page, username);
  if (scenario !== 'rewards') {
    await openPlay(page);
  }
  await scenarios[scenario](page);
} finally {
  await browser.close();
}
const ok = checks.length > 0 && checks.every(Boolean);
console.log(`moodle ${scenario}: ${checks.filter(Boolean).length}/${checks.length} ${ok ? 'PASS' : 'FAIL'}`);
process.exit(ok ? 0 : 1);

async function login(page, name) {
  await page.goto(`${site}/login/index.php`);
  await page.fill('#username', name);
  await page.fill('#password', 'Testdata1!');
  await Promise.all([page.waitForNavigation(), page.click('#loginbtn')]);
}

async function openPlay(page) {
  await page.goto(`${site}/local/mooblox/play.php?id=${courseid}`);
  await page.waitForFunction(() => window.mooblox?.interaction, null, { timeout: 60000 });
}

function activity(page, id) {
  return page.evaluate((x) => window.mooblox.store.world.sections.flatMap((s) => s.activities).find((a) => a.id === x), id);
}

function openActivity(page, id) {
  return page.evaluate((x) => {
    const a = window.mooblox.store.world.sections.flatMap((s) => s.activities).find((v) => v.id === x);
    void window.mooblox.interaction.open(a);
  }, id);
}

async function video(page) {
  for (const modname of ['resource', 'url']) {
    const id = cmid(modname);
    check(`${modname} cm ${id} starts incomplete`, completion(id) === null, `state ${completion(id)}`);
    await openActivity(page, id);
    const el = page.locator('.mooblox-panel .mooblox-video');
    await el.waitFor({ state: 'visible', timeout: 5000 });
    const tag = await el.evaluate((n) => n.tagName.toLowerCase());
    const src = await el.getAttribute('src');
    const a = await activity(page, id);
    if (modname === 'resource') {
      check('mp4 plays in a native <video>', tag === 'video' && src === a.media.src, src);
    } else {
      check('YouTube plays in the nocookie embed', tag === 'iframe' && src.startsWith('https://www.youtube-nocookie.com/embed/'), src);
    }
    const state = await waitFor(() => completion(id));
    check(`${modname} completion viewed in the DB`, state === '1', `completionstate ${state}`);
    if (out) {
      await page.screenshot({ path: `${out}/video-${modname}.png` });
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => [...document.querySelectorAll('.mooblox-panel-backdrop')].every((b) => b.hidden));
  }
}

async function quiz(page) {
  const id = cmid('quiz');
  const state = () => page.evaluate((x) => ({
    store: window.mooblox.store.world.sections.flatMap((s) => s.activities).find((a) => a.id === x).completion.state,
    flag: window.mooblox.view.props.props.get(x).state.done,
  }), id);
  await page.evaluate(() => (window.moobloxNoReload = true));
  check(`quiz cm ${id} starts not done`, JSON.stringify(await state()) === '{"store":0,"flag":false}', JSON.stringify(await state()));
  await openActivity(page, id);
  const frame = page.frameLocator('.mooblox-panel iframe');
  const f = await (await page.waitForSelector('.mooblox-panel iframe')).contentFrame();
  await f.waitForSelector('body#page-mod-quiz-view');
  await Promise.all([f.waitForNavigation(), frame.getByRole('button', { name: /attempt quiz/i }).click()]);
  while (await f.$('body#page-mod-quiz-attempt')) {
    for (const radio of await f.$$('input[type=radio][value="1"]')) {
      await radio.check();
    }
    await Promise.all([f.waitForNavigation(), f.click('#mod_quiz-next-nav')]);
  }
  await frame.locator('body#page-mod-quiz-summary').waitFor({ timeout: 15000 });
  await frame.getByRole('button', { name: 'Submit all and finish' }).first().click();
  await frame.getByRole('dialog').getByRole('button', { name: 'Submit all and finish' }).click();
  await frame.locator('body#page-mod-quiz-review').waitFor({ timeout: 20000 });
  check('quiz finished inside the frame (review page, embedded layout)', await frame.locator('body.pagelayout-embedded').count() === 1);
  check('quiz completion complete in the DB', completion(id) === '1', `completionstate ${completion(id)}`);
  if (out) {
    await page.screenshot({ path: `${out}/quiz-review.png` });
  }
  await page.locator('.mooblox-panel-close:visible').click();
  await page.waitForFunction((x) => window.mooblox.view.props.props.get(x).state.done === true, id, { timeout: 10000 }).catch(() => {});
  check('close refreshes store state and prop flag', JSON.stringify(await state()) === '{"store":1,"flag":true}', JSON.stringify(await state()));
  check('no page reload', await page.evaluate(() => window.moobloxNoReload === true));
  if (out) {
    await page.screenshot({ path: `${out}/quiz-flag.png` });
  }
}

async function avatar(page) {
  const pref = () => sql("SELECT value FROM {user_preferences} WHERE userid = ? AND name = 'local_mooblox_avatar'", userid);
  check('no avatar preference yet', pref() === null, `value ${pref()}`);
  await page.evaluate(() => void window.mooblox.picker.open());
  const pick = (field, option) => page.locator(`.mooblox-creator [data-field="${field}"][data-option="${option}"]`).click();
  await pick('hair', 'braids');
  await pick('hairc', 'blonde');
  await page.locator('[data-tab="face"]').click();
  await pick('eyec', 'hazel');
  await page.locator('[data-group="glasses"]').click();
  await pick('glasses', 'stars');
  await page.locator('[data-tab="clothes"]').click();
  await page.locator('[data-group="bottom"]').click();
  await pick('bottom', 'skirt');
  const built = await page.evaluate(() => JSON.stringify(window.mooblox.picker.current));
  await page.locator('.mooblox-creator-save').click();
  const saved = await waitFor(() => pref());
  check('Save stores the look as the preference row (mdb)', saved === built, `value ${saved}`);
  await openPlay(page);
  const look = await page.evaluate(() => JSON.stringify(window.mooblox.picker.current));
  check('reload gives the same look', look === built, look);
  await page.evaluate(() => void window.mooblox.picker.open());
  check('creator marks the saved options', await page.evaluate(() => document.querySelector('[data-field="hairc"][data-option="blonde"]').getAttribute('aria-pressed') === 'true'));
  if (out) {
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${out}/creator-reloaded.png` });
  }
  await page.keyboard.press('Escape');
  check('creator closed with Esc', await page.locator('.mooblox-creator').isHidden());
}

/** Calls one ajax function with the page's session; resolves to the data or { error: errorcode }. */
function ajax(page, methodname, args) {
  return page.evaluate(async ([name, a]) => {
    const r = await fetch(`${M.cfg.wwwroot}/lib/ajax/service.php?sesskey=${M.cfg.sesskey}&info=${name}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify([{ index: 0, methodname: name, args: a }]),
    });
    const [first] = await r.json();
    return first.error ? { error: first.exception.errorcode } : first.data;
  }, [methodname, args]);
}

/** Server-side rewards loop: complete -> XP, gem, level-up item; untick -> no XP; course off -> disabled. */
async function rewards(page) {
  const named = (table, name) => Number(sql(`SELECT cm.id FROM {course_modules} cm JOIN {modules} m ON m.id = cm.module AND m.name = '${table}'
    JOIN {${table}} i ON i.id = cm.instance WHERE cm.course = ? AND i.name = ?`, courseid, name));
  const video = named('url', 'Lava flow');
  const journal = named('page', 'Lava lab journal');
  await page.goto(`${site}/course/view.php?id=${courseid}`);
  const get = () => ajax(page, 'local_mooblox_get_rewards', { courseid });
  const gem = (r, key) => r.collectibles.find((c) => c.key === key);

  const teacher = await page.context().browser().newPage({ viewport: { width: 1366, height: 768 } });
  await login(teacher, 'rewards_teacher');
  const toggle = async (on) => {
    await teacher.goto(`${site}/local/mooblox/rewards.php?id=${courseid}`);
    await teacher.getByLabel('Rewards in this course').setChecked(on);
    await Promise.all([teacher.waitForNavigation(), teacher.getByRole('button', { name: 'Save changes' }).click()]);
  };
  // Rewards are off until a teacher turns them on.
  await toggle(true);
  const start = await get();
  check('starts at 45 XP, level 0, the video gem hidden', start.enabled && start.xp === 45 && start.level === 0 && !gem(start, `gem:${video}`).unlocked,
    `xp ${start.xp} level ${start.level}`);
  const locked = await ajax(page, 'local_mooblox_claim_collectible', { courseid, key: `gem:${video}` });
  check('a hidden gem cannot be claimed', locked.error === 'collectiblelocked', JSON.stringify(locked));

  await ajax(page, 'local_mooblox_view_activity', { cmid: video });
  const up = await get();
  const newItems = up.unlocks.filter((u) => !start.unlocks.includes(u));
  check('watching the video gives XP and level 1', up.xp === 50 && up.level === 1 && up.peaklevel === 1, `xp ${up.xp} level ${up.level}`);
  check('level-up and the Cinema quest unlock new items', newItems.length >= 1, newItems.join(','));
  check('its gem is now unlocked', gem(up, `gem:${video}`).unlocked);
  const claim = await ajax(page, 'local_mooblox_claim_collectible', { courseid, key: `gem:${video}` });
  const again = await ajax(page, 'local_mooblox_claim_collectible', { courseid, key: `gem:${video}` });
  check('the gem is claimed once, a second claim changes nothing', claim.found >= 1 && again.found === claim.found, `${claim.found} ${again.found}`);
  const look = await ajax(page, 'local_mooblox_set_look', { outfit: '', hat: '', pet: 'pet-cat' });
  check('wearing a locked pet is refused', look.error === 'itemlocked', JSON.stringify(look));

  const tick = (completed) => ajax(page, 'core_completion_update_activity_completion_status_manually', { cmid: journal, completed });
  await tick(true);
  const ticked = await get();
  await tick(false);
  const unticked = await get();
  check('a manual tick earns 3 XP, unticking takes it back', ticked.xp === 53 && unticked.xp === 50, `${ticked.xp} -> ${unticked.xp}`);
  check('unticking keeps the peak level and the items', unticked.peaklevel === 1 && unticked.unlocks.length === ticked.unlocks.length);

  await toggle(false);
  if (out) {
    await teacher.screenshot({ path: `${out}/rewards-settings-1366.png`, fullPage: true });
    await teacher.setViewportSize({ width: 400, height: 860 });
    await teacher.screenshot({ path: `${out}/rewards-settings-400.png`, fullPage: true });
  }
  const off = await get();
  const offclaim = await ajax(page, 'local_mooblox_claim_collectible', { courseid, key: `gem:${video}` });
  check('teacher switches rewards off: get_rewards says disabled, claims refused', off.enabled === false && off.quests.length === 0
    && offclaim.error === 'rewardsoff', JSON.stringify({ enabled: off.enabled, claim: offclaim.error }));
  await toggle(true);
  const back = await get();
  check('switching on again back-fills from Moodle state', back.enabled && back.xp === 50, `xp ${back.xp}`);
  await teacher.close();
}

