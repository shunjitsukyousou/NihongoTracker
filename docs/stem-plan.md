# Plan: STEM study tracking

> The Android app is gone (December 2026). The browser of the phone opens the app from the computer instead, with the screens of a narrow browser. The parts about Android, the native screens, and the phone without the computer are history.

Status: phase 1 (the server part) and phase 2 (the screens and the phone without the computer) are built. Phase 3 (reviews and the problem timer), phase 4 (XP and levels), and phase 5 (statistics, streaks, and combined views) are built too. [later.md](later.md) lists all open work. The part "Changes during phase 1" lists where the code differs from the ninth version of this plan. [stem-screens.md](stem-screens.md) plans the screens in detail. [stem-skills-plan.md](stem-skills-plan.md) plans what comes next: skills with prerequisites (built for Math) and states.

## Goal

Track study of Math, Physics, Chemistry, and Biology (and later programming) in the same app as the language tracker.

- Study comes from many kinds of resources, not only books. A log does not need a resource.
- A resource is divided into sections (chapters, topics, lectures), like the routes of a visual novel.
- Topics form a tree: Subject → Field → Topic, for example Math → Combinatorics → Newton's binomial. A resource, a section, a log, or an exercise can have more than one value at each level, and a topic can sit under more than one parent.
- Each exercise is recorded one by one as right or wrong, with where it is (not its content). Exercises that were wrong come back in spaced repetition reviews.
- STEM gives XP for exercises, not for time. Only a resource in a language gives XP for its time, to that language (decided 2026-12-31). STEM is a category beside reading and listening. Every node of the tree has XP and a level, and each level is the sum of the levels below it: topics add up to fields, fields to subjects, subjects to STEM, and STEM and languages to the total.
- Streaks are separate for each language and each STEM subject.
- The STEM data and code stay separate from the language data and code. The frontend shows both, alone or combined.
- The texthooker does not apply to STEM. Logs are manual.

## Decisions so far

### First round (2026-12-21)

| # | Question | Decision |
| --- | --- | --- |
| 1 | One program or two | One program. STEM is a separate crate with its own database inside the same server process |
| 2 | Must a log name a resource | No. A resource is optional |
| 3 | Topics under two fields | Yes. A topic can have more than one parent |
| 4 | Which problems | Each exercise is marked right or wrong, under a topic, with where it is. Wrong exercises get spaced repetition reviews |
| 5 | XP and levels | STEM is an XP category beside reading and listening |
| 6 | Android navigation | A switch, not a fourth tab |
| 7 | More than one computer | Yes, so STEM syncs from the first phase |

### Second round (2026-12-21)

The numbers are the ones of the second list of questions.

| # | Topic | Decision |
| --- | --- | --- |
| 1 | Starting topics | The four subjects and a list of common fields. You add the specific topics |
| 2 | Stopping at a field | A log or exercise can use a subject or field without a specific topic |
| 3 | Programming | Later |
| 5 | Exercises without a resource | A short text says where they are |
| 6 | Resource kinds | Add "past exam" |
| 7 | Section levels | Two (chapter and section) |
| 8 | Book search | "New resource" searches books to fill the title, authors, and cover |
| 9 | CSCA app | Its good features come into this app, and the owner then deletes it (2026-12-31). Its results do not come |
| 10 | Time | Optional when the log has exercises |
| 11 | Pages | A range or a count |
| 13 | Results | Right or wrong. "Used the solution" counts as wrong |
| 15 | Editing later | You can change a result after saving |
| 16 | Session timer | Later (replaced in the sixth round by the problem timer, part 4) |
| 17 | Scheduler | FSRS-7 since 2026-12-23, FSRS-6 before. RWKV later, when it can run (part 3) |
| 18 | Swappable scheduler | The review state comes from the attempts, so a new scheduler changes past intervals |
| 19 | Unsure | An "unsure" toggle puts a right exercise in reviews |
| 20 | Grades | Right and Wrong only |
| 21 | Retirement | No automatic retirement. A Retire button removes an exercise by hand |
| 22 | Daily limit | None. The screen shows the count before you start |
| 23 | Review time | Counts in the heatmap and the streak |
| 24 | Review timer | A timer per exercise. You can change its time before you submit. Undo is available after you submit |
| 26 | Exercise XP | Depends on difficulty (third round) |
| 27 | Main level | The total of languages and STEM |
| 28 | Several subjects | XP splits evenly by default, and you can change the ratio |
| 29 | Difficulty bonus on time | Later (fourth round: time gives no XP) |
| 30 | Levels | Every node has a level. A subject is the sum of its fields, and a field is the sum of its topics |
| 31 | First goals | Minutes and exercises |
| 32 | Streaks | One streak for each language and each STEM subject. A combined day needs both sides |
| 33 | Default scope | Both |
| 34 | Heatmap | One color, with the split in the tooltip |
| 35 | Wrapped and Insights | Later |
| 36 | Sync | Same GitHub repository, separate files |
| 37 | Old records | None to import |

