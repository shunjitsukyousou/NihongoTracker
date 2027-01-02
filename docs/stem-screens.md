# Plan: STEM screens

> The Android app is gone (December 2026). The browser of the phone opens the app from the computer instead, with the screens of a narrow browser. The parts about Android, the native screens, and the phone without the computer are history.

Status: the owner has answered all questions. Phase 2 is built: the server additions A1 to A7, the types, the requests, and the query keys are done. The topic tree, the resource list, the resource page with its sections, and their forms are built (steps 1 to 4 of [part 8](#8-build-order)). The log form, the log list, the exercise page, and the topic page are built too (steps 5 and 6), and also the STEM home, the switch, the create button, and Both on Home and in the log lists (step 7). The phone also works without the computer (step 8). The reviews of phase 3 are built too (B1 to B4, [part 3.1](#31-reviews)), and also the problem timer on the desktop and the phone ([part 3.2](#32-problem-timer)). The XP and levels of phase 4 are built too ([part 4](#4-phase-4-screens)). Phase 5 (statistics, streaks, and the combined views) is built too ([part 5](#5-phase-5-screens)). [later.md](later.md) lists all open work. [stem-plan.md](stem-plan.md) has the data model and all decisions. This document says what each screen shows, what you can do there, which routes of the server it uses, and what the server does not have yet.

Checked against `main` at `b52fd0b` (2026-12-21), which has the server part of STEM (phase 1) and no STEM screen.

**Contents:** [Short version](#short-version) · [Decisions](#decisions) · [For the person or agent who builds this](#for-the-person-or-agent-who-builds-this) · [1. Getting around](#1-getting-around) · [2. Phase 2 screens](#2-phase-2-screens) · [3. Phase 3 screens](#3-phase-3-screens) · [4. Phase 4 screens](#4-phase-4-screens) · [5. Phase 5 screens](#5-phase-5-screens) · [6. Missing on the server](#6-missing-on-the-server) · [7. Phone without the computer](#7-phone-without-the-computer) · [8. Build order](#8-build-order) · [9. Smaller choices](#9-smaller-choices) · [Appendix: data shapes](#appendix-data-shapes)

## Short version

STEM gets its own screens inside the same app. A switch (Languages, STEM, Both) on Home, the log lists, and statistics decides which side you see. Desktop and phone use the same routes and components, because the Android app packages the same frontend.

| Screen | Route | What it is for | Phase |
| --- | --- | --- | --- |
| [The switch](#11-the-switch) | On existing screens | Choose Languages, STEM, or Both | 2 |
| [STEM home](#21-stem-home) | `/stem`, and `/` with the switch on STEM | Today, this week, active resources, recent logs | 2 |
| [Resource list](#22-resource-list) | `/stem/resources` | All books, courses, and other sources, with filters | 2 |
| [Resource page](#24-resource-page) | `/stem/resources/:id` | Sections with progress, exercises, and logs | 2 |
| [Topic tree](#26-topic-tree) | `/stem/topics` | See and edit subjects, fields, and topics | 2 |
| [Topic page](#27-topic-page) | `/stem/topics/:id` | One topic with its numbers, resources, exercises, and logs | 2 |
| [Log form](#28-log-form) | `/stem/log`, `/stem/logs/:id` | Add or edit a study log with its exercises | 2 |
| [Log list](#29-log-list) | `/stem/logs` | All STEM logs | 2 |
| [Exercise page](#210-exercise-page) | `/stem/exercises/:id` | All tries of one exercise, with corrections | 2 |
| [Reviews](#31-reviews) | `/stem/reviews` | Solve again what you got wrong | 3 |
| [Problem timer](#32-problem-timer) | `/stem/session` | Time each problem, then log all of them at once | 3 |
| [Levels](#4-phase-4-screens) | On the topic, resource, and profile screens | XP and a level at every node | 4 |
| [Statistics](#51-stem-statistics) | `/stem/stats` | Time, accuracy, reviews, neglected topics | 5 |
| [Combined Home and profile](#52-home-profile-and-heatmap-with-both) | `/` and the profile | Shared totals, heatmap, and streaks | 5 |

**Build order:** phase 2 (basics), 3 (reviews and timer), 4 (XP and levels), 5 (statistics and combined views). Each phase is one pull request that works on its own. You can log real study after phase 2.

## Decisions

The owner's answers to the questions of the first version (2026-12-21). "Default" means that the owner did not comment on the suggestion.

| # | Question | Decision |
| --- | --- | --- |
| 1 | Phone logs away from the computer | In phase 2, not in phase 3. Default |
| 2 | Review order | One resource at a time, the one with the most overdue exercise first. You can also review only one resource. Default |
| 3 | Home with Both | A compact STEM block at the top, then the language Home as it is. Default |
| 4 | STEM in the app search | No special work. The search (Ctrl+K, and the search icon on the phone) stays as it is |
| 5 | Several selected STEM logs | Change the date, add a topic, and delete. Default |

About decision 4: the search asks only `GET /api/media/multi-search`, which reads media of the language side. So it does not find STEM resources, topics, or logs. You find them with the filters of the [resource list](#22-resource-list), the [topic tree](#26-topic-tree), and the [log list](#29-log-list). Do not add STEM to the app search unless the owner asks for it.

[Smaller choices](#9-smaller-choices) lists more defaults. The owner can change each of them.

## For the person or agent who builds this

Read these first, in this order:

1. `CLAUDE.md`: the rules of the repository, for code, UI, commits, and pull requests.
2. [stem-plan.md](stem-plan.md): the decisions of the owner. Do not reopen them. When a table of decisions and older text differ, the newest round wins, and "Changes during phase 1" wins over the text.
3. `Stem/README.md`: the routes and rules that exist now. The code in `Stem/src/` wins over all documents.
4. This document. [Decisions](#decisions) has the answers of the owner.

Rules for the work:

- Start a phase only after the owner says so. Do not add screens of a later phase.
- STEM code stays apart: `Frontend/src/stem/` for components and hooks, `Frontend/src/stem/screens/` for screens, and `Frontend/src/api/stemApi.ts` for requests. Shared components get small, general changes only.
- UI text goes in the components. The app has no text catalog, except the texts that the server selects by a key (`Frontend/src/text/`).
- `Stem/` must not read `nihongotracker.db`, and `Server/` must not read the tables of `stem.db`. Only `Server/src/stem.rs` connects both.
- Update `CLAUDE.md`, `Stem/README.md`, and the status lines of both plans in the same pull request.

Words used here:

| Word | Meaning |
| --- | --- |
| Resource | A book, course, lecture series, problem set, past exam, video, paper, or other source |
| Section | A part of a resource, in two levels: chapter and section |
| Topic | A node of the tree: subject (level 1), field (2), or topic (3) |
| Exercise | A reference to one problem: resource, section, and number, or a text. Never the problem itself |
| Attempt, or try | One time that you marked an exercise right or wrong |
| Phone | The Android app. "Desktop" also means the app in a browser |

## 1. Getting around

### 1.1 The switch

`store/studyScope.ts` holds `languages`, `stem`, or `both`, saved in localStorage like `store/statsLanguage.ts`. It starts on `both`. The choice is the same on all screens and belongs to one device.

The component is `StudyScopeSwitch`, a segmented control like `StatsLanguageSwitcher` (`join`, `btn btn-sm`).

| Place | Desktop | Phone |
| --- | --- | --- |
| Home | Beside the date, before the language switcher | In the header, in place of the word "Home" |
| Logs | Above the activity list on the profile | In the header of the Logs tab (`/records`), in place of the word "Logs" |
| Statistics (phase 5) | At the top, before the language switcher | Under the header |

- With STEM, hide the language switcher, because it changes only the language side.
- All controls of the row have the same height and line up.
- On the phone, the header is 56 px high with a title, search, and the bell. The control takes about 205 px of the 256 px that remain on a 360 px screen, so it fits only in place of the title. Keep the title for screen readers. The tab bar below still says Home and Logs.
- The switch changes what a screen shows. It never moves you to another route. The `/stem` screens have no switch, because they always show STEM.

What each choice shows, by phase:

| Screen | Languages | STEM | Both, phase 2 | Both, from phase 5 |
| --- | --- | --- | --- | --- |
| Home | Language study | STEM study | STEM block and the language Home | One Home for both sides, with the same parts for each choice |
| Log lists | Language logs | STEM logs | Both, mixed by date | Same |
| Statistics | Today's page | No switch yet | No switch yet | Shared time chart, then both sides |
| Profile cards | Today's profile | No switch yet | No switch yet | Total level, both bands, one heatmap |

### 1.2 Create button

| Switch | "Create log" opens |
| --- | --- |
| Languages | `/log`, as today |
| STEM | `/stem/log` |
| Both | A small menu with "Language log" and "STEM log" |

This holds for the header button, the buttons on Home, the round button on the Logs tab, and the Log item of the bottom bar in a narrow browser. `CreateLogButton` has the rule. The menu is a portal and uses `useNativeDismiss`, so Android Back closes it.

### 1.3 Desktop navigation

- The top bar and the side menu get one link, **STEM**, to `/stem`. It shows with every choice of the switch, so you can always reach STEM.
- All `/stem` screens except the forms and the timer share a second bar, `StemNavbar`, in the style of `ProfileNavbar`: Overview, Reviews (phase 3, with the number due), Resources, Topics, Logs, and Statistics (phase 5).

### 1.4 Phone navigation

- The three tabs stay: Home, Logs, Profile. STEM has no tab of its own (decided).
- Home with STEM or Both has a row of links: Resources, Topics, Logs, and later Reviews and Statistics.
- The Tools part of the Settings index gets "STEM", so it is reachable with the switch on Languages.
- Header titles: a resource or topic page shows its name (`useNativeTitle`). Forms and the timer hide the search icon.

### 1.5 Places that need a change for the new routes

A route that is missing in one of these places fails in a way that is easy to overlook.

| File | Change | Without it |
| --- | --- | --- |
| `main.tsx` | Static `stem/...` routes, and a `stem/*` route to `NotFound` | `/stem/anything` matches `:mediaType/:mediaId` and opens an empty media page |
| `native/navigation.ts` | Title, parent, tab, and `screen` for each route | The phone shows "Media" as the title, and Back goes to the Logs tab |
| `App.tsx` | Document titles | The window title is only the app name |
| `native/NativeHeader.tsx` | `stemForm` and `stemSession` in `NO_SEARCH_SCREENS`, and the switch in place of the title | Search covers a form |
| `native/NativeFab.tsx`, `components/MobileBottomNav.tsx` | `CreateLogButton` | The button always opens the language form |
| `offline/offlineStore.ts` | `stem/resources` and `stem/logs` in `IMAGE_SOURCE_REQUESTS` | Covers do not show offline |

Parents for Back on the phone: `/stem` goes to `/`. Resources, topics, logs, reviews, and statistics go to `/stem`. A resource or topic page goes to its list. The log form goes to `/records`. An exercise page goes to its resource, or to `/stem/logs` when it has none. The timer goes to `/`.

## 2. Phase 2 screens

"Needs" names server work of [part 6](#6-missing-on-the-server). All paths are under `/api/stem`.

### 2.1 STEM home

The same component shows on `/stem` (with `StemNavbar`) and on `/` with the switch on STEM.

```text
Desktop                                                  Phone
┌──────────────────────────────────────────────────┐    ┌──────────────────────────┐
│ [Languages|STEM|Both]            [+ Create log]  │    │ [Lang.|STEM|Both]  🔍 🔔 │
├───────────────┬───────────────┬──────────────────┤    ├──────────────────────────┤
│ Today         │ This week     │ Reviews due      │    │ [+ Create log          ] │
│ 1 h 25 min    │ 6 h 10 min    │ 7   [Start]      │    │ [ Start timer ] (ph. 3)  │
│ 18 exercises  │ 74 exercises  │ (phase 3)        │    │ Today 1 h 25  Week 6 h 10│
│ 15 right      │ 61 right      │                  │    │ Reviews due 7 (phase 3)  │
├───────────────┴───────────────┴──────────────────┤    │ Resources · Topics · Logs│
│ Active resources                       [See all] │    │ ┌──────────────────────┐ │
│ ▌ Concrete Mathematics   5.1 Binomial…  31 of 46 │    │ │ Concrete Mathematics │ │
│ ▌ Fuvest 2024            2nd phase       4 tried │    │ │ 5.1 · 31 of 46 [Log] │ │
├──────────────────────────────────────────────────┤    │ └──────────────────────┘ │
│ Recent logs                            [See all] │    │ Recent logs              │
│ [log card] [log card] [log card]                 │    │ [log card]               │
└──────────────────────────────────────────────────┘    └──────────────────────────┘
```

**Shows**

- **Today and This week:** time, exercises, and how many were right. The day starts at `dayStartHour`, and the week starts on `weekStartsOn`.
- **Active resources:** resources with the status `active`, newest log first, with the last section and its progress. At most six.
- **Recent logs:** the newest five.
- **Later:** reviews due and the timer button (phase 3), STEM level (phase 4), streaks (phase 5). Leave no empty box for them before that.

**You can** open anything on it, and press **Log** on a resource, which opens the log form with that resource and its last section.

**Uses:** `GET /resources`, and `GET /logs?from&to&limit=500` for the week. The client adds the numbers for today and the week. `from` is the start of the week, not the current time, so the saved copy on the phone stays usable for the whole week.

**First use:** no logs and no resources. Show two buttons, "Add a resource" and "Log without a resource".

**With Both** (decision 3, replaced on 2026-12-24 by one Home for both sides): the STEM block was Today, This week, Reviews due, and at most three active resources in one card. The language Home followed without changes.

### 2.2 Resource list

```text
Resources                                   [+ New resource]
[Active ▾] [All kinds ▾] [Topic ▾]  🔍 Filter by title or author

▌cover  Concrete Mathematics                      Textbook · ×1
        Graham, Knuth, Patashnik
        Combinatorics, Number theory
        42 h · 312 exercises, 81% right first · last Dec 20   [Log]
```

- **Shows:** cover (or an icon for the kind), title, authors, kind, level multiplier, topics, time, exercises tried, first-try accuracy, and the date of the last log.
- **You can:** filter by status (starts on Active), kind, topic, and text, open a resource, press Log, or add a resource. A topic filter also finds resources whose sections have the topic.
- **Order:** the order of the server, which puts the newest log or addition first.
- **Uses:** `GET /resources`, `GET /topics`. The client filters, because a person has at most a few hundred resources. **Needs** A3 for the topic filter.
- **Phone:** the same cards in one column. The filters open in a `Modal`, as on the Logs tab, and `useNativePageState` keeps them.
- **Empty:** "No resources yet" with the New resource button. When filters hide everything, offer Clear filters.

### 2.3 New resource and edit resource

A `Modal` (size `lg`), opened from the list, the resource page, and the log form. From the log form, saving selects the new resource and keeps the rest of the form.

| Field | Control | Rule |
| --- | --- | --- |
| Find a book | Search box, optional, only for new resources | Fills title, authors, cover, and pages. All stay editable |
| Title | Text | Required, 300 characters |
| Kind | `DropdownSelect` | Required, nine kinds, starts on Textbook |
| Level | Five buttons: ×0.5, ×0.75, ×1, ×1.5, ×2 | Required, no default and no labels (decided). Under each button: your resources at that level |
| Topics | [Topic picker](#28-log-form) | Optional. All logs of the resource count for them |
| Authors | Text, separated by commas | Optional |
| Length | Number and unit (pages, lectures, videos, problems) | Optional |
| Status | `DropdownSelect` | Starts on Active |
| Link, cover address | Text | Optional, `http://` or `https://` |
| Table of contents | Text area, only for new resources | Optional. Same as [bulk add](#25-section-editor) |

- **Book search:** `GET /api/media/search?type=book&search=…&language=en`, a language route that exists. It asks Google Books for one language, so the box has a small language choice (English first, then the last choice). Use `title.contentTitleNative`, `authors`, `coverImage`, and `pageCount`. Books that you already track on the language side come back without authors.
- **Uses:** `POST /resources`, then `POST /resources/{id}/sections/bulk` when a table of contents is given. When the second request fails, keep the resource, open its page, and show the text again in bulk add. In edit: `PATCH /resources/{id}`.
- **Changing the level:** phase 2 only saves it. Phase 4 adds a line with the XP that changes, before you save.

### 2.4 Resource page

```text
┌──────┐ Concrete Mathematics                    [Log] [Start timer] [⋯]
│cover │ Graham, Knuth, Patashnik · Textbook · ×1 · [Active ▾] · Link
└──────┘ Combinatorics · Number theory
 42 h 10 min    312 exercises    81% right first    28 logs

[Sections] [Exercises] [Logs]

 5 Binomial coefficients                                       6 h 05
   5.1 Basic identities      p. 153-174  31 of 46   84%  3 h 40  [In progress ▾] ⋯
   5.2 Basic practice        p. 175-190   0 of 20    -   0 h     [Not started ▾] ⋯
                                                [+ Section] [Bulk add] [Reorder]
```

- **Header:** all fields of the resource, with Edit and Delete in the menu. Status changes in place.
- **Sections tab:** chapters with their sections, and for each: pages, exercises done of the count, first-try accuracy, time, topics, and status. A chapter shows its own numbers, not a sum. The numbers of a log on two sections show in full on both.
- **Exercises tab:** a grid of numbers for each section, colored by the last result, with a mark for unsure and retired. A tap opens the [exercise page](#210-exercise-page). Color never stands alone: a wrong number also has a cross. A resource without sections has one grid.
- **Logs tab:** the logs of this resource, as cards.
- **You can:** log this resource or one section, change a section's status, and edit, move, or delete sections.
- **Delete** asks first: "Its logs and exercises stay." There is no way to bring it back in the app.
- **Uses:** `GET /resources/{id}`, `GET /exercises?resource=`, `GET /logs?resource=`, `PATCH /sections/{id}`, `PATCH` and `DELETE /resources/{id}`.
- **Phone:** the same three tabs. A section is a two-line row, and its menu opens on `⋯`.

### 2.5 Section editor

Part of the Sections tab, not a route.

- **Add or edit one section:** `Modal` with name (required), chapter, topics, first and last page, exercise count, and status. The hint of the count says "Empty: the highest number that you logged".
- **Bulk add:** a text area, one section on each line, with indented lines as sections of the chapter above. A live preview shows the two levels before you save. New sections go to the end.
- **Reorder:** a mode with handles (`@dnd-kit`, already a dependency) and up and down buttons for the keyboard. Save sends all IDs in the new order. When the server answers `stem.sectionsChanged`, load the resource again and keep the mode open.
- **Delete:** asks first. The sections of a deleted chapter move to the first level, and logs and exercises stay.
- **Uses:** `POST /resources/{id}/sections`, `POST …/sections/bulk` with `text`, `PUT …/sections/order` with `sections`, `PATCH` and `DELETE /sections/{id}`. Each answer has the full resource, so put it in the query cache.

### 2.6 Topic tree

```text
Topics                                [Show archived]  [+ Subject]  🔍
▾ ● Math                               62 h   410 exercises   79%   ⋯
  ▾ Combinatorics                      11 h    96 exercises   84%   ⋯
      Newton's binomial                 4 h    46 exercises   81%   ⋯
      Permutations                      3 h    30 exercises   90%   ⋯
  ▸ Algebra                            20 h   130 exercises   77%   ⋯
▸ ● Physics                            18 h   102 exercises   71%   ⋯
```

- **Shows:** the tree with time, exercises tried, and first-try accuracy. XP and level come in phase 4. A topic with two parents shows under both, with a link mark that names the other parent. Open branches stay open on this device.
- **You can,** from the menu of a row:

| Action | How | Server |
| --- | --- | --- |
| Add below | Name field in place. Enter adds the next one | `POST /topics` with `name`, `parents` |
| Rename, color | Small `Modal`. Fields and topics use the color of their subject unless they have one | `PATCH /topics/{id}` |
| Move, add a parent | Tree picker with check marks. One or more parents | `PATCH` with `parents` |
| Move up, move down | Changes the order among siblings | Needs A5 |
| Archive | Hides it in pickers. Its history stays | `PATCH` with `archived` |
| Merge into | Tree picker, then "Its logs, exercises, and lower topics move to …" | `POST /topics/{id}/merge` with `into` |
| Delete | Asks first, and names where the records go | `DELETE /topics/{id}` |

- **Errors to show in place:** `topicExists`, `topicTooDeep`, `topicLoop`, `subjectHasFields`. All have texts in `errors.json`.
- **Uses:** `GET /topics`. **Needs** A1 for the numbers.
- **Phone:** one column. Time and exercises go on a second line, and the menu is a bottom sheet (`Modal`).
- **First use:** never empty, because a new database has four subjects and 40 fields.

### 2.7 Topic page

- **Shows:** the path or paths ("Math › Combinatorics › Newton's binomial"), time, exercises, first-try accuracy, the topics below it with their numbers, the resources and sections that have it, its exercises (wrong and unsure first), and its logs.
- **You can:** open anything, log with this topic, and use the row menu of the tree.
- **Later:** exercises in review (phase 3), level (phase 4), and a time chart (phase 5).
- **Uses:** `GET /topics`, `GET /exercises?topic=`, `GET /logs?topic=`. All of them include the topics below. **Needs** A1, A2, and A4.

### 2.8 Log form

A page of its own at `/stem/log`, not a dialog, because exercise rows need room. `/stem/logs/:id` is the same form with a saved log. Query parameters fill the start: `resource`, `section`, and `topic`.

```text
New STEM log                                           Saves: Dec 21
Resource   [Concrete Mathematics        ▾] [+ New]
Sections   [5.1 Basic identities ×] [+]
Topics     (Combinatorics) (Newton's binomial)  [+ Topic]
Time       [1] h [30] min      Pages [153] to [161]     Date [2026-12-21]

Exercises
  Newton's binomial     [ 8 ] exercises   from number [32]   or  [32 to 39]
  ┌────┬──────────────┬────────────────┬───────────────────────────┐
  │ 32 │ ✓ Right      │ 1 [2] 3 4 5    │ ⋯                         │
  │ 33 │ ✗ Wrong      │ 1 2 3 [4] 5    │ ⋯  "forgot to square…"    │
  │ 14 │ ✓ Right      │ 3 (saved)      │ Wrong on Dec 12. Counts   │
  │    │              │                │ as a review               │
  └────┴──────────────┴────────────────┴───────────────────────────┘
  3 rows need a difficulty: 34, 35, 36     Selected 34-36: [1][2][3][4][5]
Note       [                                                    ]
                                                        [Save log]
```

**Fields, from top to bottom**

1. **Resource:** optional, newest first, with "None" and "New resource".
2. **Sections:** optional, only with a resource, in book order. A new log starts with `lastSections` of the resource. Leave out IDs that are not in the current sections, because a deleted section can still be in the last log. Each section has a "Done" box, which starts with the status of the section. Without it, the section is in progress after the save.
3. **Topics:** chips. Topics from the resource and its sections show as fixed chips, because you change them there. You add and remove your own.
4. **Time, pages, date:** hours and minutes, a page range or a page count, and `DatePickerInput`. Units (lectures, videos) replace pages when the resource counts them.
5. **Exercises:** see below.
6. **Note.**

**Topic picker** (`TopicPicker`, also used for resources, sections, and rows): a search field over the tree. Results show the path. Archived topics are hidden. When nothing matches, "Add …" creates the topic after you choose its parent.

**Exercise rows**

- Each topic of the log has one count field, as decided. "8" makes eight rows under that topic, all Right. Show the fields of your own topics and the section topics first. More than four fold under "More topics".
- With more than one section, each group has a section choice, because a number belongs to one section.
- **Number:** starts after `exercises.lastNumber` of the section, or of the resource when it has no sections. Each number is editable. A number twice in one form is an error, unless the timer measured the exercise twice. Then the rows are two tries, and they share the fields of the exercise.
- **Result:** one press switches Right and Wrong.
- **Difficulty:** required for a new exercise, and never filled in for you (decided). For a range: select rows by their number (Shift+click, or hold on the phone), then choose one rating for all.
- **Row menu:** unsure, note, time, more topics, subject ratio, and remove.
- **Subject ratio:** shows by itself when a row has topics of two or more subjects. It starts even. One slider for two subjects, number fields for more.
- **An exercise that you did before:** the row shows the last result and date, and "Counts as a review". Its difficulty is the saved one. Send only `where` and `result`, plus fields that you changed. A changed difficulty or topic changes the exercise itself, also for its past tries, so the row says so.
- **Without a resource:** a text field replaces the number, for example "Fuvest 2024, second phase, question 4". It is required for a wrong or unsure row.

**Save**

- The button stays enabled. On save, the form marks missing fields, names the rows without a difficulty, and moves to the first one.
- The same checks exist on the server: time or one exercise (`logEmpty`), one topic from any source (`logTopicRequired`), and the rules of the rows.
- A new log: `POST /logs` with an `Idempotency-Key`. Make the key when the form opens and keep it until the save works, so a second press cannot make two logs.
- An edited log: `PATCH /logs/{id}`. `exercises` is the whole list. Send `attemptId` for each old row, because a row that is missing is deleted.
- After a save: a toast, then back to the screen before. From phase 4, the XP animation of language logs shows instead.
- `UnsavedChangesGuard` on desktop and `useNativeUnsavedChanges` on the phone protect a started form.

**Uses:** `GET /resources`, `GET /resources/{id}`, `GET /topics`, `GET /exercises?resource=&section=` (`section=none` without sections) to know old numbers, `GET /logs/{id}` in edit.

**Phone:** one column. A row has two lines: number, result, and menu on the first, five difficulty buttons on the second. Save stays at the bottom, above the keyboard.

### 2.9 Log list

A `StemLogCard` shows the resource with its section names (or the topics when there is no resource), topics as chips in the color of their subject, time, pages, "18 exercises, 15 right", the note, and the date. It opens to show the exercise rows. Its menu has Edit and Delete.

- **`/stem/logs`:** all STEM logs, newest first, with filters for text, subject or topic, resource, and dates. Same layout and selection as the language logs.
- **Phone, Logs tab (`/records`):** with STEM, the same list in this tab. The type filter becomes a subject filter. With Both, only text and dates filter, because the sides have different types.
- **Desktop, language logs:** the desktop has no language log page. These logs are in the activity list of the profile. So the switch goes above that list, and STEM and Both work there too.
- **Both, mixed by date:** two lists load separately. Show an entry only when it is not older than the last loaded entry of each side that has more pages. Otherwise, older entries of one side would show too early and move later.
- **Selection:** `SelectableLogRow` as it is. `BulkLogToolbar` opens the language edit, so STEM gets its own toolbar (decision 5). With Both, a selection holds logs of one side only.
- **Delete** asks first, and names the tries that go with it: "This also deletes 18 tries of exercises."
- **Uses:** `GET /logs` with `resource`, `section`, `topic`, `from`, `to`, `page`, `limit`. The answer has `total`. `DELETE /logs/{id}`. **Needs** A2, A6, and A7.
- A log of a deleted resource keeps the title, but without a link. **Needs** A3.

### 2.10 Exercise page

The plan says that older results change "on the exercise page", so it needs a route.

- **Shows:** where it is, topics, difficulty, unsure, note, and all tries with date, result, time, source (first, redo, review), and a link to the log.
- **You can:** change the difficulty, topics, ratio, note, and unsure. Change the result or time of any try, or delete a try. Move it to another number, or delete the exercise with all its tries.
- **Move to a number that exists:** the server answers `stem.exerciseExists`. Ask "Join both exercises?", then send the same request with `"join": true`. The joined exercise keeps the fields of the one at the new number.
- After a move, the ID changes. Go to the `_id` of the answer.
- **Later:** due date and Retire (phase 3), XP of each try (phase 4).
- **Uses:** `GET`, `PATCH`, and `DELETE /exercises/{id}`, `PATCH` and `DELETE /attempts/{id}`. **Needs** A2 for the names.

## 3. Phase 3 screens

### 3.1 Reviews

**Start screen**

```text
Reviews                                                     [⚙]
23 due today
  Concrete Mathematics            12 due   oldest: 4 days late   [Start]
  Physics problem set              8 due                         [Start]
  Without a resource               3 due                         [Start]
[Start all]                    Next after today: 5 tomorrow
```

**Review screen**

```text
Concrete Mathematics                         4 of 12     [↶ Undo]
5.1 Basic identities
Exercise 33                                  Newton's binomial
Tried 2 times · last: wrong, Dec 12
Note: "forgot to square the denominator"              [Edit note]

                  06:12   [Pause]     (tap the time to change it)
[  ✗ Wrong  ]                                   [  ✓ Right  ]
                                              [Skip]  [Retire]
```

- **Shows:** one exercise at a time, as decided in part 3 of the plan. The problem is not in the app, so the place is the largest text.
- **Order** (decision 2): one resource at a time, the one with the most overdue exercise first, and inside it by section and number.
- **You can:** answer Right or Wrong in one press, pause, change the time before you answer, edit the note, skip to the end of the queue, retire, or undo. Undo takes back one answer after another until you leave the screen.
- **The time** starts when the exercise shows. The client never sends more than 24 hours, because the server refuses it. After 30 minutes without a press, ask "Still working on it?" and offer to cut the time.
- **End:** how many right and wrong, total time, and when the next reviews are due.
- **Nothing due:** the date of the next review. With no wrong or unsure exercise yet, one line says that these are the ones that come back.
- **Settings (⚙):** desired retention, from 80% to 95%, default 90%. The hint says that a higher value means more reviews.
- **Desktop keys:** R right, W wrong, Space pause, Z undo, S skip.
- **Phone:** Wrong and Right are two large buttons at the bottom. The screen stays readable with one hand on the book.
- **Uses:** `POST /exercises/{id}/attempts` with `result`, `seconds`, and an `Idempotency-Key`, `DELETE /attempts/{id}` for undo, `PATCH /exercises/{id}` for the note and Retire. **Needs** B1 to B4.

### 3.2 Problem timer

You study with the timer open and log at the end. Part 4 of the plan has the rules of each control. This is the screen for them.

```text
Concrete Mathematics · 5.1 Basic identities ▾
                    Exercise 34 ✎
                       06:12
            Session 48:20 · Reading 12:05
[   ✗ Wrong   ]                         [   ✓ Right   ]
[Reading]   [Skip]   [Pause]   [↶ Undo]          [Stop]
33 ✗ 08:41   32 ✓ 03:10   Reading 12:05
```

- **Start:** a dialog with resource, section, and topic, all optional, and the first number. It opens from Home, a resource or section, and the log form.
- **Change section:** a control on the screen, because a session can cross into the next section. The number then continues from the last one of that section.
- **Reading:** Right and Wrong change to one button, Start problem. The problem that was open keeps its number and its time, and continues after the reading.
- **Stop:** pauses and opens the log form with all rows and times. The session ends only after you save or discard, so Back from the form returns to it.
- **More than 6 hours without a press:** when you return, ask whether you forgot it, and offer the last press as the end.
- **Desktop:** `StemSessionBar` shows on every page with number, time, Right, Wrong, and Pause. Same keys as reviews, plus D for Reading, and only on the timer screen, so typing elsewhere never marks a problem.
- **Phone:** the existing session bar and notification. The notification has Wrong, Right, and Pause. During reading: Start problem and Pause. While paused: Resume and Stop.
- A second press on Right or Wrong within one second does nothing.
- Only one session runs at a time. Starting the other kind asks first, with the dialog that `useStartSession` has now.

**In the code**

- `stem/problemTimer.ts` keeps the presses as a list of events with a time and computes all times from it. `ProblemTimer.java` reads the same list for the notification, and `problemTimer.cases.txt` tests both.
- The device has one saved session. `kind: "stem"` marks the problem timer, and a session without a kind is an immersion session.
- The desktop keeps it in localStorage, and `SessionTimerSync` listens to changes of other windows.

**Uses:** no route of its own. The log form saves everything.

## 4. Phase 4 screens

No new route. XP and levels appear where the thing itself is.

| Place | What appears |
| --- | --- |
| Topic tree and topic page | Level and XP for each node, with "(no field)" and "(no topic)" rows, so the sums are exact |
| STEM home | STEM level with progress, and the four subjects |
| Profile | Total as the main level, then languages, then STEM with each subject. It extends the progress card |
| Log card, exercise page | XP of the log, and of each try |
| Edit resource | "×1 to ×1.5: 640 XP more" before you save a new level |
| After a save | The animation of language logs, with the STEM XP and a level-up of a subject |

**Needs** C1 to C3. The rules for XP are in part 5 of the plan. Time gives no XP, so a log without exercises says nothing about XP.

## 5. Phase 5 screens

### 5.1 STEM statistics

`/stem/stats`. The statistics page of the profile shows the same component when the switch is on STEM.

- **Controls:** the periods of the language page (today, week, month, year, all, custom), and one filter for topic, resource, or kind.
- **Cards:** time, new exercises, first-try accuracy, exercises per hour, reviews done, retention.
- **Charts:** time per day by subject, accuracy over time, and reviews due in the next 30 days. Use the existing chart components and `useThemeColors()`.
- **Tables:** the topic tree with its numbers, resources with progress and pages per hour, the sections with the lowest accuracy, the exercises that failed most often, and topics without study in the last 30 days.
- **Streaks:** all of STEM and each subject.
- **Needs** D1 and D3.

### 5.2 Home, profile, and heatmap with Both

- **Home:** the cards for today and this month show the sum, with languages and STEM under it.
- **Statistics:** one chart of time per day with both sides, then the language page and the STEM page as two tabs.
- **Heatmap:** one color for the sum of minutes. The tooltip splits it: "2 h 10 min: languages 1 h 25, STEM 45 min", and keeps the characters that it shows now. Today the heatmap counts XP and loads all logs, so with Both it changes to minutes from the daily summaries.
- **Streaks:** the combined streak counts days with study on both sides (decided).
- **Needs** D2 and D3.

### 5.3 After phase 5

Not planned in detail: goals for minutes and exercises, CSV export, programming as a subject, Wrapped and Insights, FSRS parameters from your own reviews, and RWKV. Achievements, lists, and Home Screen widgets for STEM are not in the plan at all.

## 6. Missing on the server

The screens need these additions. A1 to A7 are done. Each of the others belongs to the pull request of its phase. All paths are under `/api/stem`, except where the table says otherwise.

| # | Phase | Addition | For |
| --- | --- | --- | --- |
| A1 | 2 | `GET /topics`: `minutes`, `logs`, and `exercises` (`tried`, `right`) for each topic, with the topics below it counted once | Topic tree, topic page |
| A2 | 2 | `resourceTitle` and `sectionName` in exercises, and in the exercise rows of a log. Now they have only IDs | Topic page, log card, exercise page, reviews |
| A3 | 2 | `allTopics` on a resource (its own, its sections', and all above), and `deleted` on the `resource` of a log | Topic filter, log cards of deleted resources |
| A4 | 2 | `GET /topics/{id}`: the topic with the resources and sections that have it | Topic page |
| A5 | 2 | `PUT /topics/order` with `topics`, like the order of sections. `order` exists, but only one topic changes in a request | Move up and down |
| A6 | 2 | `search` in `GET /logs`: note, resource title, section names, and topic names | Log list |
| A7 | 2 | `PATCH /logs/bulk` with `ids` and `updates` (`date`, `addTopics`), and `DELETE /logs/bulk` with `ids`, like the language routes | Selection (decision 5) |
| B1 | 3 | `GET /reviews`: due exercises with their due date, the count for each resource, and the next date. A `days` parameter gives the coming days too, for the phone | Reviews |
| B2 | 3 | Settings of STEM in `stem.db`, with the desired retention. They sync, so they are a new kind of record: raise `SCHEMA_VERSION` as `Stem/README.md` says | Reviews |
| B3 | 3 | `attemptId` in the answer of `POST /exercises/{id}/attempts`. Now the answer has all attempts, and the client must guess which one is new | Undo |
| B4 | 3 | The day rule of the host (time zone, `dayStartHour`), and `dueAt` and `inReviews` in exercises | Reviews, exercise page |
| C1 | 4 | `GET /api/levels` in `Server/`: the tree of part 5 of the plan | Levels |
| C2 | 4 | XP in logs and attempts, and the XP result in the answer of a save | Log card, animation |
| C3 | 4 | A preview of the XP after a level change of a resource, without a save | Edit resource |
| D1 | 5 | `GET /stats` with period and filters | Statistics |
| D2 | 5 | `GET /days`, and `GET /api/users/{name}/days` for languages, with the same day rule. STEM days include review time without a log | Heatmap, Home, profile |
| D3 | 5 | Streaks for STEM and each subject | Statistics, Home |

Not missing: the book search (a language route does it), sections, exercises, join, and undo.

Two limits stay as they are: a cover is a web address, not a file from the computer, and a deleted resource, section, or topic does not come back in the app.

## 7. Phone without the computer

The phone reads and writes through the computer. Away from it:

- **Reading works** for screens that you opened before. The app already saves `GET` answers for 30 days (the newest 400), and STEM routes are included. Add `stem/topics`, `stem/resources`, and the pages of the active resources to `offline/prefetch.ts`, so the log form works also when you did not open them.
- **A new log** waits in the outbox as the type `stemLog` (phase 2, decision 1). Two details matter:
  - `sendOperation` in `offlineQueue.ts` drops types that it does not know and reports success. Add the type there, or logs disappear without an error.
  - The key of the outbox entry is the `Idempotency-Key`, so a log that arrives twice is saved once.
- **Waiting logs** show in the list with the mark of offline language logs, and `OfflineSyncStatus` lists them. The numbers of waiting exercises count for the next suggested number.
- **Reviews** (phase 3) wait as `stemAttempt`. The due list of the coming seven days is saved on the phone. Undo of a waiting answer removes it from the outbox.
- **Everything else** (resources, sections, topics, edits, deletes) needs the computer. The button shows the usual offline error.
- Do not use the words "search" or "suggest" in STEM query keys. `queryPersistence.ts` does not save queries whose key has them.

## 8. Build order

Each phase is one pull request. A merge into `main` makes no release. You start a release by hand when a phase is ready to use.

**Phase 2, in this order.** Each step can be checked before the next.

1. Server additions A1 to A7 with tests (done).
2. Types, `stemApi.ts`, and query keys (done). Then routes, and the places of [part 1.5](#15-places-that-need-a-change-for-the-new-routes) (done for the screens that exist).
3. Topic tree and `TopicPicker`. The database already has topics, so this shows real data first (done).
4. Resource list, new resource, resource page, and section editor (done).
5. Log form with exercise rows, and edit (done).
6. Log card, log list, exercise page, and topic page (done). The Exercises tab also shows the numbers without a try, up to the count of the section. Back on the phone goes from an exercise without history to the log list.
7. STEM home, the switch, the create button, and Both on Home, the Logs tab of the phone, and the profile activity (done). In a mixed list, you select only language logs. A filter by type of media, or another order than newest first, leaves the STEM logs out.
8. Phone: offline logs (decision 1), prefetch, Back, and titles (done). The outbox also keeps the form, so you can change a waiting log. An exercise of a waiting log has no page yet.

**Phase 3:** B1 to B4 with FSRS and reviews, also `stemAttempt` (done). Then the desktop timer, the Android plugin and notification, and the row without a result in the log form (done).

**Phase 4:** C1 to C3, topic tree and home, profile, then the animation and the level preview (done). C3 needs no route: each resource has `xpAtLevels`.

**Phase 5:** D1 to D3, statistics, then the combined Home, profile, and heatmap (done). D2 and D3 are one route of `Server/`, `GET /api/study`, because the streak of both needs both sides.

**Checks for each phase**

- `cargo test` and `cargo clippy --all-targets` in `Stem/` and `Server/`, and `npm test`, `npm run lint`, and `npm run build` in `Frontend/`.
- By hand, on a desktop window, a narrow browser, and `?mobilePreview=1`, in a light and a dark theme.
- With the switch on Languages, every existing screen looks and works as before.
- On a real phone for phase 3: the notification buttons from the lock screen, and a review away from the computer.
- One full pass with real data: add a book with a pasted table of contents, log exercises 1 to 8 with two wrong, log number 3 again, edit the log, and check the numbers on the resource, topic, and exercise pages.

**Query keys:** start all with `stem` (`['stem', 'topics']`, `['stem', 'resources']`, `['stem', 'resource', id]`, `['stem', 'logs', filters]`, `['stem', 'exercises', filters]`). After any STEM change, invalidate `['stem']`. The numbers of topics, sections, and resources come from logs, so a narrower rule would miss some. A STEM log does not touch the language queries before phase 4.

## 9. Smaller choices

Defaults that I chose. Say so if you want one of them different.

| Topic | Choice |
| --- | --- |
| Switch | The same for all screens, saved on each device, not synced |
| STEM link on desktop | Always in the top bar, also with the switch on Languages |
| Log form | A full page on desktop and phone, not a dialog |
| New topics and resources | You can add them from inside the log form |
| Fixed topic chips | Topics from the book or section show in the log, but you change them on the book or section |
| Changing the resource in a started log | The rows stay, and sections and numbers start again |
| Same number twice in one log | An error, because it is probably a typing mistake. The timer can measure an exercise twice, and that is no mistake |
| Exercises of a resource | A grid of numbers with color and mark, not a table |
| Archived topics | Hidden in pickers, and in the tree until you press Show archived |
| Wrong exercise | Comes back the next day at the earliest, because you have just seen the solution |
| Skip in reviews | Moves the exercise to the end of the queue, and saves nothing |
| Desktop keys | R right, W wrong, Space pause, Z undo, S skip, D reading |
| Covers | From the book search or a web address. Otherwise an icon for the kind |
| STEM on the Android widgets | No |

## Appendix: data shapes

What the server sends now, from `Stem/src/` at `b52fd0b`. Dates are ISO texts in UTC, and IDs are texts. The types are now in `Frontend/src/stem/types.ts`, which `Stem/` generates. Do not edit that file. `Stem/README.md` says how to write it again. When this list and the file differ, the file is right.

```ts
type Level = 1 | 2 | 3 | 4 | 5;
type Result = 'right' | 'wrong';

interface StemTopic {
  _id: string; name: string; parents: string[]; color: string | null;
  order: number; archived: boolean;
  level: number; // 1 subject, 2 field, 3 topic
}

interface ExerciseCounts {
  tried: number;
  right: number; // right on the first try
  count: number | null; // sections: the set count or the highest number. Resources: null
  lastNumber: number | null; // resources: only exercises without a section
}

interface StemResource {
  _id: string;
  kind: 'textbook' | 'course' | 'lecture-series' | 'problem-set' | 'past-exam' | 'video' | 'paper' | 'quiz' | 'other';
  title: string; authors: string[]; link: string | null; image: string | null;
  length: { unit: 'pages' | 'lectures' | 'videos' | 'problems'; total: number } | null;
  topics: string[]; level: Level;
  status: 'planned' | 'active' | 'paused' | 'finished' | 'dropped';
  minutes: number; logs: number; exercises: ExerciseCounts;
  lastLogAt: string | null; lastSections: string[] | null;
  createdAt: string; updatedAt: string;
  sections?: StemSection[]; // only from /resources/{id} and changes of it
}

interface StemSection {
  _id: string; resourceId: string; parent: string | null; name: string; order: number;
  topics: string[]; pages: { from: number; to: number } | null;
  exerciseCount: number | null; // the count that you set
  status: 'not-started' | 'in-progress' | 'done';
  minutes: number; exercises: ExerciseCounts;
}

interface ExerciseFields {
  where: { resourceId: string | null; sectionId: string | null; number: number | null; text: string | null };
  topics: string[]; difficulty: Level; shares: Record<string, number> | null;
  unsure: boolean; retired: boolean; note: string;
}

interface StemLogRow extends ExerciseFields {
  attemptId: string; exerciseId: string; result: Result;
  source: 'first' | 'review' | 'redo'; seconds: number | null;
}

interface StemLog {
  _id: string; date: string; resourceId: string | null; sections: string[]; topics: string[];
  minutes: number | null; pages: { from: number; to: number } | null; pageCount: number | null;
  units: number; note: string; createdAt: string; updatedAt: string;
  allTopics: string[]; // with inherited topics and all topics above
  resource: { _id: string; title: string; kind: StemResource['kind']; image: string | null } | null;
  sectionNames: string[]; exercises: StemLogRow[];
}
// GET /logs gives { logs: StemLog[]; total: number }, 50 on a page, at most 500.

interface StemExercise extends ExerciseFields {
  _id: string; tries: number; firstResult: Result; lastResult: Result; lastDate: string;
  attempts?: { // only from /exercises/{id} and changes of it
    _id: string; exerciseId: string; logId: string | null; date: string; order: number;
    result: Result; origin: 'log' | 'review'; source: 'first' | 'review' | 'redo'; seconds: number | null;
  }[];
}
```

A log to save:

```json
{
  "date": "2026-12-21T18:00:00.000Z",
  "resourceId": "…",
  "sections": ["…"],
  "topics": [],
  "minutes": 90,
  "pages": { "from": 153, "to": 161 },
  "note": "",
  "exercises": [
    { "where": { "sectionId": "…", "number": 32 }, "topics": ["…"], "difficulty": 2, "result": "right" },
    { "where": { "sectionId": "…", "number": 14 }, "result": "right", "seconds": 240 }
  ]
}
```

The first row is a new exercise, so it has topics and a difficulty. The second one was tried before, so the other fields stay as they are.
