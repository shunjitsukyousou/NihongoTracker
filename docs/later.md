# Later

Work that is decided or known, and not built yet. Take an item out when it is done, and add one when you postpone something. [stem-plan.md](stem-plan.md) has the rules of the STEM side, and [stem-screens.md](stem-screens.md) has its screens. The codes such as B1 name the server work in [part 6](stem-screens.md#6-missing-on-the-server) of the screens.

## Check by hand first

Nobody has tried this outside the automatic tests yet. The owner did the other checks on 2026-12-23 and found no problems.

- [ ] The app in the browser of a real phone: the code, a log, a review, both timers, and the page on the home screen.
- [ ] The address with the name of the computer (`my-pc.local`) on a real phone, also after the network gives the computer a new number.
- [ ] Step 1 of the ideas on Windows (2026-12-24): the Chinese font on the pages and in the pictures of Share stats and Wrapped, the sync once a day, the check-up page, the page of odd logs, and the day in blocks, in a light and a dark theme.
- [ ] Step 2 of the ideas on Windows (2026-12-24): one title and one STEM log back from a weekly backup with your own data, with the sync on, and the problem report in the desktop app.
- [ ] "Run in the background" on Windows (2026-12-24): close the window and open it from the tray, start with Windows without a window, Quit from the tray and from the File menu, a shutdown of Windows with the app in the tray, and an update from a release.
- [ ] The page What's new on Windows (2026-12-24): it opens by itself at the first start after an update, also when the app started with Windows without a window, and not at the second one.

## After phase 5

- [ ] FSRS parameters from your own reviews
- [ ] RWKV as a second scheduler, when a trained model with a license exists

## Statistics page

- [ ] Remove the saved layout of the statistics cards from the server (`PATCH /api/users/settings/stats-layout` and `statsLayout`). No screen uses it since the new page.

## Ideas to build

Ideas that the owner wants to keep (2026-12-22 and 2026-12-24). None has a plan or a go-ahead yet, so ask before you start one. [declined-ideas.md](declined-ideas.md) has the ideas that the owner chose not to save, so do not suggest those again.

The ideas are in the order to build them (2026-12-24). The steps group ideas that share work. An idea comes after each idea that it needs. The line below an idea says:

- **Small:** the app already saves the data and the server already answers with it, so only the frontend changes.
- **Needs:** the idea cannot start before the other one is done.
- **Goes well with:** both share a part, so plan them together.
- **The owner must decide:** ask this before you start.

A small idea that needs nothing can also come earlier. Put a new idea in the step where it fits, after the ideas that it needs.

### Step 1: Fix what is wrong or lost today

Done on 2026-12-24. The Achievements page also shows an error now, but "Real achievements" is a large idea, so it waits for step 14.

### Step 2: Protect the data

Done on 2026-12-24.

### Step 3: Keep the app running

"Run in the background" is done (2026-12-24). It is the base for the ideas here, and for more in later steps.

- [ ] **Windows reminders:** a notification of Windows when STEM reviews are due, or when the streak is about to end. Today the notifications are only in the list of the app, and none is about reviews or streaks.
- [ ] **Keyboard shortcut anywhere:** start, pause, or stop the timer while another program has the focus. The problem timer has keys, but they work only on its own page. An immersion session needs a title, so decide what the shortcut starts, for example the last one.
  - The owner must decide what the shortcut starts when no timer runs.
- [ ] **Log when you close the game:** a small window with the time and the characters filled in, so the owner only presses Log. Today the tracker looks only at the focused window. A play session ends after 10 minutes without focus, also when the game closed at once, and Home then shows it. The tracker must watch if the program still runs, and must not stop at a launcher that closes after it starts the game. The log form of a play session already starts with the time and the characters. The main window can be closed at that moment, but the app then still runs in the tray. Use the same window as "Floating timer", or the notifications of "Windows reminders". Nothing logs without a press of the owner.
  - Goes well with "Windows reminders".

### Step 4: Log faster and correct logs

These save time each day, and they use the log forms and the search that exist.

- [ ] **Same again:** one click repeats the last log of a title, such as one more episode of 24 minutes. Today "Continue" on Home shows the amount of the last log, but its button opens the short log form with empty amounts, apart from the volume and the known length of an episode or a movie. The new button must use the date of now, and take the type, the language, and the amounts of the last log. Show what it will save, and offer an undo in the message after it, because one wrong click makes a log. Do not repeat a log that finished its title. For reading, time and characters change each time, so decide if the button shows only for episodes. A STEM log has exercises, so it cannot repeat.
  - Small. The owner must decide if the button shows only for episodes.
- [ ] **Nicknames for titles:** give a title a short name, and find it by this name in the search and in the log form. Today the search compares the text with the names and the synonyms of the sources, and the owner cannot add one. The search of the server, the order of the results in Ctrl+K, the page of all titles, and the search of a detected game must all know the nickname. Keep it apart from the title, because the app removes a title without logs from the database. It must sync. Two titles can have the same nickname, so the search shows both. The nickname is only for the search, and the pages still show the real name.
- [ ] **Simplified or traditional:** find a Chinese title with either kind of characters. The search already ignores the difference between hiragana and katakana (`normalize` in `title_match.rs`), and it needs a table from traditional to simplified characters there. Turn both texts into simplified before they are compared, because one simplified character can stand for several traditional ones. The sources search with the text as the owner typed it, so ask them with both kinds, or a title that is not in the app stays missing. The page of all titles and the filter of the logs compare only lower case letters, so they also miss the kana. Use the same function there. Japanese has short forms of its own, such as 国 for 國, so check that Japanese results stay good.

### Step 5: The small window

The timer gets a window of its own. The other ideas show in it, or build on the length of a session.

- [ ] **Floating timer:** a small window that stays on top of a game or a PDF. Today the app has one main window, and the bar of the timer is inside it. The timer keeps its state in localStorage, and all windows of the app follow it, so a second window can show the same timer. In a wide window only the problem timer has a start button, because the app counts linked programs itself. Decide if immersion sessions get one too. The bar of "Session target" shows in this window.
  - The owner must decide if immersion sessions get a start button on the computer.
- [ ] **Session target:** an aim before the timer starts, such as 45 minutes, 5,000 characters, or 10 exercises, with a bar that fills. The owner wants this bar in the window of "Floating timer" too, so build that window with a place for it. The problem timer already counts problems, and each session counts time. An immersion session knows no characters until the log, so this aim needs the count of the texthooker or of the tracked program.
  - Needs "Floating timer" first.
- [ ] **Live reading speed:** the characters and the speed on the window of "Floating timer" while the owner reads, with a switch that turns them on and off. The open play session already has the characters from chibipop and the time with the focus, so the app can compute a speed for a tracked program. Nothing shows it before the log. The texthooker sessions compute speeds only when they end. The first minutes give no steady number, so show the speed after some time.
  - Needs "Floating timer" first.
- [ ] **Ahead or behind:** show on the same window if the owner reads faster or slower than usual for this title. It needs "Live reading speed", and hides with it. The page of a title already has its average and its recent speed. A new title has none, so compare it with the usual speed for its type and language, which the XP already uses.
  - Needs "Live reading speed" first.
- [ ] **Breaks:** a quiet message after 50 minutes, or another time that the owner sets, and a pause of the timer during the rest. Today the owner pauses each timer by hand, and the problem timer only asks after 6 hours without a press. The tracker of programs already stops counting after 5 minutes without input. A message over a game needs a notification of Windows, as in "Windows reminders".
  - Needs "Windows reminders" first.
- [ ] **When you slow down:** show if the reading speed falls after some time, so the owner knows the best length of a session. The server already computes the speed of each minute, of the first 30 minutes, and of the last 30 minutes, but only for a finished texthooker session. No page of this app shows them. A log and a play session have only totals, so the characters from chibipop need a time for each part before they can count here. Compare many sessions, because one hard scene can also be slow. Show nothing until there are enough long sessions. "Breaks" and "Session target" can use the result.

### Step 6: The app and the phone

The settings, the connection of the phone, and the parts that all pages share.

- [ ] **Shortcut list:** press ? on any page to see its keys. Today only the review screen and the problem timer have keys of their own, and both show them in a line below. Ctrl+K opens the search, and the menu of the app has a few more. Each page must give its keys with a name to one shared place, such as `useKeys`, so that the list is always right.
  - Small.
- [ ] **Keys and settings in the app:** a page in the settings for everything that `settings.txt` holds, not only the keys of IGDB. Today the owner edits this file from File > Settings file, and the app reads it only at the start. The keys are `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET`, `YOUTUBE_API_KEY`, `GOOGLE_BOOKS_API_KEY`, and `ANKICONNECT_KEY`. The other settings are `ANKICONNECT_URL`, `PHONE_PORT`, `MEDIA_CACHE_ENABLED`, `JITEN_API_URL`, `GITHUB_API_URL`, and `DATA_PATH`, and the new file names only the first four keys. The desktop app ignores `HOST`, `PORT`, and `FRONTEND_PATH`, and `LOCAL_USERNAME` counts only at the first start, so leave them out. Keep the values in `settings.txt` and not in the database, so they stay out of the sync and the backups. Only this computer can open the page, and the server says if a key is set but never sends it back. A button tests each key, and a value from the environment shows as fixed. A change of `DATA_PATH` must not lose data, and today the menu then opens a `settings.txt` in the new folder, but the app reads the one in the default folder.
- [ ] **Connect by QR code:** scan a code with the phone, in place of typing the address and the six digits. Today the settings show the address and a code of six digits that works once and ends after 10 minutes or 5 wrong tries. The picture can hold both, with the same limits, and must go away with the code. The app has no library that draws a QR code, and it must draw the code itself, without the internet. The page of the phone must read the code from the part of the address after `#`, because that part does not go to the server, and then remove it from the address. Put `fixedAddress` in the picture, and the first number when there is none. A phone that does not find the name needs a number, so keep the text for the others, or let the owner choose the address of the picture. The phone stays connected only in the browser that opened the code.
- [ ] **Your own Home:** move and hide the blocks of Home. Today Home has one fixed order: today, what waits for the owner, the titles to continue, the activity, the month, and titles for the level. The profile already lets the owner move and hide its blocks, and the settings keep that order on all computers, so Home can work the same way. Blocks that need attention, such as tracked play time, must be easy to find again after the owner hides them.

### Step 7: Pictures and details of titles

The first idea makes the storage for pictures of the owner, and the backup and the sync learn it once.

- [ ] **The problem on the exercise:** keep a photo of the problem or of the work, or only the problem as text, so a review does not need the book. Both are optional, and text alone is enough. Today an exercise has a number or a short name, and one note. It has no place for the problem and no picture. A full backup takes each uploaded file, but uploads and the sync know only the avatar and the banner, so both must learn these photos.
- [ ] **Your own covers:** replace the cover of a title with a picture of the owner. This has the same need as the photos of "The problem on the exercise": uploads and the sync know only the avatar and the banner. Keep the picture apart from the title, because the app removes a title without logs from the database and can read it again from its source. Home, lists, Wrapped, and the shared card must all show the new cover. Offer a button to go back to the original cover. Decide if the owner can mark the picture as adult, because the blur setting uses that mark.
  - Needs "The problem on the exercise" first. The owner must decide if the owner can mark a cover as adult.
- [ ] **Titles that are not anywhere:** add a VN or a book by hand when no source has it, with a name, a cover, and a length of the owner. Today a title needs the ID of a source. A program can have a custom name, and a log can have a name without a title, but neither has a page, a status, or progress. The new title needs an ID that no source can have, equal on all computers. The app removes a title without logs, because it can load it again, but nobody can load this one again, so it must stay. The cover needs the same storage as "Your own covers". When a source has the title later, the owner can move the logs to it (`MoveLogsModal`). Difficulty and relations stay empty.
  - Needs "Your own covers" first.
- [ ] **Update the info of a title:** a button on the page of a title that reads the cover, the length, and the episodes from its source again. Today the app fills only empty values, and only for anime, manga, light novels, and games of IGDB, when the owner opens the page. A value that a source changed later stays old. A new length changes the progress and can finish a title, or open a finished one again, so show the old and the new values before the save. A value that the owner set, as in "Your own covers", must stay. When a source no longer has the title, keep the saved one and say so.
  - Goes well with "Your own covers".
- [ ] **Covers without internet:** keep the covers of the logged titles on the computer. Today the database has only the address of a cover, and each page loads it from the web. The server already downloads covers from the known sources for the exported pictures, with a limit for the size, but it does not keep them. The files can be in `cache/`, because the app can load them again, so the backup and the sync do not need them. "Your own covers" is different, because nobody can load those again. Keep only the covers of titles with a log or a status, not all of Browse. The phone gets them from the server too. When a cover fails, use the kept one, and load the missing ones slowly in the background.

### Step 8: Games and visual novels

These use the linked programs, chibipop, and the routes.

- [ ] **Find my games:** the owner chooses the folder of the VNs once, and the app matches each game in it to its title, so all of them are confirmed on one page. Today a game is linked one at a time, or the app detects it after a minute of focus and asks for its title. The name of each folder can go through the same cleaning as a window title, and then through the search of titles. A folder can have more than one program, such as a setup or a settings tool, so the page must show which one it chose. The app can select a file today, but not a folder. Nothing is linked before the owner confirms it, and a game without a match stays in the list for a custom name. Many games make many requests, so send them slowly.
- [ ] **Games on your disk:** show which linked games are still installed, the space of each one, and which ones are finished. Today the page of programs lists all linked programs, but it finds out that a file is gone only when the owner presses Play. A link, such as one of Steam, has no folder, so its state stays unknown. The folder of the program is not always the folder of the game, so the owner must be able to change it. Count the space in the background, because a large folder takes time. The app must never delete a game. It can only open the folder.
- [ ] **Start chibipop with the game:** Play opens the VN and chibipop together. Today Play starts one program or one link. A program can also be a `.bat` file that starts both, with the file name of the game for the tracker, but the owner must write one for each game. The app needs the path of chibipop once in the settings, and a switch for each title. The path must stay on this computer, as the linked programs do. Do not start chibipop when it already runs. When chibipop does not start, the game must start anyway, and the app must say what failed. Decide if chibipop closes with the game.
  - The owner must decide if chibipop closes with the game.
- [ ] **Game save backups:** copy the save folder of a VN each time the owner closes it, so a playthrough is never lost. Today the app knows the program of a title, but not where its saves are, and no backup holds files of a game. Saves can be in the folder of the game, in Documents, or in AppData, so the owner chooses the folder once, and the app can suggest the folder of the program. The app must notice the exit, as in "Log when you close the game", because a copy during a save can be broken. Copy only when a file changed, and keep a few of the last copies. A restore must first copy the current saves. The copies stay on this computer, and "Backups on another drive" can take them too. The app must never delete a file in the folder of the game.
  - Needs "Log when you close the game" first. Goes well with "Backups on another drive".
- [ ] **Screenshot key:** one key while the owner plays, and the picture goes to the page of that VN. Today the page of a VN shows only the screenshots of VNDB, and the app takes no pictures. The tracker already knows which linked game has the focus, so the picture can find its title. The key must work outside the app, as in "Keyboard shortcut anywhere". The pictures need the same storage as "The problem on the exercise", and "Saved lines" can use them too. Many pictures make the backup and the sync large, so decide if they stay on this computer. A picture can show adult content, so it must follow the blur setting. Some games in full screen give a black picture, so check this first.
  - Needs "Keyboard shortcut anywhere" and "The problem on the exercise" first. The owner must decide if the pictures stay on one computer.
- [ ] **Saved lines:** keep a favorite line, with a screenshot, on the page of a title. Today texthooker sessions keep their lines, and a favorite title has a note, but no line or picture can be saved on a title.
  - Goes well with "Screenshot key".
- [ ] **Next route:** the owner puts the routes of a VN in the order to play them, and the page shows which one comes next. Today the routes are in the order in which the owner added them, and each one can be marked as finished. The next one is the first route in the order that is not finished. This is the same order that "Route map" can use, so build both on one field. A route marked as a spoiler must not show its name as the next one. The log form can also select the next route after the last one is finished.
- [ ] **Route map:** show the routes of a VN as a map, with the finished routes filled in. The owner already adds the routes and marks them as finished, and an ending can belong to a route. Nothing says which route opens another one, so the owner must add these links, and a loop must not be possible. A route marked as a spoiler must stay hidden on the map until the owner shows it.
  - Goes well with "Next route".
- [ ] **How often you look words up:** count the lookups in chibipop, and show for each title how many the owner needs for 1,000 characters, and if the number falls. Today chibipop sends only the characters of a game, and they go to its open play session. The lookups can come the same way, so this needs a change in the chibipop fork too, where "Words you keep looking up" is already on the list. The log must keep the count, or it is gone when the play session is logged. Send only the number and not the words. Decide if a second lookup of one word counts. Older logs and paper books have no count, so show nothing for them.
  - The owner must decide if a second lookup of one word counts.

### Step 9: STEM exercises and exams

Formulas come first, because problems, notes, and cards all show them.

- [ ] **Proper formulas:** write math in LaTeX in a problem or a note, and see it as a formula. No library for math is in the app. The descriptions of language logs show Markdown, but STEM notes are plain text. The fonts of the library must be in the app, because it also works without the internet.
- [ ] **Notes on a topic:** a summary by the owner on each STEM topic, which a review can open. Today resources, topics, and sections have no notes, only logs and exercises do. The review screen shows the topics of the exercise, so the note can open there. When a topic is merged into another one, both notes must stay. "Proper formulas" would help here.
  - Goes well with "Proper formulas".
- [ ] **Formula cards:** short cards with a question and an answer, for formulas and definitions, in the same reviews as the exercises. Today only exercises come back, and only after a wrong try or a mark as unsure. A new card must come back from its first day. An exercise has no question and no answer, so a card needs both, with its topics. The schedule already needs only the day and the result of each try, so it can stay the same. A card is not an exercise of a book, so decide if it counts in the accuracy, the number of exercises, and the XP. Build "Proper formulas" first, because most cards need a formula.
  - Needs "Proper formulas" first. The owner must decide if a card counts in the accuracy, the number of exercises, and the XP.
- [ ] **Mistake notebook:** one page with each exercise that has a wrong try, by topic and by cause (concept, calculation, misread). Today the causes are on the tries, in the logs, and as totals in the statistics, which also have a short list of the exercises that are most often wrong. No page shows all of them, and `GET /api/stem/exercises` has no filter for a wrong try or a cause.
- [ ] **Extra practice:** a random mix of earlier exercises from the topics that the owner chooses, also when none is due. The review screen can already run any list of exercises. Each answer there counts as a review and moves the due day, so decide if practice does the same.
  - The owner must decide if practice moves the due day of an exercise.
- [ ] **Slowest exercises:** show where the time goes, by exercise, section, and topic, beside the part of right answers, as a help for timed exams. Today a try can keep its seconds, and the statistics show only exercises per hour and the time of wrong tries by cause. A try without a time must not count as a fast one.
- [ ] **Knowledge map:** the STEM topics as blocks inside their fields and subjects, where the size is the time and the color is the part of right answers. Today the statistics show the same numbers in a table, and no chart library here draws such a map. A log on two topics gives its full time to both, so the map must split the time, or the blocks do not add up. A topic with few tries needs a neutral color.
- [ ] **Exam countdown:** an exam with a name and a date, which shows the days left and what is still open before it: the reviews that come due and the sections that are not done. Today a STEM goal with a date already shows its days left and the amount for each day. But it needs a target in minutes or exercises, has no name, and covers all of STEM, one topic, or one resource. An exam needs several topics or resources, and no target.
- [ ] **Mock exams:** a timed set of exercises with a score, compared over the months. Today STEM has the resource kind "Past exam" and the problem timer, but no time limit and no score. The CSCA app has mock exams of its own, and its history keeps their scores.
- [ ] **CSCA results in STEM:** bring the right and wrong answers of the CSCA app into STEM, so nothing is logged twice. That app keeps them as events with IDs in `study-history/<pack>/<computer>.jsonl`. Its problems have no book or number, so they need a place of their own, and answers that it marks as void must not count. The plan keeps the CSCA app apart for now, and this changes that decision.
  - The owner must decide if STEM takes the data of the CSCA app, because the plan keeps them apart.
- [ ] **Open the textbook:** link a PDF to a resource, and open it from the app at the last page. Today a resource has only a web link. A log can keep its first and last page, so the app can find where the owner stopped. The app already starts programs with arguments for titles, but Windows cannot open a PDF at a page by itself, so this depends on the reader. The pages of a book and of its PDF often differ, so each file needs an offset. The path of a file is different on each computer, so it must not sync.
- [ ] **STEM in another language:** mark a textbook as Chinese or Japanese, so its study time can also count for that language, if the owner wants it. Today a STEM resource has no language. This changes a rule of `docs/stem-plan.md`: the data of STEM and of the languages stay separate. Only the server can join them, so a STEM log must not become a language log. Decide if the time also counts for the streak, the goals, and the XP of the language. The list "Not planned" leaves out XP for study time in STEM, and the XP of a language is for time. The totals for both sides add the two, so they must count this time once.
  - The owner must decide if the time counts for the streak, the goals, and the XP of the language.

### Step 10: The list and the next title

The page of all titles, and help to choose what to read or watch.

- [ ] **Table view:** the page of all titles as a table with the speed, the hours, the characters, and the dates, and a sort by each column. Today the page has the views grid and list, and it sorts only by title, type, or last log. The server already sends the time, the characters, the XP, the number of logs, and the first and last day of each title, so the table needs no new data. Those amounts count only the current pass of a reread, but the days and the XP count all logs, so the table must say this or use one rule. An episode without a time counts no hours there, although the statistics give it a length. An empty value must sort last in both directions. In a narrow window, show fewer columns, because the page must not be wider than a phone.
  - Small.
- [ ] **Export your list:** save the titles as a CSV file with the status, the dates, and the hours. Today the settings export the language logs, the STEM logs, and the STEM exercises, but no file has the titles. The server already joins these values for the page of all titles, so the file needs no new data. Those amounts count only the current pass, so add the number of finished passes and the hours of all passes. Add the ID and the source of each title, so another app can match it. A title without a log has empty dates. STEM resources can be a second file. "Table view" shows the same columns, so use the same names.
  - Small. Goes well with "Table view".
- [ ] **What fits tonight:** the owner says how much time there is, and the app picks something from the list that fits. Today the random pick chooses from the planned or unfinished titles without a look at the length. The statistics of the list already estimate the time left of a title from the owner's own reading speed or the length of an episode, so the pick can use them. Most titles are longer than one evening, so offer a part too, such as two episodes. A title without a known length must not come up as a fit.
  - Small.
- [ ] **Titles going cold:** show the titles in progress without a log for some weeks, with buttons to continue, pause, or drop. Today the list filters by status and sorts by the last log with the newest first, and each title can change its status there. Nothing shows the forgotten ones, although STEM has "No study in the last 30 days" for topics. "Continue" must hide a title for some time, or it comes back at once.
- [ ] **Your own scores:** a private score from 1 to 10 for a title, a sort of the list by it, and an export to the VN tier list app. It is a number of the owner and not a review, because reviews are gone. Today the app shows only the ratings of the sources, in Browse and the recommendations. The status of a title syncs, so the score can be there. The tier list app is a repository of its own, so check first which format it can import.
- [ ] **Up next:** put the planned titles in the order that the owner wants, and let Home suggest the first one when the owner finishes a title. Today planned titles have no order of their own, and the random pick chooses among them. The entries of a list can already be moved by hand, so the planned titles can use the same way. The order must sync. A title that the owner starts or drops must leave the order. When the finished title has a sequel, show it with the first planned title, so "Next in the series" and this idea make one suggestion.
- [ ] **Next in the series:** when the owner finishes a season, offer to start the next one. The log form already moves to the next volume of a manga or a light novel, when Jiten knows its length and the logs reach it. A season is a title of its own. The page of a title now shows its relations from AniList and VNDB, with a sequel marked, so the offer can use them. A title can have more than one sequel, or none that is out. Jiten titles, games, books, and TV shows have no relations yet.
  - Goes well with "Up next".
- [ ] **New release alerts:** a notification when a sequel, a new season, or the next volume of a finished title comes out. The page of a title already shows its sequels from AniList and VNDB, so this can start from the same relations as "Next in the series". Those answers have no release date yet, and the app reads them only when the owner opens the page. The app needs a check in the background, such as once a week for each finished title, and a record of what it already told. TVmaze gives the seasons of a show. AniList gives the number of volumes only after a series ends, so new volumes need another source. The alert can also use "Windows reminders".
  - Needs "Next in the series" first. Goes well with "Windows reminders".
- [ ] **Pick by known words:** use the Anki decks to estimate how much of a title the owner can already read. Today the app reads only deck names and review times from Anki. The coverage fields in `types.d.ts` belong to the answer of Jiten, and nothing uses them.

### Step 11: Series, genres, and people

These follow the relations between titles, or save more data from the sources first.

- [ ] **Series page:** one page for all volumes and seasons of a series, with the total time and characters. The volumes of a manga or a light novel are already one title, and TVmaze gives a show with all its seasons. The seasons of an anime, the parts of a visual novel series, and the anime and the manga of one story are titles of their own. The page of a title now shows its direct relations from AniList and VNDB, but no totals. The series page must follow the relations from title to title, and decide where a series ends. The other sources have no relations, so their titles need groups that the owner makes.
  - The owner must decide where a series ends, such as if the anime and the manga of one story are one series.
- [ ] **Genres over time:** the time of each genre by month, with the changes. Today only Wrapped shows genres, for one year and for the languages. A title with several genres gives its full time to each, so the parts do not add up to the total. A visual novel gets no genres when it is saved, because VNDB has only tags, so Wrapped leaves it out. The recommendations already choose the tags that work as genres, so save these with the title first. Books have no genres either.
- [ ] **Lists that fill themselves:** save a filter, such as visual novels under 10 hours, and the list stays up to date by itself. Today a list holds only the titles that the owner adds, at most 500. The page of all titles already filters by a search text, type, and status, but not by length, language, or genre. Its statistics already estimate the hours of a title. Save the filter and not the titles, so the list is computed each time. Such a list has no order by hand and no notes. Show the titles without a known length apart, because the filter cannot check them. Decide if the list can also find titles from Browse, or only the ones of the owner.
  - Goes well with "Genres over time". The owner must decide if a list can also find titles from Browse.
- [ ] **Favorite makers:** the studios, writers, directors, and voice actors with the most hours of the owner. The rule of the owner: save only the makers of titles with a log, and show no others. The recommendations already read makers for logged titles, but keep them only in a cache. The catalogue in `cache/` holds makers of popular titles too, so this page must not read its list from there. VNDB gives writers, directors, developers, and voice actors. AniList gives writers, directors, and studios, but no voice actors in its lists. Books have authors, and the other sources give nothing yet.
- [ ] **You've heard this voice:** on the characters of a title, the other characters of the same voice actor in titles that the owner logged. It follows the rule of "Favorite makers": save and show only titles with a log. Only visual novels have a page with characters, and it shows no voice actors. VNDB gives the actor of each character, but the recommendations keep only the names of up to 12 actors for a title, so the app must save the pairs. A character that is a spoiler must stay hidden here too.
  - Needs "Favorite makers" first.
- [ ] **Favorite characters:** pin characters to the profile, beside the favorite titles. Today favorites are only titles, with an order and a note. The app reads characters only for VNs, from VNDB, and does not save them. A pin must keep the name and the image address, so the profile works without VNDB. The rules for adult images also apply here. AniList has characters for anime, manga, and light novels, but the app does not read them.

### Step 12: The page of a title

Most of these use only the logs that the page already loads.

- [ ] **When you read it:** a small calendar on the page of each title with the days on which the owner read, watched, or played it. The page already loads all logs of the title, so this needs no new data. The calendar on the profile always loads all study, so it needs a form that takes the days of one title. Use the hour when the day of the owner starts. Logs without a date have no day, so show how many there are. A reread must look different from the first read.
  - Small.
- [ ] **Speed by volume:** show how the reading speed changes from the first volume of a series to the last. The logs of manga and light novels already keep the volume, and the page of the title already loads all its logs, so this needs no new data. Today that page shows one average and the speed of the last 10 logs. A log without a volume, a time, or characters cannot count, so show how many logs are missing. A reread must have a line of its own, because the second read of a volume is usually faster. The parts of a visual novel series are titles of their own, so they need "Series page" first.
  - Small. Goes well with "Series page".
- [ ] **First read against second:** compare the speed, the time, and the days of each pass of a title. Since the repeats, each log belongs to a pass, and the page of a title shows how often and when the owner finished it. Nothing compares the passes. A repeat that the owner only added to the count has no logs, so it has no numbers.
  - Small.
- [ ] **Compare two titles:** put two VNs or books together, with the time, the speed, and the difficulty of each. The page of a title already computes its time, characters, and speed from its logs, and shows the difficulty of Jiten. "Compare periods" in Insights already has a table and bars for two sides. Jiten has only Japanese titles, so a Chinese title has no difficulty. A title without characters in its logs has no speed. Decide if a reread counts, or only the current pass.
  - Small. The owner must decide if a reread counts, or only the current pass.
- [ ] **Finish card:** when the owner finishes a title, show its cover with the total time, the characters, the average speed, and the number of days from the first log to the last. Today the animation after a log shows the XP, the streak, and a new level, and says nothing about the title. A title can also be finished from its page or the list, without a log. A title of only watched time has no characters or speed, and a repeat counts only its own logs.
- [ ] **Statistics for chosen titles:** pick a few titles or one series, and see the statistics page for only those. Today the page filters by period, language, type, and tags, but not by title. The page of a title has its own totals, for one title at a time. The STEM statistics already filter by one resource. A tag on the logs of these titles gives the same result now, but the owner must add it to each log. The server must take a list of titles for the report and for the period before it, and the timeline needs the same filter. A log with only a name has no title to pick. "Series page" can open this page with its titles, and a list can do the same.
  - Goes well with "Series page".

### Step 13: Statistics

New charts and tables for the numbers of the logs.

- [ ] **Race against last year:** the total hours of this year as a line that climbs next to the line of last year, so the owner sees on each day who is ahead. Today the statistics of a year compare its numbers with the same days of last year, Insights compares two periods in tables and bars, and Wrapped has a panel for the whole years. No chart shows a running total. The app already loads the minutes of each day for both sides (`useStudy`), so this needs no new data. The line of last year goes to December, and the line of this year stops today, with the difference in hours. Follow the choice between Languages, STEM, and Both, and the language. Decide what February 29 compares with, and hide last year when it has no logs. Logs without a date are on no line.
  - Small.
- [ ] **Languages side by side:** the hours, the speed, and the level of each language next to each other on one page. Today the switcher shows one language or all together, and only the streaks show each language in one place. The server already gives the hours and the levels of all languages in one answer each. The speed needs one request for each language. Characters are not equal between languages, because Chinese says the same with fewer of them, so do not show the faster number as the better one.
  - Small.
- [ ] **A color for each language:** the owner picks one color for Japanese and one for Chinese, and the charts and the labels use it. Today a STEM subject can have a color, which its charts use, but a language has none. The shared chart of time shows all languages as one line in the main color of the theme, and no chart splits the languages yet. So the colors help most together with "Languages side by side". The languages are in the settings of the owner, so the colors can sync with them. Charts of media types keep their own colors. A color must stay clear in light and dark themes, so give a set to choose from.
  - Goes well with "Languages side by side".
- [ ] **Year by year:** one table with a row for each year, with the hours, the characters, the finished titles, the reading speed, and the longest streak. Today Wrapped shows one year at a time, and its report has all of these except the speed. The days of `useStudy` already give the hours, the characters, and the streaks of all years. The server must give the finished titles and the speed of each year. The speed counts only logs with characters and a time. For STEM, the row has the hours, the exercises, and the accuracy. The first year and this year are not complete, so mark them. A streak that goes over New Year is cut in Wrapped, so use the same rule here. Logs without a date have no year, so show them in a last row. A press on a year can open its Wrapped.
- [ ] **When your titles are from:** a chart of the titles that the owner read and watched by release year. The app already saves a year for VNs, anime, books, and the titles of Jiten and TVmaze, and Browse already filters by it. Manga and light novels of AniList and games of IGDB have no year yet, although both sources can give it. Show the number of titles without a year. Decide if a bar counts titles or hours.
  - The owner must decide if a bar counts titles or hours.
- [ ] **What you drop:** show how far the owner usually gets before a drop, and which kinds are dropped most. Today the statistics of the list already count the dropped titles, also for each type, but not how far the owner got. The logs and the length of a title can give this. A title without a known length has no percent, so show its hours. The app does not save the day of a drop, so use the last log. A planned title that was dropped without a log must not count as zero percent. Genres are missing for most VNs, so group by type and language first.
- [ ] **Your best hours:** the hours of the day when the owner reads fastest and gets the most exercises right. Today Wrapped names only the hour with the most time in a year, and nothing compares speed or right answers by hour. A log with a chosen day gets 12:00, which already makes noon look busier in Wrapped, so leave these logs out. The mark `dayOnly` names them, but older logs do not have it. Answers in the reviews have their real time. Few logs in an hour give no answer.
- [ ] **Any chart as a picture:** a small button on each chart that saves it or copies it as an image, for the languages and STEM. Today only Wrapped and the Share stats card make a picture. Most charts are drawn by Chart.js, which can give its own picture, but the bars, the heatmap, and the timeline are parts of the page. The library that copies the card of Wrapped can copy those too, so one way can work for all. Add the title, the period, the language, and a background from the theme, because the chart alone does not say what it shows. Covers from the web need the steps that Wrapped already has. The browser of a phone cannot copy or share here, so it downloads the file.

### Step 14: Goals and rewards

The goals share one page, and the rewards share one animation.

- [ ] **Goals in titles:** a goal such as 12 visual novels in a year. Today the goals for languages count only time, characters, episodes, and pages. The app already knows the dates on which the owner finished a title, and Wrapped counts them, so a goal can too. Decide if a repeat counts again. The language of a goal comes from logs, and a finished title has none of its own, so use the language of its logs.
  - The owner must decide if a repeat counts again.
- [ ] **Split your week:** set the part of the week for each language and for STEM, and compare it with the real time. Today weekly goals can set an amount for one language or for STEM, and the goal for both sides shows its two parts, with all languages together. None of them compares parts. Decide if the parts are of the time that the owner studied, or of a planned total.
  - The owner must decide if the parts are of the real time or of a planned total.
- [ ] **Weekly timetable:** plan what to study on each day of the week, and then see what the owner kept to. Today a goal has the same target for each day or for a full week, so Monday and Saturday cannot differ. The Immersion Planner already computes the daily amount to finish a title by a date, and a STEM goal with a date does the same, so the timetable can offer these amounts. The logs already show what the owner did on each day. "Split your week" sets the parts of a week and this sets its days, so build them on one page. A missed day must not break a streak.
  - Goes well with "Split your week".
- [ ] **Weekly challenges:** three small goals each Monday from the usual week of the owner, such as one more hour of listening. Today the owner makes each goal, and it repeats until the owner stops it. A challenge ends with its week and needs the numbers of the last weeks. It must start on the first day of the week from the settings, and the owner can refuse one.
- [ ] **Progress on the taskbar:** the icon of the app in Windows fills as the owner gets closer to the goals of today. The app sets no progress there today, but Tauri has a function for it. There can be several daily goals, for the languages, for STEM, and for both, so decide which ones count. The icon shows only while the window is open, not in the tray.
  - The owner must decide which daily goals count.
- [ ] **Personal records:** mark the fastest reading session, the longest day, and the best week when the owner beats them. Today the app keeps the longest streak, and Wrapped shows the most active day of a year. Nothing compares a new log with the earlier ones. The feed knows the name `personal_record`, but nothing makes such an entry.
- [ ] **Big milestones:** a celebration for a round total, such as the first million characters, 100 hours in one title, or 500 exercises. "Personal records" compares a day or a session with the earlier ones, and "Real achievements" is a fixed list with a page. A milestone belongs to a total or a title and needs no list. Share the animation of the three. Totals from before the feature must not set off many celebrations at once.
  - Goes well with "Personal records".
- [ ] **Real achievements:** give achievements for the language logs, not for STEM. The server has no achievements and no route for them, so the Achievements page shows an error. The page, the icons, and the names and descriptions of 123 achievements are still in the frontend. The rules, points, and rarities are missing. Two are about duels, which are gone. The main level and its XP include STEM, so decide what the level and XP achievements count. The titles beside the name come from achievements too.
  - Goes well with "Big milestones". The owner must decide if STEM counts for the achievements of the level and the XP.

### Step 15: Look back and enjoy

Done.

## Not planned

The plan leaves these out. Do not add them unless the owner asks.

- STEM in the app search (Ctrl+K)
- Achievements and lists for STEM
- XP for study time in STEM
- Programming as a subject (dropped by the owner on 2026-12-23)
