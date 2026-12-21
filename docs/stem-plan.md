# Plan: STEM study tracking

Status: draft, second version. No feature code exists yet. The open questions at the end must be settled before phase 1 starts.

## Goal

Track study of Math, Physics, Chemistry, and Biology (and later programming) in the same app as the language tracker.

- Study comes from many kinds of resources, not only books. A log does not need a resource.
- A resource is divided into sections (chapters, topics, lectures), like the routes of a visual novel.
- Topics form a tree: Subject → Field → Topic, for example Math → Combinatorics → Newton's binomial. A resource, a section, a log, or an exercise can have more than one value at each level, and a topic can sit under more than one parent.
- Each exercise is recorded one by one as right or wrong, with where it is (not its content). Exercises that were wrong come back in spaced repetition reviews.
- STEM gives XP. It is a category beside reading and listening, and the app shows XP and levels for the total, for languages (all and each), and for STEM (all and each subject).
- The STEM data and code stay separate from the language data and code. The frontend shows both, alone or combined.
- The texthooker does not apply to STEM. Logs are manual.

## Decisions so far

From your answers to the first version (2026-12-21):

| # | Question | Decision |
| --- | --- | --- |
| 1 | One program or two | One program. STEM is a separate crate with its own database inside the same server process |
| 2 | Must a log name a resource | No. A resource is optional |
| 3 | Topics under two fields | Yes. A topic can have more than one parent |
| 4 | Which problems | Each exercise is marked right or wrong, under a topic, with where it is. Wrong exercises get spaced repetition reviews. FSRS is the scheduler unless a Rust RWKV is available |
| 5 | XP and levels | STEM is an XP category beside reading and listening. Levels for total, languages, each language, STEM, and each subject |
| 6 | Android navigation | A switch, not a fourth tab |
| 7 | More than one computer | Yes, so STEM syncs from the first phase |

## What exists today

These parts of the current code shape the plan:

- `Server/` is one Rust program (axum and SQLite). `server::start` opens `nihongotracker.db`, builds `App`, and serves the API under `/api` and the built frontend.
- `api::services` builds the API router once and uses it twice: on the main port (desktop browser and Tauri window) and on the phone port (Android app, with `devices::only_paired`). Any router mounted inside `services` is available to the phone with the same pairing and token.
- `store.rs` keeps logs in the `logs` table and all other records as JSON in the `documents` table, with a copy in memory. Statistics come from the logs on each request.
- `vn_routes.rs` is the closest model for sections. A route is a `VnRoute` document with a `mediaId`. A VN log names one route in `vnRoute`. The numbers of a route come from the logs that name it. Deleting a route removes it from its logs.
- Tags (`api/tags.rs`) are flat: a name and a color. They do not form a tree.
- `xp.rs` gives 135 XP per credited hour and stores the XP on each log when it is created. `level.rs` turns XP into a level. `stats::user_stats` gives the user level and the reading and listening levels.
- `day.rs` gives `DayRule` (time zone and `dayStartHour`) and `streaks`. Every period, streak, and heatmap uses it.
- The frontend reaches the API through `api/axiosConfig.ts`. `apiBaseUrl()` is `/api/` in a browser and `http://<computer>:3001/api/` in the Android app. The Android app caches GET responses, queues changes offline (`offline/offlineQueue.ts`), and sends `Idempotency-Key` on logs.
- `store/statsLanguage.ts` is a persisted switch that statistics screens read and put in their query keys.
- `sync.rs` syncs records through a private GitHub repository, with "newest change wins" for each record. `backup.rs` copies `nihongotracker.db`.

## 1. How the backend runs

STEM is a new Rust crate, `Stem/` (library name `nihongotracker_stem`), next to `Server/`.

