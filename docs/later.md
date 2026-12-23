# Later

Work that is decided or known, and not built yet. Take an item out when it is done, and add one when you postpone something. [stem-plan.md](stem-plan.md) has the rules of the STEM side, and [stem-screens.md](stem-screens.md) has its screens. The codes such as B1 name the server work in [part 6](stem-screens.md#6-missing-on-the-server) of the screens.

## Check by hand first

Nobody has tried this outside the automatic tests yet. The owner did the other checks on 2026-12-23 and found no problems.

- [ ] The app in the browser of a real phone: the code, a log, a review, both timers, and the page on the home screen.

## After phase 5

- [ ] FSRS parameters from your own reviews
- [ ] RWKV as a second scheduler, when a trained model with a license exists

## Ideas to build

Ideas that the owner wants to keep (2026-12-22). None has a plan or a go-ahead yet, so ask before you start one.

- [ ] **CSCA results in STEM:** bring the right and wrong answers of the CSCA app into STEM, so nothing is logged twice. That app keeps them as events with IDs in `study-history/<pack>/<computer>.jsonl`. Its problems have no book or number, so they need a place of their own, and answers that it marks as void must not count. The plan keeps the CSCA app apart for now, and this changes that decision.
- [ ] **Why it went wrong:** mark a wrong try as concept, calculation, or misread, and see in the statistics which one costs the most. Today a try keeps only its result and time, and the exercise has one free note.
- [ ] **Mock exams:** a timed set of exercises with a score, compared over the months. Today STEM has the resource kind "Past exam" and the problem timer, but no time limit and no score. The CSCA app has mock exams of its own, and its history keeps their scores.
- [ ] **Pick by known words:** use the Anki decks to estimate how much of a title the owner can already read. Today the app reads only deck names and review times from Anki. The coverage fields in `types.d.ts` belong to the answer of Jiten, and nothing uses them.
- [ ] **Saved lines:** keep a favorite line, with a screenshot, on the page of a title. Today texthooker sessions keep their lines, and a favorite title has a note, but no line or picture can be saved on a title.
- [ ] **Weekly automatic backup:** today the app makes a backup by hand, or by itself before an update that changes a database (the newest five stay). A restore also keeps the data of before. The GitHub sync is no backup, because it copies deletions too.

## Not planned

The plan leaves these out. Do not add them unless the owner asks.

- STEM in the app search (Ctrl+K)
- Achievements and lists for STEM
- XP for study time in STEM
- Programming as a subject (dropped by the owner on 2026-12-23)