### Third round (2026-12-21)

| # | Topic | Decision |
| --- | --- | --- |
| 1 | Same name, two meanings | Two parents for the same idea, two nodes for the same name |
| 2 | Exercise layout | A count per topic, all rows Right, you tap the wrong ones |
| 3 | Labels | Required for a wrong or unsure exercise (or the text without a resource). Replaced in the sixth round by the exercise number |
| 4 | Notes | On the row of the log form and on the review screen, both optional |
| 5 | Difficulty source | Your rating for the first try, FSRS difficulty for reviews |
| 6 | Difficulty scale | Relative to the problems of the same resource: 1 is among its easiest, 5 among its hardest |
| 7 | Exercise XP | 2 XP × difficulty for a right first try |
| 8 | Subject ratio | Set by hand on each exercise that has more than one subject |
| 9 | Two parents | Half the XP to each parent |
| 10 | Combined streak | Any language and any subject on the same day |
| 11 | More streaks | Also one for all languages and one for all of STEM |
| 12 | Field and topic streaks | None |
| 13 | Undo | The answers of the current review session. Older reviews change on the exercise page |
| 14 | RWKV | FSRS now. RWKV later as a second scheduler |

### Fourth round (2026-12-21)

| # | Topic | Decision |
| --- | --- | --- |
| 1 | Difficulty rating | Optional since 2026-12-28 (it was required). The form can set one rating for a range of exercises at once |
| 2 | Review XP | 1 XP × FSRS difficulty, rounded (1 to 10). Default, not discussed |
| 3 | Time XP | None. In STEM, time gives statistics, streaks, and the heatmap, but no XP |
| 4 | Ratio prefill | A two-subject exercise starts at an even split. Default, not discussed |
| 5 | Book level | Yes, a level per resource |

### Fifth round (2026-12-21)

| # | Topic | Decision |
| --- | --- | --- |
| 1 | When the resource level comes | In the first version of STEM XP. Default, not discussed |
| 2 | Level scale | Five levels with the multipliers ×0.5, ×0.75, ×1, ×1.5, ×2, without fixed labels. You pick the level when you first add a resource |
| 3 | Weight in the total level | STEM stays a small part of the total level. Default, not discussed |

### Sixth round (2026-12-21)

| Topic | Decision |
| --- | --- |
| Problem timer | A timer for the study session. Stopping it opens the log form with the rows and times filled in. Details in part 4 |
| Checking answers | You check each answer right after the problem, so the timer has Right and Wrong in place of Next problem. One press saves the time and the result and starts the next problem |
| Exercise reference | No page and no printed label. An exercise is a number from 1 to x in the order it appears in its section, also where the book starts its own numbering again |
| Second try in a log | Logging an exercise that you did before counts as a review: for the review schedule and for review XP |

Defaults that I chose for the exercise number, not discussed:

- The form and the timer continue from the last number logged in that section. The number stays editable, so you can skip problems.
- The highest number of a section is its exercise count, unless you set the count by hand.
- A range ("1 to 8") makes rows 1 to 8 at once.
- A resource without sections counts its exercises from 1 to x over the whole resource.
- The same number again is the same exercise (part 2).

### Changes during phase 1

The real code made these changes necessary or safer. None of them changes a decision of the tables above.

