# Later

Work that is decided or known, and not built yet. Take an item out when it is done, and add one when you postpone something. [stem-plan.md](stem-plan.md) has the rules of the STEM side, and [stem-screens.md](stem-screens.md) has its screens. The codes such as B1 name the server work in [part 6](stem-screens.md#6-missing-on-the-server) of the screens.

## Check by hand first

Nobody has tried this outside the automatic tests yet. The owner did the other checks on 2026-12-23 and found no problems.

- [ ] The app in the browser of a real phone: the code, a log, a review, both timers, and the page on the home screen.

## After phase 5

- [ ] FSRS parameters from your own reviews
- [ ] RWKV as a second scheduler, when a trained model with a license exists

## Statistics page

- [ ] Remove the saved layout of the statistics cards from the server (`PATCH /api/users/settings/stats-layout` and `statsLayout`). No screen uses it since the new page.

## Ideas to build

Ideas that the owner wants to keep (2026-12-22 and 2026-12-24). None has a plan or a go-ahead yet, so ask before you start one.

- [ ] **CSCA results in STEM:** bring the right and wrong answers of the CSCA app into STEM, so nothing is logged twice. That app keeps them as events with IDs in `study-history/<pack>/<computer>.jsonl`. Its problems have no book or number, so they need a place of their own, and answers that it marks as void must not count. The plan keeps the CSCA app apart for now, and this changes that decision.
- [ ] **Mock exams:** a timed set of exercises with a score, compared over the months. Today STEM has the resource kind "Past exam" and the problem timer, but no time limit and no score. The CSCA app has mock exams of its own, and its history keeps their scores.
- [ ] **Pick by known words:** use the Anki decks to estimate how much of a title the owner can already read. Today the app reads only deck names and review times from Anki. The coverage fields in `types.d.ts` belong to the answer of Jiten, and nothing uses them.
- [ ] **Saved lines:** keep a favorite line, with a screenshot, on the page of a title. Today texthooker sessions keep their lines, and a favorite title has a note, but no line or picture can be saved on a title.
- [ ] **Run in the background:** start with Windows, and stay in the tray when the window closes. Today the app stops the server when the window closes, so it counts no play time, takes no characters from chibipop, and does not answer the phone. "Quit" must still stop the server as now, so that the database closes first. By itself, the app looks for updates only at its start, so an app that runs for days needs another check.
- [ ] **One place to log:** show the Anki time without a log on Home, beside the tracked play time, with one button that logs all of it. Today Home shows play sessions and detected games, and only the Anki page shows the Anki time. A detected game needs its title first, so the button cannot include it. Nothing logs without a press of the owner.
- [ ] **Real achievements:** give achievements for the language logs, not for STEM. The server has no achievements and no route for them, so the Achievements page shows an error. The page, the icons, and the names and descriptions of 123 achievements are still in the frontend. The rules, points, and rarities are missing. Two are about duels, which are gone. The main level and its XP include STEM, so decide what the level and XP achievements count. The titles beside the name come from achievements too.
- [ ] **Backups on another drive:** also copy the weekly backup to a folder that the owner chooses. Today the automatic backups are only in the data folder, so they do not help when that disk fails. A missing drive must not stop the backup in the data folder, and the app must show that the copy failed.
- [ ] **The problem on the exercise:** keep a photo of the problem or of the work, or only the problem as text, so a review does not need the book. Both are optional, and text alone is enough. Today an exercise has a number or a short name, and one note. It has no place for the problem and no picture. A full backup takes each uploaded file, but uploads and the sync know only the avatar and the banner, so both must learn these photos.
- [ ] **Next in the series:** when the owner finishes a season, offer to start the next one. The log form already moves to the next volume of a manga or a light novel, when Jiten knows its length and the logs reach it. A season is a title of its own, and the app uses no relations between titles, so it does not know which one comes next. The answer of Jiten has a field for them (`relationships`), but nothing reads it.
- [ ] **Windows reminders:** a notification of Windows when STEM reviews are due, or when the streak is about to end. Today the notifications are only in the list of the app, and none is about reviews or streaks. The reminders need the running app, so build "Run in the background" first.
- [ ] **Personal records:** mark the fastest reading session, the longest day, and the best week when the owner beats them. Today the app keeps the longest streak, and Wrapped shows the most active day of a year. Nothing compares a new log with the earlier ones. The feed knows the name `personal_record`, but nothing makes such an entry.
- [ ] **Proper formulas:** write math in LaTeX in a problem or a note, and see it as a formula. No library for math is in the app. The descriptions of language logs show Markdown, but STEM notes are plain text. The fonts of the library must be in the app, because it also works without the internet.
- [ ] **Mistake notebook:** one page with each exercise that has a wrong try, by topic and by cause (concept, calculation, misread). Today the causes are on the tries, in the logs, and as totals in the statistics, which also have a short list of the exercises that are most often wrong. No page shows all of them, and `GET /api/stem/exercises` has no filter for a wrong try or a cause.
- [ ] **Extra practice:** a random mix of earlier exercises from the topics that the owner chooses, also when none is due. The review screen can already run any list of exercises. Each answer there counts as a review and moves the due day, so decide if practice does the same.
- [ ] **Undo a delete:** keep a deleted log for 30 days, and bring it back from a list. Today a delete is final, for language logs and for STEM logs. A STEM log also deletes its tries and changes the status of its sections, so a restore must bring all of this back. The sync sends each delete to the other computers, so they must get the restored log too.
- [ ] **Floating timer:** a small window that stays on top of a game or a PDF. Today the app has one main window, and the bar of the timer is inside it. The timer keeps its state in localStorage, and all windows of the app follow it, so a second window can show the same timer. In a wide window only the problem timer has a start button, because the app counts linked programs itself. Decide if immersion sessions get one too.
- [ ] **Keyboard shortcut anywhere:** start, pause, or stop the timer while another program has the focus. The problem timer has keys, but they work only on its own page. An immersion session needs a title, so decide what the shortcut starts, for example the last one. The shortcut needs the running app, so it works best with "Run in the background".
- [ ] **Slowest exercises:** show where the time goes, by exercise, section, and topic, beside the part of right answers, as a help for timed exams. Today a try can keep its seconds, and the statistics show only exercises per hour and the time of wrong tries by cause. A try without a time must not count as a fast one.
- [ ] **Series page:** one page for all volumes and seasons of a series, with the total time and characters. The volumes of a manga or a light novel are already one title, and TVmaze gives a show with all its seasons. The seasons of an anime, the parts of a visual novel series, and the anime and the manga of one story are titles of their own. The page needs the same relations as "Next in the series", or groups that the owner makes.
- [ ] **Cover poster:** one picture with the cover of each title that the owner finished in a year, to save or share. Wrapped can already export its card as a picture and share it, so the poster can use the same steps. It counts the finished titles of the year, but its answer has no list of them. A title that was finished twice must show once, and the poster must follow the setting that blurs adult covers.
- [ ] **Finish card:** when the owner finishes a title, show its cover with the total time, the characters, the average speed, and the number of days from the first log to the last. Today the animation after a log shows the XP, the streak, and a new level, and says nothing about the title. A title can also be finished from its page or the list, without a log. A title of only watched time has no characters or speed, and a repeat counts only its own logs.
- [ ] **Exam countdown:** an exam with a name and a date, which shows the days left and what is still open before it: the reviews that come due and the sections that are not done. Today a STEM goal with a date already shows its days left and the amount for each day. But it needs a target in minutes or exercises, has no name, and covers all of STEM, one topic, or one resource. An exam needs several topics or resources, and no target.
- [ ] **Monthly recap:** a small Wrapped for each month, for the languages, for STEM, and for both. Today Wrapped covers only a year. The monthly digest is a short notification that opens Insights, and Insights compares two periods in tables and bars. The digest could open the recap instead.
- [ ] **Bookshelf view:** show the finished titles as spines on a shelf, thicker for a longer title. Today the list has a grid of covers and a view with rows. No source has a picture of a spine, so the app must draw it from the title and the average color of the cover, which the server can already compute. The list has the time and the characters of the logs for the thickness, but watched titles need another measure than read ones.

## Not planned

The plan leaves these out. Do not add them unless the owner asks.

- STEM in the app search (Ctrl+K)
- Achievements and lists for STEM
- XP for study time in STEM
- Programming as a subject (dropped by the owner on 2026-12-23)
