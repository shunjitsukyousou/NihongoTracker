# STEM crate

STEM study tracking for math, physics, chemistry, and biology. It is a library with a database of its own. `Server/` runs it inside the same program. [docs/stem-plan.md](../docs/stem-plan.md) has the plan and all decisions.

This crate has topics, resources, sections, logs, exercises, attempts, reviews, XP, statistics, and what the sync and the backups need. The screens are in `Frontend/src/stem/`.

```bash
cargo test
cargo clippy --all-targets
```

## Separation

- The data is in `stem.db`, in the data folder beside `nihongotracker.db`. This crate never opens `nihongotracker.db`, and `Server/` opens no table of `stem.db`.
- `Server/src/stem.rs` is the only place that connects both. The feature `stem` of `Server/` turns it on, and it is on by default.
- `Server/` checks who can send a request. The main port and the phone port both have the routes under `/api/stem`.
- The desktop app is built with `panic = "abort"`, so a panic in this crate closes the whole app. Return an `Error` instead of a panic.

## Modules

| Module | Content |
| --- | --- |
| `store.rs` | The database, its copy in memory, the stamps of the sync, and copies for backups |
| `backups.rs` | The logs of a backup that are missing or different here, and their return |
| `model.rs` | The records and their IDs |
| `seeds.rs` | The four subjects and 50 fields of a new database |
| `skills.rs` | The skill map: the skills of the app from `maps/`, their links, and what the user knows |
| `matching.rs` | The skills that the names of sections suggest, with its cases in `matching.cases.txt` |
| `mastery.rs` | The rule for the state of a skill, with its cases in `mastery.cases.txt` |
| `path.rs` | The targets of the user, and the next skills on the way to them |
| `practice.rs` | The exercises of a practice, from the topics that the user chooses |
| `topics.rs` | The topic tree |
| `notes.rs` | The notes of the user on topics. An empty note stays as a record, and the store gives the texts that a sync replaced to the host |
| `mentions.rs` | The notes of logs, exercises, and topics for a host that searches them for mentions, and the search for a topic by its names |
| `resources.rs` | Resources and their sections |
| `logs.rs` | Study logs |
| `exercises.rs` | Exercises and attempts |
| `cards.rs` | The formula cards |
| `problems.rs` | What the problem of an exercise says, and photos of it and of the work |
| `reviews.rs` | The exercises that are due, and the settings |
| `scheduler.rs` | The trait of a scheduler, and FSRS-7 from the crate `fsrs` |
| `goals.rs` | Daily and weekly goals, and goals with a date, with their progress |
| `xp.rs` | The XP of each try, and its parts in the topic tree |
| `stats.rs` | The statistics of a period, and the days with study |
| `hours.rs` | The right answers in each hour of the day. The host gives the clock (`with_clock`) |
| `export.rs` | The CSV files of the logs, of the tries, and of the resources. No import reads them, because a backup has all data |
| `insights.rs` | The right answers and the speed of the last twelve months |
| `wrapped.rs` | The summary of a year or a month |
| `api.rs` | The routes |
| `views.rs` | The answers of the routes |
| `contract.rs` | Tests that write and check the TypeScript types of the frontend |
| `input.rs`, `error.rs` | Reading of request fields, and errors |

## Rules

### Topics

- A topic with no parents is a subject. The level is 1 for a subject, 2 for a field, and 3 for a topic. When the parents have different levels, the longest path gives the level.
- `topics::Tree` reads the tree. Always use it, and never read `parents` of a record directly.
- A deleted topic stays as a record. The tree reads it as its parents, or as the topic that it was merged into. So its children and its records move up, and no other record changes. A record with only a deleted field still counts for the subject.
- `topics::of_quizzes` gives the topics for a log of the quizzes of the host (`Stem::quiz_topics`): the lowest ones, and only their fields when there are more than 10. Time does not split between topics, so each topic of the log shows all of its time, and the field and the subject count it once.
- A subject that has fields of its own cannot be deleted. Its fields would become subjects.
- A note on a topic (`topicNote`) is a record of its own, so a change of the topic on another computer never removes it. A merge changes no note: the target shows its own one and the ones of the merged topics. The next save writes one text and removes the others. The note of a deleted topic stays in the database and does not show.
- Two computers can change the tree at the same time and make a loop, a fourth level, or two siblings with one name. The tree shows all topics in the same way on all computers, and the user can repair it. Only a new problem stops a change.

