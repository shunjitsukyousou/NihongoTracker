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

## STEM phase 4: XP and levels

- [ ] XP for right answers, with the multiplier of the resource (C2)
- [ ] The level tree: total, languages, and STEM with its subjects, fields, and topics (C1)
- [ ] Levels on the STEM home, the topics, and the profile, and the animation after a log
- [ ] The preview of the XP before a resource gets another level (C3)

## STEM phase 5: statistics and combined views

- [ ] The STEM statistics screen, and the switch on the statistics page (D1)
- [ ] Streaks for all of STEM, for each subject, and for both sides together (D3)
- [ ] One heatmap in minutes for both sides, and shared totals on Home and the profile (D2)

Until then, the statistics, heatmap, streaks, and profile cards count only languages.

## After phase 5

- [ ] Goals for STEM minutes and exercises, then combined goals
- [ ] CSV export of STEM data
- [ ] Programming as a subject
- [ ] STEM in Wrapped and Insights
- [ ] FSRS parameters from your own reviews
- [ ] FSRS-7. The `fsrs` crate has it, and the plan names FSRS-6. A change is one line in `Stem/src/scheduler.rs`, and it moves all due days
- [ ] RWKV as a second scheduler, when a trained model with a license exists

## Smaller things

- [ ] **Time of reviews:** the numbers of today and this week count only logs. The time of reviews joins them with the daily summaries of phase 5 (D2).
- [ ] **Notes and Retire on the phone:** they need the computer. Only the answers of a review wait on the phone.
- [ ] **An open review session:** a reload ends it. The answers stay, and the rest is still due.
- [ ] **The timer in two windows:** when one window shows the log form, a press in the other window does not reach the form.
- [ ] **Mixed log lists:** with Both, you select only language logs. STEM logs need the switch on STEM.
- [ ] **STEM logs on the profile:** the list has no filters of its own. A button opens the STEM log list, which has them.
- [ ] **Back from an exercise on the phone:** without history, it opens the log list and not the resource.
- [ ] **STEM records without the computer:** new resources, sections, and topics, and edits and deletes of saved records, need the computer. The phone can only add logs, and change the ones that wait.
- [ ] **Statuses without the computer:** a waiting log changes the status of its sections only when the computer has it.
- [ ] **Statuses with two computers:** when both finish different sections of a chapter before a sync, the chapter follows only with the next change of one of its sections.

## Not planned

The plan leaves these out. Do not add them unless the owner asks.

- STEM in the app search (Ctrl+K)
- Achievements, lists, and Android widgets for STEM
- XP for study time in STEM