| Topic | Before | Now | Reason |
| --- | --- | --- | --- |
| Link between an attempt and a log | The exercise had `logId` | The attempt has `logId` and `order` (its row) | An exercise that you redo belongs to more than one log |
| First try, redo, review | Stored on the attempt | The server finds the first try from the dates. The attempt stores only whether it came from a log or a review | You can add an older log later, and two computers can both record a first try |
| XP of an attempt | Stored from the start | Not stored. Phase 4 computes it on each request | The records already have all values of the formula |
| ID of an exercise | Two records, which the server joins after a sync | The ID comes from the resource, section, and number, so both computers make the same record | No join can fail or lose an attempt |
| Deleted topic | Removed from every record | Its records and children read as its parents. A record of a deleted field still counts for the subject | A rewrite of all records could undo a change of the other computer |
| Deleted subject | Its fields move to its parents, but it has none | The app refuses while the subject has fields of its own | The fields would become subjects |
| Deleted resource or section | Not described | Hidden. Its logs and exercises keep it | History stays complete |
| Exercise without attempts | Not described | Hidden. Its number starts again when you log it | A review from another computer still finds it |
| Topic of a log | Optional | At least one, from the log, its section, its resource, or an exercise | Time without a subject would be missing from every subject total |
| Older backup without STEM data | Not described | A restore keeps the current STEM data | The backup says nothing about it |
| Day rule and level curve | The crate gets them from the start | They come with the first phase that uses them | Phase 1 has no days or levels |
| A panic in STEM code | Ends only its connection | Closes the desktop app, because the release build uses `panic = "abort"` | This is how the app is built today. STEM code returns errors instead |

## What exists today

These parts of the current code shape the plan:

- `Server/` is one Rust program (axum and SQLite). `server::start` opens `nihongotracker.db`, builds `App`, and serves the API under `/api` and the built frontend.
- `api::services` builds the API router once and uses it twice: on the main port (desktop browser and Tauri window) and on the phone port (Android app, with `devices::only_paired`). Any router mounted inside `services` is available to the phone with the same pairing and token.
- `store.rs` keeps logs in the `logs` table and all other records as JSON in the `documents` table, with a copy in memory. Statistics come from the logs on each request.
- `vn_routes.rs` is the closest model for sections. A route is a `VnRoute` document with a `mediaId`. A VN log names one route in `vnRoute`. The numbers of a route come from the logs that name it.
- Tags (`api/tags.rs`) are flat: a name and a color.
- `xp.rs` gives 135 XP per credited hour and stores the XP on each log when it is created. `level.rs` turns XP into a level.
- `day.rs` gives `DayRule` (time zone and `dayStartHour`) and `streaks`.
- The frontend reaches the API through `api/axiosConfig.ts`. `apiBaseUrl()` is `/api/` in a browser and `http://<computer>:3001/api/` in the Android app. The Android app caches GET responses, queues changes offline, and sends `Idempotency-Key` on logs.
- `store/statsLanguage.ts` is a persisted switch that statistics screens read and put in their query keys.
- `sync.rs` syncs records through a private GitHub repository, with "newest change wins" for each record. `backup.rs` copies `nihongotracker.db`.

## 1. How the backend runs

STEM is a new Rust crate, `Stem/` (library name `nihongotracker_stem`), next to `Server/`.

- It has its own SQLite file, `stem.db`, in the same data folder. It never opens `nihongotracker.db`, and `Server/` never reads `stem.db`.
- It has its own store, its own error codes (prefix `stem.`), its own tests, and its own `Router`.
- `Server/` depends on it as a path dependency behind a default Cargo feature `stem`. `api::services` nests its router at `/api/stem`, so the main port and the phone port both have it.
- The crate will get two things from the host (from the phase that first uses them): the day rule (time zone, `dayStartHour`, `weekStartsOn`), and the level curve of `level.rs`, so a STEM level and a language level mean the same thing.
- The host has one endpoint that reads both sides: `GET /api/levels` (part 5).
- The STEM store has its own lock, so a stuck STEM request blocks only STEM routes. A panic closes the desktop app, because its release build uses `panic = "abort"`, so STEM code returns errors instead.