### Skills

- A skill is a topic of the third level. The app brings the skills of `maps/math.txt` as topics with fixed IDs from their keys. A topic of the user is a skill too.
- The links of the app are only in the program, so a new version can correct them. A `skillLink` record is a change of the user to one link: added, or removed.
- The links follow the tree. A merged skill gives its links to the target. The skills above a deleted one get its needs.
- A save cannot make a loop. Two computers can make one together, and then the map leaves out one link in the same way on all computers.
- A `knownMark` record says that the user knows a skill. The mark also covers all skills below it, up to one with the mark "not known". A new mark above removes these.
- `mastery::read` computes the state of a skill (not started, learning, solid, or fading) from the tries on each request. The database never has a state. The numbers of the rule are at the top of `mastery.rs`, and `contract.rs` gives the frontend the ones that it shows. The host can give the answers of its quizzes with `Stem::with_quizzes`. They count as practice, and never make a skill solid.
- A right answer is also practice for all skills below. It stops them from fading, and it never starts one or makes one solid.
- Three wrong exercises after the mark as known end the mark. A new mark counts from its own date.
- A `target` record is a skill, a field, or a subject that the user wants to reach. `path.rs` follows the needs down, and stops at each skill that is solid or fading. An archived skill is not part of a path, and stops nothing.
- Without a target, the open sections of the active resources give the path.
- An update adds new skills to a database that exists. It needs a higher `SCHEMA_VERSION`, and it skips each topic that was there before.

### Matching

- `maps/math.names.txt` has the usual headings of each skill in English, Portuguese, and Chinese. A skill also matches its own name, so the skills of the user match too. Names can change at any time, because no record keeps them.
- A longer name in a heading wins over a shorter one in it. When two skills have the same name, the name of the chapter, the topics of the resource, and the other sections decide.
- The matching only suggests. It leaves out chapters with sections, and sections that have a skill. A suggested skill replaces its field.
- Add a heading that goes wrong to `src/matching.cases.txt`, and then correct the names.

### Resources and sections

- `ranges` of a section gives a topic its first and last exercise. Only the log form uses it, for the topics of a new exercise. A topic without a range has all exercises.
- A deleted resource or section is hidden. Its logs and exercises keep it.
- A log gets the topics of its resource, of its sections, and of the chapters of its sections.
- A log sets its new sections from `not-started` to `in-progress`. With `doneSections`, the named sections of the log are `done` and its other sections are `in-progress`. The log keeps the sections that it finished in `doneSections` of its record.
- A section goes back when a log is deleted, or when an edit takes the section out of the log. Without a log, a section in progress is `not-started`. A section that the log finished is `in-progress`, or `not-started` when it has no other log. It stays `done` when a later log finished it again, or when the user set it by hand.
- When a section in a chapter changes its status, comes, or goes, the chapter follows. It is `done` when all its sections are done, and `in-progress` when one of them is started, or when it was done and a new section is not. When a section goes back to `not-started`, its chapter goes back too if it has no started section and no log. Otherwise it keeps its status, so the user can also set it by hand.
- Two computers can change different sections of a chapter before a sync. So `status_of` compares the times of the statuses (`statusAt`): a chapter follows its sections when one of them changed after the user or a log of the chapter set it. This writes nothing, so all computers show the same.
- The exercise count of a section is the highest number in it, unless the user sets a count.
- A resource can have the `language` that the user learns with it, by its code. This crate counts nothing with it. `Stem::in_languages` gives the logs of these resources and the reviews of their exercises to the host. A change of the language also changes the past, because the logs do not keep it.

### Logs, exercises, and attempts

