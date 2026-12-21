# Plan: STEM study tracking

Status: draft for review. No feature code exists yet.

## Goal

Track study of Math, Physics, Chemistry, and Biology (and later programming) in the same app as the language tracker.

- Study comes from many kinds of resources, not only books.
- A resource is divided into sections (chapters, topics, lectures), like the routes of a visual novel.
- A log can count problems tried and problems solved, and the app shows statistics for them.
- Topics form a tree: Subject → Field → Topic, for example Math → Combinatorics → Newton's binomial. A resource, a section, or a log can have more than one value at each level.
- The STEM data and code stay separate from the language data and code. The frontend shows both, alone or combined.
- The texthooker does not apply to STEM. Logs are manual.

## What exists today

These parts of the current code shape the plan:

- `Server/` is one Rust program (axum and SQLite). `server::start` opens `nihongotracker.db`, builds `App`, and serves the API under `/api` and the built frontend.
- `api::services` builds the API router once and uses it twice: on the main port (desktop browser and Tauri window) and on the phone port (Android app, with `devices::only_paired`). Any router mounted inside `services` is available to the phone with the same pairing and token.
- `store.rs` keeps logs in the `logs` table and all other records as JSON in the `documents` table, with a copy in memory. Statistics come from the logs on each request.
- `vn_routes.rs` is the closest model for sections. A route is a `VnRoute` document with a `mediaId`. A VN log names one route in `vnRoute`. The numbers of a route come from the logs that name it. Deleting a route removes it from its logs.
- Tags (`api/tags.rs`) are flat: a name and a color. They do not form a tree.
- `day.rs` gives `DayRule` (time zone and `dayStartHour`) and `streaks`. Every period, streak, and heatmap uses it.
- The frontend reaches the API through `api/axiosConfig.ts`. `apiBaseUrl()` is `/api/` in a browser and `http://<computer>:3001/api/` in the Android app. The Android app caches GET responses, queues changes offline (`offline/offlineQueue.ts`), and sends `Idempotency-Key` on logs.
- `store/statsLanguage.ts` is a persisted switch that statistics screens read and put in their query keys. A STEM switch can follow the same pattern.
- `sync.rs` syncs records through a private GitHub repository. `backup.rs` copies `nihongotracker.db`.

## 1. How the two backends run

### Recommendation: a separate crate with its own database, served by the same process

Add a new Rust crate, `Stem/` (library name `nihongotracker_stem`), next to `Server/`.

- It has its own SQLite file, `stem.db`, in the same data folder. It never opens `nihongotracker.db`, and `Server/` never reads `stem.db`.
- It has its own store, its own error codes (prefix `stem.`), its own tests, and its own `Router`.
- `Server/` depends on it as a path dependency behind a default Cargo feature `stem`. `api::services` nests its router at `/api/stem`.
- The crate needs only one thing from the language side: the day rule (time zone, `dayStartHour`, `weekStartsOn`), so days and weeks match in combined views. `Server/` passes a small function that reads these settings. Nothing else crosses the line.
- The crate also has a small binary (`stem-server`) for tests and for a standalone run. It reads the day rule from its own settings.

Why this and not a second program:

| | Same process, separate crate (recommended) | Second program on its own ports |
| --- | --- | --- |
| Separate code and data | Yes | Yes |
| A STEM bug can corrupt language data | No, separate files and stores | No |
| A STEM bug can stop the language server | Unlikely. A panic ends only the task of that connection, and the STEM store has its own lock, so a stuck STEM request blocks only STEM routes | No |
| Tauri app | No change. `server::start` already starts everything | Must start, watch, and stop two servers |
| Android app | No change. Same address, same pairing, same token | Needs a second port, a second pairing or shared tokens, and a second connection check |
| Browser security | Same origin, so no CORS work | CORS and the `only_local_pages` check for a second origin |
| Backups and sync | One place to add `stem.db` | Two programs must agree on a backup and a sync |

If you later want a fully separate program, the crate already has its own binary and router, so the move is small.

