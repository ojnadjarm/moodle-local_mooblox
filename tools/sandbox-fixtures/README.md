# Sandbox fixtures for the hub

Tests the hub server (`local_mooblox_get_hub`, `enter_course`) and, later, the hub client, against
students with 0, 1, 3, 10, 12, 40 and 100 courses and a 6-course Path flow path under each "Next course" lock.

## Steps (sandbox only)

1. Mark the sandbox once: `admin/cli/cfg.php --component=local_mooblox --name=fixturesite --set=<its wwwroot>`; the tool
   refuses every other site (exit 3).
2. `MOOBLOX_FIXTURES_PASSWORD=… tools/sandbox-fixtures/sandbox-fixtures` builds or repairs everything (idempotent).
3. Log in as `agent-fx-c<N>` and open `/local/mooblox/index.php`: N courses (`mbx-fx-001`..`100`, category
   "Mooblox fixtures"), in site order (newest first).
4. `--lock=open|hidden|enrol --reset-path`, then log in as `agent-fx-path`:

| Lock | Before Voyage 1 is finished | `enter_course` on Voyage 2 |
|---|---|---|
| open | 6 courses open, path steps 2-6 `waiting` | allowed |
| enrol | Voyage 1 open, 2-6 `locked` with "After “Voyage N” is finished" | refused |
| hidden | only Voyage 1 (courses and path steps) | refused |

5. `--finish=1`: Voyage 1 done, Voyage 2 `upnext` and enterable under every lock.
6. Unlock moment (T2775): Voyage 1 has a second island, "Treasure cove", open once "Finish voyage 1" is done. With the
   `enrol` lock, one completion opens an island and a voyage: `--reset-path` re-locks both; open Voyage 1's world once
   (the locks are seen), then tick "Finish voyage 1" there (or `--finish=1`): "Treasure cove", then "Voyage 2" are told.

Misleading: the path student reaches Voyage 1 through the path's cohort, not a manual enrolment; Path flow syncs the lock
enrolments on each completion, so `--finish` and the world's own completion behave the same.
7. Shape change (T2806): `--bonus=add` gives Voyage 1 an open section "Bonus bay" with one page, `--bonus=remove` takes it
   away; the world builds the new island (or drops it) without a page reload (`client/tools/no-reload.mjs --steps shape`).
8. Two paths: `agent-fx-two` is on "Mooblox voyage (fixture)" (Voyage 1 done) and "Star islands (fixture)", which share Voyage 2. My paths and
   the Lobby show it open on both, once in the Lobby.
