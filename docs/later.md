# Later

Work that is decided or known, and not built yet. Take an item out when it is done, and add one when you postpone something. [stem-plan.md](stem-plan.md) has the rules of the STEM side, and [stem-screens.md](stem-screens.md) has its screens. The codes such as B1 name the server work in [part 6](stem-screens.md#6-missing-on-the-server) of the screens.

## Check by hand first

Nobody has tried these outside the automatic tests yet.

- [ ] A book search with Open Library, and one with Google Books and a key. The tests use answers that follow the documentation.
- [ ] The Windows build of `stem-screens`.
- [ ] The Android app on a real phone: the switch in the header, a STEM log away from the computer, and its arrival later.
- [ ] A review on the phone away from the computer, with an undo.
- [ ] The problem timer on a real phone: the buttons of its notification with the app open and closed, Stop, and a restart of the phone. Also one immersion session, because both share the code. The tests use a copy of the phone parts, not Android.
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

## Smaller things

- [ ] **Statistics without the computer:** the phone shows only the pages that it opened before.
- [ ] **Notes and Retire on the phone:** they need the computer. Only the answers of a review wait on the phone.
- [ ] **XP of a waiting log:** the lists on the phone show it only when the computer has the log, because the computer computes it. The animation comes then.
- [ ] **Mixed log lists:** with Both, you select only language logs. STEM logs need the switch on STEM.
- [ ] **STEM logs on the profile:** the list has no filters of its own. A button opens the STEM log list, which has them.
- [ ] **STEM records without the computer:** new resources, sections, and topics, and edits and deletes of saved records, need the computer. The phone can only add logs, and change the ones that wait.
- [ ] **Statuses without the computer:** a waiting log changes the status of its sections only when the computer has it.
- [ ] **Statuses with two computers:** when both finish different sections of a chapter before a sync, the chapter follows only with the next change of one of its sections.

## Failures without a message

- [ ] **Detected games:** their time is only in memory, so it is gone when the app closes before the owner links them.
- [ ] **Phone access:** when the phone port is in use at the start, the switch only shows "off".
- [ ] **A fast second start:** while the closed app still syncs, up to 20 seconds, a new start opens no window.
- [ ] **Titles of an import:** when the sources take over 60 seconds or fail, the logs have no title until the next log of it.
- [ ] **Unknown types in an import:** the message does not count the rows that it leaves out.
- [ ] **Difficulty bonus:** when Jiten does not answer in 8 seconds, the log has no bonus, and nothing adds it later.

## Not planned

The plan leaves these out. Do not add them unless the owner asks.

- STEM in the app search (Ctrl+K)
- Achievements, lists, and Android widgets for STEM
- XP for study time in STEM