### How the frontend reaches both

- STEM calls use the same axios instance with paths under `stem/`, so `apiBaseUrl()`, the phone token, the offline cache, and the connection check work without change.
- New file `Frontend/src/api/stemApi.ts` holds all STEM calls.
- Desktop (Tauri): no change. Android: no native change. The STEM routes ride on the phone port because they are inside `services`.

## 2. Data model

All records are JSON documents in `stem.db`, in the same style as the `documents` table of `Server/`. Logs get their own table, as in `Server/`, because statistics scan them.

### Topic (the tag tree)

```json
{
  "_id": "…",
  "name": "Newton's binomial",
  "parents": ["<id of Combinatorics>"],
  "color": "#…",
  "order": 3,
  "archived": false
}
```

- A node with no parents is a subject (Math, Physics, Chemistry, Biology, later Programming).
- The level is the depth: subject is 1, field is 2, topic is 3. The first version limits depth to 3, as you described. The limit is one constant if you want deeper levels later.
- A node can have more than one parent. For example, "Fourier series" can sit under both Math → Analysis and Physics → Waves. A node cannot be its own ancestor. (Open question 3.)
- Names are unique among siblings only, so "Kinematics" can exist in Physics and in Biology (motion of animals) without a clash.
- The first start creates the four subjects. You add fields and topics by hand, or from the log form ("Add topic").
- Deleting a node removes it from every resource, section, and log. Its children move to its parents. Archiving hides it from pickers but keeps its history.

### Resource

```json
{
  "_id": "…",
  "kind": "textbook",
  "title": "Concrete Mathematics",
  "authors": ["Graham", "Knuth", "Patashnik"],
  "link": "https://…",
  "image": "…",
  "length": { "unit": "pages", "total": 640 },
  "topics": ["<ids>"],
  "status": "active",
  "createdAt": "…",
  "updatedAt": "…"
}
```

- `kind` is one of `textbook`, `course`, `lecture-series`, `problem-set`, `video`, `paper`, `other`. The kind changes labels and defaults in the form, not the rules.
- `length.unit` is `pages`, `lectures`, `videos`, `problems`, or none. It gives progress on the resource page.
- `status` is `planned`, `active`, `paused`, `finished`, or `dropped`, like the immersion list.
- Search for a title can reuse the existing book search on the language side (`/api/media/search?type=book`) to fill the title, authors, and cover. The frontend copies the values into the STEM resource. The two servers stay separate.

### Section

```json
{
  "_id": "…",
  "resourceId": "…",
  "parent": null,
  "name": "5.1 Binomial coefficients",
  "order": 12,
  "topics": ["<id of Newton's binomial>"],
  "pages": { "from": 153, "to": 174 },
  "problems": 46,
  "status": "in-progress"
}
```

- Sections are ordered. A section can have one parent section, so a chapter can hold its subsections. The first version allows two levels.
- `problems` is the number of exercises in the section, when you know it. It gives "31 of 46 solved".
- `status` is `not-started`, `in-progress`, or `done`. Like `completed` of a VN route, you set it by hand. The app suggests "done" when the solved count reaches `problems`.
- Like VN routes, a section's numbers come from the logs that name it.
- Bulk add: paste a table of contents, one line per section, with indentation for subsections.

### Log

```json
{
  "_id": "…",
  "date": "…",
  "resourceId": "…",
  "sections": ["<ids>"],
  "topics": ["<ids>"],
  "minutes": 90,
  "pages": { "from": 153, "to": 161 },
  "units": 0,
  "problems": { "tried": 12, "solved": 9 },
  "note": "Stuck on 5.14",
  "operationId": "…",
  "createdAt": "…"
}
```

- `resourceId` is optional, so you can log a loose worksheet or a quick review. (Open question 2.)
- A log can name several sections of its resource.
- `units` counts lectures or videos for kinds that are not paged.
- `problems` is optional. `solved` cannot be larger than `tried`.
- `operationId` comes from the `Idempotency-Key` header, as for language logs, so the Android outbox does not make duplicates.

