# Mooblox: a Moodle course as a 3D world

`local_mooblox` (Moodle 5.0+, GPL-3, public repo) serves a three.js client from the Moodle site, in the student's own session. For
students of 8 to 12. A course is a sea with one island per section and one prop per activity; the Lobby (`index.php`, called the hub in
the code) has a rainbow arch per course. Backlog: `~/agents/po-mooblox/state/BACKLOG.md`.

Read when you need it: `ARCHITECTURE.md` (gateways, rewards, motivation rules for kids), `docs/ACCESS.md` (which Moodle restriction shows
as what), `docs/ART-BIBLE.md` (the look), `docs/history.md` (what each ticket built until December 2026: search it by number or file name;
new work is told in its commit message).

## Where things are
- `moodle/local/mooblox/`: the plugin. `client/dist/` in it is the built client, committed.
- `client/src/`: `boot/` starts a page (`main.ts` for Moodle, `sea.ts` the sea, `dev*.ts` the dev pages) · `shell/` keeps the page and
  swaps places without a page load (`CoursePlace`, `hub/hub-place.ts`) · `sea/` ports, boat, chart, weather · `world/` islands, props,
  streaming · `travel/` the rainbow keeper and voyages · `marks/` the student's mark · `player/`, `rewards/`, `ui/`, `audio/`.
- `client/tools/`: checks and screenshots in a real browser, usage in each header. `tools/sandbox-fixtures/`: test students and courses.
- `.research/` (untracked): fixture scripts and raw assets.

## Run and test (from `client/`)
- `npm ci`, then `npx vite` serves the dev pages without Moodle: `sea.html`, `hub.html` and `index.html`, the course as the game opens it (`?shape=8x12`, `?quality=low`).
- `npm run build` type-checks and writes `dist/`. Commit it with the source.
- One test: `npx vitest run test/marks/your-mark.test.ts`. What covers a file: `npx vitest related <file> --run`.
- One browser check against a site: `node tools/sea-live.mjs <outdir> --live <site> --user <u> --password <p> --dist <dir>`; `--dist` tries a
  local build before a deploy.
- PHP needs a copy inside a Moodle: `mtest phpunit ~/moodle-envs/52sandbox/www/public/local/mooblox/tests/<file>_test.php` (scripts of the
  `moodle-ci` skill). The first run can spend minutes preparing the test database.

## What must stay true
- **The world shows what the course page shows.** The server decides what is visible, locked and why; the client only draws it.
- **XP comes from Moodle's own records.** No client call can add any, so everything can be recalculated.
- **Same course, same world.** Layout is seeded by course id. When the course changes, the sea updates in place: no reload, no flash, music
  keeps playing, islands stay where they are (`sea/sea-keep.ts`; `get_world` sends `slots` so that an unlock never resizes an island).
- **One mark, one next step.** Everything that marks goes through `marks/marks.ts`; everything that suggests reads `domain/next-step.ts`.
  Only the student's own mark and a guide (Path flow, or the course's own setting) point the way (`lead` on a pointing target), both with
  the one amber light (`sea/mark-light.ts`) and the same stones and waves (`sea/way.ts`): the own mark's while there is one, else the guide's; without either
  nothing on the screen suggests. A locked target is refused with its reason.
- **One weather decides.** `world/climate.ts` holds season and weather for land, sea, wind and the Weather House wheel; anything that depends
  on them reads it (`fitsClimate` for the sea's moments). What must stand out from snow and leaves uses `kit.bare`. To see one, seed
  localStorage `mooblox-climate` before the page loads (every field of its state, also `night, turn, dark, aurora`).
- **The night is one number.** `climate.dark` drives sky, sea and lamps (`world/night.ts`); no three.js lights, so nothing recompiles. A new lit
  material goes through `withNight`, an unlit one through `ofTheDay`; whatever wears `PropColour.lamp` shines. `UNLIT` and `PAPER` are shared
  colours: never `.set` them.
- **One pacer on land.** Who wants to stage something round a child on foot asks `view.pacer` (`world/land-pacer.ts`): `may`, `begin(name)`, `end(name)`;
  one with its own reason begins unasked and holds back the rest. The islands' animals (`world/fauna/`): a den per section island (`den.ts`),
  games as data (`scenes.ts`), one draw a family; a new game must end with the animals apart (`family.test.ts`).
- **The finish show** (`sea/finish/`) plays once per section: `shown` in the course's sea memory holds what was told. To see it again on the sandbox,
  delete the user's `local_mooblox_sea_<course>` preference, open the course once, then finish. What answers a finished section waits for `sea.finish`.
- **Rare moments** (`sea/rare/`): `RareMoments` picks at most one a visit, several visits apart, each from its own `cause()`, and holds both pacers
  while it runs. A new one is a `RareMoment` in the list in `boot/sea.ts`: in the scene from the start (shaders), its sky in `climate.veil`, every
  change undone by `step` when `leave` is true. To see one on a test page: `mooblox.rareMoment('reader' | 'still' | 'time' | 'star' | 'tide')`, on a beach /
  on open sea / near the Timekeeper / before a section island's den / on the back of an island with room behind it (`planTide`; nothing happens
  where there is none). While the tide is out the sea is lower: what floats takes `tideDrop(x, z)` off its height (`world/tide-level.ts`), and a
  child out there is at home at `sea.stand`, on the grass. The world's own clock is `wdt` in `boot/sea.ts` and `view.pace` (0 while time
  stands still); the child, the camera and the music keep real time.
