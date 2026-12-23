# Later

Work that is decided or known, and not built yet. Take an item out when it is done, and add one when you postpone something. [stem-plan.md](stem-plan.md) has the rules of the STEM side, and [stem-screens.md](stem-screens.md) has its screens. The codes such as B1 name the server work in [part 6](stem-screens.md#6-missing-on-the-server) of the screens.

## Check by hand first

Nobody has tried these outside the automatic tests yet.

- [ ] A book search with Open Library, and one with Google Books and a key. The tests use answers that follow the documentation.
- [ ] The Windows build of `stem-screens`.
- [ ] The Android app on a real phone: the switch in the header, a STEM log away from the computer, and its arrival later.
- [ ] A review on the phone away from the computer, with an undo, a note, and a retired exercise.
- [ ] The problem timer on a real phone: the buttons of its notification with the app open and closed, Stop, and a restart of the phone. Also one immersion session, because both share the code. The tests use a copy of the phone parts, not Android.
- [ ] A new resource with sections, an edit, and a delete with Undo on a real phone away from the computer.
- [ ] A sync of STEM data between two computers through GitHub.
- [ ] One pass with real data: a book with a pasted table of contents, exercises 1 to 8 with two wrong, number 3 again, an edit of the log, and the numbers on the resource, topic, and exercise pages.

## After phase 5

- [ ] Goals for STEM minutes and exercises, then combined goals
- [ ] CSV export of STEM data
- [ ] Programming as a subject
- [ ] STEM in Wrapped and Insights
- [ ] FSRS parameters from your own reviews
- [ ] FSRS-7. The `fsrs` crate has it, and the plan names FSRS-6. A change is one line in `Stem/src/scheduler.rs`, and it moves all due days
- [ ] RWKV as a second scheduler, when a trained model with a license exists

## Ideas to build

Ideas that the owner wants to keep (2026-12-22). None has a plan or a go-ahead yet, so ask before you start one.

- [ ] **CSCA results in STEM:** bring the right and wrong answers of the CSCA app into STEM, so nothing is logged twice. That app keeps them as events with IDs in `study-history/<pack>/<computer>.jsonl`. Its problems have no book or number, so they need a place of their own, and answers that it marks as void must not count. The plan keeps the CSCA app apart for now, and this changes that decision.
- [ ] **Why it went wrong:** mark a wrong try as concept, calculation, or misread, and see in the statistics which one costs the most. Today a try keeps only its result and time, and the exercise has one free note.
- [ ] **Mock exams:** a timed set of exercises with a score, compared over the months. Today STEM has the resource kind "Past exam" and the problem timer, but no time limit and no score. The CSCA app has mock exams of its own, and its history keeps their scores.
- [ ] **Pick by known words:** use the Anki decks to estimate how much of a title the owner can already read. Today the app reads only deck names and review times from Anki. The coverage fields in `types.d.ts` belong to the answer of Jiten, and nothing uses them.
- [ ] **Saved lines:** keep a favorite line, with a screenshot, on the page of a title. Today texthooker sessions keep their lines, and a favorite title has a note, but no line or picture can be saved on a title.
- [ ] **Weekly automatic backup:** today the app makes a backup by hand, or by itself before an update that changes a database (the newest five stay). A restore also keeps the data of before. The GitHub sync is no backup, because it copies deletions too.

## Smaller things

- [ ] **Two filters of the statistics without the computer:** the phone saves each period with one filter: a kind, one of the 10 newest resources, a subject or a field, a log type, or a tag. Two filters together, topics below a field, excluded tags, and custom dates show only when the phone opened them before.
- [ ] **Other STEM changes without the computer:** merging and ordering topics, ordering sections, moving or deleting an exercise, tries, the review settings, and bulk changes of logs need the computer.
- [ ] **Section statuses after an edited or deleted log:** a section that lost a log can go back, but that depends on logs that the phone does not have. It shows the old status until the computer has the change.
- [ ] **XP of some waiting logs:** the phone shows no XP for a log that has a right try after another waiting try of the same exercise, or with a date before a saved try. The computer gives it.
- [ ] **Other numbers with waiting logs:** the statistics pages, the streaks of subjects, the home screen widgets, and the XP of a waiting language log or review count only what the computer has. A deleted log takes its time away, but its day stays in the streak.

## Not planned

The plan leaves these out. Do not add them unless the owner asks.

- STEM in the app search (Ctrl+K)
- Achievements, lists, and Android widgets for STEM
- XP for study time in STEM