- It has its own SQLite file, `stem.db`, in the same data folder. It never opens `nihongotracker.db`, and `Server/` never reads `stem.db`.
- It has its own store, its own error codes (prefix `stem.`), its own tests, and its own `Router`.
- `Server/` depends on it as a path dependency behind a default Cargo feature `stem`. `api::services` nests its router at `/api/stem`, so the main port and the phone port both have it.
- The crate gets two things from the host:
  1. the day rule (time zone, `dayStartHour`, `weekStartsOn`), so days and weeks match in combined views;
  2. the level curve of `level.rs`, so a STEM level and a language level mean the same thing. (The curve moves to a tiny shared crate, or the host passes it in.)
- The host has one endpoint that reads both sides: `GET /api/levels` (part 5). Nothing else crosses the line.
- A panic ends only the task of its connection, and the STEM store has its own lock, so a stuck STEM request blocks only STEM routes.

### How the frontend reaches it

- STEM calls use the same axios instance with paths under `stem/`, so `apiBaseUrl()`, the phone token, the offline cache, and the connection check work without change.
- New file `Frontend/src/api/stemApi.ts` holds all STEM calls.
- Desktop (Tauri) and Android need no native change.

## 2. Data model

All records are JSON documents in `stem.db`, in the same style as the `documents` table of `Server/`. Logs and exercise attempts get their own tables, because statistics and the scheduler scan them.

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
- The level of a node is its depth: subject 1, field 2, topic 3. Depth is limited to 3.
- A node can have more than one parent. For example, "Fourier series" can sit under both Math → Analysis and Physics → Waves. A node can never be its own ancestor, and the server refuses such a move.
- Names are unique among siblings only, so "Kinematics" can exist in Physics and in Biology without a clash.
- Deleting a node removes it from every resource, section, log, and exercise. Its children move to its parents. Archiving hides it from pickers but keeps its history.
- What the first start creates is open question 1.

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