The frontend calls STEM through the same axios instance with paths under `stem/`, so the phone token, the offline cache, and the connection check work without change. Desktop and Android need no native change.

## 2. Data model

All records are JSON documents in `stem.db`. Logs and attempts get their own tables, because statistics and the scheduler scan them.

### Topic (the tag tree)

```json
{
  "_id": "…",
  "name": "Le Chatelier's principle",
  "parents": ["<id of Chemical equilibrium>"],
  "color": "#…",
  "order": 3,
  "archived": false
}
```

- A node with no parents is a subject. Its depth gives its level: subject 1, field 2, topic 3. Depth is limited to 3.
- A node can have more than one parent, when it is the same idea in two places. Example: "Logarithms" under Math → Algebra and under Chemistry → Acids and bases (pH is a logarithm).
- Two ideas with the same name are two nodes. Example: "Equilibrium" in Chemistry (reactions that run both ways) and "Equilibrium" in Physics (forces that cancel). They share a name, not a meaning.
- A node can never be its own ancestor. Names are unique among siblings only.
- Deleting a node gives its records and its children to its parents. A subject with fields of its own cannot be deleted. Merging gives the records and children to another topic. Archiving hides it from pickers but keeps its history.
- The first start creates the four subjects and common fields, for example:
  - Math: Algebra, Functions, Geometry, Trigonometry, Combinatorics, Probability and statistics, Sequences, Calculus, Number theory
  - Physics: Kinematics, Dynamics, Energy and momentum, Gravitation, Fluids, Thermodynamics, Waves and sound, Optics, Electricity, Magnetism, Modern physics
  - Chemistry: Atomic structure, Periodic table, Bonding, Stoichiometry, Gases, Solutions, Thermochemistry, Kinetics, Chemical equilibrium, Acids and bases, Electrochemistry, Organic chemistry
  - Biology: Cell biology, Biochemistry, Genetics, Evolution, Ecology, Human physiology, Plant biology, Microbiology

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
  "level": 3,
  "status": "active"
}
```

- `kind` is one of `textbook`, `course`, `lecture-series`, `problem-set`, `past-exam`, `video`, `paper`, `quiz`, `other`. An older version of the app cannot show the kind `quiz`, so update all computers before the first one.
- `length.unit` is `pages`, `lectures`, `videos`, `problems`, or none.
- `status` is `planned`, `active`, `paused`, `finished`, or `dropped`.
- `level` is the level of the resource as a whole, from 1 to 5. It has no fixed meaning: you decide it when you add the resource, by comparing it with your other resources. It multiplies the XP of its exercises (part 5). The difficulty of an exercise stays relative to the other problems of the same resource.
- The level is required in "New resource". The form shows the five levels with their multipliers and, beside each one, your resources at that level, so you can compare.
- You can change the level later. The XP of all exercises of the resource follows, also past ones. The edit dialog shows how much XP changes before you save.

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

- `status` is `not-started`, `in-progress`, or `done`.
- Sections are ordered, in two levels. `exerciseCount` gives "31 of 46 done". Without a count that you set, it is the highest exercise number logged in the section. A log starts its sections, and the log form can set them to done. A deleted log takes that back. A chapter follows its sections. You can also set `status` by hand.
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
  "pageCount": null,
  "units": 0,
  "note": "",
  "operationId": "…"
}
```

- `resourceId` and `sections` are optional. `minutes` is optional when the log has exercises.
- `pages` is a range, or `pageCount` is a count.
- A log has no XP of its own. Its exercises have XP.
- The exercises of a log are separate records.

### Exercise

An exercise is one problem that you tried. The app knows where it is. Since 2026-12-26, it can also keep what the problem says, as a text and photos (`Stem/README.md`).

```json
{
  "_id": "…",
  "topics": ["<id of Newton's binomial>"],
  "where": { "resourceId": "…", "sectionId": "…", "number": 14, "text": null },
  "difficulty": 4,
  "shares": { "<id of Physics>": 70, "<id of Math>": 30 },
  "unsure": false,
  "retired": false,
  "note": ""
}
```

