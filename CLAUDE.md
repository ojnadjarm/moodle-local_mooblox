# MOOBLOX: project notes

Personal open-source repo (GPL-3), remote origin (GitHub, private); commit per ticket `T<n>: <what>` and push. Moodle plugin `local_mooblox` in `moodle/local/mooblox`,
world client in `client/`. Design: `ARCHITECTURE.md`. Plan and tickets:
`~/agent-work/research/2026-10-24/T1276/PLAN.md`.

- Moodle target 5.0+ (`requires` 2025041400); dev/test on `~/moodle-envs/5.2` (:8052) through
  `mfixture with 5.2`. Never touch Vass envs.
- Moodle work ends with `/moodle-ci` (`mci quick` while iterating).
- Fixture data and manual-test notes live in `.research/testdata/` (untracked).
- Worktrees: never symlink `.research` into a worktree, copy it (T1393 squash-merged the symlink over the real directory).

## Built

- Phase A (T1277-T1279), 2026-10-24:
  - Repo docs: README, ARCHITECTURE (10 client modules, 6 plugin classes), LICENSE (GPL-3), CREDITS.
  - `local_mooblox` 0.1.0 scaffold from /moodle-pluginskel: `local/mooblox:play` (course context;
    student, teacher, editingteacher, manager), site switch `local_mooblox/enabled` (default on),
    null privacy provider. Not installed permanently on 5.2: use `mfixture with 5.2 moodle/local/mooblox -- <cmd>`.
  - Fixture: `.research/testdata/setup.php` (run from the 5.2 root with `mphp`) builds course
    `mooblox_demo` (id 30 on 5.2): label (s0), page (s1), mp4 resource + YouTube url (s2), 3-question
    true/false quiz (s3), completion on, student `mooblox_student` (Mia). `testing-instructions.md` beside it.
- Phase B (T1280-T1284), 2026-10-24, version 2026102405:
  - `local_mooblox_get_world(courseid)` (ajax + mobile service) over `local\world_builder`: course name, first
    name, sections (id, number, name, available, availableinfo) and per visible cm id, modname, name, url,
    purpose, icon, available, availableinfo, completion (0/1/2), state, isautomatic, dates. Captured demo
    JSON (course 30, student): `.research/testdata/get_world_demo.json`.
  - `local_mooblox_view_activity(cmid)` (ajax, write): allow-list book/page/resource/url to `mod_*_view_*`
    via `call_external_function`; anything else throws `notviewable`.
  - `local\access::require_play()` (cap + site switch) guards play.php and both functions.
  - `play.php?id=<course>`: embedded layout, `templates/play.mustache` = `#mooblox-root`, JSON in
    `#mooblox-config` {wwwroot, courseid, sesskey, firstname, avatar, rev}, and
    `<script type="module" src="client/dist/mooblox.js?rev=">`: the client build must emit that file.
    Sets `$SESSION->local_mooblox_play`. Course tab "MOOBLOX" after "Course" via `secondary_extend`.
  - Framed pages: `local\embed_detector` (Sec-Fetch-Dest iframe + session flag) + `before_http_headers`
    switch to the embedded layout and add body class `local-mooblox-framed`. Browsers send Sec-Fetch-Dest
    only to https or localhost: test on `http://localhost:8052`, not the tailnet http host.
  - Avatar preference `local_mooblox_avatar` (PARAM_ALPHANUMEXT, own user only) in lib.php; privacy
    provider exports it and deletes it per user context.
  - Tests: PHPUnit 11 (5 files), Behat `tests/behat/play.feature` (2 scenarios), mprivacy ok, mci quick
    6 ok 0 red. The headless frame check left one in-progress quiz attempt for `mooblox_student`.
- Phase C (T1285-T1288), 2026-10-24, client core:
  - `client/`: Vite 8 + TypeScript 7 strict + three 0.186.1 + vitest 5. `npm ci && npm run build` (tsc, then
    vite) writes `moodle/local/mooblox/client/dist/mooblox.js` (committed; play.php loads it); `npm test` runs
    vitest (7 files, 38 tests). Delete `client/node_modules` after work.
  - `boot/main.ts` composition root: `readConfig` (validates `#mooblox-config`) → `AjaxGateway` → `CourseStore`,
    plus `keepSessionAlive` (`core_session_touch` every 5 min).
  - `domain/`: wire DTO (`dto.ts`), domain types and completion enums (`types.ts`), `toWorld`/`toDto` mapper.
  - `moodle/`: `MoodleGateway` interface; `AjaxGateway` (one POST per call to `lib/ajax/service.php?sesskey&info`,
    failures as `MoodleError` kinds network/http/session/exception/protocol); `FakeGateway` over
    `client/test/fixtures/get_world_demo.json` (the captured reply, host replaced by `https://moodle.example`).
  - `state/CourseStore`: notifies subscribers once per real change (JSON equality).
  - `world/IslandLayout` (`LayoutPolicy`): hub (r 12 m) at the origin, one zone per section (section 0 included)
    on a ring, plots per activity on a ring inside each zone, mulberry32 seeded by course id; 12 sections of 10
    activities stay within 150 m.
- Phase D (T1289-T1294), 2026-10-24, world:
  - `npm run dev`-free dev page: `client/index.html` → `boot/dev.ts` (FakeGateway demo course). Query: `?scene=overview`
    (no player), `?scene=avatars` (3 tinted avatars), `?walk=<cmid>` (autopilot to a plot), `?touch`, `?perf=1`,
    `?quality=low|medium|high`. Headless tools (playwright-core from the Playwright MCP install, `PLAYWRIGHT_CORE`
    overrides): `node tools/still.mjs <dir> [WxH..] [--query q]`, `tools/walk.mjs <cmid>`, `tools/touch.mjs`,
    `tools/quality.mjs` (exit 0 = pass). Headless Chrome gets the real Iris Xe GPU via `--use-angle=vulkan`.
  - Scene: `world/stage.ts` (WebGL2, hemisphere + sun with one shadow following the player, fog, gradient sky),
    `world/material-kit.ts` (Flyweight: plastic + studded plastic, vertex-colour palette `world/palette.ts`),
    `world/island-builder.ts` (hub plaza, zone islands, plank bridges, purpose-coloured studded pads, decor from
    `world/decor.ts`, clouds; 4 merged meshes), `perf/frame-gate.ts` (on demand while paused).
  - Assets: `node tools/intake-assets.mjs ../.research/assets-raw` (unzip the 3 zips there first) →
    `client/public/assets` (Kenney Blocky Characters 2.0 + 18 skins, KayKit Prototype/City picks; meshopt; 548 KB)
    + `LICENSES.csv` (all CC0, tested). Quaternius UAL not shipped: the Kenney rig is node-animated.
  - Player: `player/avatar-kit.ts` (glb + skins, shirt tint recolour), `avatar.ts` + `clips.ts` (idle, walk,
    run = sprint, jump = ours), `collider.ts` (three-mesh-bvh capsule), `controller.ts` (pure fixed 1/60 s step),
    `fixed-step.ts`, `input.ts` (keyboard, combined), `follow-camera.ts`, `player.ts`; `ui/touch-controls.ts`
    (joystick + jump); `perf/quality*.ts` + `ui/perf-overlay.ts`. `boot/app.ts`: `startWorld` + `startPlayer`.
  - vitest 14 files 57 tests; bundle 194 KB gz. Draw calls 19 with one avatar.
- Phase E (T1295-T1302), 2026-10-24, activities in the world:
  - Props: `world/props/` Factory + Registry (`catalog.ts`: Signpost (no url), BookStand (page), Cinema (playable video
    file or YouTube link), ArenaGate (quiz), Door fallback). Each prop: purpose-coloured body, canvas sign (icon + name),
    completion flag white/green, padlock when restricted; `PropsLayer.update(world)` on every store change. Not solid.
  - `get_world` returns `media` {type file|link, mimetype, src} per cm (resource main file, url externalurl).
  - Interaction: `interaction/proximity.ts` (enter 3.2 m, exit 3.8 m), `ui/prompt.ts` (E or tap), `OpenerRegistry`
    (`VideoOpener` native video / youtube-nocookie + `view_activity`, then `FrameOpener` iframe of the cm url),
    `ui/panel.ts` (dialog, focus trap, Esc, inert world, render paused). Each close → `CourseSync.refresh` → store →
    props + prompt. Manual-completion toggle in the panel bar.
  - Book: `ui/book-model.ts` + `ui/book.ts` (HUD button, key B), "Go there" → `goToPlot` (`Player.teleport`).
  - Guide NPC: `tutor/` (`Tutor` interface, `ScriptedTutor`: greeting by first name, next step, all done) +
    `tutor/guide.ts` (bubble over the head, Show me). Strings from lang via play config `strings`.
  - Avatar picker: `ui/avatar-picker.ts` (HUD "My avatar", bottom sheet: `AvatarFactory.bodies` faces × 9 shirt
    colours from `player/look.ts`, live swap via `Player.setAvatar`), saved on close as preference
    `local_mooblox_avatar` = `<body>` or `<body>_<colour>` through `core_user_update_user_preferences`. A new
    character set only has to implement `AvatarFactory` (bodies + create).
  - Tests: vitest 23 files 83 tests; dev e2e `node tools/{open,manual,book,guide,picker}.mjs`; live e2e on 5.2:
    `mfixture with 5.2 moodle/local/mooblox -- bash -c "cd ~/moodle-envs/5.2/www && mphp <repo>/.research/testdata/reset.php
    && cd <repo>/client && node tools/moodle.mjs video|quiz|avatar [outdir]"` (reset.php clears the student's attempts,
    completion and avatar). mci quick 7 ok 0 red. Bundle 205 KB gz.