- `kind` is one of `textbook`, `course`, `lecture-series`, `problem-set`, `video`, `paper`, `other` (open question 6).
- `length.unit` is `pages`, `lectures`, `videos`, `problems`, or none. It gives progress on the resource page.
- `status` is `planned`, `active`, `paused`, `finished`, or `dropped`, like the immersion list.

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
  "exerciseCount": 46,
  "status": "in-progress"
}
```

- Sections are ordered. A section can have one parent section, so a chapter can hold its subsections. Two levels.
- `exerciseCount` is the number of exercises in the section, when you know it. It gives "31 of 46 done".
- `status` is `not-started`, `in-progress`, or `done`. You set it by hand, like the finished state of a VN route.
- Like VN routes, a section's numbers come from the logs and exercises that name it.
- Bulk add: paste a table of contents, one line per section, with indentation for subsections.

### Log

```json
{
  "_id": "…",
  "date": "…",
  "resourceId": null,
  "sections": [],
  "topics": ["<ids>"],
  "minutes": 90,
  "pages": { "from": 153, "to": 161 },
  "units": 0,
  "note": "Stuck on 5.14",
  "xp": 245,
  "xpBreakdown": { "time": 202, "exercises": 43, "version": 1 },
  "operationId": "…",
  "createdAt": "…"
}
```

- `resourceId` and `sections` are optional. A log with only topics is valid.
- `units` counts lectures or videos for kinds that are not paged.
- The exercises of a log are separate records (below). The log does not keep counts, so a later change to an exercise changes the totals at once.
- `xp` is stored when the log is saved, as for language logs, with a formula version.
- `operationId` comes from the `Idempotency-Key` header, so the Android outbox does not make duplicates.

### Exercise

An exercise is one problem that you tried. The app knows where it is, not what it says.

```json
{
  "_id": "…",
  "logId": "…",
  "topics": ["<id of Newton's binomial>"],
  "where": {
    "resourceId": "…",
    "sectionId": "…",
    "page": 160,
    "label": "5.14",
    "text": null
  },
  "createdAt": "…"
}
```

- `where` is filled from the log (resource and section) and you add the page and the label ("5.14", "Problem 3b"). Without a resource, `text` holds a free description ("OBM 2019, question 4").
- An exercise starts with the topic you entered it under, and you can add more.

### Attempt

Each time you mark an exercise, the app adds an attempt. Attempts are never changed, only added or deleted.

```json
{
  "_id": "…",
  "exerciseId": "…",
  "date": "…",
  "result": "wrong",
  "source": "log",
  "seconds": null,
  "xp": 0
}
```

- `source` is `log` for the first try and `review` for a review.
- The review state of an exercise (FSRS memory state and due date) is not stored. The server computes it from the attempts in date order. This has two benefits:
  - The sync is simple and safe: attempts from two computers merge as a set, and the state is the same on both.
  - A change of scheduler (FSRS parameters, or RWKV later) applies to all past history.

### Effective topics

A log counts for its own topics, the topics of its sections, the topics of its resource, and the topics of its exercises, plus all ancestors of each. An exercise counts for its own topics and their ancestors. Each set has no duplicates. So a log tagged "Newton's binomial" counts once for Newton's binomial, once for Combinatorics, and once for Math, even if you also tagged Math by hand. When a topic has two parents, a log counts for both branches, but only once for a shared ancestor.

The server computes these sets on each request. Nothing stores them, so moving a topic to another field changes all past statistics at once.

## 3. Exercise reviews

### Which exercises come back

An exercise enters the review queue when its first attempt is wrong. An exercise that was right the first time has no reviews (open question 19).

### Scheduler

- **FSRS-6**, through the Rust `fsrs` crate of the open-spaced-repetition project (the crate that Anki uses). It computes the next memory state and the interval, and it can fit parameters to your own history later.
- Right maps to the FSRS grade Good, and wrong maps to Again (open question 20).
- Desired retention is a setting, default 0.9.
- Until there are enough reviews to fit parameters, the default FSRS-6 parameters apply.
- **RWKV:** I did not find a model named RWKV-Instant. The spaced repetition benchmark has RWKV and RWKV-P, which beat FSRS in its tests. They are networks trained once on thousands of users, so they need no training per user, but I found no released Rust version, and the benchmark author has said they are too heavy to run for many cards on a phone. Because the state comes from the attempts, the scheduler can change later without losing anything (open questions 17 and 18).

### Review flow

1. A "Reviews" card on the STEM home and on Home (with Both or STEM on) shows the number due today.
2. The review screen shows one exercise at a time: where it is (resource, section, page, label, or the text), its topics, how many times you tried it, and the result of the last try. It never shows the problem, because the app does not have it.
3. You go to the book or the page, solve it, and press Right or Wrong. The app adds an attempt and shows the next one.
4. A timer runs per exercise, so the review time can count as study time and XP (open questions 23 and 24).

## 4. Logging flow and UI

### Log form (`StemLogForm`)

Reachable from the STEM home, a resource page (resource preselected), a section row (section preselected), and the Android create button when the switch is on STEM.

1. **Resource:** optional. A dropdown of active resources, newest log first, with "None" and "New resource".
2. **Sections:** optional, only with a resource. A multi-select in book order. The form preselects the section of your last log of the resource, as `VnRoutePicker` does with `myLastRouteId`. "Add section" creates one inline.
3. **Topics:** inherited topics show as chips, plus a tree picker to add more. The picker searches by name and shows the path ("Math › Combinatorics › Newton's binomial").
4. **Time, date, pages or units:** the same inputs as the language form (`DatePickerInput`, time field).
5. **Exercises:** for each topic of the log, a number field ("Exercises: 8"). The number makes that many rows. Each row has a label field and a Right/Wrong toggle that starts at Right, so you change only the wrong ones. The label auto-numbers from the first one (5.10, 5.11, …) when the first label ends in a number. A wrong row shows the page and label fields more prominently, because the review needs to find the exercise.
6. **Note.**

### Screens

| Route | Screen | Content |
| --- | --- | --- |
| `/stem` | STEM home | Today and this week, streak, reviews due, active resources with progress, recent logs, a log button |
| `/stem/reviews` | Reviews | The review flow of part 3 |
| `/stem/resources` | Resource list | Filters by kind, status, and topic. Cards with progress and accuracy |
| `/stem/resources/:id` | Resource page | Header, sections as an ordered list with time, exercises, accuracy, and status per row, the logs, edit and delete |
| `/stem/topics` | Topic tree | Expand and collapse, add, rename, move, add a second parent, archive, merge. Each row shows time, exercises, accuracy, and level |
| `/stem/topics/:id` | Topic page | Statistics of the topic and its children, resources and sections that carry it, its exercises in review |
| `/stem/logs` | Log list | Same layout and selection as the language log list |
| `/stem/stats` | STEM statistics | Part 6 |

The frontend code lives in `Frontend/src/stem/` (screens, components, hooks) and `api/stemApi.ts`. UI text goes in a new `stem` namespace of the i18next catalog. Error texts for `stem.*` codes go in `errors.json`, and the server test that checks codes also reads the codes of the new crate.

### The switch

A persisted switch, `store/studyScope.ts`, holds `languages`, `stem`, or `both`. It works like `statsLanguage`, and screens put it in their query keys.

- **Web:** a segmented control at the top of Home, the log list, and statistics.
- **Android:** the same control in the native header of Home and Records (no fourth tab). The create button opens the form of the active side, and with Both it asks which one.
- The language switcher (`StatsLanguageSwitcher`) stays, and it shows only when the scope has languages.

## 5. XP and levels

### Categories

Today the language side has two categories, reading and listening. STEM becomes a third category beside them. Each subject of STEM is a subcategory.

`GET /api/levels` (host endpoint) returns one tree:

```text
Total
├── Languages
│   ├── Japanese
│   ├── Chinese
│   ├── Reading
│   └── Listening
└── STEM
    ├── Math
    ├── Physics
    ├── Chemistry
    └── Biology