### Effective topics of a log

A log counts for:

1. the topics of the log,
2. the topics of each of its sections, and
3. the topics of its resource,

and for all ancestors of each of these. The set has no duplicates. So a log on a section tagged "Newton's binomial" counts once for Newton's binomial, once for Combinatorics, and once for Math, even if you also tagged Math by hand.

When a topic has two parents, a log counts for both branches, but only once for a shared ancestor. This keeps the totals of a subject correct.

The server computes this set on each request, as `Server/` does with totals. Nothing stores it, so moving a topic to another field changes all past statistics at once.

## 3. Logging flow and UI

### Log form (`StemLogForm`)

Reachable from the STEM home, a resource page (resource preselected), a section row (section preselected), and the Android create button when the STEM view is on.

1. **Resource:** a dropdown of active resources, newest log first, with "None" and "New resource".
2. **Sections:** a multi-select of the resource's sections in order, done sections at the end. The form preselects the section of your last log of the resource, as `VnRoutePicker` does with `myLastRouteId`. "Add section" creates one inline.
3. **Topics:** shows the inherited topics as chips that you cannot remove here, plus a tree picker to add more. The picker searches by name and shows the path ("Math › Combinatorics › Newton's binomial").
4. **Time, date, pages or units:** the same inputs as the language form (`DatePickerInput`, time field).
5. **Problems:** two number fields, tried and solved, shown when the resource kind or section has problems, and behind "Add problems" otherwise.
6. **Note.**

### Screens

| Route | Screen | Content |
| --- | --- | --- |
| `/stem` | STEM home | Today and this week, streak, active resources with progress, recent logs, a quick log button |
| `/stem/resources` | Resource list | Filters by kind, status, and topic. Cards with progress and solve rate |
| `/stem/resources/:id` | Resource page | Header, sections as an ordered list (like the VN route list) with time, problems, and status per row, the resource's logs, edit and delete |
| `/stem/topics` | Topic tree | Expand and collapse, add, rename, move, archive, merge. Each row shows time and problems |
| `/stem/topics/:id` | Topic page | Statistics of the topic and its children, resources and sections that carry it |
| `/stem/logs` | Log list | Same layout and selection as the language log list |
| `/stem/stats` | STEM statistics | See part 4 |

The frontend code lives in `Frontend/src/stem/` (screens, components, hooks) and `api/stemApi.ts`, so it is easy to find and to leave out of builds if needed. UI text goes in a new `stem` namespace of the i18next catalog. Error texts for `stem.*` codes go in `errors.json`, and the server test that checks codes also reads the codes of the new crate.

### Android

- No native change. The STEM screens use the same `NativeShell`, header, back handling, and pull to refresh.
- The offline outbox gets a `stemLog` operation type, with the same idempotency key rule as `log`.
- Where STEM sits in the native navigation is open question 6.

## 4. Statistics and combined views

### STEM statistics (`GET /api/stem/stats`)

Parameters: period (`week`, `month`, `year`, `all`, or `from`/`to`), and optional `topic`, `resource`, or `kind`.

- **Time:** total, per day (for the chart), per subject, field, and topic.
- **Problems:** tried, solved, solve rate, problems per hour, per topic and per resource.
- **Topic breakdown:** the tree with time and problems at each node. The UI shows it as a sunburst or as a nested bar list, with a tree table fallback on small screens.
- **Resources:** time, pages per hour, progress, and the sections with the most time or the lowest solve rate.
- **Heatmap and streak:** one entry per day, with the same `DayRule` as the language side.
- **Neglected topics:** topics that had time before but none in the last N days. Useful for review.

### Combined views

The servers do not know about each other. The frontend merges the data.