- **The number** is the position of the exercise in its section: the first exercise of the section is 1, the next is 2, and so on to the end of the section, in the order they appear. It ignores the numbering of the book, so a section that has "Exercises 1 to 10" and later "Problems 1 to 6" has the numbers 1 to 16. A resource without sections counts over the whole resource.
- (resource, section, number) names one exercise. When you log a number that exists, the form shows its last result and date, and the new try becomes a new attempt of the same exercise, not a second exercise. It counts as a review (part 3). Two computers that log the same new exercise before a sync make the same record, because its ID comes from the resource, section, and number. All attempts stay.
- Without a resource, `text` says where the exercise is: "Fuvest 2024, second phase, question 4". It is required for a wrong or unsure exercise, so the review can point to it.
- **The note** is a short text that you write about the exercise, for example "forgot to square the denominator". The review screen shows it next time.
- **The difficulty** is your rating from 1 to 5, relative to the other problems of the same resource: 1 is among its easiest, 5 among its hardest. It is optional since 2026-12-28, and an exercise without one counts as 3. The level of the resource tells an easy book from an olympiad book.
- **The shares** are the subject ratio of an exercise with topics in more than one subject, for example Physics 70 and Math 30. It starts at an even split, and you change it by hand on that exercise. An exercise with one subject has none.
- `unsure` puts a right exercise in the reviews. `retired` takes an exercise out of them.

### Attempt

Each time you mark an exercise, the app adds an attempt.

```json
{
  "_id": "…",
  "exerciseId": "…",
  "logId": "…",
  "order": 0,
  "date": "…",
  "result": "wrong",
  "origin": "log",
  "seconds": 240
}
```

- `logId` is the log of the attempt, and `order` is its row. An answer on the review screen has no log. `origin` is `log` or `review`.
- The API adds `source` from the order of the attempts: `first` for the first try, `review` for a try on the review screen, and `redo` for a later try in a log or the timer. The scheduler, review XP, and retention treat `review` and `redo` the same. Statistics can still show where a try came from.
- Undo deletes the attempt. Changing a result later changes its attempt.
- The review state of an exercise (FSRS memory state and due date) is not stored. The server computes it from the attempts in date order. So the sync merges attempts as a set, and a new scheduler applies to all past history.

### Effective topics

A log counts for its own topics, the topics of its sections and their chapters, of its resource, and of its exercises, plus all their ancestors, with no duplicates. An exercise counts for its own topics and their ancestors. Time and exercise statistics use these sets, so a log on two topics shows its full time on each topic. XP is different (part 5), because XP must add up.

## 3. Exercise reviews

### Which exercises come back

An exercise enters the review queue when its first attempt is wrong, or when you mark it unsure. A right first try followed by a wrong redo also puts it in the queue. It stays until you retire it.

A redo in a log counts as a review. So a due exercise that you solve again during normal study is reviewed, and the review screen does not ask for it again until its next due date.

### Scheduler

- **FSRS-7** (FSRS-6 until 2026-12-23), through the Rust `fsrs` crate of the open-spaced-repetition project (the crate that Anki uses). Right maps to Good, and wrong maps to Again. Desired retention is a setting, default 0.9. Default parameters apply until there are enough reviews to fit your own.
- The scheduler is behind one Rust trait: it gets the attempts of an exercise and gives the probability of recall now and the next due date. A second scheduler only needs a new implementation of this trait.

### RWKV (anki-rwkv)