- T1308, 2026-10-24, version 2026102406, access gates (matrix: `docs/ACCESS.md`):
  - `get_world` mirrors the course page: sections by `format->is_section_visible()`, no activities in a closed
    section, activities by `is_visible_on_course_page()` (stealth and eye-off restrictions left out). New `lock`
    (kid sign text) per section and cm from `local\lock_reason` (date, completion, grade, group/grouping/profile;
    else Moodle's text) and `nextchange` (earliest future date condition in the course). Lang `lock_*`, `gate_open`.
  - Client: `world/access-fence.ts` + `player/fenced-collider.ts` (closed island, shore and bridge past the gate,
    any height), `world/gates/` (Gate model + GateLayer, swings open live), `world/rebuild.ts` (relayout when
    sections or activities come or go; the player moves with its zone), `state/access-clock.ts` (refresh at
    `nextchange`), book lists closed sections with the reason and disables "Go there"; `goToPlot` refuses.
  - Fixture: demo course gains "Lava lab" (after the page, with page "Lava lab notes") and "Space camp" (opens
    on a date). Live e2e `node tools/moodle.mjs gates [outdir]` 8/8. PHPUnit 27 tests (11-row data provider),
    vitest 26 files 99 tests, mci quick 7 ok 0 red. Bundle 210 KB gz.
- T1309, 2026-10-24, look B "Cosy campus", procedural for any course shape:
  - `world/island-layout.ts`: hub r 22, one district island per section with plots on rings (pitch 6.5 m, ring step 7 m,
    entry gap), zones packed greedily round the hub with straight bridges clear of every island. Fallback past ~12
    sections: an archipelago of small plazas (r 13) linked by always-open bridges (`layout.hubs`, `layout.links`,
    `Zone.anchor`); 20x30 = 13 plazas, extent 284 m. Same course id → same world.
  - `world/dressing.ts` (pure data, node-testable via `model-footprints.json` from `node tools/footprints.mjs`): rim cliffs,
    hub hall terrace, plaza walks to every bridge, brick ring walks, houses, mesas, hedges, lamps, docks, trees, flowers.
    `world/scenery.ts`: one LOD per district (far drops detail), one sway material, one glow mesh; solid parts feed
    the BVH collider (real bridges, rails, buildings, trees). `world/life.ts`: instanced flags and boats, gulls, petals,
    2 NPC kids (not on low). Props past 40 drop sign/flag/lock beyond 50 m and hide beyond 140 m (low 30/80).
  - Dev: `?shape=8x12` or `?shape=3,0,5&course=N` (`domain/course-shape.ts`). Perf + stills: `node tools/perf.mjs <dir>
    [shapes] [tiers]` (merges `numbers.json`). Kit: 34 CC0 Kenney models in `public/assets/kit`; KayKit packs removed.
  - Demo high 1366: 86 draws, 147k tris all passes (76k on screen), 30 shaders; low tier 60 fps on all 4 shapes.
    vitest 26 files 133 tests (`campus-shapes.test.ts`: determinism, no overlaps, BFS walk from spawn to every plot
    for 4 shapes + 6 random). Live `tools/moodle.mjs gates` 8/8.
  - Owner round 2 (same ticket): density, collision, xhigh.
    - `world/occupancy.ts` grid: every solid model claims its footprint in `Designer.model()` (hedges/fences as
      abutting `wall` pieces); overlaps are skipped. Fountains get collision-only walls (`District.blockers`).
      `campus-shapes.test.ts` asserts zero solid footprint overlaps; `node tools/bump.mjs [shape]` walks the player
      into fountains, houses and stalls (8/8).
    - Density: one theme corner per ~120 m² of district (park playground built from boxes, market, garden, fountain
      square, woods camp), ground patches, path edging, more flowers and tufts, shore rocks/reeds/lilies, buoys,
      islets, coloured roofs. `Placement.minor` (low drops it, shadowless mesh) and `rich` (xhigh only). Life:
      ducks, cats, dogs, butterflies (instanced), smoke points, 2 ships, kids per tier (medium 2, high 3, xhigh 8)
      at hangouts or on paths, hidden past 60 m.
    - Xhigh tier (merged from branch `t1309-xhigh`): `perf/gpu.ts` auto-picks it on discrete GPUs with 8+ cores,
      `?quality=xhigh` forces it. `public/assets/kit-hd/` = bevelled kit (`blender -b -P tools/bevel-kit.py --
      public/assets/kit public/assets/kit-hd`, then `python3 tools/hd-licences.py public/assets`), `detail/` = 2
      packed ambientCG CC0 detail atlases (`tools/pack-detail.py`), `world/surfaces.ts` classes per vertex, GTAO,
      4096 shadows. Assets test: 3 MB base budget, separate 12 MB xhigh budget.
    - Numbers (1366, Iris Xe headless, `~/drop/T1309/numbers.json`): demo high 72 draws, 131k visible tris,
      30 programs, 47-50 fps; low 60 fps on all 4 shapes; xhigh demo 135-299 draws, 36 programs, 20-29 fps on
      this laptop. vitest 27 files 150 tests; walk 41/44, open 13/13, bump 8/8, live gates 8/8. Bundle 240 KB gz.
- Gamification phase G1 (T1338-T1343), 2026-10-24, version 2026102407 (plan: `~/agent-work/research/2026-10-24/T1337/PLAN.md`):
  - `ARCHITECTURE.md` §Rewards: 7 tables, 9 `classes/rewards/` classes, data flow, SOLID, motivation rules (gentle
    learning weeks replace "no streaks"); kids' safety now lists the 5 user tables and `local_mooblox_look`.
  - `db/install.xml` + `db/upgrade.php`: `local_mooblox_course|ledger|xp|day|unlock|found|goal` (upgrade from 2026102406
    checked with `mfixture with` + `mupgrade` + `admin/cli/check_database_schema.php`).
  - `rewards\catalog` (12 hats, 9 outfits, 6 pets, 3 trophy styles; `level_reward()`: a pet every 5 levels, else a hat or
    outfit, crc32-seeded by course + level from the not-owned pool) mirrored by `client/src/rewards/catalog.ts`
    (art key + LICENSES.csv row; `test/rewards/catalog.test.ts` compares both lists). Art: Kenney Cube Pets +
    Mini Characters (CC0) via `node tools/intake-cosmetics.mjs ../.research/assets-raw` (unzip `kenney-cube-pets.zip`
    and `kenney-mini-characters.zip` there first) → `public/assets/cosmetics/{pets,head}.glb` (227 KB); 10 hats and
    3 pedestals are box-built (row `built:boxes`), outfits are palettes on the Kenney skin.
  - `rewards\facts` (value object), `xp_rules` (pure; auto 10, view 5, manual 3 or 0, pass +10, grade 50/80/100 %
    +5/+10/+15 as one band row, badge 25, course 50; `version()` hash), `level_curve` (25·n·(n+1)),
    `fact_source` + `moodle_fact_source` (4 queries with warm modinfo; hidden grades skipped; course badges only),
    `reconciler::sync()` (one transaction: ledger diff, cache with peaklevel, day rows in the user's timezone, one
    unlock per new peak level; returns the change count, 0 on a re-run).
  - Tests: PHPUnit 47 (rewards 20: 15-set provider, fact source on a generated course, reconciler idempotence and
    untick), vitest 29 files 166 tests, mci quick 7 ok 0 red. Nothing wired to events or the client yet (T1344+).
- T1365, 2026-10-24, character creator (replaces the T1302 picker; no version bump: lib.php callback + lang only):
  - Look = compact JSON preference `local_mooblox_avatar` `{"v":2,skin,hair,hairc,eyes,eyec,brows,mouth,glasses,glassesc,
    top,topc,bottom,bottomc,shoes,shoesc}`; allow-lists in `moodle/local/mooblox/character.json`, shared by PHP
    (`local_mooblox\character::clean`, the preference `cleancallback`: invalid → '', T1302 `<body>[_<colour>]` kept) and
    the client (`player/character/catalog.ts` imports it). Client migrates T1302 values to 18 presets (`character/look.ts`).
  - `player/character/`: `parts.ts` (box/spike/quad parts on the 7 Kenney rig bones), `hair.ts` (11 box-built styles,
    `crown` tag for future hats), `face.ts` (eyes, highlights, brows, mouth quads; glasses slot), `outfit.ts`, `compose.ts`
    (`Wearable` slots hat/face/back/hand: plug-in seam for unlockables), `atlas.ts` (one 512² canvas face atlas, white
    masks tinted by vertex colour), `mesh.ts` (one merged indexed skinned geometry). `AvatarKit` keeps the
    `AvatarFactory` contract (legacy looks accepted): one SkinnedMesh + one shared Lambert material per character,
    Kenney glb used only for the rig transforms and clips. `player/recolor.ts` and the per-kid 1024² skin textures gone.
  - `ui/avatar-picker.ts` = full-screen creator (tabs Hair/Face/Skin/Clothes, `creator/preview.ts` turntable in its own
    small renderer, created on open and freed on close; Surprise me, Undo (`creator/history.ts`), Save, Cancel/Esc);
    world gate paused while open. Lang `creator_*`, privacy string describes the JSON.
  - Tools: `client/grid.html` (`?n=12` 3x4 showcase, `?n=20&random=1` crowd), `node tools/characters.mjs <dir> [n]
    [--random]`, `node tools/picker.mjs [dir]` (18 checks incl. 5 widths and 6x CPU fps), live `tools/moodle.mjs avatar` 6/6.
  - Numbers: 12 kids 12 draws / 3.6k tris, 20 kids 20 draws / 5.7k tris, ≤ 1.5k tris per kid (tested), preview 60 fps at
    400 px under 6x CPU throttle. vitest 29 files 166 tests, PHPUnit `character_test` 14 cases, mci quick 7 ok 0 red.
- Gamification phase G2 (T1344-T1347), 2026-10-24, version 2026102409:
  - Triggers: `db/hooks.php` `after_cm_completion_updated` (also fires on bulk updates, which skip the event) and
    `db/events.php` (completion, user_graded, badge_awarded/revoked, course_completed) → `rewards\sync_queue::user()` →
    deduped adhoc `task\sync_user` (courseid, userid). `rewards\course_switch::is_on()`: site `enabled`, site
    `gamification` !== '0', course row `enabled` (no row / null = on); off → nothing queued.
  - Cleanup: `course_deleted` / `user_deleted` → `rewards\cleanup` (unlocks outlive a deleted course);
    `course_reset_ended` → adhoc `task\sync_course` (users with XP rows or completions). Nightly `task\reconcile`
    (02:R): users in `user_lastaccess` within 7 days, `rewards\batch_sync` 200 per transaction. Class goals not yet (T1361).
  - Privacy: ledger, xp, day, found in the course context, unlock in the user context, prefs `local_mooblox_avatar` +
    `local_mooblox_look`; export per course under "MOOBLOX" (ledger with activity names). mprivacy ok.
  - Backup: `backup/moodle2/{backup,restore}_local_mooblox_plugin.class.php`: settings always; with users found (keys
    `gem:<cmid>`, `crystal:<sectionid>` remapped in `after_restore_course`, unmapped dropped) and days; ledger/XP rebuilt
    by a queued `sync_course`.
  - Tests: PHPUnit 69 (G2 adds sync_trigger 2, cleanup 3, privacy 2, backup 1), mci quick 7 ok 0 red.
- T1366, 2026-10-24, optimisation for any device (profile: `~/agent-work/research/2026-10-24/T1366/PROFILE.md`, compare page
  `~/drop/T1366/index.html`):
  - Tiers (`perf/quality.ts`): auto pick = phones, tablets, Chromebooks (`CrOS`), <= 4 cores or <= 4 GB, software or mobile
    GPUs → low; strong desktop GPUs with 8+ cores → high; every other laptop → medium; xhigh only with `?quality=xhigh`.
    Each tier carries `post`, `ao`, `districtDistance`, `minScale`. `DynamicResolution` aims at 50-57 fps (drops 0.1 per slow
    second, raises 0.05 after 3 s at vsync); at its floor `QualityManager` steps one tier down live (shadow, post, DPR) and
    remembers it in `localStorage['mooblox-tier']` (never when `?quality=` is set). Tiers without post get the grade's
    vignette as a CSS overlay (`.mooblox-vignette`).
  - World: `scenery.ts` one group per district (base mesh, `detail` group, `minor` group; no duplicate LOD copy),
    `cullDistricts` hides districts past `districtDistance` (low 45, medium 150, high 260 m; overview shows all), detail past
    `DETAIL_DISTANCE`, minor past `MINOR_DISTANCE`. Low: baked vertex-colour water (`bakedWaterGeometry`, glow material),
    coarser island rims, props to 50 m. Water shader loop stops at the island count. Sky and water draw after opaque parts.
    Boats, buoys, ships, detail meshes and the Guide cast no shadow below high.
  - Assets: `node tools/pack-kit.mjs` packs `client/kit-src/<pack>/*.glb` (the 97 Kenney sources, moved out of `public/`) into
    `public/assets/kit.glb` (628 KB, meshopt, tangents dropped); `ModelLibrary` loads it once (MeshoptDecoder, quantized
    attributes back to Float32). `tools/footprints.mjs` and `bevel-kit.py` read `kit-src/`.
  - Perf gate: `node tools/perf.mjs [outdir] [--shapes ..] [--tiers low,medium] [--load] [--stills] [--gate]` builds the dev
    page, walks to the farthest plot (`?walk=far`), asserts low (Iris Xe 400x800 DPR 1, unthrottled since T1414: 58 fps, 40 draws, 80k tris,
    11 programs, no post) and medium (Iris Xe 1366: 58 fps, 60 draws) plus all-tier heap 150 MB, GPU estimate 200 MB, worst
    frame 50 ms, Fast 4G load 3 s / 3 MB, 20x30 within 1.5x demo. `npm run test:perf`; `npm run test:all` = vitest + gate.
    `npm test` stays vitest only while the gate is red (it would fail every parallel agent's unit run).
- T1367, 2026-10-24, optimisation round 2 (PROFILE.md "Round 2", compare `~/drop/T1366/index.html#round2`):
  - Streaming: `world/district-streamer.ts` (`DistrictStreamer`: `buildNear` = the area within 25 m of the spawn before
    the first frame, `pump` = nearest unbuilt district first in 4-8 ms slices per frame, frees past `drop`: low 70/100 m,
    medium 170/200 m, xhigh never; `pending` on `view.streaming`). `scenery.ts` `DistrictBuild` (sliced build, `unload`,
    per-district collider + bounds, triangle counts in `userData.tris`) + `buildGlow`; `player/composite-collider.ts`
    (island BVH + built districts; `view.collider` replaces `view.solids`). Gates, fence, props stay layout-driven.
  - `cullDistricts(..., budget)`: nearest first within `QUALITY[tier].sceneryTris` (low 55k, others uncapped).
  - Designer: `world/segment-index.ts` + plot `Occupancy` in `free()` (same output); surface classes only on xhigh.
  - Allocations: `kit.sceneryInstanced` and `world/depth-materials.ts` (instanced/skinned casters) end per-draw program
    switches; colliders, fence (`pushPoint`), inputs (`MutableInput`), camera `toWorld`, player tick, movers, culls and the
    frame gate reuse objects. `test/player/step-allocation.test.ts` heap-samples 20k steps: 0 B from `client/src`.
  - Perf gate: low = Iris Xe DPR 1 400x800 4x CPU (58 fps) + stress SwiftShader 6x (30 fps, worst frame 100 ms); stills
    wait for `streaming.pending === 0`. Gate 85 pass / 15 fail (medium big-course draws/tris, 20x30 heap/GPU/load, stress
    worst frames; causes and costs in PROFILE.md). vitest 35 files 187 tests.
- Gamification phase G3 (T1363 fixture, T1348-T1351), 2026-10-24, version 2026102411:
  - Fixture: `.research/testdata/rewards.php` (helpers in `lib.php`, shared with `setup.php`) builds `mooblox_rewards`
    (4 sections, 3 pages, 2 YouTube urls, 2 quizzes pass/fail, manual journal, course completion, badges Bookworm/Quiz
    champ/Helper, teacher `rewards_teacher`, kids `rewards_kid1..6`) and syncs XP; `rewards_reset.php` puts Mia back at 45 XP.
    Scripts need `lib.php`, so copy the dir into the installed plugin: `mfixture with 5.2 moodle/local/mooblox -- bash -c
    'cp -r <repo>/.research/testdata $MFIXTURE_DIR/testdata && cd ~/moodle-envs/5.2/www && mexec local/mooblox/testdata/rewards.php'`.
    Live e2e `node tools/moodle.mjs rewards [outdir]` (server loop over ajax, no HUD yet): 11/11 in 15 s.
  - Pure: `rewards\course_shape` (tracked cms per section, kind video/quiz/page/other, pass grade, earnable badges, course
    completion), `quest_generator` (`sec:<id>`, `mod:video|quiz|page`, `badge:<id>`, `course`; each quest's item is a crc32 pick
    per course from hats + outfits, unique in the course, named before it is done), `collectible_catalog` (`gem:<cmid>`,
    `crystal:<sectionid>`, `star:<sectionid>:<n>` 1 per 3 cms; restore remaps star keys too). A failed attempt counts as done.
  - Moodle: `moodle_course_shape` (modinfo + 4 queries), `summary` (get_rewards: one fact load shared with the sync, quest items
    granted on read), `collector::claim`, `wardrobe` (`local_mooblox_look` JSON {hat, outfit, pet}, set only by set_look).
    Externals `local_mooblox_get_rewards` / `claim_collectible` / `set_look` (ajax, write; errors `collectiblelocked`,
    `itemlocked`, `rewardsoff`).
  - Teacher: `rewards.php?id=` (moodleform: rewards, manual XP, learning days 1-5, class goal + target; goal off = target 0,
    automatic = null), cap `local/mooblox:managerewards`, "MOOBLOX rewards" in the course More menu; site settings
    `gamification` and `rewardsdefault` (course without a choice).
  - Client: `domain/rewards*.ts` (types, wire DTO, mapper + `assertRewardsDto` exact shape), `MoodleGateway.getRewards |
    claimCollectible | setLook` in Ajax and Fake; `test/fixtures/get_rewards_demo.json` captured from 5.2. Not wired to boot yet.
  - Tests: PHPUnit 77, Behat 4 scenarios, vitest +2 files (rewards 9 tests), `mci full` 15 ok 0 red 1 skip (mustache: no java).
- T1364, 2026-10-24, art direction rounds (bible `docs/ART-BIBLE.md`, compare page `~/drop/T1364/index.html`, log
  `~/agent-work/research/2026-10-24/T1364/ROUNDS.md`):
  - Round 1: `world/look.ts` CAMPUS = bible palette (trim, cliff bands, lavender rock, wall), hemisphere ground = shadow tint
    `#4B5A8C`, sky blended in sRGB without tone mapping (`kit.sky.toneMapped = false`), water shallow/mid/deep over 26 m.
    `world/landmarks/`: `shapes.ts` (faceted helpers: box, prism, bowl, gable, cone, dome, rock, disc; `alternate`, `bands`,
    `bakeAo`), `landmarks.ts` (art data: clock tower 16 m, library, science dome + rocket, stadium, theatre tent, lighthouse;
    ≤ 3k tris each, tested), `themes.ts` (`pickThemes`: dominant activity purpose per district, unused first; accent + corner
    clusters per theme). Designer: hub tower on its terrace with an avenue and lamp pair (`Dressing.focus`: the spawn camera
    faces it), district landmark on a terrace where the bridge points (grows with the island), roofs in the district accent,
    `Placement.bands` (banded cliffs), `Dressing.landmarks`. Scenery bakes AO at the base of solids. Hub plaza: radial paving,
    cream trims, round stepped spawn pad; lawns flat-coloured with a gradient (no studs; pads keep them).
  - Tiers: xhigh uses `standard` materials (no detail textures); medium `districtDistance` 110, `sceneryTris` 90k, props
    30/70 m, streaming keep/drop 125/150 m, rims 2.5 segments per metre; island land casts no shadow (all tiers).
  - `node tools/art-stills.mjs <dir> [--shapes demo,8x12] [--prefix after] [--video]`: overview 1366 + play 1366 (high),
    play 400 (low) JPEGs and a 12 s `walk.webm`. Round 1 gate 8 over budget (HEAD 17); medium draws/tris pass on all shapes.
  - Round 2: `world/recipes.ts` (art data: treeClump, gardenBed, rockGroup, readingNook; tested) stamped by the designer
    (`clusters`, `stamp`: one footprint per cluster, trunk-sized obstacles) instead of uniform scatter; raised 1 m lawns
    (`lawnTerraces`, `raisedLawn`: faceted banded sides, stone steps, a cluster on top) where an island has room; shore rock
    groups + one cove (sand bulge, reeds, lilies); path lamps in pairs. Gate 76 pass / 8 fail (same 8 as round 1).
  - Round 3 (game feel): `player/game-feel.ts` (pure: `accelerate`, `JumpGate` coyote 0.1 s + buffer 0.12 s, `squash`,
    `landing`, `stepPuffs`/`puffScale`, `zoom`, `damp`); `stepBody` now jumps whenever `input.jump` (the gate decides).
    `Player` eases velocity, squashes the avatar on landing, `onFeet` -> `player/dust.ts` (instanced puffs; off on low).
    `FollowCamera`: pitch 0.38 (drag tilts), wheel zoom, look-ahead, sight-line probes against `view.collider` (10 Hz,
    nearest 4.5 m). Prompt pops in; `PropsLayer.update` returns newly done props -> gold sparkles. `world/npc-schedule.ts`
    (walkers pause at path ends, players hop). Gate 78 pass / 6 fail.
  - Round 4: door props swing their leaf open at the player's activity (`PropShape.leaf` builder, `Parts.append` +
    `mesh(name, mat, tail)` -> `userData.head`: the body draws without the merged leaf only while it swings; `Prop.swing`,
    `PropsLayer.swing(nearId)`, `ActivityInteraction.nearId`). Creator kids: `CLOTH` in the bible palette, baked shade-tint AO
    in `character/mesh.ts`; NPC shirts in the same palette. Gate 76 pass / 8 fail under machine load.
  - Round 5 (atmosphere, owner: "a warm place, alive"): `world/sky.ts` `Sky` = gradient dome (zenith, upper, warm horizon,
    sun glow and disc, far sea below the horizon) + faceted drifting clouds (`world/sky-data.ts` `cloudPuffs`, pure, tested) in
    one mesh, one draw, one program, centred on the camera in the vertex shader; colours in `Look.sky` (`SkyScript`). The haze
    (`world/haze.ts`) now fades to `skyColour(view ray)` (shared `SKY_UNIFORMS`/`SKY_GLSL`), varying `vHazeWorld` (vec3; `vHazeXZ`
    kept as a define for `island-fade.ts`). Neutral tone mapping, sun `#FFE6BF` 2.8 at about 38 degrees, hemisphere `#DCE8F8`
    over `#8A7290` 1.45. `Stage.add` hides the island builder's static `clouds` mesh; `kit.sky` removed. Water sparkles twinkle
    on the sun side; gulls wheel over the player (eased camera centre). Xhigh: no GTAO, no bevelled kit (kit-hd assets now unused).
    Dev `?scene=shot&cam=hub|district|shore` (`boot/dev-shots.ts` `conceptShot`, the bible's concept cameras on any course);
    `tools/art-stills.mjs` renders them too (`--views` filter).
    Numbers: demo low 60 fps (clean A/B vs HEAD: +3.4k tris of clouds, programs 10 = 10, 1 draw fewer), xhigh 28 -> 56 fps;
    gate 76 pass / 8 fail under load 8-11 with T1369's WIP in the tree.
  - Round 6 (creator kids): `BoxPart.bevel` + `block()` = eight-sided blocks (28 tris) for every body block, shoe and skirt;
    `mesh.ts` `formShade` (each bone's block shades top to bottom, `FORM` 0.09); `outfit.ts` hems, cuffs, shorts turn-ups, hoodie
    hood, collar or scoop neck (`PROUD` 0.012); `face.ts` cheeks (`blush` tile, skin pulled to rose); `character/material.ts`
    `characterMaterial` = Lambert with the sun wrapped past the terminator (`WRAP` 0.55, own program key); `grid.html` and the
    creator preview use `CAMPUS` light + Neutral tone mapping (`?turn=<rad>`, `tools/characters.mjs --turn=`). 12 kids 12 draws,
    639 tris per kid. Dist not rebuilt in this round (T1369 work in progress in the tree).
  - Round 7 (surface detail + roundness, owner: "everything is plain"; "not everything needs to be rounded"): `world/surface-atlas.ts`
    paints one 14-layer greyscale `DataArrayTexture` at boot (512 px, 256 on low; grass, meadow flowers in alpha, foliage, wood
    planks, rock, shingles, plaster, brick, dirt pebbles, sand ripples, flagstones, cliff strata); `surfaces.ts` `Surface` gains
    sand/paving/meadow/cliff + `ATLAS_LAYERS` (metres per tile, strength). `material-kit.ts` `withAtlas` on plastic, scenery and
    sceneryInstanced (every tier): layer from a `surface` attribute, else from vertex colour + slope in the vertex shader;
    object-space planar mapping, multiplies the colour, fades 45-130 m. `IslandBuilder` tags land parts, rolls a grass lip on
    every rim, rounded pads, merges ground decals (meadows, dirt, puddles). `world/ground-scatter.ts` (pure `groundSpots`/`lawnTest`,
    cell-stable) fills one preallocated mesh of tufts + pebbles ahead of the camera (`life.ts`, 360 within 18 m; low 80/9 m).
    Kit: `blender -b -P tools/round-kit.py -- kit-src <dir>` then `node tools/pack-kit.mjs <dir>` (per-object soft/round/eaves/
    crisp rules, ART-BIBLE §5); `ModelLibrary` keeps the glb normals. Low: atlas `LinearMipmapNearest`, anisotropy 1; scatter
    uploads only the filled range (`addUpdateRange`). Gate 76 pass / 0 fail (baseline 75/1); low demo 22 -> 24 draws, 39k -> 48k
    tris, programs 11 = 11, 60 fps all shapes. Dist not rebuilt (T1369 WIP).
  - Round 8 (roofs + hero landmarks): `tools/round-kit.py` splits every house roof slope 3x3 and pushes it out at mid-slope,
    smooth-shaded (mansard roofs stay flat; kit 22.3k -> 23.9k tris). `landmarks.ts` heroes rebuilt with `lathe`/`hipRoof`
    (`shapes.ts`): tower (stepped plinth, arches, flared roof, vane), library (podium, stair, portico, pediment, ribbed dome),
    science (glass greenhouse, round-nosed rocket), stadium (canopy, gate), arts (bulging striped tent, valance), harbour
    (lighthouse gallery and dome, keeper's house); <= 3k tris each, merged into the district mesh (draws unchanged: overview 90,
    play 47, play-400 19). Gate 76 pass / 0 fail; low 60 fps all 4 shapes; demo low 24 draws, 47.5k tris.
  - Round 9 (framed spawn plaza, hub concept): `world/landmarks/plaza-frame.ts` (art data: `frameArcs` = ring minus entry
    openings cut into runs with walk-through gaps; `planterRun` = terracotta kerb, cream cap, soil, puffy 4-sided hedge blocks,
    flowers, cream end posts, one merged geometry; `runFootprint` cover for occupancy, `apart` for obstacles). `Designer.hub`
    -> `plazaFrame` (`FRAME` r 7.1-8.25, h 0.48; open 2.5 m each side of every walk and the tower avenue; lamp pair per entry
    replaces the gap lamps) and `plazaBenches` after the monument (benches inside the ring, `wall` 0.5). Spawn hub only (further
    plazas unchanged). Play 1366 47 -> 49 draws, low play-400 19 -> 20, demo low 46.7k tris; gate 76 pass / 0 fail.
  - Round 10 (designed island cliffs, overview/district/shore concepts): `world/cliff-wall.ts` (art data `CLIFF`; pure
    `cliffColumns` = columns filling the rim with 2-3 stacked slabs stepping out, notches, moss and toe picks; `cliffWall` =
    chamfered two-facet stone blocks in the cliff bands tagged `Surface.rock`, grass tongues following the facets, lavender toe
    rocks (some with a bush) returned apart). `Designer.islandCliff` replaces the kit cliff ring on every island rim (own seed per
    island; terraces keep `rimCliffs`); `shore` lays the toe rocks clear of bridges and docks. `MeshMerge` keeps surface ids once
    any part carries them (0 = colour + slope for the rest), `withSway` keeps `surface`, rich tiers tag only untagged parts.
    Dev `?scene=shot&cam=cliff` (sunlit hub rim from open water), `art-stills.mjs` view `cliff-1366`.
- Gamification phase G4 (T1352-T1355), 2026-10-24, no version bump (play.php + lang only):
  - Wiring: `boot/rewards.ts` `startRewards` (main.ts and the dev page `rewards.html` -> `boot/dev-rewards.ts`, query `?off`,
    `?xp=`, `?weeks=`, `?hat=`, `?pet=`, `?scene=hats`). Off = no HUD, no wardrobe tab, no hats or pets loaded.
  - HUD: `rewards/rewards-store.ts`, `ui/hud-model.ts` (level curve 25·n·(n+1), next quest = closest to done), `ui/hud-rewards.ts`
    (card under Book: level chip, XP bar, leaf weeks, quest line, pet badge on low tier).
  - Level-up: `rewards/level-up.ts` (peak level rose since the last read), `ui/level-up.ts` (confetti, card, "Try it on" opens
    the wardrobe; reduced motion: static card), `ui/chime.ts` (Web Audio, -12.7 dBFS peak), names `rewards/item-names.ts`.
  - Wardrobe: `ui/avatar-picker.ts` `CreatorTab` seam (`addTab`, `openTab`), `ui/wardrobe*.ts`. `player/attachments.ts`
    `Outfitter` (AvatarFactory decorator: hat Wearable on the head, outfit = clothes swap). Hats: `tools/hats.py` in Blender
    -> `cosmetics/hats.glb` (12, 2160 tris, CC0), `player/hats.ts`, new `mesh` Part kind.
  - Pet: `player/pet-steering.ts` (pure: follow point beside and behind, leader velocity fed forward, snap > 12 m),
    `player/pets.ts` (Kenney cube pet merged to 1 SkinnedMesh on its node rig, idle/walk/run), `player/pet.ts` (PetFollower,
    fed the avatar root; no world code). Tiers: none on low (HUD badge), no shadow on medium, shadow on high/xhigh.
  - Checks: `node tools/rewards.mjs hud|levelup|wardrobe|hats|pet [outdir]`; stills `~/drop/T1276/T1352..T1355/`. vitest 222,
    mci quick 6 ok 0 red 1 skip (phpunit: plugin not in a Moodle root).
- Gamification phase G5 (T1356-T1362), 2026-10-24, version 2026102412 (`db/caches.php` `classgoal`):
  - World data: `world/walk-grid.ts` (`WalkGrid`: walkable cells + BFS from the spawn, shared by tests and placement),
    `Dressing.occupancy` (`GroundQuery`), `Dressing.hall` (round lawn reserved on the spawn hub, r 3.6/3.1/2.6, nearest the
    landmark) and `Dressing.monument` (spot on the spawn plaza beside the avenue, away from the hall and bridge lines).
  - Collectibles: `world/collectibles.ts` (seeded per course + key, gems round their plot, crystal mid-district, stars anywhere
    reachable; tier caps 40/80/150/300 nearest within 40-120 m), `collectible-models.ts` (gem 32, crystal 90, star 20 tris),
    `collectible-layer.ts` (3 instanced draws, spin + bob in the vertex shader), `boot/collectibles.ts` (walk-through pickup ->
    `claim_collectible` -> album; `ui/collect-toast.ts`).
  - Book: `BookController.addPage` + tabs (`ui/book.ts` `bookTabs`); `ui/book-rewards*.ts` + `boot/book-pages.ts`: Quests,
    Collection (album per district, "?" slots), Trophies (badge shelf, cup fallback).
  - Trophy hall: `world/trophy-hall.ts` (designed pavilion: stepped dais, radial paving, 5 columns, teal lintel, star crest;
    gold/silver/bronze faceted pedestals per badge in a horseshoe, 9 max, then a "+N" plaque; none = one "?" pedestal),
    `world/trophy-atlas.ts` (one 1024 canvas: medallions + name strips + a white patch), `boot/trophy-hall.ts` (one mesh, one
    `paintedPlastic` material, static collider part via `CompositeCollider.addStatic`). Catalog trophies now `designed:pedestal-*`.
  - Server: `rewards\learning_weeks` (pure: weeks of >= `weekdays` days Mon-Sun in the user's tz, a freeze per 4 learning weeks,
    max 2, spent on a missed week, the current week never breaks, a break restarts at 1 with `welcomeback`), `rewards\class_goal`
    (weekly `cm complete` ledger rows of the course in server time, target max(5, round(0.6 x students x 2)) or the teacher's,
    hidden below 5 students (`moodle/course:isincompletionreports`), counts in MUC `classgoal` 5 min, reached -> one
    `local_mooblox_goal` row). `get_rewards` gains `weeks` {weeks, welcomeback} and `goal` {week (0 = none), target, progress,
    reached, timereached}; the HUD leaf reads them ("Welcome back!").
  - Monument + fireworks: `world/monument.ts` (stepped plinth, teal column, gold star; 10 lanterns light with the shared
    progress, a sunburst when reached; one draw), `world/fireworks.ts` (one Points draw, 600/1500/3000 sparks), `ui/goal-burst.ts`
    (CSS burst on low; reduced motion = toast only), `boot/class-goal.ts` (once per course week per browser:
    `localStorage['mooblox-goal-<courseid>']`). Hall and monument cast shadows on high only (xhigh doubles draws via GTAO).
  - Dev page: `rewards.html?collect=all&trophies=N&goal=P/T`. Checks: `node tools/rewards.mjs collect|book|hall|goal [outdir]`
    (9, 37, 12, 15 checks); stills `~/drop/T1276/T1357..T1362/`. Extras from the spawn (collectibles + hall + monument):
    low 5 draws / 2.5k tris / 2 programs, medium 5 / 2.6k / 2, high 7 / 4.8k / 2, xhigh 10 / 5.2k / 2 (fireworks +1 program
    while they fly). vitest 48 files 295 tests, PHPUnit 82, mci quick 7 ok 0 red. Bundle 280 KB gz (+12.6 KB).
- T1368, 2026-10-24, one mini island at a time (research + architecture `~/agent-work/research/2026-10-24/T1368/TRICKS.md`,
  compare `~/drop/T1368/index.html`, options `~/drop/T1368/options.html`):
  - `world/island-streamer.ts` `IslandStreamer` (pure): `islandGraph` (hubs then zones = district order; a bridge per zone to its
    anchor, plus plaza links). Current island = the circle (+2 m) the player stands in, kept on bridges and in the water; the
    island across a bridge builds within 20 m of its deck and draws within 2.5 m; `crossing()`; `metric` feeds `DistrictStreamer`
    (new `StreamMetric` strategy, default edge distance; `finishWanted` for teleports and the first frame).
  - `world/haze.ts`: `installHaze()` patches three's fog chunks: fog by horizontal distance from one shared centre (per pixel);
    `Haze` eases centre/radius (0.45 s) to the current island, along the bridge by crossing progress. Overview opens it to the extent.
  - `world/island-fade.ts`: screen-door cross-fade (`FADE` slots x, z, r, alpha) on `kit.scenery`/`sceneryInstanced`; fakes use
    the inverse. `world/far-view.ts` (`?far=`): `fog`, `full` (all bridge neighbours real), `silhouette` (default: biggest solids as
    boxes, houses with roofs, trees as cones, landmark tower; ring merged into one mesh, 2 new per frame), `impostor` (each island
    built in background slices, captured once into a 2048x1024 atlas, camera-facing cards); `deckGeometry` + `groundGeometry` =
    fake decks and lawn discs for every island (one `far-ground` mesh).
  - `IslandBuilder` keeps the merged land/tops (overview, collider) and adds per-island `island-land` groups (drawn while live);
    `buildGlow` is per district; props draw only on live islands; life instancing (flags, boats, buoys, animals, butterflies)
    packs only what `view.sees()` through the haze. `WorldView.follow(target)`, `far`, `island`, `sees`.
  - Tools: `node tools/near-island.mjs <dir> [--modes ..] [--shapes ..]` (options at one camera, `options.json` + JPEGs);
    `tools/perf.mjs --query k=v` appends to every page query.
- T1369, 2026-10-24, smooth streaming (evidence `~/drop/T1369/index.html`, data `~/agent-work/evidence/T1369/`):
  - Budgets (owner): memory = JS heap + GPU estimate <= 800 MB per shape in the gate, hard ceiling 1 GB; spend it on smoothness.
    Low (Iris Xe DPR 1, 4x CPU) worst frame <= 20 ms over the walk and its bridge crossing; stress (SwiftShader 6x) <= 100 ms,
    30 fps. Low programs 11 (was 10): the impostor card is the one program the silhouettes did not need.
  - `perf/frame-budget.ts` `FrameBudget`: one measured slice per frame for all background work (0.7 of the device's usual
    interval minus the frame's own work, halved after a late frame; late = past 1.25x the running average, so a 30 Hz device is
    not late every frame). `world/gpu-warmup.ts` `GpuWarmup`: uploads fresh meshes before they are seen (render with a hidden
    material into a 1x1 target), one mesh per budget slice.
  - `DistrictBuild`: one placement per slice, appended to its mesh as it is placed (`world/district-merge.ts` `MeshMerge`,
    `SolidsMerge`; surface ids kept on rich tiers); the collision BVH builds in `world/build.worker.ts` (`build-worker.ts`
    `WorkerTrees`, `MeshBVH.serialize`, transferred back; inline where there is no worker or after it failed); `finish()` reuses
    a build waiting on the worker. Meshes come in 1 MB chunks (one short upload each). `BvhCollider` reuses a ready `boundsTree`.
  - Impostor is the default far view (`?far=` keeps the others); captures reuse the canvas programs (`isXRRenderTarget`, sRGB
    atlas, the card decodes) and touch only the district's line to the scene. Impostor-built districts refresh the collider.
  - `QualityManager`: resizes only when dynamic resolution moves; software GL starts at the scale floor.
  - Tools: `node tools/crossing.mjs <out.json> [--shapes] [--rigs low,stress,medium,high] [--query] [--walk]`: per-frame times of one
    bridge crossing (pump, render, off-screen renders, uploads, links).
  - Gate (quiet machine): 73 pass, 3 fail (stress demo fps 27, worst 300 ms; stress 1x2 worst 233 ms). Low green on all shapes.
    Open: stress keeps one 230-430 ms frame when the deck safety net finishes the island across inline (fix: placement prep in
    the worker); on high, impostor captures cost single 50-280 ms frames (16.8-33 ms with `?far=silhouette`).
- T1371, 2026-10-24/25, smooth crossings rounds (log `~/agent-work/research/2026-10-24/T1371/ROUNDS.md`, data `~/agent-work/evidence/T1371/`):
  - Neighbour islands are built on landing and stay resident; placement prep runs in the build worker (`district-prep.ts`), models go
    to the worker once at boot (one `models` message). Impostor captures are sliced (2 chunks per frame) from light capture builds
    (no solids, no minor dressing); software GL defaults to silhouettes (captures cost SwiftShader 100+ ms).
  - Props: `updateMatrixWorld` only on visible children. Dynamic resolution ignores the slowest 5% of each window (no resize on a
    hitch). Stage asks for `PCFShadowMap` (r186 drops PCFSoft at the first shadow render and relinks); post tiers compile every
    material (hidden too) at boot for the post target and the captures' canvas state: 0 program links after ready on high.
  - Name signs are lazy (`CanvasSignPainter(changed, lazy)`, `want`/`release`/`forget`, `step(budget)`): a canvas exists only within
    near+15 m of showing, freed past near+30 m (600 signs were 337 MB). The colour grade runs inside the output pass (`gradedOutput`).
  - Perf tools: stress pages start after 45 s idle (back-to-back SwiftShader runs hit the host power limit: 200 ms stalls).
  - Gate 76/0. Crossing worst ms demo/1x2/8x12/20x30: stress 100/183/350/350 -> 83/50/50/50; low, medium 16.8 all; high 20x30 16.8-33
    (GPU-bound on Iris Xe: GPU med 12-14, p90 15-18 ms). Memory 20x30 medium 781 -> 390 MB, low 690 -> 366 MB.
- T1372, 2026-10-24, animation polish rounds (log `~/agent-work/research/2026-10-24/T1372/ROUNDS.md`, page `~/drop/T1372/index.html`):
  - Round 1: `player/motion.ts` = procedural layer as data + one kernel (`motionState(seed)` Float64Array, `stepMotion`: no calls,
    0 B per frame): per-kid clip phase and ±8% rate, stride rate from ground speed (0.55-1.3), idle glances (8 looks per kid, quick
    turn then hold) and breathing, run lean 0.2 rad with head counter-tilt, bank into turns (max 0.16 rad). `Avatar` restores torso and
    head before the mixer, then adds the layer (`Layered`); `setMotion(speed, turnRate)` (NaN = as authored; NPCs leave it).
    `game-feel.ts` `stretch` (take-off, 0.2 s, +14%). 20 kids +0.031 ms/frame at 4x CPU; capture tool
    `~/agent-work/research/2026-10-24/T1372/tools/anim-capture.mjs <outdir>` (cost, crowd + play webm, stills).
  - Round 2: `FollowCamera` goal rides the probed sight line (it used to sit below it), pulls in at once and clamps the lagging
    camera to the clear reach, nearest 2.2 m, ignores thin occluders (a parallel line 1.2 m to either side clear all the way),
    pushes itself 0.25 m out of anything every frame. `player/layered.ts` (Layered, shared). `player/pet-motion.ts` = pet layer
    as data + one kernel (`petMotionState`, inputs in slots incl. `P.dt`, `stepPetMotion(m)`): lean/brake spring, bank, landing
    squash, idle looks (owner, ahead, sniff), tail wag + turn swing, penguin wing flaps; `PetModel` layers `body`, `tail`,
    `wing-*` nodes, `setMotion(speed, yaw, y, toOwner)` from `PetFollower`. `motion.ts` push spring (accel 0.004 rad per m/s²,
    max 0.2). Heap tests bound bytes per update (< 1 B). Tools: `T1372/tools/{pet-capture,tree-replay,tree-probe,cam-probe}.mjs`.
- T1373, 2026-10-24, load and warm-up rounds (log `~/agent-work/research/2026-10-24/T1373/ROUNDS.md`, page `~/drop/T1373/index.html`):
  - Round 1: Apache (Debian defaults) gzips JS but not .glb. `vite.config.ts` plugin writes `assets/<m>.gz` for `boot/boot-assets.ts`
    `BOOT_MODELS` (kit.glb, kenney-blocky.glb); `boot/asset-preload.ts` `preloadAssets` fetches them first thing in every boot root
    (main, dev, dev-rewards), inflates with DecompressionStream (or takes a server-inflated glb), and maps the urls to blobs on
    three's `DefaultLoadingManager`; no .gz = the old path. Fast 4G cold 975 -> 644 KB, demo 2.04 -> 1.65 s, 20x30 2.70 -> 2.28 s.
    `node tools/load-probe.mjs [out.json] [--shapes] [--tier] [--runs]`: cold + warm ms to playable, KB by kind, long tasks.
- T1364 rounds 11-24, 2026-10-25 (art; log `~/agent-work/research/2026-10-24/T1364/ROUNDS.md`, stills `~/drop/T1364/r15`-`r24`): terraced raised
  lawns (`cliff-wall.ts` CLIFF/TERRACE_CLIFF, `dressing.ts` terraceSides, LAWNS/LAWN_FOOT), broad shelves (`world/shelf.ts`, Designer.shelf/shelfTop),
  pale distant sea (Look.sky.seaHorizon/sea authored pre-tone-map, red >= 0x45; distance air term in `water.ts`), solid far islands + tiered spawn
  fountain (`landmarks/fountain.ts`; `Dressing.start` replaces layout.spawn), wayside stops (`path-stops.ts`, SIGHT_IDS mirrors life.ts SIGHTS),
  cumulus clouds (`sky-data.ts`; `Sky.overview()` follows the map camera and sets the draw range), sea cloud shadows (`cloud-shadows.ts` + water.ts),
  district garden rooms (`landmarks/garden-room.ts`; designWorld +30%, 8x12 ~185 ms at load only), stalls block the walk grid, activity props rebuilt
  (`world/props/`, <= 1.3k tris each), low sky/ships trim (crossing 87.7k -> 78.9k tris), raised kerbs (`landmarks/kerb.ts`, detail dressing), soft
  meadow lawns (#A1C270/#71A35F). Low crossing 78.3k tris (< 80k), spawn 53.7k, plot 58.0k; low GPU 60 fps; stress median demo 54, 8x12 59; vitest
  world 274. Open: 55k sceneryTris cap never binds (lane P), hub sky ~28% vs concept 40%, 1366 game camera can land inside a bridge, 8x12 walk=far
  autopilot stops at its first bridge.
- T1371 rounds 10-14, 2026-10-25 (streaming perf; log `~/agent-work/research/2026-10-24/T1371/ROUNDS.md`, data `~/agent-work/evidence/T1371/`):
  GlowPass skips bloom's full-res additive blend (high GPU median 11.3-15.2 -> 8.1-8.5 ms); district chunks welded in the build worker
  (`chunk-weld.ts`, vertices x0.37-0.39, 16-bit index, upload ~-57%); `?walk=tour` multi-bridge walk (`world/walk-tour.ts`, `tools/crossing.mjs`,
  6 crossings on 8x12/20x30). Tour baseline crossing frames > 20 ms / worst ms: low 8x12 0/16.8, 20x30 1/33.4; stress 209/150, 239/183; high 20x30
  9/33.4. Rejected with data: 3*16384 chunks, CPU sign canvases, spatial/compact chunk order, per-chunk AABB culling, software sceneryTris 30k.
  Open: stress (SwiftShader) cost is steady GPU, 22-25 ms per low frame (scenery 10-14 ms); next lever needs >= 30% less GPU per software frame.
- T1372 rounds 3-18, 2026-10-25 (animation; log `~/agent-work/research/2026-10-24/T1372/ROUNDS.md`, page `~/drop/T1372/index.html`): look-at,
  head leads turns, landing dip (R3); idle acts (`player/idle-acts.ts`) + NPC greeting wave (R4); emotes on keys 1-5 (`InputState.emote`,
  `Avatar.emote`) + fall state (R5); sitting (`sit`, SEAT 0.8, paired NPC bench/stool hangouts) (R6); NPC routines (`world/npc-schedule.ts`
  walkerRoute/strollRoute/routeAt, `Avatar.gaze`, crowd `ROLES` in life.ts) (R7-R8); critters react (`world/critter-react.ts` reactStep, keepClear,
  collider push-out) (R9-R11); Guide `talk` clip (R11); cloth flags (`world/flag-cloth.ts`, swayMaterial wave) (R12); pets sit/doze, heap-test flake
  fix (60k warm steps, 30 s timeout) (R13); follow camera: soft-capped look-ahead, narrow-view yaw swing, pulled-in scaling, glide pull-in PULL_IN 20/s,
  predictive probe LEAD 0.15 s, PULL_STEP 1.6 m (R14-R18); see-through characters (`player/fade.ts` seeThrough, dither on uFade) (R16). Player CPU 6x
  400x800 ~0.75 ms (budget 1.5), 0 B/frame, draws ~48, programs 28; camera jumps > 2.5 m 0, within 2 m 0. Open: follow() ~12 B/frame in wall-check
  rays, chest-only blocks by thin posts, banner/fountain sway (district-prep), no wade-able shore, touch emote buttons, island-rim fall.
- T1373 rounds 2-14, 2026-10-25 (load, warm-up, pacing; log `~/agent-work/research/2026-10-24/T1373/ROUNDS.md`): `tools/hitch-probe.mjs`; creator
  preview context made at boot and kept (first wardrobe open 50 -> 16.8 ms); `QualityManager(stage, tier, remember, software, work, timer, budget)`:
  frameWork CPU-bound detection (R4), `perf/gpu-timer.ts` GPU-timed dynamic resolution (R5), hysteresis (30-window raise hold, 2 resizes/min cap) (R6),
  whole-tier step-down at the GPU floor, asked tiers too (R7), `pixelBudget`/`startScale` + localStorage `mooblox-pixels` (R8: high-1920 first-5 s
  worst 416 -> 33 ms), `scaleFloor` 0.5 for big canvases + `Stage.warmScreen` (R9); `tools/pacing-probe.mjs`, `tools/stress-start.mjs` (removed T1414); perf.mjs
  cold first-visit run (not gated, R12) and stress worst gated on the median of 3 runs (R14; gate 5.5 -> 12.6 min). Last gate 74/2 (stress demo
  133.3, 1x2 150 ms, budget 100). Open (owner decision): soft-rig worst-frame budget vs SwiftShader first-visit and random 83-200 ms frames.
- T1374 rounds 1-21, 2026-10-24/25 (asset detail; log `~/agent-work/research/2026-10-24/T1374/ROUNDS.md`, stills `~/drop/T1374/`):
  `tools/detail-kit.py` (props, doors, stalls, lamps, fences, signs, leaf clumps, moss, fountains, stumps, campfire, tents, grass, dock, bridge planks,
  masonry walls + quoins, iron lamps, planter boxes, lavender rocks; caps house 3.3k, stall 920 tris; kit 640 -> 882 KB); surface atlas 18 layers
  (bark, hedge, wear, floor setts 16, cloth 17, lawn tone + clumps, sand ripples); grain axis on bridge/dock/bench tops (`surfaces.ts` grainAxis); kit
  surface audit (`kit-materials.ts`, `surface-audit.ts`, `tools/kit-bake.ts`, `tools/surface-audit.mjs`, test) tags every kit vertex by family at
  bake (535 flagged parts -> 0); house E runaway vertex fixed. Draws/programs unchanged (demo low 21/11), low 60 fps. Notes: districts merge in
  8192-tri chunks (CHUNK_VERTICES; check per-district chunk counts before adding tris); detail-kit.py output is not byte-deterministic.
  Open: terrain parts untagged (26.2k tris on the colour guess, lane A).
- T1377, 2026-10-26, version 2026102600 (T1376 e2e bugs 1-7; matrix `~/agent-work/research/2026-10-26/T1377/matrix.csv`, pre/post `~/drop/T1377/`):
  - Subsections: `world_builder` sends a delegated section's cms right after its subsection cm in the parent zone; a restricted
    one is a locked cm with its reason and no contents; a hidden one is left out. Tests `tests/local/world_builder_subsection_test.php`.
  - Completion: get_world `done` = `cm_completion_details::is_overall_complete()`; client `isDone` counts state 3 only with `done`
    (a failed attempt on a grade-only quiz). "Pass every quiz" counts only `completionpassgrade` quizzes (`moodle_course_shape`).
  - WebGL: `ui/world-fallback.ts` card (kid text, course link target _top, Try again) when boot fails or the context stays lost 5 s
    (`world/context-watch.ts`); on restore `startWorld` rebuilds the scenery (chunks drop CPU arrays after upload). One-time 2D
    atlases (face, trophy, spark, sign icons) use `willReadFrequently` CPU canvases so a GPU reset does not wipe them.
  - YouTube context loss (bug 3) is Chrome hardware video decode resetting the GPU process (Iris Xe headless, ANGLE Vulkan and GL;
    0 losses with `--disable-accelerated-video-decode`); not stoppable from the page, so the world recovers or shows the card.
  - HUD hides with no quests and no XP (free-browse); quest row hides when empty. `window.mooblox` is a live view (`boot/live-handle.ts`),
    not a spread, so `props` follows rebuilds. Framed manual-completion pages hide Moodle's header tick (`hook_callbacks`): the
    embedded layout has no page heading for its reactive init. Runner: `client/tools/e2e-{build.sh,courses.mjs,report.mjs}`;
    the S3/M1 quiz confirm-dialog click timeout is a runner flake, also on c0a5174.
  - Perf gate vs c0a5174 in one lock: same 6 SwiftShader-stress misses on both (host state; demo 26 vs 28 fps), GPU rigs equal (low/medium
    60 fps, worst 16.8 ms, draws/programs unchanged); PHPUnit 88 ok, mci full 15 ok 0 red, vitest 521 ok.
- T1379, 2026-10-26, versions 2026102601 / 2026102603 (owner play-test flaws 3, 6, 6b; Ctrl -> held Tab by the owner; evidence `~/drop/T1379/index.html`):
  - PC mouse-look: `player/look-mode.ts` (`LookModel`, pure: off / locked / free = Tab held / held = panel open) + `player/mouse-look.ts`
    (Pointer Lock adapter: a mouse click on the canvas locks, `movementX/Y` -> `FollowCamera.turn`, moves over 250 px dropped as
    glitches, refusal/Esc/blur -> off, Tab down unlocks, Tab up relocks; Tab's focus move is prevented outside panels, panels keep Tab) + `ui/look-tip.ts` (corner tip, centred under the prompt
    below 1000 px; lang `look_click|look_ctrl|look_release`). Only with `(any-pointer: fine)`; mouse drags no longer turn the camera
    there (`FollowCamera.mouseDrags`), touch drags still do; locked mouse-look ends the narrow-view swing (`manual`).
    `FrameGate.onPause` tells it a panel opened (cursor free) or closed (relocks inside the close click).
  - Guide "Show me" walks: `world/plot-route.ts` (`plotRoute` = `walkPath` over `WalkGrid` to 1.6 m in front of the prop, then a
    step towards it; null -> teleport fallback) + `player/guided-walk.ts` (`GuidedWalk` decorates the combined input: steers the
    route camera-relative, sidesteps when stuck, gives up after 8 s, any stick input cancels; `FollowCamera.behind` swings the
    camera behind the run, held off 1.5 s after a mouse turn). `startPlayer` returns `PlayerRig` (`guided`, `mouseLook`);
    `walkToPlot` in app.ts, used by the Guide and the Book's "Go there" (`goToPlot` = teleport fallback only).
  - Checks: `node tools/mouselook.mjs <dir> [--pre]` 12/12 (look, Tab, panel, Book walk, walk speed <= 14 m/s, arrival, cancel; videos);
    `tools/guide.mjs` 5/5, `tools/book.mjs` waits for the walk; vitest +2 files. Perf demo vs HEAD in one lock: low 60 fps / 16.8 ms, draws 21 = 21, programs 11 = 11;
    same SwiftShader stress misses on both.
- T1385, 2026-10-26, version 2026102606 (play-test round 2 item 1, full sound audit; table with play buttons `~/drop/T1385/index.html`):
  - `audio/ambience.ts` `Ambience` (current island only): looped `bed-shore` panned to the nearest rim point, level `shoreLevel` over the
    last 26 m; `bed-birds` inland (x0.4 by the sea); `CALLERS` dogs bark / cats meow / ducks quack from their critter spot now and then
    (pause ranges, hearing radius), gulls over the water and breaking waves near the rim. `AudioEngine.playAt` (linear PannerNode per voice,
    logged `call` events `bark@x,z`), `load(stem)` (beds load after unlock).
  - New one-shots (`sounds.ts`): bump (`onFeet` n 2), emote (`Player.onEmote`), click (any button in the canvas host), page (book tabs),
    equip (wardrobe items), book (panel with the Book), prompt (activity prompt shows), gem/crystal/star (`CollectiblesRuntime.onPick`,
    the moment of the walk-through), goal (`ClassGoalRuntime.shows` rises). `SoundDeps.collectibles`/`goal` getters (rewards start late).
  - Assets: Kenney interface/impact/RPG/jingles picks + OpenGameArt CC0 nature (dog barking mono, gulls, meows, waves, Vistula shore,
    isaiah658 birds) in `.research/assets-raw/audio/oga-nature/`; quacks synthesised by ffmpeg `aevalsrc` in `intake-audio.mjs`; nature
    peaks to -1 dBFS, beds -20 LUFS with a 2 s crossfaded loop seam. 130 files 3.63 MB (test cap 5 MB).
  - `tools/sound.mjs` adds birds bed, emote, Book click/open/page, pickup, prompt, dog bark, shore bed + wave + gull, levels of every new file.
    Gaps left (audit): firework pops, NPC kid voices, pet sounds, door/gate creaks, campfire crackle.
- T1381, 2026-10-26, version 2026102605 (owner play-test flaw 5, sound; evidence `~/drop/T1381/index.html`):
  - `client/src/audio/`: `sounds.ts` (SFX table, gains, `musicFor`), `engine.ts` (`AudioEngine`: master <- sfx + music buses,
    context made on the first pointerdown/keydown/touchend, decoded SFX with pitch spread and rate limits, `log` ring of 200
    events for headless checks), `music.ts` (two HTMLAudio decks, 3 s crossfade per island), `water.ts` (procedural fountain water,
    PannerNode at the nearest fountain within 26 m), `cues.ts` (`Footfall` distance-paced steps and landings, completion/XP/level-up
    cues, `mixGains`), `surface.ts` (bridges wood, plazas and paths stone, else grass), `settings.ts`. Wiring `boot/sound.ts`
    (`startSound`), HUD `ui/sound-control.ts` (top-centre button + popover, M key); `window.mooblox.sound`.
  - Mix: master = volume^2, 0 when off, video panel open or tab hidden; music x0.45 while another panel is open. Per-user
    preference `local_mooblox_sound` (`on70` default, `off40`), via play.php config `sound`, privacy provider exports/deletes it.
    LevelUpMoment's own chime is off (`chime: false`); the engine plays the level-up jingle.
  - Assets: Kenney CC0 (impact, interface, RPG, music jingles) + OpenGameArt CC0 loops (cynicmusic song17, Kistol Bluebonnet/Catmint);
    `node tools/intake-audio.mjs ../.research/assets-raw/audio` -> `public/assets/audio` 58 files Opus + AAC, 2.98 MB (test caps 3 MiB).
  - Check `node tools/sound.mjs <dir> [--dev]` (muted headless: unlock, music, fountain, steps, jump/land, mute, panels, video,
    crossfade, saved pref, OfflineAudioContext levels <= -12 dBFS, HUD control at 5 widths). Never play sound on this machine.
- T1380, 2026-10-26, version 2026102604, living props (play-test flaw 8; audit + pre/post videos `~/drop/T1380/index.html`):
  - `world/water-motion.ts`: water codes in the scenery `sway` attribute past wind (0-1.5) and cloth (< 0): RIPPLE 2 + metres from
    where rings start, STREAM 8 + fraction along the flow, SPLASH 10 + crown height; `rippleCode`/`streamCode`/`splashCode`,
    `aimRipples` (re-centres a placed model's pools), `kitPools` (kit fountain water rebuilt as radial fans at bake), and the
    `WATER_VERTEX`/`WATER_FRAGMENT` GLSL. `swayMaterial` adds it on every tier but low (key `mooblox-sway-water`; wind clamps
    `sway < 1.75`); foam adds a little emissive. No new draw or program; districts off the current island are hidden anyway.
  - `withSway` keeps a builder's own `sway` codes. Spawn fountain (`landmarks/fountain.ts`): pools = fan + ring at the stream
    landing radius, coded streams and jet, 14 foam mounds; its water is not solid (`dressing.ts`). Kit fountains ripple
    (`model-library.ts`), banners swing (`flag-cloth.ts` `hangingCloth`, wind weights by depth below the cloth top).
  - Not done (audit): stall awnings, playground swings/seesaw, lily pads, ember/lantern flicker. Gate A/B vs HEAD (other lanes'
    perf runs in parallel): low/medium GPU 60 = 60 fps, draws/programs equal; same SwiftShader stress worst-frame misses.
- T1388, 2026-10-26, version 2026102607, houses and animals (play-test round 2 items 5, 6, 10; pre/post `~/drop/T1388/index.html`):
  - `world/house-detail.ts` `furnishHouse` runs on every `suburb/building-*` at bake (`ModelLibrary.load` and Node `tools/kit-bake.ts`,
    before `tagModel`): a side whose door parts span < 0.7 of the 0.14 doorway is an open doorway (the kit's back doors, a hole
    through the house): its door, door-seam and doorway seam/glass triangles go, `house-door.ts` `closedDoor` adds a painted leaf
    (5 paints) with raised panels, a lit four-pane window and a brass knob. Every 2-triangle blue pane becomes a room
    (`window-room.ts`): an inset box (wallpaper, wood floor, ceiling, side walls, gain 1.35 so it stays warm in the house's
    shadow), one of 4 furniture sets (floor lamp + books, picture + sofa + table lamp, bookcase + pendant, armchair + sconce +
    heart) with a lamp at gain 2.2, curtains and valance; attic slits get a pendant glow. Seeded per window. `tri-sink.ts`
    (`WallFrame`, `TriSink` rect/card/block, `rebuild`). Material `interior` → smooth family (`kit-materials.ts`). No green
    interior colours: `district-prep` `repaintRoof` would turn them into the roof colour. No new draw, material or program.
  - `world/critter-models.ts` (out of `life.ts`): duck, cat, dog with the kid face (ink eyes, white highlight, rosy cheeks) and
    markings (cat: pink-lined ears, cream muzzle, stripes, white paws and tail tip; dog: floppy ears, tan muzzle, nose, tongue,
    eye patch, back patch, red collar + tag; duck: neck ring, grey wings with a blue flash). Gulls and butterflies unchanged.
  - Tests: `house-detail.test.ts` (rays through every doorway grid hit within 0.03 of the wall; panes became rooms; no
    repaint-green), `critter-models.test.ts`. Stills: `node tools/critter-stills.mjs <dir> [--kinds] [--query shape=8x12]`
    (camera follows the first visible instance). Perf gate GPU all PASS; SwiftShader stress misses as at HEAD (A/B 17/27 vs 12/18 fps).
- T1387, 2026-10-26, version 2026102608, water glint, smoke, chimneys, campfires (play-test round 2 items 7, 8, 12; pre/post `~/drop/T1387/index.html`):
  - Water (`water.ts`): the old glint `pow(h.y + noise, 900)` overflowed past 1 and the high tier's bloom made a white blob; now a weak
    lobe plus small wind-drifting sparkle cells, every water pixel clamped to `WATER_MAX` 1.3 (bloom threshold 1.4).
  - `world/smoke.ts` `Smoke`: one InstancedMesh of smooth Lambert puffs (per-instance `aFade`, soft silhouette) for every
    `dressing.smoke` source (`SmokeSource` kind chimney | campfire); grow, rise, drift with `WIND`, fade; 6/9/10 puffs per source, none on low.
  - `world/chimney.ts`: per kit house type a stack (path colour), cream cap and dark pot on a roof slope (SPOTS from roof raycasts),
    merged into terrain by `dressing.ts` `building()`; 40 % of houses smoke (same random sequence as before).
  - `world/campfire.ts` `Campfires`: 4 flickering flame tongues + embers rewritten each frame into one dynamic mesh on `kit.glow`
    (no new program), additive ground glow (InstancedMesh, off low); fires and smoke live in `life.ts`'s non-low block,
    `precompile` warms only the tier's post variant.
  - Crackle: `bed-fire` loop panned to the nearest campfire on the current island + random `crackle-0..3` pops (`ambience.ts`
    `setFires`, CALLERS.fire); CC0 PagDev fireplace loop + AntumDeluge crackle (`intake-audio.mjs` takes stem prefixes to refresh
    only those). `tools/sound.mjs` checks it muted (`MOOBLOX_QUERY=shape=8x12`). Perf: low draws/programs equal to HEAD;
    medium +1-2 draws and programs; GPU 60 fps everywhere.
- T1386, 2026-10-26, version 2026102609, stairs, kerbs, tent, sign, stair and rock collisions (play-test round 2 items 3, 4, 9, 11, 13, 14; pre/post `~/drop/T1386/index.html`):
  - `world/stair.ts`: a flight is one closed stepped prism (`stairFlight`, sides edge to edge, no z-fight) plus piers; `dressing.ts`
    lays stairs only from a low walkable cell up to a high one, facing the approach, with 1.5 m clear landings (`stairFits`,
    `layStair`); `dressing.stairs` feeds the collider (walkable steps, solid sides) and rocks over 0.3 m get colliders.
    Test `stairs.test.ts`: 7 worlds, 0 wrong-facing, the kid walks every flight up and down, never sinks > 0.1 m into a stair or rock.
  - Kerbs (`landmarks/kerb.ts`): ring walks paint one `ringBand`; kerbs are `kerbArc` sweeps (pieces <= 0.3 m) that open only at
    the entry walk; entry kerbs stop at the ring kerbs. `dressing.kerbs` lists every piece; `kerb.test.ts`: 0 gaps, overlaps, crossings.
  - `world/model-seal.ts` `sealedPlacement` (used by `district-prep` and `surface-audit`): coplanar same-facing faces lift in
    layers (6 mm per scale band, smaller on top) and open sheets whose back shows from above ground get reversed twins
    (not houses or sway foliage; `userData.twins`). Tent see-through rays 209 -> 1 (`model-seal.test.ts`); `coplanar.test.ts`
    covers every placed prop. Perf: GPU 60 fps everywhere, SwiftShader stress misses as at HEAD.
- T1389, 2026-10-26, version 2026102612, flicker, floating and overlapping props, patchy grass (play-test round 3 items 1, 1b, 3, 4, 5, 6; pre/post `~/drop/T1389/index.html`):
  - `coplanar.test.ts` audits every terrain surface kind (lawn, paths, stairs and piers, cliffs, beaches, decals, landmark parts)
    on demo, 3,0,5 and 8x12: fights 513 / 475 / 890 -> 0. Fixes: stair piers lift `PIER_LIFT` and raised lawn walls leave
    `PIER_SIDE` round their pier, terrace cliffs and island cliffs sit on separate 5 mm levels, landmark parts are sealed
    (`sealParts`), shelf rims and cove crescents no longer meet lawn at the same height.
  - `placement.test.ts` (BVH rays and mesh-mesh tests on the built island): floating props, flags and landmark rims 11 -> 0,
    prop-prop intersections 19 -> 0. `dressing.ts` `model()` rejects a non-deck prop unless the ground under its footprint holds
    it (`supported`: island circles, or a shelf/terrace/raised lawn at its height via `levels`; trees need only `TRUNK`) and
    unless its reach circle and height span clear every prop of another cluster (`clashes`, per island `props`); `attached()`
    lists the designed contacts (path stones, rock+rock, lily+lily, crop+crop, same-kind decks, bridges, hedges, fences).
    Wayside stops land only where their sight props fit (`sightFits`). Landmarks carry `reach` (true ground reach incl. flag
    bases); `HERO_REACH`/`HERO_TOP` keep heroes on their terrace. Stall banner moved clear of the awning.
  - `world/lawn-colour.ts`: `lawnColour` (the lawn gradient), `softBlob` (eased rim, no straight edges), `fadeBlob` (vertex
    colour from the lawn at the rim to a shade at the centre). Meadow decals and cluster patches use them, so they blend into
    the lawn in its own hue. Perf: draws and programs equal or fewer, tris +0.2-6 % (softer decal rims); 3 low A/B pairs:
    GPU 58-60 fps both, SwiftShader stress misses as at HEAD.
- T1390, 2026-10-26, version 2026102610, boats bow first, real trophies, earned moment (play-test round 3 items 2, 7; pre/post `~/drop/T1390/index.html`):
  - `world/sail-path.ts` `sailPose` (pure: position + yaw on the circle, bow = local +z along the velocity); `life.ts` ships use it
    (they sailed stern first). `sail-path.test.ts` checks heading vs finite-difference velocity both ways; `node tools/ships.mjs <dir>`.
  - `world/trophy-cup.ts` (art data: gold loving cup, silver lidded goblet, bronze star statue; badge medallion spot per design),
    `trophy-hall.ts` plinths (cream octagon, metal band) and plaques; every vertex carries `shine` (1 = metal);
    `world/trophy-shine.ts` `withShine` patches the hall's `paintedPlastic` (sky reflection, sun highlight, rim, time glint):
    still one draw, one program; full hall 2.3k tris.
  - Earned moment: `rewards/new-badges.ts` (`localStorage['mooblox-badges-<userid>-<courseid>']`; no record = badges issued in the last
    7 days), `ui/badge-moment.ts` (queued cards, gold cup with the badge image, rays, confetti from `ui/confetti.ts`), fanfare
    `fanfare` (Kenney Music Jingles SAX07, CC0) via `BadgeMoment.onShow`; on page load the card waits for the first key or tap.
    play.php config gains `userid` and string `badge_earned`. Checks `node tools/rewards.mjs earn [dir]` (5 widths, fanfare, first
    visit, reload), hall `rewards.mjs hall` (close-up still). Dev `rewards.html?earn` (badge arrives after 2.5 s), `?fresh`.
- T1394, 2026-10-26, version 2026102614, hallway bridges: islands build during the walk and switch on in the haze (FLAWS3 item 8;
  pre/post crossing videos `~/drop/T1394/index.html`):
  - Step 0: the T1389 20x30 low worst-frame regression (33 -> 67 ms) did not reproduce: 3 alternating A/B pairs, median 33.2 (0d6f41c)
    vs 33.3 (3e13a08). Island-change spikes came from `WorkerPrep` posting a whole district (structured clone: 756 of 818 ms of
    `pump` in a 20x30 low CPU profile).
  - `world/hallway.ts`: `HallwayLog` (background build times, inline safety-net builds, fog at each island's switch-on; pops =
    inline + switch-ons under `POP_FOG` 0.8), `hallwayLength` (run speed x (worst low build `LOW_BUILD_S` 1.9 s + 1 s)),
    `hiddenLength` (bridge that puts the island across at fog 0.8 in `HAZE_BAND`), `HALLWAY` = 38 m = `island-layout`
    `MIN_BRIDGE` (was 6). Layout: `PLAZA_TRIES` (zones open a new plaza further along when one is full), hub bridges at least
    `BRIDGE_ANGLE` 0.5 rad apart. Bridges carry lanterns every 9 m (`dressing.ts`); `SHELF_RIM` cliffs drop their tongues
    (`CliffSize.tongues`, seeds kept) that fought the shelf lip on the longer layouts. No curve: streamer, haze and walk grid use
    straight decks.
  - `app.ts`: an island's real content (land, district, glow, props) switches on only when live and built (`shows`); the haze holds
    the far end until the island across is built; the safety net finishes only the island the kid stands on (was: at the deck).
    `WorldView.hallway` is the log; `haze.ts` `fogAt`.
  - Build worker: `DistrictPrepper.prepParts` posts a district in 128 KB / 200-placement `part` messages, one per slice
    (`build.worker.ts` reassembles; stale parts dropped). Low `pump` peak 36.3 -> 7.6 ms (budget 4 ms; one indivisible step).
  - Low rig (Iris Xe 400x800 4x CPU) pre -> post, demo / 3,0,5 / 8x12 / 20x30: pops 1/3/5/5 -> 0/0/0/0, inline builds 0 -> 0,
    worst frame 33.3/16.8/49.9/50 -> 33.4/16.8/33.4/33.4, frames over 20 ms in 20x30 17 -> 5.
  - Tools: `tools/hallway.mjs` (walk recorder, crossing windows, video frame-time strip); `crossing.mjs` prints the hallway
    summary, `--video dir --label pre|post`; `perf.mjs` walks every GPU rig over the bridges and gates crossing frames <= 34 ms
    (one missed vsync at 60 Hz), pops 0 and inline builds 0. Gate vs HEAD in one lock: GPU rigs all PASS (20x30 low worst 33.2
    -> 16.8 ms), crossings 16.8 ms except 8x12 low 33.3; SwiftShader stress misses 7 at HEAD, 4 after.
- T1396, 2026-10-26, version 2026102616, hub round 2 (owner feedback `research/2026-10-26/playtest/HUB-FEEDBACK.md`; pre/post
  `~/drop/T1396/index.html`):
  - `hub/portal-arch.ts` (frame parts, `OPENING`, `inOpening`, `toArch`), `hub/portal-fluid.ts` (opening mesh + nether-style swirl
    ShaderMaterial with a moving ring; `bakeStillFluid` for the low tier, drawn with `kit.glow` to keep 11 programs),
    `hub/warp-beam.ts`. Gems in front of portals removed; cups sit on plinths beside the arch (`test/hub/hub-props.test.ts`: hub
    prop overlaps 0, cups seated).
  - Warp by walking into the fluid (`portalAt` + `Dwell`), pads do nothing; lift needs E or the Go prompt (`ActivityPrompt` label),
    floor number painted flat on the lift. `ui/e-key.ts`: one E handler per page, the nearest offered action runs (lift, activity
    prompt, Guide "Show me" with an E badge on PC).
  - `play.php?warp=1` -> config `arrival` -> `boot/arrival.ts` (white-out, kid slides out of a fluid door); the flag leaves the
    address. `boot/return-portal.ts` at `Dressing.portal` (`portalSite`, spawn island) warps to `huburl`.
  - Checks `node tools/portal.mjs <dir> [--video]` (15) and `tools/hub.mjs --live` (arrival, return portal). Live 5.2 kid4 51, kid2 51;
    perf demo low equal to HEAD (stress median 333 ms both, pre-existing over 100), medium calls 43 -> 45, programs 18 -> 19.
- T1393, 2026-10-26, version 2026102615, warp hub replaces the T1392 sea map (owner: "more like Crash Bandicoot 2 or 3 ... playable";
  pre/post `~/drop/T1393/index.html`):
  - `index.php` mode `hub` (`?from=<course>` lands the kid in front of that pad with a warp-in); template `hub.mustache`; play.php
    `huburl` + "Hub" button (`ui/hub-button.ts`). `local_mooblox_get_courses` rows gain xp, level, gems, gemstotal, crystals, stars,
    trophies via `classes/local/course_rewards.php` (found itemkey prefixes, catalog gem count, course badges issued).
  - Client `hub/`: `hub-layout.ts` (5 pads a floor on the north arc, centre lift, south show-off), `warp.ts` (`Dwell` arms only
    after the kid leaves the spot; warp-out 1.1 s / in 0.9 s poses), `hub-scene.ts`, `portals.ts` (instanced swirls, pad gems,
    gold cups on finished arches, beam), `showcase.ts` (trophy hall + gem/crystal/star/level displays), `hub-signs.ts` (one canvas
    atlas), `hub-hud.ts`; `boot/hub.ts` composes them with the kid's Player, mouse-look, touch, camera and sound (`warp`, `lift`
    synth whooshes in `tools/intake-audio.mjs`). Pads ordered by last access; floors wrap on the lift or the HUD arrows.
  - Pitfall: the first rAF timestamp can be earlier than `performance.now()` taken at setup; a negative `dt` froze the arrival
    white-out (clamped at 0).
  - Checks `node tools/hub.mjs <dir> [--n 0,1,3,6,12,40] [--perf] [--video] [--live site --user u --password p]` (layout at 5 widths,
    paint < 3 s, floors, warp, lift, arrival, white-out clears). Live 5.2: kid4 40 + video 4, kid2 40; dev 247; 60 fps, heap 45 MB.
- T1397, 2026-10-26, version 2026102617, hub round 4 (owner `HUB-FEEDBACK.md` round 4; pre/post `~/drop/T1397/index.html`):
  - Portals open from behind: `portal-arch.ts` drops the back panel (hub arches and the return portal); `inOpening` is symmetric
    (|z| < REACH), so walking through from behind also warps. Low-tier return fluid gets a turned copy (glow draws front faces only).
  - Raised lawns: `world/centrepieces.ts` (art data, kit props only: tree, planter bed, obelisk, lamp, bench, bench pair, picnic crate +
    stools, fountain, sign, rocks; `reachOf`, `centrepieces(random, room)` seeded order of the variants that fit). `dressing.ts`
    `centrepiece()` sets it back from the stair so the landing keeps KID_RADIUS clear, first variant whose anchor lands; `blocksLanding`
    shared with `model()`; `stamp` claims ground occupancy only below `LEVEL_MIN` (low lawns lost their solids). `Dressing.lawns`.
    `centrepieces.test.ts`: every lawn dressed on demo, 3,0,5, 8x12, >= 4 kinds on 8x12; placement validator 0/0. Stills `tools/r4-shots.mjs`.
  - Round 5, version 2026102618: every shelf stair leads to a destination (`world/lookouts.ts`: kit bench pair or picnic spot, built
    telescope or gazebo; seeded order, first that lands nearest straight ahead of the stair head, facing the sea, off the walk to a
    shelf landmark; built ones are solid terrain + a `props` span). `Dressing.lookouts` (kind null = none fitted). `modelIds()` gains
    `nature/statue_obelisk` (round 4 centrepieces threw "not loaded"; `lookouts.test.ts` checks every placed id is loaded).
    Course arrival after a warp (`boot/arrival.ts`): `arrivalSpot` beside the return portal (local 1.1, 2.3, facing out sideways),
    `hub/warp.ts` `arrive` = warp-out backwards (beam, spin, shrink, white-out), `SoundRuntime.arrive` plays `warp` at once
    (`engine.unlock()`; music still starts on the first gesture, `Music.resume` retries a loop blocked before one). Stills `tools/r5-shots.mjs`.
- T1401, 2026-10-26, versions 2026102619-2026102623, logo B in (pick `~/agent-work/research/2026-10-26/T1400/PICK.md`; pre/post `~/drop/T1401/index.html`):
  - `logo/`: `build.py` (`uv run --with fonttools --with shapely python3 logo/build.py`) outlines the Baloo 2 wordmark to paths (`textpath.py`,
    `fonts/Baloo2.ttf` + `fonts/OFL.txt`, build only) and writes `svg/{lockup,mono,icon,icon-mono}.svg`, plugin
    `pix/{icon,favicon,logo}.svg` (icon = one-colour 24 px `#212529`) and `client/src/ui/brand/lockup.svg` (imported `?url`).
  - Moodle: `before_standard_head_html_generation` hook adds the SVG favicon on pagetypes `local-mooblox-play|index`; both
    templates draw a server-side loading screen (`styles.css` `.local-mooblox-loading`: lockup, credit lines `credit_by`,
    `credit_claude`, `loading` text, bar) that `ui/loading-screen.ts` `dismissLoading()` fades when boot ends (also on failure).
    Boost's primary/secondary nav templates render no node icons, so the nav tab stays text.
  - Client: `hub/logo-sign.ts` 3D sign outside the north balustrade (owner: the flat card flickered): design `gateway` (shipped:
    two cream posts, wooden beam, cream sticker plate, bevelled extruded letters from `hub/wordmark.json`, the block island as a
    model) or `board` (framed plank signboard on ropes); merged into `hub-dressing` (no texture, no draw); logo pieces carry
    `surface` = metal (atlas strength 0), `merged()` keeps `surface` (0 = colour guess). `coplanar.test.ts` checks both designs
    (0 fights). Stills `node tools/sign-shots.mjs <dir> <prefix>` (dev hub, spawn view + DPR 2 crop).
  - `ui/brand-mark.ts` (bottom-left HUD mark, fine pointer and >= 768 px only), lockup on the fallback card.
  - Stills `node tools/logo-shots.mjs <dir> <pre|post> [--widths] [--only course,loading,hud,hub,fallback]` (live 5.2, student).
- T1397 follow-up, 2026-10-26, commit 710d747 (deployed as 2026102622 with T1401's tree): the HUD Hub link (`ui/hub-button.ts`
  `HUB_LINK_CLASS`) warps like the return portal: `boot/return-portal.ts` `warp()` (plain left click only; `leave()` navigates
  once, fallback timer `WARP_OUT + 0.8` s). Hub pads keep the site's course order: `course_list.php` sorts by `sortorder`, then
  `id` (`test_for_user_keeps_the_course_order`); the client `byLastAccess` sort is gone.
- T1402, 2026-10-26, version 2026102624, arrival on every course entry, mouse look on the first key (pre/post `~/drop/T1402/index.html`):
  - `boot/arrival.ts` `entersCourse()` (PerformanceNavigationTiming type): every load but a reload plays the arrival (course page link,
    hub warp, typed or bookmarked play.php, back/forward). The `warp=1` flag is gone (play.php `arrival`, config `arrival`, `withWarpFlag`).
  - `LookModel` event `key`: the page's first key press (not Esc, Tab, Alt/Ctrl/Meta shortcuts) asks for the lock once, unless Tab is
    held or a panel is open; a click spends it. `MouseLook` focuses the canvas at load (`tabIndex -1`, no outline). A first key press
    grants pointer lock in Chromium and Firefox (probe: headless both, Xvfb headed both with X focus). Lock never survives a page load.
  - Check `node tools/entry.mjs <dir> --live <site> --user u --password p [--course 90]` (8: arrival via course link, focus, W walks,
    first W locks, mouse turns, Tab, reload skips, typed address arrives). `portal.mjs` holds Tab to click Go (the E press locks).
- T1403, 2026-10-27, v2026102700 (50eff50): hub hint placement in `hub/hub-hud.ts`: on mouse screens 140 px from the bottom, above the lift prompt; on touch screens centred between the joystick and the jump button. Check `tools/hint-shots.mjs` (0 overlaps at 400-2560).
- T1404, 2026-10-27, trailer footage tool (dev only, no game code; trailer `~/drop/T1404/index.html`):
  - `node tools/trailer/capture.mjs <outdir> --site <url> --user <u> --password <p> [--only a,b] [--stills] [--size 1920x1080]`
    renders each shot of `tools/trailer/shots.mjs` (15: course page, arrival, hub, warp, spin, bridge, hop, gem, trophy, badge,
    Guide, dog, shortcut, arena, rise) frame by frame into `<shot>.mp4` (x264 CRF 12, 60 fps); `--stills` = first/mid/last PNGs.
  - `clock.js` (init script): virtual rAF + `performance.now`, CSS/Web Animations paused at their virtual age; the page moves only on
    `__trailerClock.step(ms)` (no dropped frames). `hooks.js` `window.__trailer`: `install()` pins the tier's scale to 1, `rig(src)`
    places the camera before each frame's work (culling and streaming see it) and no-ops the follow camera, `clean(on)` hides the HUD
    except `.trailer-keep`. `session.mjs`: no writes to the site (claim, set_look, view_activity, preferences, manual completion are
    answered locally); hub warps are blocked with a 204. Fixture: e2e kid `mooblox_e2e_kid2`, course 90 (E2E M1), `?quality=xhigh`.
- T1408, 2026-10-27, gameplay showcase for teachers (dev-only tool change; video `~/drop/T1408/index.html`, edit `~/agent-work/motion/T1408/build.sh`,
  guide `guide game-capture-video`):
  - `capture.mjs --shots <file>` picks the shot list (default `shots.mjs`); a list may export `RENAME` {from: to}, swapped by `session.mjs`
    in every page and ajax reply (also PHP's `\uXXXX` form inside nested JSON), never on the site. Shot fields `writes` (ajax methods let
    through for that shot) and `teardown` (page function after recording).
  - `tools/trailer/gameplay.mjs`: 17 kid shots (hub, aerial, props, page, cinema, quiz, forum, gate, unlock, book + 7 reused trailer shots)
    on courses 90 (Rocks) and 92 (Grow a plant) as `mooblox_e2e_kid2`, plus 3 Moodle stills (`moodle-*`, `--stills --size 1920x2400`,
    teacher, zoom 1.4, course index hidden by CSS). `unlock` ticks cm 965's manual completion for real and its teardown unticks it.
  - Pitfalls: the haze follows the kid's island (teleport the kid near any far subject); props draw only on the kid's live island;
    gates exist only for sections closed at page load; framed activities stay blank ~1.4 s of virtual time while the iframe loads.
    The Guide trails the kid (hide `m.guide.avatar.root.visible` in kid close-ups); a kid on a bridge deck reads blue from the haze, not a fade.
- T1414, 2026-10-27, perf gate without low-end or software-GL testing (owner: the experience is smooth; stop testing every device):
  `tools/perf.mjs` runs every tier on the real GPU, unthrottled (low keeps 400x800 touch DPR 1 and its draws/tris/programs/shadow/post
  budgets); the SwiftShader stress rig, its cold first-visit run, `--no-stress`, `--browser` and the low 4x CPU / 20 ms budget are gone
  (all tiers: worst frame 50 ms, memory 800 MB, crossings 34 ms / 0 pops / 0 inline). `--throttle N` stays for diagnosis.
  `tools/crossing.mjs` rigs low (unthrottled), medium, high; `tools/stress-start.mjs` deleted. Add no new device tests.
- T1777, 2026-11-19, version 2026111900 (release 0.1.1), plugins directory review #1 #2 #3 #6: the plugin root ships `LICENSE` (GPL-3),
  `README.md` (purpose, requirements, setup, client source = this public repo's `client/` + `npm ci && npm run build`) and
  `thirdpartylibs.xml` (three.js, three-mesh-bvh, meshoptimizer decoder + 24 CC0 asset packs from `assets/LICENSES.csv`; update it when a
  dependency or pack changes). No inline `<script>`: play.php and index.php call `js_call_amd('local_mooblox/boot', 'init', [bundleurl])`
  (`amd/src/boot.js`, built with `mgrunt` in the 5.2 tree), which adds the module script; the config is text in
  `<div id="mooblox-config" hidden>` (too big for js_call_amd args), so `main.ts` is unchanged. Favicon link from `templates/favicon.mustache`.
  Resubmission zip `~/drop/T1777/local_mooblox-2026111900.zip` (`git archive HEAD:moodle/local/mooblox --prefix=mooblox/`).
- T2659, 2026-12-16, sea ports and HUD (branch `m7-ocean`, notes `~/agent-work/research/2026-12-16/T2659/`, page `~/drop/T2659/index.html`):
  no bridges at sea: `designWorld(..., ports)` (opt-in `PortSite[]`) drops spans, plaza links and docks and keeps one plaza avenue
  to its port; without it the dressing is byte-identical. `sea/ports.ts` (pure): one `Harbour` per island (zones face their plaza,
  a plaza faces its first zone, turned until the approach is clear), port frame u out / v right, berth, step, mouth, light, hull
  solids; `seaRoute` mouth to mouth. `sea/port-art.ts` builds the quay, stair, stage, finger piers, breakwater, name arch as a
  District; `sea/harbour.ts` the dock and cast-off glides; `sea/harbour-life.ts` buoys, name boards, mooring ropes.
  `sea/pacer.ts` spaces every sea moment (`PACE` per tier); `sea/chart-plan.ts` + `sea-map.ts` the chart (islands drawn larger
  than life), `sea/logbook.ts` + `journal-view.ts` the logbook (localStorage `mooblox-sea-log-<course>`), `sea/next-mark.ts` the
  Next mark, `sea/sea-icons.ts` the shared low-poly icons. Shots: `node tools/sea-shots.mjs <dir> [--only map] [--widths 400]`;
  `tools/sea-perf.mjs` reports `built` (bridge parts 0, hub ports 1) beside memory.
- T2666, 2026-12-16, sea round 3, FLAWS4 #8-#12 (branch `m7-sea3`, notes `~/agent-work/research/2026-12-16/T2666/`, page `~/drop/T2666/index.html`):
  `ARCH` board 4.35 m, beam 5 m; `HEADROOM` 3.9 (`test/sea/headroom.test.ts` scans every walk cell under port parts). The "trees in the
  ocean" were the green buoys: `harbour-life.buoyParts` (float, white band, body, pole, topmark, lamp); `sea/sea-dressing.ts` holds the
  district merge and `inAnyHarbour`; `test/sea/sea-placement.test.ts` builds the sea world like boot and fails on anything over water.
  No current force (`currents.ts` keeps chart data only; `boat-calm.test.ts`). Dock: `sea/dock-reach.ts` (`DOCK_REACH`, `BOARD_REACH`,
  `Offer` hysteresis), `harbour.dockRun` (glide from outside, `berthSlide` inside), `sea/berth-guide.ts` glow + chevrons; `dock.test.ts`.
  Weather: `sea/weather-plan.ts` (pure: one feature at a time, off the way, never on the next port; `WEATHER` timings; `skyTint`) and
  `sea/weather.ts` (shower + rainbow, fog bank, thunderhead, rays, sky tints on `SKY_UNIFORMS`); logbook Weather: Lots/Calm in
  localStorage `mooblox-sea-weather`; `window.mooblox.weather(kind|'tint-N')` forces one. The logbook frees the cursor like the chart.
  Shots: `node tools/sea-look.mjs <dir> <steps.mjs> [--widths 1366,400]` (headless pointer lock stalls frames: steps stub it).
- T2683, 2026-12-16, sea show: ocean phenomena, readable weather, the Demo (branch `m7-sea-show`, notes
  `~/agent-work/research/2026-12-16/T2683/NOTES.md`, page `~/drop/T2683/index.html`). `sea/phenomena.ts` runs one phenomenon at a time
  on the `WeatherPlan` sea lane (metres sailed, shuffle bag, shares the Pacer): big waves (`sea/swell.ts`: a CPU-lifted grid patch round
  the boat with the sea's own shader, only raised water wins the depth test; `boat.update(..., surface)` rides it on the highest hull
  point), `sea/storm-cell.ts` (deck, rain, bolts, darkens `SKY_UNIFORMS` through `Weather.darken/flash`), `sea/waterspout.ts` (one
  harmless spin), `sea/geyser.ts` (bursts, a hop). `sea/weather-art.ts` holds the shared low-poly cloud, curtain, bolt and shaft
  builders. Sky moods stand 0.25-0.6 of half the view off the bow (`placeFeature(..., half)`). `?seademo=1`: `sea/sea-demo.ts` plays
  every phenomenon and mood with a caption, N/Next skips, writes no logbook entry. `window.mooblox.phenomenon(kind)` forces one;
  `window.mooblox.show` reports what runs. Tests: `test/sea/phenomena.test.ts`, `sea-demo.test.ts`, `weather.test.ts`.
- T2694, 2026-12-16, version 2026121601 (0.3.0), the sea is the course world (notes `~/agent-work/research/2026-12-16/T2694/`
  ARCHITECTURE.md + REPORT.md, page `~/drop/T2694/index.html`). `play.php` boots `startSea`, which returns a `SeaRig` (`WorldView`
  adapter + `PlayerRig` + sea handle) so activities, avatar picker, rewards, guide, sound, return portal and arrival wire on unchanged;
  `startWorld`/`startPlayer`/`IslandStreamer`/spans/gates stay for the dev `index.html` (dead in play). Sea loop on `FrameGate`;
  `WorldView.travel` (Go there: teleport ashore, boat re-moored); `WalkGrid` floods from `dressing.landings` (one per island).
  Progress per user per course: `ProgressStore` (debounced, flush on pagehide) in preference `local_mooblox_sea_<courseid>`
  (`classes/sea.php` cleans: JSON of `mooblox-sea(-log)-<id>` arrays, 64 KB) and the boat look in `local_mooblox_boat`; both in
  `play.php` config and privacy. Keys at sea: B book, Y boatyard, M chart (sound mute key off), J logbook. Root class `mooblox-at-sea`
  moves the sea HUD below the course HUD. A course structure change never reloads (T2806).
  Live e2e: `MOOBLOX_PASSWORD=… node tools/sea-live.mjs <dir> --live <url> --user agent-student [--rigs medium,low] [--dist d] [--quick]`.
- T2697, 2026-12-16, version 2026121602 (0.3.1), Go there sails and one next step (notes `~/agent-work/research/2026-12-16/T2697/`).
  `WorldView.travel` to another island: the kid hops in at the current port, the autopilot (`src/sea/voyage.ts`: `planVoyage` on
  `seaRoute`, `steerVoyage`, time warp up to 2.5x so open water lasts ~10 s) sails, docks, goes ashore and `walkToPlot`s; E/tap
  "Skip" lands by the activity at once (also while docking). `src/domain/next-step.ts` `nextStep(world, quests)` is the one source:
  the Next mark (`src/sea/next-goal.ts` `markGoal`), the Guide and the HUD quest card (the next activity's `sec:<id>` quest, else
  a quest tied to no island) all read it; `RewardsDeps.course` re-renders the card on world changes. Divergence test:
  `test/domain/next-step.test.ts`; voyages: `test/sea/voyage.test.ts`. Live e2e: `node tools/sea-goto.mjs` (same flags as sea-live).
- T2699, 2026-12-16, version 2026121603 (0.3.2), the flag follows a Go there trip: `MarkState.trip` (island, plot, activity) stands
  in for the next step in `markGoal` while a voyage runs, so the compass chip and the sea tag name the trip's island; arrival, Skip or
  any end of the voyage drops it back to `nextStep`. Test: `test/domain/next-step.test.ts` (T2699 case); live: `tools/sea-goto.mjs`.
- T2717, 2026-12-17, version 2026121700 (0.3.7), the class goal is gone (owner: no feature that needs course-manager setup yet):
  `class_goal`, its `classgoal` cache (`db/caches.php` removed), the form's goal fields, `get_rewards.goal`, its lang strings; upgrade
  drops `local_mooblox_goal` and `local_mooblox_course.goaltarget` (restore ignores an old backup's `goaltarget`). Client: no
  `boot/class-goal.ts`, monument (`world/monument.ts`, `dressing.monument` site), page burst (`ui/goal-burst.ts`), goal jingle,
  `?goal=` dev param; `tools/toast-layout.mjs` now checks the collect toast (a gem picked up). Fireworks stay (sea uses them).
- T2719, 2026-12-17, version 2026121701 (0.3.8), every course setting is off until a teacher turns it on (owner: keep the
  configuration, all off by default, the goal too): T2717 reverted (class goal, monument, toast, jingle back), then the goal is
  its own switch (`local_mooblox_course.goal`, `goaltarget` 0 = automatic target); `manualxp` and `weekdays` default 0
  (`weekdays` 0 = no leaf counter, form option Off); `rewardsdefault` defaults off and the upgrade sets it to 0 (an admin can
  still turn it on). Restore of an older backup turns the goal on only for a typed target. Tests: `course_settings_test`,
  `class_goal_test`, `rewards_test::test_fresh_course_all_off_until_turned_on`, client `test/domain/all-off.test.ts`.
- T2719, 2026-12-17, version 2026121702 (0.3.9), turning the class goal off saves: the form's hidden goal target is not posted,
  `course_settings::save` reads it as 0 (it raised "Undefined property" since T1337). Test: `class_goal_test` saves off without it.
- T2730, 2026-12-17, version 2026121706 (0.3.13), hub plan ticket LT: the rainbow keeper on every quay (plan
  `~/agent-work/research/2026-12-17/T2718/PLAN.md` §7). `src/travel/keeper.ts` (avatar-kit look: yellow hoodie raincoat,
  sou'wester wearable, seven-panel rainbow umbrella on the body), `teleporter.ts` (one per port from `ports.ts` `keeperPoint`,
  wave within 6 m, E/tap within 2.2 m when nearer than the boarding step), `teleport-model.ts` (pure rows: Your mark when set,
  Next only with `get_world.guide`, every island with done/total, here, locked with `availableInfo`), `hop.ts` (pure: cast
  ≥ 1.2 s until the island is built, white-out, land, clear; 2.5 m walk-away cancels), `ui/teleport-menu.ts` (Panel). In
  `boot/sea.ts` the streamer metric pins the hop's island to 0 so it builds during the cast; `landHop` moors the boat and stands
  the kid beside the far keeper. Probe `window.mooblox.keepers` {count, running, open, hop, built}. Lang `teleport_*`.
  Tests: `test/travel/*` (12); live e2e `node tools/keeper-live.mjs <dir> --live <site> --user agent-student [--rigs]
  [--menu 400,...]` (headless frames crawl while a key is held, master too, so walk-away is a 3 m teleport).
- T2732, 2026-12-17, version 2026121707 (0.3.14): the rainbow keeper stands onshore. `sea/ports.ts` `KEEPER` (port space
  u -1.8, v 1.0, island ground y 0; hop lands the kid at u -1.9, v -0.3 facing inland): under the island's arch, between it and
  the gateway lanterns (u -2.9, v ±1.7), facing the stair head; 13 m from the moored boat, 1.6 m from the landing (Hop prompt
  there, the boat's never competes). `test/travel/keeper-place.test.ts`: every island of four shapes (walk grid, ground, clear
  of boat/quay edge/rim, arrival camera frustum + line of sight at 1366 and 400x800, talk reach from the landing). Live probe
  `node tools/keeper-arrival.mjs <dir> --live <site> --user agent-student [--dist dir] [--islands 1,2]` (dock, stair head,
  landing prompt, E or tap opens the menu). At 400x800 the HUD rows (compass, Boat-to, Map/Boat/Logbook) cover the island's
  front at the docking frame; he shows from the first steps up the stair.
- T2729, 2026-12-17, version 2026121708 (0.3.15): Next only from a guide (plan T2718 L0). `classes/local/flow_source.php` is the
  one file that names Path flow (`class_exists`, no version.php dependency, read only): `course_next` = first open, tracked,
  not-done cm step of `student_graph`. `classes/local/guide.php`: flow > the course's "Guide to activities"
  (`local_mooblox_course.guide`, off by default, in backup) > none. `get_world.guide` = null, `{source: flow, next}` or
  `{source: sequence}`; client `WorldData.guide`, `nextActivity` yields none without a guide, so flag, island tag, chart
  badge, quest line and the Guide's next line all go; a Go there trip still flags. Tests: `tests/local/guide_test.php` (10),
  `test/domain/next-step.test.ts` "the guide". Course 90: setting off (no Next).
- T2735, 2026-12-17, version 2026121709 (0.3.16): HUD with XP off. `sea/sea-hud.ts` `shownCounts(values, rewards)`: rewards on, the
  full star/gem/chest/fish/spot row as before; off, one `.finds` pill under the Book (the XP card's slot) with only fish and spotted
  counts above 0, nothing before the first find, a pop on a new one, a tap opens the logbook; null (course not known yet) shows no
  counter. `main.ts` feeds `sea.setRewards` from the rewards store. Tests: `test/sea/sea-hud.test.ts`; live probe
  `tools/hud-xp-off.mjs` (both rigs, none/some finds, ready/island/boat/chart/logbook/new catch, zero/overlap checks, saves blocked).
- T2737, 2026-12-17, version 2026121710 (0.3.17): a Book or Guide pick for another island walks the kid to the own island's port
  before the boat (owner: "pretty much a teleportation to the boat"). `sea/ashore.ts` `departureRoute(grid, h, from)`: the walk
  grid to the island's landing, then the quay and the stair down to `h.step` (from the quay, stair or piers straight down).
  `boot/sea.ts` `travel` starts it as a guided walk (`departing`); at the step `depart` boards and plans the voyage from the
  port's mouth, as before. A movement key ends the walk with no voyage, a keeper's hop too; a walk that gives up stuck or is
  rescued falls back to the old hop onto the deck; no route at all, the old hop at once. The flag names the trip's island
  during the walk. `app.ts` `walkGridOf(view)` shares the one walk grid. Tests: `test/sea/departure.test.ts` (every activity,
  far side and a 10 m lattice of every island of three shapes); live probe `node tools/walk-to-port.mjs <dir> --live <site>
  --user agent-student [--rigs medium,low] [--dist dir] [--strip dir]` (departs from the hub and every island in turn: per
  frame no jump past run speed, boards within 1.2 m of the step, sails; a key mid-walk cancels).
- T2734, 2026-12-17, version 2026121711 (0.3.18): the Guide NPC is retired (owner: "take out this guy"). `tutor/`, its tests,
  `tools/guide.mjs`, the `guide` sound and the `guide_*` strings are gone; the Book's "Go there" still walks via `walkToPlot`.
  The rainbow keeper marks the next activity (owner: "the umbrella guy can put a marker on the next activity"):
  `travel/next-marker.ts` `NextMarker` (pure: one activity at a time, only with a guide, `reach` clears within
  `ENTER_RADIUS`, `sync` drops it when the guide goes) and `NextBeam` (orange hex column with a vertex-alpha fade, rings climbing
  it, a turning gem, a ground ring; fog off, so it shows from the sea). `teleport-model.ts` `rows` takes `nextActivity`: the
  Next activity row hops (`act` 'hop') or, on this island, marks it ('show'); `boot/sea.ts` sets the marker from that row and from
  any `travel` to the next activity (Book), clears it on arrival with sparkles and "You made it!". Book: `book-model.ts` marks
  the row (`next`, `elsewhere` = its island's name when the kid is on another one), `ui/next-pill.ts` is the shared orange gem pill.
  Chart: `sea-map.ts` `legendLabels` lists "Next port" only with a Next mark. Live probe `node tools/keeper-next.mjs <dir> --live
  <site> --user agent-student [--course 90] [--rigs medium,low] [--expect guide|none] [--dist dir]`.
- T2733, 2026-12-17, no game change: the "hold S stalls headless Chrome ~78 s" was the test harness. The first key press takes
  pointer lock (T1402); a locked chromium headless shell (1247) sends the page phantom mousemoves (30-60/s idle, 155k in 7.6 s
  in a stalled trace) until the renderer crawls or dies; headed Chrome under Xvfb sends none. `tools/playwright.mjs`
  `noPointerLock(context)` refuses the lock in a test context; the key-holding headless tools call it (T2738): keeper-live
  (walk-away is a real W hold again), bump, hub, walk-to-port, portal, sea-live, sound and trailer/session.mjs (capture). Tools
  that check the lock (entry, mouselook, flag-editor) do not. T2738 also brought two stale live checks up to the sea world:
  sea-live's activity check waits for the T2737 walk-and-sail, hub.mjs `--live --video` skips the return portal the sea lacks.
- T2736, 2026-12-17, version 2026121712 (0.3.19): the Next mark (compass pill) stays calm up to its target (owner: "When you are
  close to the Marker this start ti flick a lot"). Cause: the pill sat at the raw kid-to-target bearing every frame, so near the
  spot it whipped round the bar, astern it flipped end to end, and the green and the metres toggled on hard thresholds.
  `sea/mark-steady.ts` `MarkSteady` (pure): bearing eased and turn-capped (a camera turn still moves the pill at once), hysteresis
  on the bar ends (ends swap only `STEADY.astern` past astern), the green and the metres; "here!" (green) within `near` m (4 on
  foot, 12 afloat: mouth to berth), let go at 1.6x; a new target snaps. `next-mark.ts` uses it; `boot/sea.ts` passes `near`.
  Tests `test/sea/mark-steady.test.ts`; live probe `node tools/mark-approach.mjs <dir> --live <site> --user agent-student
  [--rigs medium,low] [--dist dir]` (needs a guide on the course; per frame no jump > 24 px, at most one end swap, no label
  back-and-forth: boat to a port, keys up to and through an activity, walking off, circling close, the guide when present).
- T2741, 2026-12-17, version 2026121717 (0.3.21), hub plan L3: `WorldShell` + `Place` (`client/src/shell/`). The shell owns what
  outlives a place (gateway, session touch, the kit models, one sea `ProgressStore` per course) and hosts one place at a time:
  `enter(place)` leaves the old one first, a failed entry is disposed and rethrown. `CoursePlace` is today's course wiring
  (`startSea` + activities, avatar picker, rewards, sound, hub button, return portal, arrival) moved out of `boot/main.ts`
  unchanged; `play.php` (config `mode: 'play'`) boots through the shell onto the central island (island 0, Home; a restart
  still resumes its island). Dispose: `PlaceScope` records listeners the client's code adds to window, document and the root
  while the place runs (told by the caller's stack frame: Moodle's own scripts, still loading during the first entry, keep
  theirs) and the nodes it adds under the root, and undoes them with the place's own steps (loop stop, pointer lock, GPU, creator
  preview context, audio context and music, E key handler, `window.mooblox`). `releaseGpu(scene, renderer)` disposes every
  geometry, material (shadow depth ones too) and texture, three's DFG lookup texture included: without it the dispose
  listeners a renderer leaves on page-lived resources (`SKINNED_DEPTH`, the DFG LUT) kept every left renderer alive (+3.6 MB a
  re-entry). Probe `window.moobloxShell` (`enterCourse(id)`, `place`). Tests `test/shell/`; live check
  `node tools/shell-cycle.mjs <dir> --live <site> --user agent-student [--rigs medium,low] [--cycles 5] [--dist dir]`
  (course button → island 0, 0 gates, then 5 dispose + enter: heap after GC and GPU within 10%, same canvases, nodes, listeners).
  Stage, boat, player and sea still live in the place; they move up into the shell when a crossing carries them (L5).
- T2742, 2026-12-17, version 2026121718 (0.3.22), hub plan L4: the hub is one island with one port. `HubPlace`
  (`client/src/hub/hub-place.ts`) on the `WorldShell` runs `startSea` on `HUB_WORLD` (a course with no sections: the plaza
  island, its port, the boat moored, keeper, lighthouse, sea life, chart, logbook, boatyard Y) with `quay: true` (start on the
  quay's inland edge beside the keeper facing the sea, camera tilted over the umbrella), `homeName` (Mooblox Harbour) and
  `clear` (the designer's trees kept off the fixtures' ground, `sea-dressing.ts` `clearGround`). Fixtures on the lawns behind
  the quay (`hub-layout.ts` `FIXTURES`, port frame): departure board (`departure-board.ts`: a Panel row per course with the
  card's 4 values, Path flow's state and reason, search past 10, a pick sets the mark), treasury plinths (gems, crystals,
  stars, level), tailor (avatar picker), boatyard (the sea's yard), hall (`showcase.ts`, the badges of `get_hub`), the logo
  gateway over the avenue. `index.php` boots it with `courseid 0` (sea progress `local_mooblox_sea_0`) and the shared
  `world_strings::get()` (play.php uses it too). Gone: `boot/hub.ts`, `hub-hud.ts`, `portals.ts` (pads, lifts, floors, portal
  arches, page-load warp); `portal-arch`, `portal-fluid`, `warp`, `warp-beam` stay for the course's return portal until L6.
  Tests `test/hub/departure-board.test.ts`, `hub-island.test.ts`; check `node tools/hub.mjs <dir> [--n 0,1,3,12,40] |
  --live <site> --user <u> --password <pw> [--badges <Moodle's count>]` (both rigs: 1 port, boat moored, 0 pads/lifts/portals,
  hall = badges, the 4 totals = `local_mooblox_get_courses` sums, board rows, quay start, heap + GPU <= 150 MB; 5 widths).
- T2744, 2026-12-17, version 2026121721 (0.3.23), hub plan LH: one placeholder per course on the hub's horizon, no rainbow.
  `hub/horizon-plan.ts` (pure: `plan(courses, mouth)` slots from the harbour mouth, pitch 150°/(n-1) kept 7.27°-30°, a 240° arc,
  rows 160/190/220 m on alternating half-pitch grids (34/33/33 at 100); `laneClear` the slots within 16 m of the lane to a
  pick), `hub/placeholders.ts` (one instanced mesh: islet, mast, flag in the old pad colours, grey when locked, gold flag + 2
  gold cups when done; unfogged, tinted to the sky behind by distance; `lower` sinks lane neighbours, unwired until L5),
  `hub/horizon-cards.ts` (the pad card on one 10-quad billboard mesh, 150-240 px wide, hung under each islet on a stem, dropped
  below the top HUD; all up to 10 courses, over 10 the picked, Next and looked-at ones), `hub/course-pick.ts` (pure: bow held
  1.5 s within half a pitch picks, only up to 10 and with no mark; over 10 past 100 m the "Pick a course" chip opens the
  board). Tap or click (mouse-look: the centre of view) on a card or placeholder picks; E or the prompt beside an islet
  afloat picks; a pick sets the mark only (the gate is L5's). The islets are boat rocks (`SeaDeps.rocks`). Check
  `node tools/horizon.mjs <dir> [--n 3,10,12,40,100] | --live <site> --users a,b --password <pw>` (count, 1 draw call, card
  name + trophies = `get_courses`, gold + cups, 0 gates, cards all / <= 3, no overlap, <= 150 MB; shots at 5 widths).
- T2745, 2026-12-17, version 2026121724 (0.3.24), hub plan L8: book and world marking on L2's `MarkStore`. Every way to mark
  goes through `marks/marks.ts` `Marks.offer(target)`: a `MarkTarget` (`marks/mark-target.ts`: course from the hub row, island
  or activity from a course world, each with Moodle's or Path flow's lock reason) is set (replacing the one mark) or, locked,
  refused with its reason; `MarkChip` (teal own flag under the Book button) names the mark and clears it. Hub: `book/hub-book.ts`
  (B or the Book button) renders `book/global-book.ts`: every course (search past 10), "Mark" per course, "Islands" loads that
  course's `get_world` on open, "Mark" per island and activity; a locked row's tap shows "Can't mark this: <reason>" in place.
  Course (`marks/course-marking.ts`): the course book's rows and islands get "Mark" (`BookController.marking`), holding E 600 ms
  (`ui/e-key.ts` `hold`; long press on the prompt button on touch) at a pad marks its activity and at a port's Dock prompt its
  island (`SeaDeps.markIsland`), the spyglass from the boat (`ui/spyglass.ts`, Q or the sea HUD's Spyglass tool; ashore it says to sail out; `spyglass-aim.ts` pure) zooms
  the camera 3x, looks level to the horizon and marks the island in its lens (a named island holds until 2 cones off: the boat rolls on). `play.php` passes the mark in the config (`mark`). `legFor` is read for the
  probes only (`window.mooblox.marks.leg()`); arrival clearing, flags and trails are L9's. Tests `test/marks/`, `test/book/`,
  `test/ui/spyglass-aim.test.ts`, `e-key.test.ts`; check `node tools/marks.mjs <dir> [--live <site> --user agent-student
  --password <pw> [--course 90]] [--locked-user agent-fx-path] [--full]` (`--full`: hub → gate → island → pad, skipped until L5).
- T2751, 2026-12-17, UI coherence (one owner for the screen; audit `~/drop/T2751/AUDIT.md`). The book has one action per row:
  **Go there** is the mark (`ui/book-controller.ts` `goThere`: offers the activity's `MarkTarget`, a locked one refused, then
  the trip); no "Mark" buttons in any book. The hub book (`book/global-book.ts`, `hubBookRows`) lists the student's courses
  only (open, done, locked with Path flow's reason), each with Go there: the course is marked and `SeaView.sailTo` walks the
  kid to the hub port, boards and sails (`sea/voyage.ts` `planVoyageTo`, `Voyage.to` null) to 30 m short of its placeholder,
  then hands the helm back (E skips). The compass (`sea/next-mark.ts`) shows the student's mark: `SeaView.setAim(OwnAim)`
  from `CourseMarking` / the hub; in the course `next-goal.ts` `ownTrip` turns an island or activity mark into the trip
  (port, boat, then the pad), a hub course mark points at its placeholder, a mark beyond the sea shows its name only; teal
  pennant with a ✕ that clears it, green "here!" near (T2736 smoothing); the guide's orange Next only with no own mark; on
  foot the compass hides with nothing to point at. Arriving clears the mark (`CourseMarking.step`: `MarkStore.leg` 4 Hz), so
  the compass lets go. `MarkChip` now only says why a mark was refused. Sea HUD: no Boat button on the hub (its boatyard
  stands on the quay, `SeaDeps.yardButton`), Spyglass only afloat (`SeaTool.afloat`), the finds pill sits on the Logbook
  button (`SeaTool.finds`). Tests `test/book/global-book-model.test.ts`, `test/ui/book-go-there.test.ts`,
  `test/sea/compass-mark.test.ts`; live check `node tools/ui-audit.mjs <dir> --live <site> --user agent-student --password
  <pw> [--course 90] --checks` (shots and HUD inventory per place, hub book courses only, Go there marks + sails, compass shows
  and clears on arrival). `tools/marks.mjs`'s book "Mark" and "Islands" steps are superseded by it.
- T2752, 2026-12-17, hub island design (owner 12-17: "different from the Courses main island bigger and with another design"):
  the hub's island 0 is built by its own plan, not the course designer. `SeaDeps.home` (`HomeIsland`: radius, `land(port)`,
  `design(layout, port, palette)`) swaps island 0's ground (`IslandBuilder.build(.., home)`, `HomeLand`: shore discs for the
  water, land parts) and dressing in `startSea`; course worlds pass none and are unchanged. `hub/hub-island-plan.ts` (pure,
  port frame): coast radius by bearing (closed Catmull-Rom, 27.4-36 m, flat front at the quay, a sandy cove, a rocky inlet;
  3431 m², 2.3x a course main island), compass-rose plaza (16 points to the world's north), promenade, streets, a two-terrace
  hill at the back, houses, beach camp, park, market, garden. `hub-island-land.ts` (lawn, cove sand, grass lip, cliff skirt,
  harbour-stone paving, the rose), `hub-island-hill.ts` (the course cliff wall bent onto the coast and the terraces, stairs,
  the great lighthouse in the Mooblox colours: cream, teal bands, terracotta cap, 21 m over the town, plus a telescope),
  `hub-island.ts` (`Town`: houses, lamps, benches, beach camp, playground park, market, vegetable garden, rocks, trees,
  flowers, pennants, critters, walks). `hub-layout.ts` `HUB_ISLAND_R` = 36 (the horizon test reads it); the fixtures round the
  plaza: treasury plinths round a globe (`hub-scene.ts` `globeParts`), the hall closing the plaza's far side, the logo gateway
  on the hill's first terrace (fixture ground = the plan's terrace height). Tests `test/hub/hub-town.test.ts`,
  `hub-island.test.ts`, `horizon-plan.test.ts` (placeholders 90 m past the coast); shots `node tools/hub-island.mjs <dir>
  dev:<n>|hub:<user>|course:<id>:<user> [--live <site> --password <pw>] [--widths ..] [--rigs ..]` (same aerial and top camera
  over island 0 for the hub and a course).
- T2757, 2026-12-17, version 2026121730 (0.3.25), hub horizon: a rainbow arch per course replaces T2744's placeholders and
  cards (owner sketch: the boat sails under a rainbow, clouds on its crest, the course name over the clouds). Up to 10 courses
  an arch on every slot; over 10 one, at the pick (book Go there, bow hold, tap) or else Next (the hub has no Next data yet:
  `null`). `hub/rainbow-arch-plan.ts` (pure: `archCourses`, `archSpot` facing the harbour mouth, `feet` (boat rocks, up to 10),
  `crossed` front/back under the arch = the L5 entry hook, `lookUp` camera lift near an arch), `hub/rainbow-arch-art.ts` (six
  flat bands r 17 m, 9.5 m inner, rims; 7-puff cloud bank; name panel 36 x 9 m over the clouds, 4.2 m in front of them;
  `NameAtlas` 1024 x 256 cells, chunky outlined name in the course colour, gold when done, grey + padlock when locked; 2 gold cups when done),
  `hub/rainbow-arch.ts` (`RainbowArches`: bands, clouds and names in 3 instanced, depth-tested, depth-writing meshes, so
  islands, the boat and nearer arches cover them and they never cover the HUD; rise from the sea on a pick, sink on a change;
  white sweep on the picked arch, orange on Next; pulse and `onCross(course, way)` when the boat passes under). Picking: tap,
  E alongside, bow hold (up to 10). Camera: `FollowCamera.tilt`; `QUAY_TILT` 44 so the quay start shows the arches whole; afloat
  near an arch the camera looks up (`LOOK_UP_TILT`, eased). Gone: `placeholders.ts`, `horizon-cards.ts`. Tests
  `test/hub/rainbow-arch.test.ts`; check `node tools/horizon.mjs <dir> [--n 3,10,12,40,100] [--shots 3,10,100] | --live <site>
  --users a,b --password <pw>` (arch count, 3 draw calls, names = `get_courses`, gold + cups, draw order by pixel compare:
  behind the hub island and a nearer arch hidden, in the clear shown; bow hold / chip; <= 150 MB; quay, far, close and under
  shots per rig and at 5 widths). Memory medium: 100 courses 144 MB (arches 2.9), 10 courses 163 MB (arches 13.6; the hub
  before arches measured 151.6).
- T2759, 2026-12-17, version 2026121731 (0.3.26), hub plan L5: the arch is a portal and sailing under it crosses into the
  course in one runtime (owner 12-17 20:51: "portal animation and that you cross", "no colors on the names"). Names plain: one
  cream fill with the dark ink outline (locked grey), gold cups still mark a finished course. `hub/portal.ts` (`ArchPortal`: a
  faceted swirl of the band colours filling the opening plus 22 motes, lit by `portalLight` as the boat sails at an open arch
  within 85 m, only the arch you sail at; seen from the front only, it thins out as a camera passes through). The crossing:
  `shell/crossing.ts` (`Crossing`: swallow 0.25 s → tunnel, the place swap, at least 0.3 s → emerge 0.4 s; one at a time; a
  failed swap still emerges, on the hub), `shell/crossing-veil.ts` (`CrossingVeil`: DOM veil animated on the compositor
  (WAAPI transform/opacity) so it keeps turning while the next place builds: a canvas rainbow tunnel with twinkles and a
  cream core; reduced motion: a short light fade), `shell/place-loader.ts` (`PlaceLoader`: fetches the picked course's
  `local_mooblox_enter_course` while the boat sails at it, dropped on a new or cleared pick). `WorldShell.travel(to, push)`
  swaps HubPlace/CoursePlace under the veil (no shared scene, no origin rebase: each place keeps its own origin),
  `pushState` (`{mooblox: {kind, course}}`, play.php?id= / index.php), popstate crosses back; `markEntry()` at boot.
  Arrival: `hub/portal-gate.ts` (`PortalGate`: an arch with its portal 1 m behind the boat at the course's central port, it
  shines then sinks; the boat starts at cruise speed); `CoursePlace(courseid, {entry, portal})` builds from the entry. Return
  hook (L6): the in-course return portal travels to the hub, where the boat sails out of that course's arch (kept standing over
  10 courses until 110 m away). Over 10 courses the standing arch's feet are boat rocks (re-read every frame by the sea).
  Phone (portrait): the compass steps aside within 175 m of the marked arch ahead and the look-up stops higher
  (`LOOK_UP_TILT_TALL` 0.25), so the name shows clear at 45-170 m. Tests `test/shell/crossing.test.ts`,
  `test/shell/place-loader.test.ts`, `test/hub/portal.test.ts`, `test/hub/rainbow-arch.test.ts`; e2e `node tools/marks.mjs
  <dir> --full [--crossings 6] [--live <site> --user u --password p --course id]` (hub book Go there, arch, portal lights,
  swallow → tunnel → emerge in one runtime, veil never black, arrival arch, course legs port → pad → arrived, hold E, spyglass,
  6 crossings' memory peak <= 800 MB). Dev: `hub.html` boots through `WorldShell` with a fake `enterCourse` (`?slow=` ms).
- T2760, 2026-12-18, version 2026121800 (0.3.27): the arch is light, not a solid (owner 12-18: "Rainbow and portal should be
  more translucent", "Course name design is kind of lazy"). Glass: the arch bands are see-through (`GLASS` face 0.5, rims 0.7,
  a soft white halo ribbon on both edges, per-vertex alpha), premultiplied light blending (`glass()`, `glassTail()` in
  `hub/rainbow-arch-art.ts`), depth-writing, drawn first among see-through things (`GLASS_ORDER` -1) and far to near per
  frame (`RainbowArches.farFirst`), so islands and the boat still cover them and a nearer arch shows the one behind dimmer;
  the arrival arch (`hub/portal-gate.ts`) is the same glass. Portal swirl (`hub/portal.ts` `VEIL`): see-through arms, gaps,
  core and rim; the crossing tunnel (`shell/crossing-veil.ts`) is see-through facets over a light backdrop
  (`.mooblox-veil-sky`) that fades in late in the swallow, covers the swap and is gone early in the emerge. Names
  (`hub/arch-name.ts`): arched 3D letters over the gate (the theme-park entrance title), cream face with a dark ink outline,
  one or two concentric arcs, 1.1 m of ink-navy depth from 13 alpha-tested slices, a glint sweeping the face; locked grey
  with the padlock on the arc; gold cups still mark a finished course. Portrait folds the names narrower (two lines sooner),
  so the name is whole at 45 m on the phone. Two other name directions (ribbon banner, cloud letters) are stills only
  (`~/drop/T2760`). Checks: `tools/horizon.mjs` draw order expects glass (behind the island hides it, probed from the quay;
  behind a nearer arch shows it dimmer); `tools/marks.mjs --full` expects the light behind the veil to cover the swap.
  Memory medium 10 courses: arches 16.9 MB (cell 1024x320).
- T2762 (arch names clear of the clouds): `nameLayout` (hub/arch-name.ts) sets each name's lines as low as they go with every
  letter 0.35 m over the cloud bank and cups (`bankTop`, hub/rainbow-arch-art.ts) and inside its 1024x320 cell (a 2-line
  arched name used to overflow the cell's bottom and look cut by the clouds); more lines stand taller, smaller only at the
  cell's top. Panel 2.8 m higher (`NAME.y` CREST + 9.2). Cups stand on the bank's end puffs (x ±10.5), their front clear of
  every puff. Two-line names go down to 32 % of the big size before the ellipsis, so a long name reads whole folded on a phone.
- T2763, 2026-12-18, version 2026121802 (0.3.29), hub plan L6: course → course direct, the Hub button and the keeper's hops
  between places, all in one runtime (no page load). In a course, `hub/course-gate.ts` (`CourseGate`) follows the student's
  mark: a pick of the hub or another course (the book's new "Departures" page: Go there per course; the HUD Hub button, now a
  button that picks the hub) raises that one arch, name over the clouds, 160-220 m off the current island's port mouth (off
  the bow afloat), clear of every island (`hub/course-gate-plan.ts`, pure: `gateTo(mark, here)`, `gateSpot(from, islands)`);
  its feet are boat rocks; the picked course loads meanwhile (`PlaceLoader`), clearing the mark sinks the arch and drops the
  load; sailing under crosses (to a course: portal arrival; to the hub: out of that course's arch). Probe
  `window.mooblox.out()` {raised, to, loading, crossed, spot, autopilot}. The keeper (`travel/away.ts` `awayHops`,
  `teleport-model.ts` `awayRows`/`islandRows`, `ui/teleport-menu.ts`): below this course's islands a Hub row (not in the
  hub) and "Other courses", each with ▸ opening its islands (`local_mooblox_get_course_islands`); a tap casts while
  `enter_course(course, sectionid)` loads (it logs `course_viewed`); walking away cancels and drops the load; then
  `WorldShell.travel({.., foot: true})` swaps the place under a white-out and the student stands beside the destination
  island's keeper, boat moored (`SeaDeps.keeper`: a section id, 0 = central island; `HubPlace(from, foot)`). The hub's keeper
  lists the courses only. The shell keeps the page's last saved mark (`PlaceContext.mark`) for the next place. Gone: the
  course return portal and the page-load warp arrival (`boot/return-portal.ts`, `boot/arrival.ts`, `hub/warp.ts`,
  `warp-beam.ts`, `portal-arch.ts`, `portal-fluid.ts`, `tools/portal.mjs`); `config.huburl` only names the hub's address
  for `pushState`. The greeting toast (the hub's board hint) leaves once afloat (`SeaHud.untoast`). Tests
  `test/hub/course-gate-plan.test.ts`, `test/travel/teleport-model.test.ts`; e2e `node tools/course-hops.mjs <dir>
  [--live <site> --user u --password p] [--rigs medium,low] [--db <db container>]` (hub keeper → A, A: 0/1/0 arches and
  load, A → B by boat, Hub button → hub by boat, hub keeper ▸ → B's island, walk-away cancel, B keeper → hub; 0 page loads,
  no loading screen, `course_viewed` for B).
- T2764, 2026-12-18, version 2026121803 (0.3.30), L6 polish: the keeper's menu in a course has two tabs (`bookTabs`):
  "This course" (islands in course order, an island glyph instead of a number, `chipLabel`) and "Other courses" (Mooblox
  Harbour, then the courses); one list alone (the hub) shows no tab bar (`menuTabs`, teleport-model.ts). A course row only
  hops to its central island: no ▸, `AwayHops.islands` and `islandRows` gone (strings `teleport_islands`/`teleport_loading`
  removed; `local_mooblox_get_course_islands` and `gateway.courseIslands` are left unused). The sea HUD shows no finds pill
  on the Logbook button with rewards off (`shownCounts` → none). Hub departure board on the promenade beside the quay, in
  the start view and turned to it (`FIXTURES.board`); its blue face no longer shares the frame's back plane (z-fight
  stripes). The arch portal's swirl stands 0.1 m in front of the arch's middle plane, where the inner halo writes depth
  (its outer ring z-fought the halo: white hatching). Tests `test/sea/sea-hud.test.ts`, `test/travel/teleport-model.test.ts`,
  `test/hub/hub-town.test.ts`, `test/hub/portal.test.ts`; e2e `tools/course-hops.mjs` step 3 checks the tabs.
- T2768 (was T2749), 2026-12-18, version 2026121806 (0.3.33), L7 chart world: the chart (M) has two levels, World and the
  course (or the harbour), switched by a pill at its foot. The world level (`sea/world-chart-plan.ts`, pure; drawn by
  `sea/chart-world.ts` on the T2668 paper) shows the hub island and every course on its `horizon-plan` slot (chart bearing =
  sea bearing from the harbour mouth), locked courses grey with a padlock (a course under the Hidden lock is absent: the
  server leaves it out), finished ones gold, a path as a dotted route from the mouth in its order (no path, no route), and the
  mark as a teal flag. A tap (hand cursor and ring on PC) marks through the place's `Marks` (`sea/chart-link.ts`:
  `hubChartLink`, `courseChartLink`): a course, the hub, an island; an island's card lists its activities, a row marks one; a
  locked one says why. Over 10 courses a search box finds a course by name. The hub opens on World, a course on its own
  level (the world level loads `get_hub` on first open). A course marked on the chart raises its arch at sea (L5/L6). The
  island underfoot says "You are here" (`ChartLink.reached`), never a mark that arrival clears at once; on a narrow sheet
  the card docks at the sheet edge farther from the glyph. The spyglass names only islands drawn (`spyTargets`, not one in the haze). Chart words are English constants (`CHART_WORDS`),
  as the T2668 chart's. Tests `test/sea/chart-link.test.ts`, `test/sea/world-chart-plan.test.ts`,
  `test/marks/spy-targets.test.ts`; e2e `node tools/chart.mjs <out> [--n 3,10,100] [--rigs medium,low] [--widths ..]`
  (world level, bearing, tap marks course/island/activity/hub, locked refuses, arch at the chart's bearing, search, reload
  and keeper-hop crossing keep the mark).
- T2769, 2026-12-18, version 2026121808 (0.3.35), L7 unmark on the chart and the hub landmark: the compass strip has no clear
  button (`NextMark` takes no clear; `OwnAim` lost `clear`). On the chart a tap on the marked glyph says "Your mark" and its
  card (also right after marking, and an island's card for a marked activity) has Clear mark (`ChartLink.clear`, the same
  `MarkStore`); activity rows show the marked one pressed. The chart draws the way to the mark in teal (`way()` in
  `sea/sea-map.ts`): on the world level from you (at the hub out by the mouth from inside it, straight past it; a course's stop) to the marked stop;
  on the course level the route goes to the marked island's port (`MapState.routeTo`), else to Next in orange. The hub
  island is the World's landmark: `SeaStreamer`'s `landmark` (island 0 when `deps.home`) is never freed or hidden, its
  district never culled, and the haze skips its circle above the water (`keepClear` in `world/haze.ts`, uniform
  `hazeKeep`); +4.5 MB heap + GPU at 500 m out (145.6 → 150.1, medium). Tests `test/sea/chart-unmark.test.ts`,
  `test/sea/hub-landmark.test.ts`; e2e `tools/chart.mjs` (compass has no clear, the card clears hub course and course
  activity marks), `tools/horizon.mjs` (landmark: the hub island drawn from 500 m out behind it, shot `-landmark`).
- T2770, 2026-12-18, version 2026121809 (0.3.36), L7 chart path locks: the World chart already greys locked path
  courses from `local_mooblox_get_hub`; the sandbox fixture path was on the `open` lock (steps `waiting`, enterable), now
  `enrol`. The course chart draws a course's Path flow section path: `flow_source::course_flow` (was `course_next`) reads
  next and the flow's section ids in one call, `get_world`'s `guide.sections`; `coursePath()` (`sea/course-path.ts`) gives
  each flow section's island once, done (every tracked activity done), locked (section not available) or open, General
  (section 0) included; `SeaMap.drawPath` dots port to port round the islands between (gold into finished, grey into
  locked), a gold cup or padlock on the island, a locked island grey; legend rows Finished, Locked, Your path only with a
  path; the tap card already says why a locked island can't be marked. `tools/horizon.mjs` medium cap 160 MB (was 150).
  Tests `test/sea/course-path.test.ts`, PHPUnit `guide_test::test_flow_sections`.
- T2775, 2026-12-18, version 2026121815 (0.3.42), M12 unlock moment (owner: "a notification ingame when you unlock
  another sections or course"): `ui/unlocks.ts` `UnlockWatch` diffs the ids seen locked (islands: `!section.available`;
  voyages: Path flow `get_hub` state) against user pref `local_mooblox_locked_<scope>` (0 = World, else courseid;
  `classes/local/seen_locks.php`, privacy provider), so an unlock fires once, in-world or since the last visit; a first
  look is silent. `UnlockQueue` queues several; `ui/unlock-card.ts` (top-left under Book, `cardTop` clears HUD boxes, 9 s
  bar, "+N" waiting, Go there / Map M / ✕, fanfare) plus fireworks on the island or arch and `SeaMap.reveal` (padlock flies
  off, gold path draws to the stop). Course place re-checks after `CourseSync` (`restarting` skips a place being built again);
  the hub checks voyages. Fixture: Voyage 1 "Treasure cove" opens on "Finish voyage 1"; re-lock `sandbox-fixtures
  --reset-path`. Tests `test/ui/unlocks.test.ts`, PHPUnit `seen_locks_test`, e2e `tools/unlock.mjs`.
- T2777, 2026-12-18, version 2026121816 (0.3.43), L9 your mark: one mark in pref `local_mooblox_mark` (`MarkStore`);
  marking anything (activity, island, another course, the hub) replaces it everywhere. A locked row refuses with its
  reason (`offerMark`, `Marks.offer`, `chart-link` `offerTo`); a course or the hub you stand in refuses with `HERE`.
  Arrival clears it on the edge (`MarkStore.leg`, `armed`): hub = in the hub place, course = in that course place,
  island = walking on it, activity = at its pad; a mark set where you stand clears only after leaving and returning
  (replaces the hold-E clear). `onArrive` plays "You made it!" (`SeaView.arrived`). `reachable`/`prune` drop a mark
  gone or locked. Own flag (`sea/own-flag.ts`, teal `OWN_TEAL`, the kid's boatyard flag cloth, ring, light column) on
  the activity or the island's quay, `sea/mark-trail.ts` sparkle trail along the route; hub: any mark in a course
  raises its arch, `hub/mark-beam.ts` lighthouse beam to it. The orange beam/gem stays the guide's. Tests
  `test/marks/your-mark.test.ts`, e2e `tools/your-mark.mjs` (`--live --steps course,hub`).
- T2779, 2026-12-18, version 2026121819 (0.3.46), L10 path order in the hub: `hub/path-order.ts` (`pathOrder`, pure) puts a
  path's courses first in path order, then the rest in site order, for the placeholders, board, book, board sign and World
  chart alike; the path's `upnext` course is Next (orange pill over its arch name, on its board and book rows and sign card,
  a "Continue your path" row on top of the board and book: marks it and sails out), an open course still `waiting` (Open
  lock) is Later (pale pill). A tap on a grey arch refuses on the mark chip with Path flow's reason. No path: site order, no
  pill, no Continue row. Horizon fix: +bearing was screen-left (three.js along +x has +z on its right), so placeholders ran
  right to left; `plan` and `bearingFrom` mirrored, a path now reads from the left. Tests `test/hub/path-order.test.ts`; e2e
  `node tools/path-order.mjs <out> --live <sandbox> --password <pw>` (each lock, both rigs, finish moves Next, no-path student).
- T2781, 2026-12-18, version 2026121823 (0.3.47), LP path voyage: `travel/path-voyage.ts` (pure: `nextCourses(paths, here)` =
  the path's links out of this course in path order, a fork's branches up to 3, the next step when a path has no links; none
  on the last course, off a path, or for a step the server left out under the Hidden lock; `pathDone`). In a course on a path:
  a "Next course" row on top of the book's Departures page (`departure-board.ts` `nextCourseRow`; that page now lists a path's
  courses in path order) and under the keeper's Harbour row (`awayRows(.., next)`, `AwayRow.next`); grey with Path flow's
  reason and inert while Moodle keeps the student out (Not enrolled), absent under Hidden. The World chart's route leg was
  already L7's. Sail on card (`UnlockCard` kind `sail`, "Course done! Sail on to", sail badge): once the path counts this
  course done (on entry or after a completion refresh), once a tab per course (sessionStorage `mooblox-sailed`: a reload stays quiet), one per sailable next course; Go there =
  `CourseGate.go`; a next course whose voyage unlock fires in the same refresh is told by this card (with the chart reveal),
  not twice. The hub by boat (`CourseGate` crossing) lands on the hub quay with the boat at the berth (was: out of the course's
  arch on the hub horizon); popstate and a failed course swap still use `from`. Chart probe `leg(a, b)`. Tests
  `test/travel/path-voyage.test.ts`, `teleport-model.test.ts`; e2e `node tools/path-voyage.mjs <out> --live <sandbox>
  --password <pw> [--locks ..] [--rigs ..] [--steps next,finish,hub,nopath]` (per lock: rows, grey refusal, chart leg, forged
  `enter_course` refused, open: cross to Voyage 2 with `course_viewed`; finish in the world: card, row lit, crosses; hub from
  each of the 6 courses on the quay and mid-lane; a student on no path). Misleading: on the fixture, finishing Voyage 1 also
  opens "Treasure cove", so the world restarts the page (T2775) before the card shows.
- T2782, 2026-12-18, version 2026121824 (0.3.48), LD far isles (D22): decoration land on the far horizon. `sea/far-isles-plan.ts`
  (pure: `plan(seed)` 16 isles every 22.5° nudged ≤ 3.5°, 360-460 m out, 40-90 m wide, 12-30 m tall; `courseArc(slots, mouth)`;
  `hidden(isles, arc, raised)` lowers those inside the hub's course arc ± 10° and within 15° of a raised arch). `sea/far-isles.ts`
  (`FarIsles`: one instanced mesh `far-isles`, ≤ 120 triangles a shape, 0 textures, unfogged, sky-tinted by `skyTint` with the feet
  melting into the far sea; a ring round the boat afloat, the eye on foot, so none ever comes nearer; no raycast, no solid).
  Built by `startSea` in every place from the one plan (same 16 both sides of a crossing); `SeaDeps.farClear` (hub: the course
  arc; course: the `CourseGate` arch); `?farisles=0` leaves them out; `SeaView.far`; chart probe `stops`. Tests
  `test/sea/far-isles-plan.test.ts`; e2e `node tools/far-isles.mjs <out> [--rigs ..] [--widths ..]` (dev pages: mesh facts,
  arc at 3 and 100, tap/E/bow, lists, memory with/without, by boat into a course, 3 min stepped sail, gate approach, shots).
- T2783, 2026-12-18, version 2026121827 (0.3.49), L11 voyage beats: a crossing reads as setting off and arriving.
  `travel/voyage-beats.ts` (pure `VoyageBeats`, one per `WorldShell`, shared by places through `PlaceContext.beats`): legs
  idle/out/in; out beats reveal, beam, skip; in beats tint, card, port; each at most once a crossing, in that order, ≥ 1.2 s
  apart, only while the boat is clear (> 30 m from the arch; arrival portal gone): nothing on the arch or at the crossing (D23).
  Reveal on a pick: the student's flag hoists beside the arch (`OwnFlag.hoist`, ×2.6, unfogged), the hub/port lighthouse beam
  swings onto it (`MarkBeam.swing`). Beam: once the course is prefetched (`PlaceLoader.ready`), `travel/far-beam.ts` lights the
  destination's lighthouse beyond the arch through the haze. Skip: on autopilot to the gate, the gate's Skip once the course is
  ready (lands on the central port, D24); steering cancels autopilot, Full sail untouched. Tint: `Weather.hold` for 9 s on
  arrival. Card: `UnlockCard` kind `arrive` (course, "n of m activities done" bar, "Next: ..." only with a guide), queued behind
  T2775 cards. Port: `travel/growing-port.ts` bunting (≤ 18 pennants) and lanterns (≤ 6 lit) on the central port scaled to
  progress, grown on arrival, updated on completion. Tests `test/travel/voyage-beats.test.ts`, `voyage-moments.test.ts`; e2e `node tools/voyage-beats.mjs <out>
  [--live <sandbox> --user u --password p] [--rigs ..] [--crossings n] [--widths ..]` (each beat once a crossing, none at the
  arch, Skip/Full sail/steer, memory after n crossings ≤ first + 10 %; voyages start by the book's Go there, Skip by E).
- T2789, 2026-12-18, version 2026121828 (0.3.50), L12: the `?hubdemo=1` voyage demo is gone (`travel/voyage-demo.ts`,
  `PlaceContext.demo`, `VoyageBeats.onBeat`); `walkPath` starts from the nearest walkable cell when the kid stands inside a
  solid's margin (the hub's Go there / Continue teleported onto the boat from beside the board, tailor or hall). `hub` merged
  into master and deployed live on 5.2. e2e clicks in-page: a Playwright handle on a Book button kept each left place alive.
- T2806, 2026-12-19, version 2026121830 (0.3.51), no reload on a completion: `get_world` sends each section's `slots` (activities
  it can come to show once open, `world_builder::slots`); `IslandLayout` sizes a zone by them, so a lock that opens keeps every
  island in place (`sameSea`). `startSea`'s `view.apply` then runs `relayout`: land, changed districts, glow and props built
  again in the running scene, `onRebuild` listeners told; kid, boat, camera, sound carry on. Islands that change (a section
  added or removed) rebuild the course place in the page: `TravelTo.stay` (white-out, no history entry, `SeaStay` keeps the
  kid's island-relative spot). Only a restored GPU context still reloads. `GpuWarmup` skips meshes off the scene (an unloaded
  district's detail/minor meshes were uploaded again and leaked). e2e `tools/no-reload.mjs` (`--steps unlock,shape`; fixture
  `sandbox-fixtures --bonus=add|remove`).
- T2807, 2026-12-19, version 2026121900 (0.3.52), live load: any change of the course (a section revealed, added or removed, the
  course done) plays in the running sea, the toast its one sign. `keepSea` (`src/sea/sea-keep.ts`) keeps island indices for the
  session: kept zones stay where they are (plots laid again), new ones take the fresh spot or the nearest free one round the hub,
  a removed section is a ghost island that sinks once out of sight. `relayout` rebuilds only the fresh islands (land part per
  island via `IslandBuilder.zoneParts`, district, glow, port art; keepers, lighthouses, harbour life added), pins themes per
  section, merges dressing by spot (`mergeDressing`) and updates the water's shore list. A newly open section is told as an
  island card. Crossing into another course still swaps the place behind the portal veil; a restored GPU context still
  reloads. e2e `tools/no-reload.mjs --steps reveal,unlock,shape --where land,sea` (fixture `--cove=hidden|shown`).
- T2807 B, 2026-12-19, version 2026121901 (0.3.53), the keeper's hop stand: island quays wider (`quayHalf`: 6 m, plaza 7.5),
  planters, a bench and cargo on the right wing; on the left wing (`STAND`, port space u 0.4, v -2.8) a plank floor, a counter
  with a rainbow front, a lamp, and a rainbow on a post over HEADROOM. The keeper stands behind it facing the sea (his umbrella
  swings outward, off the arch), out of the island's entry; a hop lands the kid at the counter facing him. A kid on a quay wing
  walks to the slip axis first (`quayLead`, Go there and the trail), `departureRoute`/`onLand` follow the wider quay.
  `keeper-place.test.ts` (stand, entry free, counter walk clear), `keeper-arrival.mjs` (entry offers no Hop, counter does).
- T2809, 2026-12-19, version 2026121904 (0.3.55), hub shops: the boatyard and tailor stalls are buildings on the two house plots
  right of the walk in (`SHOPS` in `hub-layout.ts`, their houses dropped from `HOUSES`), fronts turned to the walk. `hub-shops.ts`:
  the boatyard is a weatherboard shed (teal roof, porthole, hoist, bunting) with a half-built boat on its cradle and slip, paint
  pots, a sawhorse, a bench under a lit window, a ship's wheel, oars, life ring and anchor; the tailor is a two-storey shop (stone
  plinth, teal front, two window displays with mannequins, striped awning, jettied upper floor, button gable, hanging spool,
  fabric bolts, a dress form). Name cards sit on their facades; `spots.tailor`/`spots.boatyard` are the doors (same prompts),
  `spots.shops` the buildings; footprint discs feed `clearGround` and the town's obstacles. `hub-shops.test.ts`,
  e2e `tools/hub-shops.mjs` (walk up, E/tap opens the customiser, walls, camera, Go there from the door, MB, approach shots).
- T2810, 2026-12-19, version 2026121905 (0.3.56), town layouts (owner 12-19: the Lobby's spread was bad, the course island
  not laid out). Lobby: the boatyard and tailor flank the harbour square either side of the walk in, mirrored (`SHOPS`
  u -14.5, v ±14.8, turn ∓0.7); the market moved onto its street (`MARKET_FACE`); four houses re-planned (`HOUSES`); trees in
  planned groves on a sunflower spiral (`GROVES`) plus avenue trees along every street (`AVENUE`); flower beds by doors, the
  plaza rim, the lighthouse and the promenade (deterministic). Course main island (island 0, `designWorld` with ports):
  bigger (`HOME_R` 26, was 22) and hand-laid in `world/home-plan.ts` (frame u to the port, v across): quay -> small
  Boatyard hut and Tailor kiosk facing across the walk -> name gateway -> fountain plaza with four walks -> clock tower on
  its shelf; cottages on the back diagonals, market left, park right, groves, coast trees, beds, lamps. `home-shops.ts`
  (`hutParts`: weatherboard hut, rowboat on trestles, bench; `kioskParts`: teal kiosk, lit hatch, striped trim awning, button
  gable, mannequin; `archParts`: stone posts, lanterns, rainbow on the beam), `home-sign.ts` (`HomeSigns`: one canvas for
  the course name and both cards; `fitHomeName` wraps then shrinks, never cuts). Same customisers as the Lobby
  (`course-place.ts`: door prompts open the picker and the yard). `Dressing.home` / `SeaView.home` give the fixtures.
  `collider.ts`: a capsule lying on a face is pushed along its normal (float noise used to push it in: the camera clipped
  into the Lobby tailor). Tests `test/world/home-island.test.ts`, `test/player/collider-face.test.ts`, `hub-shops.test.ts`;
  e2e `tools/course-shops.mjs` (live course, `--dist`: prompts, customisers, walls, camera, MB, shots); `no-reload.mjs
  --dist`; `hub-island.mjs` target `sea` and shots `front`, `shops`.
- T2813, 2026-12-19, version 2026121907 (0.3.58), post-L12 fix pass: every full suite run before and after
  (`~/agent-work/po/mooblox/T2813/SUITES-{BEFORE,AFTER}.md`). Mustache lint green on a Moodle copy (favicon written by
  `html_writer` in `hook_callbacks`, `favicon.mustache` gone; the hub's no-script loading screen hidden by
  `body:not(.jsenabled)` in styles.css). Board '1 course' (`hub_board_count_one`). `chart-link` `hubFrame()` at the Lobby's
  radius (36). Chart: the dotted section path routed by `chartWay` (`SeaMap.pathLeg`); island labels keep off the level pill
  (`placeLabels` `keepOut`); chart words are lang strings `chart_*` (`chartWords`, English fallback). Arrival toast
  `hud.toast(text, true)` cuts the one on screen short; a mark set on the spot is held per tab (`HeldMark`, sessionStorage
  `mooblox-mark-here`). Far isles over 10 courses: all 16 stand before a pick (`hub-place` `farClear`). Hub petals round
  (fragment discard on `gl_PointCoord`). Full sail rises over the look tip's prompt lift on narrow mouse views (`:has`).
  Removed: `SeaDeps.resume`, `Dressing.portal`, `local_mooblox_get_course_islands`. Tools: the course handle shadows the
  sea's `place`/`far` (reach them through the prototype); keeper-live steps aside from the counter; your-mark counts the flag
  beside an arch; hub/horizon caps 180 MB for the harbour town.