- Each side gives a small daily summary: `GET /api/users/{name}/days` (new, language) and `GET /api/stem/days`, each `[{ "day": "2026-12-21", "minutes": 75 }]` for a range. Both use the same day rule, so the days line up.
- A persisted switch, `store/studyScope.ts`, holds `language`, `stem`, or `both`. It works like `statsLanguage`. Screens put it in their query keys.
- **Heatmap:** with `both`, the cell is the sum of minutes, and the tooltip splits them. A two-color mode is possible later.
- **Streak:** with `both`, a day counts when either side has time. The frontend computes it from the merged days with the same rule as `day::streaks`.
- **Home dashboard:** with `both`, the "today" and "this month" cards show the sum and the split. Language-only cards (XP, levels, reading speed) stay as they are.
- **Profile:** shows the language profile as today, plus a STEM band (hours, problems solved, top subjects) when STEM has data.
- **Goals:** language goals stay as they are. STEM goals (minutes or problems, filtered by topic) come in a later phase. A combined "study time" goal can read the merged days.

## 5. Migration, build, and release impact

- **Existing data:** no change. `nihongotracker.db` keeps its schema. `stem.db` starts empty and has its own schema version.
- **Cargo:** `Server/Cargo.toml` adds `nihongotracker-stem = { path = "../Stem", optional = true }` and a default feature `stem`. `App/` needs no change, because it uses `server::start`.
- **Close order:** `App::close` (in `api/devices.rs`) ends with `store().checkpoint()`. It must also checkpoint the STEM store, so the log file of `stem.db` is written into the database file before exit. Keep the current order: stop the server, then checkpoint the stores.
- **Backups:** `backup.rs` adds a compact copy of `stem.db` to the backup file. A restore replaces both databases, or only `nihongotracker.db` for an older backup that has no STEM part.
- **Sync:** the STEM store records its changes in the same way (`sync_out`, `sync_stamps`) and writes them under `stem/devices/<device>/` in the same GitHub repository. The sync loop in `sync.rs` runs both stores. This is a later phase. (Open question 7.)
- **CSV export:** a separate `stem-logs.csv`, with topics written as paths.
- **CI and releases:** the desktop and Android workflows build `Server/`, so they also build the crate. Add `cargo test` and `cargo clippy --all-targets` for `Stem/`.
- **Documentation:** `Stem/README.md` for the design and the settings, a short section in `Server/README.md` about the mount, and the agent guide (`CLAUDE.md`) for the new folders and rules.

## 6. Build order

Each phase is one pull request that works on its own.

1. **Crate and store.** `Stem/` with `stem.db`, the store, topics (tree, cycles, delete and merge rules), resources, sections, logs, the effective topic rule, and tests. Mounted at `/api/stem`. Backup includes `stem.db`.
2. **Frontend basics.** `stemApi.ts`, topic tree screen, resource list and page, section editor with bulk paste, log form, log list. Works on desktop and Android.
3. **STEM statistics.** Stats endpoint, STEM home, statistics screen, topic and resource pages with numbers.
4. **Combined views.** `days` endpoints, the scope switch, merged heatmap, streak, home cards, and the profile band.
5. **Sync and export.** STEM in the GitHub sync, CSV export and import, the Android `stemLog` outbox type.
6. **Later.** STEM goals, programming as a subject, the session timer for STEM, and XP or levels if you want them (open question 5).

## Open questions

1. **One process or two?** The plan keeps STEM as a separate crate and database inside the same server process (part 1). Is that separate enough, or do you want a second program with its own port?
2. **Logs without a resource.** Should a log be allowed with only topics, for loose practice, or must every log name a resource?
3. **Topics under two fields.** Should a topic be able to sit under more than one parent (for example, Fourier series under Analysis and under Waves), or is one parent enough?
4. **Which problems.** Are counts (tried and solved) enough, or do you want to record which exercises (for example, "5.3, 5.7 to 5.12") so the app can show which ones are left?
5. **XP and levels.** Should STEM give XP and levels like the language side, or only time and problem statistics?
6. **Android navigation.** Should STEM be a fourth tab, or a switch at the top of Home and Records?
7. **Sync timing.** Do you study on more than one computer now? If yes, sync moves into phase 1 or 2.