- A log needs time or an exercise, and at least one topic. The topic can come from the resource, a section, or an exercise.
- `Place::exercise_id` makes the ID of an exercise from its resource, section, and number. So the same number is the same exercise on all computers. Never change this function.
- An exercise without a number has a text. A later try of it names `exerciseId`.
- `startedAt` and `endedAt` of a log are the real moments of the problem timer, and `dayOnly` marks a chosen day without a time. They follow the rules of the language logs in `Server/README.md`.
- `/logs/bulk` calls the guard of the host (`Stem::with_guard`) before it saves, with the number of logs. `Server/` makes a backup there, and its error stops the change. The guard locks the store, so the handler does not hold it.
- A deleted log stays in the table `deleted_logs` with its attempts for 30 days. The table does not sync, and a restore saves the records as new changes. A section that the log finished is done again.
- `Stem::backup_logs` compares the logs of a backup with the ones here, and `Stem::bring_back` brings single logs back with their tries, exercises, topics, and resource. A changed log loses the tries that its version in the backup does not have.
- An attempt names its log in `logId`. An attempt from the review screen has none.
- A wrong attempt can have a `cause`: `concept`, `calculation`, or `misread`. A change to right removes it. `/stats` counts the wrong tries and their time by cause, and it gives the tries without one as null.
- An exercise exists for the user only while it has an attempt. Its record stays, so an attempt from another computer still finds it. When the number is logged again after that, it is a new exercise with the same problem.
- The API gives each attempt a `source`: `first` for the oldest one, then `review` or `redo`. The database keeps only `origin` (`log` or `review`), because an older log can come later, and two computers can both record a first try.

### Formula cards

- A card is an exercise with an `answer`, and its question is the text of `where`. So its tries count everywhere like the ones of an exercise. An older version of the app keeps the answer, and shows a card with a try as an exercise.
- A card exists before its first try, and it is due from its first day (`newCards` of `/reviews`). It comes back also after right tries only, until the user retires it. When its last try goes, it is new again.
- A delete takes the tries and the `answer`. The record stays, and without an answer it is no card.
- A right answer is practice of the skill, like one in a quiz, so it stops the skill from fading. It never makes a skill solid.
- `/practice` and `/exercises?wrong=true` leave the cards out.

### Problems and photos

- An exercise can have the text of its problem and up to 12 photos. Both are optional. A photo shows the problem or the work (`PHOTO_KINDS`). The review screen shows only the problem, because the work has the answer.
- The text (`Problem`) and each photo (`Photo`) are records of their own, apart from the exercise. The sync replaces a whole record. So a newer change of the exercise on another computer never removes a text or a photo that this computer does not know yet.
- A problem belongs to a number. It stays when only the log is deleted, and it shows again when the log comes back or the number has a new try. It goes when the user deletes the exercise or takes its last try back.
- When an exercise moves to another number, its problem moves too. At an exercise that has a problem already, both texts and all photos stay. An older version of the app does not know this, so a move there leaves the problem at the old number.
- This crate keeps no files. The host saves the file of a photo (`Stem::with_pictures`) and gives its address. `Stem::pictures` lists the addresses in use, for the sync, the backups, and the removal of old files. The file of an address never changes.

### The year

- `finishedAt` of a resource is the moment when its status changed to `finished`. A resource without it (from an older version, or new and finished at once) was finished on the day of its last log.
- A section was done on the day of the last log that finished it, or at `statusAt`.
- The levels of the year use the level curve of the host (`Stem::with_levels`), because this crate has none.

### Reviews

- An exercise is in the reviews when it has a wrong try, or when the user marked it as unsure. A formula card is always in them. It stays until the user retires it. The exercises of a deleted resource do not come back.
- The due day is not in the database. `reviews::Schedule` computes it from all tries, so a sync joins the tries, and another scheduler or retention changes all due days at once. A later try in a log counts like a review.
- A due day is at least one day after the last try. The days follow the time zone and `dayStartHour` of the user. `Server/` gives this rule with `Stem::with_days`, because this crate does not read the language database.
- The desired retention is one record (`settings`), which all computers share.

### Goals

- A goal has a metric (`minutes` or `exercises`), a period (`daily`, `weekly`, or `dated`), a target, and an optional topic. Only one daily and one weekly goal of each metric exists for a topic.
- A goal with a date has a first and a last day, which both count. It can have a resource in place of a topic. The goal stays when the resource is deleted.
- `perDay` divides what was missing at the start of today by the days that are left, so study of today does not change it. A goal is on track when it has the even part of the days before today.
- The minutes are the time of the logs and of the reviews without a log. The exercises are all tries, also repeated ones and reviews.
- A goal of a topic counts the topics below it. When the topic goes, the goal follows the tree: to the target of a merge, or to the parent.
- The progress is not in the database. The day follows the day rule of the user, and `Server/` gives the first day of the week with `Stem::with_week`.