I read [JSchoreels/anki-rwkv](https://github.com/JSchoreels/anki-rwkv). Its "Instant" model is one of two heads of the same RWKV-7 network: it predicts the next Anki grade, and the recall probability is 1 minus the chance of Again.

Why it cannot be the scheduler yet:

1. **No weights.** The repository trains models but publishes none. Training needs the 10,000-user Anki dataset and a CUDA graphics card, and this computer has none.
2. **No license.** The repository states no license, so its code cannot be copied into this app.
3. **Python and CUDA.** It runs in PyTorch. A related repository ([Expertium/rwkv-anki-autoresearch](https://github.com/Expertium/rwkv-anki-autoresearch)) has an experimental Rust inference folder, but no weights and no license either.
4. **Different data.** It learns from Anki flashcards with four grades and deck, note, and preset structure. Exercises here have two results and no such structure, so its accuracy on exercises is unknown.
5. **No intervals.** It gives a recall probability, not a due date. The app would need to search for the delay where the probability falls to the desired retention.

When a trained model with a license and a Rust or ONNX runtime exists, it can be a second implementation of the scheduler trait. FSRS stays as the fallback.

### Review flow

1. A "Reviews" card on Home (scope STEM or Both) and on the STEM home shows how many are due today.
2. The review screen shows one exercise: where it is (resource, section, and number, for example "Concrete Mathematics, 5.1 Binomial coefficients, exercise 14", or the text), its topics, its note, how many times you tried it, and the last result. The problem itself is not in the app.
3. A timer runs while the exercise is on screen. You can pause it, and you can tap the time to change it before you answer, for example after you left the computer.
4. You go to the book, solve the exercise, change the note if you want, and press Right or Wrong. There is no second step. After a wrong answer, the next screen also asks why (concept, calculation, or misread), and you can ignore it.
5. An Undo button takes back the last answer, and pressing it again takes back the one before, until you leave the screen.

## 4. Logging flow and UI

### Log form (`StemLogForm`)

1. **Resource:** optional, newest first, with "None" and "New resource" (with book search).
2. **Sections:** optional, only with a resource, in book order. The form preselects the section of your last log of the resource.
3. **Topics:** inherited topics show as chips, plus a tree picker with search that shows the path ("Math › Combinatorics › Newton's binomial").
4. **Time, date, pages or units.**
5. **Exercises:** each topic of the log has a field "Exercises: 5". It makes 5 rows under that topic, all Right. You tap the wrong ones, and each row has a number, a difficulty, and a small note button.
   - **Numbers:** they continue from the last number logged in the section, in the order of the rows. You can also type a range ("1 to 8"). Each number stays editable, for skipped problems.
   - **Difficulty for a range:** select rows (tap the first, then hold Shift or long-press the last) and pick one difficulty for all of them, for example "1 to 8: 2". Then change single rows. A row can stay without one.
6. **Subject ratio:** an exercise row with topics in two or more subjects shows a ratio control, at an even split until you change it.
7. **Note.**

### Screens

| Route | Screen | Content |
| --- | --- | --- |
| `/stem` | STEM home | Today and this week, streaks, reviews due, active resources with progress, recent logs |
| `/stem/reviews` | Reviews | The review flow of part 3 |
| `/stem/resources` | Resource list | Filters by kind, status, and topic |
| `/stem/resources/:id` | Resource page | Sections with time, exercises, accuracy, and status per row, the logs |
| `/stem/topics` | Topic tree | Add, rename, move, add a second parent, archive, merge. Each row shows time, exercises, accuracy, XP, and level |
| `/stem/topics/:id` | Topic page | Statistics of the topic and its children, resources and sections that carry it, its exercises in review |
| `/stem/logs` | Log list | Same layout and selection as the language log list |
| `/stem/stats` | STEM statistics | Part 6 |

The frontend code lives in `Frontend/src/stem/` and `api/stemApi.ts`. UI text is in the components.

### Problem timer

You log after the study session. The problem timer records the time of each problem while you study, so the log form starts with one row per problem and its time.

**Controls**

| Control | What it does |
| --- | --- |
| Start | Starts the session. Optional: pick the resource, section, and topic first, so the form starts with them |
| Right, Wrong | Ends the current problem with that result and its time, and starts the next problem. Time spent checking the answer is part of the problem, unless you edit it |
| Reading | Ends the current problem without a result and starts time that belongs to no problem (reading theory, watching a lecture). During reading, Right and Wrong are replaced by Start problem |
| Skip | Moves the number forward without saving a problem, for a problem that you leave out |
| Pause and Resume | Stops the clock. Paused time counts nowhere |
| Undo | Takes back the last Right, Wrong, Skip, or Reading. The time since then joins the segment before it, as if you had not pressed |
| Stop | Ends the session and opens the log form |

The screen shows the current problem with its number ("Exercise 7, 06:12"), the session total, and the list so far with each result. Tap the number to change it.

**What the log form gets**

- The date and the session total (problem time plus reading time, without pauses) as the log time.
- One exercise row per problem segment, with its time in `seconds` of the first attempt. The rows go under the topic that you picked at the start, or under the first topic of the log. Each row can move to another topic of the log.
- Each row already has its number and result. You can add the difficulty (a range at once is fine), the unsure toggle, and notes.
- A problem that was running when you pressed Stop gets a row without a result, which you set in the form.
- Every time is editable before you save: a row's time, and the log time. When you change a row, the log time follows, unless you changed the log time by hand.
- Reading segments add only to the log time. They make no rows.

**Where the state lives**

- The timer stores only timestamps (the start of each segment and each pause), never a running counter. The time comes from the wall clock, so closing the app, a reload, or the system stopping the app loses nothing.
- **Android:** the same design as the existing immersion session timer (`Mobile/android/.../timer/`, plugin `NihongoSessionTimer`): the state is in SharedPreferences, the ongoing notification uses the system chronometer, and no foreground service runs. The notification has the buttons Right, Wrong, and Pause/Resume (Android shows at most three), so you can press them from the lock screen without opening the app. Skip, Reading, and Undo are in the app. The plugin gets a list of segments in addition to its current fields. Stop opens `/stem/session?log=1`, like Log does for the immersion timer.
- **Desktop and web:** the state is in localStorage, and a small bar on every page shows the running session with Right, Wrong, and Pause.
- The timer belongs to one device and does not sync. Its log syncs once you save it.
- A session that runs for more than 6 hours without a press asks, when you come back, whether you forgot it, and lets you cut the end.
- Only one session runs at a time, a STEM one or an immersion one, because both use the same notification.

### The switch

`store/studyScope.ts` holds `languages`, `stem`, or `both` (default `both`). Web: a segmented control at the top of Home, the log list, and statistics. Android: the same control in the native header of Home and Records. The create button opens the form of the active side, and with Both it asks which one.

## 5. XP and levels

### The tree

`GET /api/levels` returns one tree. Each node has XP, level, and XP to the next level, with the curve of `level.rs`.

```text
Total
├── Languages
│   ├── Japanese, Chinese, …
│   └── Reading, Listening
└── STEM
    ├── Math
    │   ├── Combinatorics
    │   │   └── Newton's binomial
    │   └── (Math, no field)
    ├── Physics …
```

The profile shows Total as the main level, with the breakdown under it.

### Where XP goes

Every STEM node adds up exactly: a field is the sum of its topics, a subject the sum of its fields, and STEM the sum of its subjects. To keep this true:

1. The XP of an attempt goes to the most specific tags of its exercise. A tag that is an ancestor of another tag of the same exercise does not take a part.
2. **Between subjects**, an exercise follows the ratio you set on it.
3. **Inside a subject**, the part splits evenly among its tags.
4. **A topic with two parents** sends half of its XP to each parent.
5. **An exercise tagged only with a field or a subject** keeps its XP at that level. The tree shows it as a "(no field)" or "(no topic)" row, so the sum still holds.

Time and exercise statistics do not split. A log on two topics shows its full time on each topic.

### Formula (proposal)

- **Time:** no XP. Time gives statistics, streaks, and the heatmap only.
- **First try:** right gives 2 XP × your difficulty rating (2 to 10 XP). Wrong gives none.
- **Review or redo:** right gives 1 XP × FSRS's difficulty of the exercise, rounded (1 to 10 XP). Wrong gives none. A first try gives first-try XP only once per exercise.
- **Resource level:** both are multiplied by the multiplier of the resource level: level 1 ×0.5, 2 ×0.75, 3 ×1, 4 ×1.5, 5 ×2. An exercise without a resource uses ×1.
- No XP is stored. The server computes the XP of each attempt from the ratings, the tries, and the current resource level on each request, so a change of any of them changes past XP at once, and the sync never has to rewrite attempts. (The first version of the plan stored a base XP. It would go stale after an edit or a sync, because an older try can arrive later.)
- FSRS's difficulty is the one before the try, so it is the difficulty that you faced.

What this means:

- Study without exercises (lectures, videos, reading a chapter) gives no XP. It still counts in time statistics, streaks, and the heatmap.
- Review time gives no XP. Only a right review does.
- For scale, a language hour gives 135 XP. A STEM session with 20 right exercises at difficulty 3 gives 120 XP at ×1, so STEM is a small part of the total level. The STEM and subject levels show STEM progress on their own.

## 6. Statistics, streaks, and combined views

### STEM statistics (`GET /api/stem/stats`)

Parameters: period and optional `topic`, `resource`, or `kind`.

- **Time:** total, per day, and per node of the tree.
- **Exercises:** new exercises tried, right on the first try, first-try accuracy, exercises per hour, per node and per resource. Accuracy uses first tries only, so redos do not raise it.
- **Reviews:** due, done (reviews and redos), retention, and the exercises that failed most often.
- **Topic breakdown:** the tree with time, exercises, accuracy, and XP at each node.
- **Resources:** time, pages per hour, progress, and the sections with the most time or the lowest accuracy.
- **Neglected topics:** topics with time before but none in the last N days.

### Streaks

- One streak for each language, one for each STEM subject, one for all languages, and one for all of STEM. Fields and topics have none. A subject streak counts a day with time or exercises in that subject, reviews included.
- The combined streak (scope Both) counts a day only when both sides have study that day: any language and any subject.

### Combined views

- `GET /api/study` gives the days, totals, and streaks of both sides with the same day rule.
- **Heatmap:** with Both, a cell is the sum of minutes in one color, and the tooltip splits them.
- **Home:** with Both, the today and this month cards show the sum and the split.
- **Profile:** the total level first, then the languages band, then a STEM band with subject levels.
- **Goals:** STEM goals for minutes and exercises, optionally for a topic, first. Combined goals later.

## 7. Sync, backups, and build impact

- **Existing data:** no change. `stem.db` starts with only the first topics, and has its own schema version.
- **Sync (phase 1):** the STEM store records its changes the same way as `Server/` and writes them as separate files in the same GitHub repository, under `stem/devices/<device>/`. `stem.db` has its own device ID. `sync.rs` runs both stores in one pass. Topics, resources, sections, logs, exercises, and attempts sync.
- **Backups:** the backup file holds a compact copy of `stem.db` too. An older backup without it does not change the STEM data.
- **Close order:** `App::close` must also checkpoint the STEM store, after the server stops.
- **Cargo:** `Server/Cargo.toml` adds the crate as an optional path dependency behind a default feature `stem`. The `fsrs` crate adds build time to the server, not to the Android app.
- **CI:** add `cargo test` and `cargo clippy --all-targets` for `Stem/`.
- **Android offline:** new outbox types `stemLog` and `stemAttempt`. Reviews work offline from the cached due list, and the server computes the new state after the phone reconnects.
- **Documentation:** `Stem/README.md`, a short section in `Server/README.md`, and the agent guide (`CLAUDE.md`).

## 8. Build order

Each phase is one pull request that works on its own.

1. **Crate, store, and sync (done).** `Stem/` with `stem.db`, the topic tree with seeds, resources, sections, logs, exercises, attempts, the GitHub sync, backups, and tests.
2. **Frontend basics.** `stemApi.ts`, the switch, topic tree screen, resource list and page, section editor, log form with exercises, log list, and the Android outbox type `stemLog`, so the phone can save a log away from the computer.
3. **Reviews and timers.** The scheduler trait, FSRS through the `fsrs` crate, the review screen with its timer and undo, the problem timer on web and Android (segments in the session timer plugin, notification buttons), and the Android outbox type `stemAttempt`. Both timers share one timer component.
4. **XP and levels.** STEM XP, `GET /api/levels`, the total level, the full tree of levels.
5. **Statistics, streaks, and combined views.**
6. **Later.** Goals, CSV export, programming, Wrapped and Insights, FSRS parameter fitting, and RWKV when it can run.

## Open questions

None.

New questions can come up during the build. Each phase lists them in its pull request.