- **A calm screen: the bag, the settings gear, the world.** The big button shows only at a thing to use right there (an `eKey()` action with
  a prompt), never for something far away; at the helm Full sail and Skip are small white buttons (`sea/sea-hud.ts`). Anything new for the
  screen goes in the bag (`ui/bag.ts`, Enter) or, a choice of the player's, in the settings (`ui/settings.ts`, Escape; the keys of both in
  `ui/screen-keys.ts`). Character and boat change only at the Tailor and the Boatyard.
- **Playable with only a mouse, or only a finger.** A click or tap walks, sails, or goes to a thing and uses it; anything new to use adds
  itself with `pointing.add` (`interaction/pointing.ts`) as well as an E prompt. The mouse turns the
  view as a drag does, no button held: a first key or click holds the pointer (`player/mouse-look.ts`), the mark in the view aims
  (`ui/aim-mark.ts`), and whatever opens calls `mouse.panel` to give the pointer back. Escape with the pointer held never
  reaches the page: `mouse-look.ts` sends it on. The player picks the controls and the turning speed in the settings
  (`player/controls.ts`); "Only WASD" takes no clicks. `tools/point-click.mjs` plays every choice.
- **Course settings are off until a teacher turns them on**, rewards included.
- **Path flow never knows Mooblox.** `classes/local/flow_source.php` is the only file that names it, and works without it.
- **Smoothness first, memory 800 MB (1 GB at most)**, heap plus GPU. Background work runs in slices (`perf/frame-budget.ts`) and islands build in
  a worker. The per-frame player code allocates nothing. On a slow
  device `perf/steady.ts` softens the picture, then evens the pace, in place; `?quality=` switches that off, so measure a slow device without it.
  Shaders are built before the first frame (`warmAll` in `boot/sea.ts`), of hidden things too: put a new effect in the scene at the start, hidden.
  No frame-rate gates or extra device tests: he dropped them.
- **Leaving a place frees all of it** (`shell/place-scope.ts`, `gpu-release.ts`): a listener or texture that survives keeps the old world alive.
- **Solid things claim their ground.** Tests catch floating, overlapping and flickering props (`placement`, `coplanar`, `stairs`,
  `sea-placement`, `headroom`); something new in the world should pass them.
- **A saved kid or boat never gets lost.** Ids and fields are only ever added (`character.json`, `BOAT_PARTS` in `classes/sea.php`), and
  `DEFAULT_LOOK` / `DEFAULT_BOAT` say what an older save without the field shows: today's look. The kid's `version` stays 2.
- **A new user preference** goes in `lib.php` with a clean callback, and in the privacy provider.
- **A new asset or library** gets its row in `client/public/assets/LICENSES.csv` and `thirdpartylibs.xml`. Assets are CC0. The Marketplace
  also wants no inline `<script>`.

## Traps
- **Never `mfixture rm` or `with` Mooblox on 5.2.** It is his live site: `rm` uninstalls the plugin and its data. Old notes suggest it, from
  before it was live.
- Deploy: committed HEAD, under `deploy-lock <env>`, version above the live one, `chmod 755` on a `mktemp -d` copy or the site cannot read it.
- Headless Chrome with pointer lock floods the page with mouse moves until it hangs: `loadChromium` (`tools/playwright.mjs`) refuses the
  lock there. `tools/pointer-hold.mjs` checks the held pointer in a real window under Xvfb. Always `--mute-audio`.
- In browser checks click inside the page: a Playwright handle on a button keeps the place you left in memory.
- Framed activities lose Moodle's header only on https or `localhost`: browsers send `Sec-Fetch-Dest` nowhere else.
- A video can make Chrome reset the GPU. Canvases painted once need `willReadFrequently`, or they come back blank; the page reloads itself.
- Class names on our page start with `mooblox-`: Moodle's theme hides a bare `.toast`, and the dev page does not show it.
- The first animation frame can carry a time before `performance.now()` at setup: clamp `dt` at 0.
- Bearings: looking along +x, +z is on the right. This once put the courses on the horizon in reverse.
- `sway` on scenery vertices is a code: 0 to 1.5 wind, below 0 cloth, 2 and up water (`world/water-motion.ts`).
- Green inside a house model is repainted as roof. Water brighter than `WATER_MAX` blooms into a white blob.
- Kit models: `client/kit-src/` is the raw kit; the shipped `kit.glb` is `round-kit.py`, `detail-kit.py`, then `pack-kit.mjs <dir>` (a bare pack ships it undetailed). `detail-kit.py` gives different bytes on every run.
- Never symlink `.research` into a worktree, copy it: a merge once replaced the real folder with the link.