### XP

- Only a right try gives XP. The first try of an exercise gives 2 XP for each point of its difficulty. A later one gives the difficulty of FSRS before that try, from 1 to 10, as a whole number.
- The level of the resource multiplies both: ×0.5, ×0.75, ×1, ×1.5, or ×2. An exercise without a resource has ×1. A deleted resource keeps its multiplier.
- XP is not in the database. `exercises::tried` computes it from the tries on each request. So an edit, another resource level, or the sync changes past XP at once.
- The XP of an exercise goes to its lowest topics. It splits between the subjects by `shares`, then evenly between the topics of a subject, then evenly between the parents of a topic. So a topic is the sum of the topics below it and of its own part.
- An exercise whose subject was deleted counts only for STEM as a whole.
- `Stem::xp` gives the sums to `Server/`, which adds the levels (`GET /api/levels`). This crate knows no level curve.

### Statistics

- Time and exercises do not split between topics, so a log on two topics shows its full time on each. Two parts split: XP, and the time of a day between its subjects, because a chart stacks it. `subjects` and `subjectXp` of a day have them.
- Time is the time of the logs and of the reviews without a log.
- `exercises` counts first tries, and only they give the accuracy. `reviews` counts all later tries, on the review screen or in a log.
- `exercisesPerHour` reads only the logs that have a time and an exercise. It counts all their tries.
- A neglected topic had study before, but none in the last 30 days. The list has only the highest topic of a branch, and no filter or period changes it.
- `Stem::days` gives the days to `Server/`, which computes the streaks. A log or a review makes a day.

### Sync

- Each record has a stamp (time and device ID) of its newest change, also before the first sync and after a deletion. The newest stamp wins.
- A record from a backup or a copy has no stamp. Without the sync, it gets one from its own moments, or the oldest one (`Store::old_stamp`), so it does not replace newer changes of a repository that this computer joins later.
- Attempts are separate records, so the attempts of two computers join. A deleted attempt has a newer stamp than the attempt, so an undo stays.
- The first topics have fixed IDs and the oldest stamp. So they do not double, and a new computer does not undo a change of them.
- `stem.db` has a device ID of its own. A new `stem.db` must not write to the files of the one before it.
- Each entry is `{ "kind", "id", "s", "b" }`: the kind, the ID, the stamp, and the record, or null for a deletion.
- A record keeps the fields that this version does not know.
- The host copies the files of the photos (`Server/src/sync.rs`). It sends each file before the record that names it.
- For a new kind of record, raise `SCHEMA_VERSION`, so an update makes a backup first. A file with records that this version cannot read gets the value `skipped`, and each start of the program reads it again. So the new version finds the records that the old one skipped.

## Types of the frontend

`Frontend/src/stem/types.ts` comes from `views.rs` (answers) and `contract.rs` (requests). A test fails when the file is old. To write it again:

```bash
UPDATE_TYPES=1 cargo test contract
```

In PowerShell: `$env:UPDATE_TYPES=1; cargo test contract; Remove-Item Env:UPDATE_TYPES`.

The routes read requests field by field, so a request type is only a description. A test sends each field of each request type through the routes and looks for it in the answer. Add new request fields there.

## Routes

All routes are under `/api/stem`. In a `PATCH`, a missing field stays as it is, and null removes the value.