```

Each node has XP, level, and XP to the next level, with the same curve as today. The profile shows Total as the main level (open question 27).

### STEM XP formula (proposal)

- **Time:** 135 XP per hour, the same rate as language time, so one hour of study is worth the same on both sides.
- **Exercises:** a fixed amount per exercise: more for right on the first try, less for a right review, none for a wrong one (amounts in open question 26).
- **Reviews:** with the review timer, review time also gives time XP.
- **Subjects:** the XP of a log goes to the subjects of its effective topics, split evenly. The XP of an exercise goes to the subjects of its own topics. So the subject levels add up to the STEM level (open question 28).
- The XP is stored on each log and attempt with a formula version, as for language logs.

## 6. Statistics and combined views

### STEM statistics (`GET /api/stem/stats`)

Parameters: period (`week`, `month`, `year`, `all`, or `from`/`to`), and optional `topic`, `resource`, or `kind`.

- **Time:** total, per day, per subject, field, and topic.
- **Exercises:** tried, right on the first try, accuracy, exercises per hour, per topic and per resource.
- **Reviews:** due, done, retention (right reviews out of all reviews), and the exercises that failed most often.
- **Topic breakdown:** the tree with time, exercises, and accuracy at each node, as a sunburst or a nested bar list.
- **Resources:** time, pages per hour, progress, and the sections with the most time or the lowest accuracy.
- **Heatmap and streak:** one entry per day, with the same `DayRule` as the language side.
- **Neglected topics:** topics that had time before but none in the last N days.

### Combined views

- Each side gives a daily summary: `GET /api/users/{name}/days` (new, languages) and `GET /api/stem/days`, each `[{ "day": "2026-12-21", "minutes": 75 }]` for a range, with the same day rule. The frontend merges them.
- **Heatmap:** with Both, a cell is the sum of minutes, and the tooltip splits them.
- **Streak:** with Both, a day counts when either side has time.
- **Home:** with Both, the today and this month cards show the sum and the split.
- **Profile:** the total level first, then the languages band as today, then a STEM band (hours, exercises, top subjects, subject levels).
- **Goals:** STEM goals (minutes, exercises, or reviews, by topic) and a combined study time goal. Which ones come first is open question 31.

## 7. Sync, backups, and build impact

- **Existing data:** no change. `nihongotracker.db` keeps its schema. `stem.db` starts empty with its own schema version.
- **Sync (phase 1):** the STEM store records its changes the same way as `Server/` (`sync_out`, `sync_stamps`) and writes them under `stem/devices/<device>/` in the same GitHub repository. `sync.rs` runs both stores in one pass. Logs, topics, resources, sections, exercises, and attempts sync. Settings that belong to one computer stay local.
- **Backups:** `backup.rs` adds a compact copy of `stem.db` to the backup file. A restore replaces both databases, or only `nihongotracker.db` for an older backup without a STEM part.
- **Close order:** `App::close` (in `api/devices.rs`) ends with `store().checkpoint()`. It must also checkpoint the STEM store. Keep the order: stop the server, then checkpoint the stores.
- **Cargo:** `Server/Cargo.toml` adds `nihongotracker-stem = { path = "../Stem", optional = true }` and a default feature `stem`. The `fsrs` crate adds build time to the server, but not to the Android app, which has no Rust code.
- **CSV export:** `stem-logs.csv` and `stem-exercises.csv`, with topics written as paths.
- **CI and releases:** the desktop and Android workflows build `Server/`, so they also build the crate. Add `cargo test` and `cargo clippy --all-targets` for `Stem/`.
- **Android offline:** new outbox types `stemLog` and `stemAttempt`, with idempotency keys. Reviews work offline from the cached due list, and the server computes the new state after the phone reconnects.
- **Documentation:** `Stem/README.md` for the design and the settings, a short section in `Server/README.md` about the mount and `/api/levels`, and the agent guide (`CLAUDE.md`) for the new folders and rules.

## 8. Build order

Each phase is one pull request that works on its own.

1. **Crate, store, and sync.** `Stem/` with `stem.db`, topics (tree, several parents, cycle check, delete and merge), resources, sections, logs, exercises, attempts, the effective topic rule, the GitHub sync, backups, and tests. Mounted at `/api/stem`.
2. **Frontend basics.** `stemApi.ts`, the switch, topic tree screen, resource list and page, section editor with bulk paste, log form with exercises, log list. Works on desktop and Android.
3. **Reviews.** FSRS through the `fsrs` crate, the due list, the review screen with its timer, the Android outbox types.
4. **XP and levels.** STEM XP, `GET /api/levels`, the total level on the profile and Home, subject levels.
5. **Statistics and combined views.** STEM statistics, `days` endpoints, merged heatmap, streak, Home cards, and the profile band.
6. **Later.** STEM goals, CSV export and import, programming as a subject, the session timer for STEM, FSRS parameter fitting, and RWKV if a usable version exists.

## Open questions

Each question has my suggestion in brackets. An answer of "ok" takes the suggestion.

### Topics

1. **Starting topics.** Should the first start create only the four subjects, or also a list of common fields per subject (for example Math: Algebra, Analysis, Combinatorics, Geometry, Number theory, Probability)? [Subjects and common fields. You add the specific topics.]
2. **Stopping at a field.** Can a log or exercise use a field (for example "Combinatorics") without a specific topic? [Yes, any level.]
3. **Programming.** Add it as a fifth subject now, or later? [Later, when you want it.]
4. **Same name, two places.** When "Kinematics" exists under Physics and Biology, are they two separate topics, or one topic with two parents? [Two separate topics, unless you add the second parent yourself.]

### Resources and sections

5. **Resource needed for exercises.** Exercises without a resource need a text for where they are. Is that fine? [Yes.]
6. **Kinds.** Is the list textbook, course, lecture series, problem set, video, paper, other complete? Add "past exam" or "olympiad"? [Add "past exam".]
7. **Section levels.** Are two levels (chapter and section) enough? [Yes.]
8. **Book search.** Should "New resource" search books (the existing Google Books search) to fill the title, authors, and cover? [Yes.]
9. **CSCA app.** Should study in your CSCA app count here (for example a daily import of its time and answers), or do the two stay apart? [Apart for now.]

### Logging

10. **Time.** Must every log have a time, or can a log have only exercises? [Time is optional when the log has exercises.]
11. **Pages.** A range (from page to page), a count, or either? [Either.]
12. **Exercise topics.** In the form, exercises are counted per topic of the log. Is that the flow you meant? [Yes.]
13. **Results.** Only right and wrong, or also "partly right" and "used the solution"? [Right and wrong only. "Used the solution" counts as wrong.]
14. **Labels.** Is a label required for a wrong exercise, so the review can find it? [Required when there is no page. Optional for right ones.]
15. **Editing later.** Can you change an exercise from right to wrong after saving (for example when you check the answers the next day)? [Yes. It changes the first attempt, and the review state follows.]
16. **Session timer.** Should the Android session timer work for STEM? [Later phase.]

### Reviews

17. **RWKV-Instant.** Do you have a link to it? [FSRS-6 now. I look at RWKV again if there is a Rust or ONNX version.]
18. **Swappable scheduler.** Is it fine that the review state is always computed from the attempts, so a change of scheduler changes past intervals? [Yes.]
19. **Right first time.** Should an exercise that was right on the first try ever come back, for example when you mark it "unsure"? [Add an "unsure" toggle that puts it in reviews.]
20. **Grades.** Only Right and Wrong, or also Hard and Easy? [Right and Wrong.]
21. **Retirement.** Should an exercise leave the queue after some rights in a row, or stay until the interval is very long? [It stays. FSRS spaces it out. A "Retire" button removes it by hand.]
22. **Daily limit.** Should there be a maximum of reviews per day? [No limit, but the screen shows the count before you start.]
23. **Review time.** Should review time count as study time in the heatmap and streak? [Yes.]
24. **Review timer.** Time each exercise with a timer on the review screen, or type the total at the end? [Timer, which you can pause.]
25. **Notes on failure.** Should a wrong review let you write a short note on what went wrong, shown next time? [Yes.]

### XP and levels

26. **Exercise XP.** How much XP for a right first try and for a right review? [10 XP for a right first try (about 4.5 minutes of study) and 5 XP for a right review. Wrong gives none.]
27. **Main level.** Should the profile's main level become the total of languages and STEM? [Yes, with the breakdown under it.]
28. **Several subjects.** When a log has topics in two subjects, split its XP evenly, or give the full XP to each subject? [Split evenly, so the subjects add up to STEM.]
29. **Difficulty.** Language XP has a difficulty bonus. Should STEM resources or exercises have a difficulty (for example 1 to 5) that adds XP? [Not in the first version.]
30. **Field levels.** Levels for fields and topics too, or only for subjects? [Subjects only. Fields and topics show XP without a level.]

### Combined views and goals

31. **Goals.** Which STEM goals do you want first: minutes, exercises, or reviews per day or week, each optionally for a topic? [Minutes and exercises.]
32. **Streak.** With Both, does a day count when either side has time? Should the app also show separate streaks? [Either side counts. Separate streaks show in each scope.]
33. **Default scope.** Which scope should the app open with? [Both.]
34. **Heatmap colors.** One color for the sum, or two colors for the two sides? [One color, split in the tooltip.]
35. **Wrapped and Insights.** Add STEM to Wrapped and Insights? [Later.]

### Sync and data

36. **Sync repository.** Same GitHub repository as today, in a `stem/` folder? [Yes.]
37. **Old records.** Do you have STEM study records (a spreadsheet, another app) to import? [If yes, tell me the format and I add an import in phase 1.]