| Route | Methods |
| --- | --- |
| `/topics` | `GET` with the time, logs, and exercises of each topic, `POST` |
| `/topics/{id}` | `GET` with the resources and sections that have it, `PATCH`, `DELETE` |
| `/topics/order` | `PUT` with `topics`, all subjects or all topics below one parent in the new order |
| `/topics/{id}/merge` | `POST` with `into` |
| `/skills` | `GET` with the direct needs of each skill, if the user knows it, and its state with the numbers of the reason |
| `/skills/{id}` | `PATCH` with `needs` (the whole list) and `known`. The answer has all skills |
| `/skills/next` | `GET` with the targets and their progress, and the first skills to fix and to start |
| `/targets/{id}` | `PUT` and `DELETE` with the ID of a topic. The answer is the one of `/skills/next` |
| `/resources` | `GET`, `POST` |
| `/resources/{id}` | `GET` with the sections, `PATCH`, `DELETE` |
| `/resources/{id}/sections` | `POST` |
| `/resources/{id}/matches` | `GET` gives the suggested topics of the sections without a skill. `PUT` with `sections` (each with `section` and `topics`) saves them in one change |
| `/resources/{id}/sections/bulk` | `POST` with `text`, one section on each line. An indented line is a section of the chapter above it |
| `/resources/{id}/sections/order` | `PUT` with `sections`, all IDs in the new order |
| `/sections/{id}` | `PATCH`, `DELETE` |
| `/logs` | `GET` with `resource`, `section`, `topic`, `from`, `to`, `search`, `page`, and `limit`. `POST` with an optional `Idempotency-Key`. The resource `57e100000000000000000001` (`QUIZZES_ID`) is the one of the quizzes: a new log with it makes it, or brings it back after a delete |
| `/logs/bulk` | `PATCH` with `ids` and `updates` (`date`, `addTopics`), `DELETE` with `ids`. A missing log stops the request |
| `/logs/deleted` | `GET`: the logs that this computer deleted in the last 30 days |
| `/logs/deleted/restore` | `POST` with `ids`. The logs come back with their tries and the status of their sections |
| `/logs/{id}` | `GET`, `PATCH`, `DELETE` |
| `/exercises` | `GET` with `resource`, `section` (or `none`), `topic`, `wrong=true` (only with a wrong try), and `cause` (or `none`). `POST` adds the first try of a number of a section without a log, with an optional `Idempotency-Key`. The exercise gets the topics of the section |
| `/exercises/{id}` | `GET` with the attempts, `PATCH`, `DELETE` |
| `/exercises/{id}/photos` | `POST` with the file as the body (JPEG, PNG, or WebP, at most 8 MB), `kind` (`problem` or `work`), and an optional `Idempotency-Key` |
| `/photos/{id}` | `DELETE` |
| `/exercises/{id}/attempts` | `POST` with an optional `Idempotency-Key`. The answer has `attemptId` |
| `/attempts/{id}` | `PATCH`, `DELETE` (undo) |
| `/cards` | `GET` with `topic`. `POST` adds one, with an optional `Idempotency-Key` |
| `/cards/{id}` | `PATCH`. The tries and the delete use `/exercises/{id}` |
| `/practice` | `GET` with exercises of `topics` (IDs with commas between them). `count` is at most 50, and `source` is `tried` or `new`. The answer has another choice each time |
| `/reviews` | `GET` with the exercises that are due, and the new cards. `days` (at most 30) adds the ones of the coming days |
| `/export/logs`, `/export/tries`, `/export/resources` | `GET`, as CSV |
| `/insights` | `GET` |
| `/wrapped` | `GET` with `year` and `month`. Without a year, the year of now. Without a month, the whole year |
| `/stats` | `GET` with `from`, `to` (days, both included), `topic`, `resource`, and `kind` |
| `/stats/hours` | `GET` with the same filters: the tries and the right ones in each hour of the day |
| `/settings` | `GET`, `PATCH` with `desiredRetention` (0.8 to 0.95) |

`exercises` in a log holds the rows of the form:

```json
{
  "where": { "sectionId": "…", "number": 14 },
  "topics": ["…"],
  "difficulty": 4,
  "result": "wrong",
  "seconds": 240,
  "unsure": false,
  "note": "forgot to square the denominator"
}
```

- `topics` and `result` are required for a new exercise. Without `difficulty`, the record keeps 3 and the mark `unrated`, so an older version can read it, and the answers give null. An exercise that was tried before needs only `result`, and the fields that the row leaves out stay.
- In a `PATCH` of a log, `exercises` is the whole list. A row with `attemptId` changes that attempt, a row without it is a new one, and an attempt that no row names goes. Without `exercises`, the rows stay.
- A `PATCH` of an exercise with another `where` moves its attempts. When the new number is taken, the request fails with `stem.exerciseExists`, unless it has `"join": true`.
