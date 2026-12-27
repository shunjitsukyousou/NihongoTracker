# Rust server

This is the server of the app. It is one program with a SQLite database and needs no Node.js or MongoDB. The Tauri app in `App/` runs it and serves the frontend with it. It replaced the TypeScript server of `Backend/`, which the repository no longer has.

## Run it

```bash
cargo test
cargo run --release
```

The tests are two programs: `tests/main.rs`, with a `mod` line for each test file, and `tests/stem.rs`. Run one file with its name, for example `cargo test --test server media::`. For variables in a debugger, set `CARGO_PROFILE_DEV_DEBUG=true`.

| Variable | Use | Default |
| --- | --- | --- |
| `DATA_PATH` | Folder of `nihongotracker.db`, `stem.db`, `uploads/`, `game-saves/`, `game-pictures/`, and `cache/` | The app data folder of the operating system |
| `FRONTEND_PATH` | Folder of the built frontend | None, so only the API runs |
| `HOST`, `PORT` | Address of the server | `127.0.0.1`, `3000` |
| `PHONE_PORT` | Port for the browsers of phones. The server opens it only while the user lets phones connect | `3001` |
| `LOCAL_USERNAME` | Name of the account on the first start | `learner` |
| `JITEN_API_URL` | Jiten API for difficulty, lengths, books, TV shows, games, and movies | `https://api.jiten.moe/api` |
| `GOOGLE_BOOKS_API_KEY` | Adds Google Books to the book search. Without a key, Google refuses most requests, so the search uses Open Library | None |
| `YOUTUBE_API_KEY` | Optional. The last way to read YouTube links, after InnerTube and oEmbed | None |
| `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET` | Add IGDB to the game search | None |
| `MEDIA_CACHE_ENABLED` | `false` stops the download of popular titles, so Browse shows only logged titles | `true` |
| `GITHUB_API_URL` | Address of the GitHub API for the sync | `https://api.github.com` |
| `ANKICONNECT_URL` | Address of AnkiConnect for the Anki page. Empty turns it off | `http://127.0.0.1:8765` |
| `ANKICONNECT_KEY` | API key of AnkiConnect, when its settings require one | None |
| `SETTINGS_FILE` | A file with these settings, for the page Settings > This computer. The desktop app always has one, `settings.txt` | None |

## Design

- One person uses the app, so every request acts as the owner.
- `settings_file.rs` reads and changes `settings.txt` (`GET` and `PUT /api/settings-file`, only on the main port and without API keys). The file keeps its comments and the lines that the app does not know.
  - The server never sends a key back, only if it is set. `POST /api/settings-file/test` tests the typed or the saved key with one request to its service.
  - The program copies the file into its environment at the start, so a change needs a restart. It notes the copied names in `NIHONGOTRACKER_FROM_FILE`, because a restart passes the environment on, and an old value must not win over the file.
  - A new setting for the page needs a line in `SETTINGS`, and a field in `ComputerSettings.tsx`.
- `data_move.rs` moves the data folder. The page only writes the note `move-data.txt`, and the next start copies the data before the databases open. The copy is in a folder of its own until it is complete and SQLite checked it. Only then does `DATA_PATH` change, and the old data goes to `moved-data-<date>` in the old folder. When a step fails, the app uses the old folder, a notification says why, and the next start tries again. The app never deletes data here. A folder that has data already is used only after a second yes, and then nothing is copied.
- `store.rs` keeps the data in SQLite and a copy in memory. `Store::apply` saves all changes of a request or none.
- Totals, levels, and streaks come from the logs on each request. The database does not store them.
- The database keeps only logged titles. `cache.rs` keeps the titles of lists, statuses, favorites, nicknames, and own covers in `cache/titles.db`. You can delete this file, because `App::restore` reads lost titles again.
- `sources/` has one module for each web service. `library.rs` joins them and keeps answers in memory for a short time. `api/titles.rs` joins them with the store, and it never holds the store while a source answers.
- `title_match.rs` compares a text with the names of titles, for the searches and for the filters (`GET /api/media/matches` and the logs). Letter case, accents, and the kind of kana do not matter. Traditional, simplified, and Japanese forms of a Chinese character also match, but a title with the characters of the text comes first. `Twins` in `library.rs` uses the exact characters.
- `chinese.rs` has the forms of the characters, from the files of OpenCC in `src/data/`. When the languages of a search have Chinese, the sources get a Chinese text in both kinds of characters. A text with kana or a form that only Japanese uses goes to them once.
- `nicknames.rs` keeps the short names that the owner gives a title (`PUT /api/media/{type}/{id}/nicknames`). Only the searches and the filters read them, with `all_names`. The record is apart from the title, so a title without logs keeps it. When the cache lost such a title, a search for the nickname reads the title again.
- `covers.rs` keeps the covers that the owner chose (`PUT`, `PATCH`, and `DELETE /api/media/{type}/{id}/cover`). The record has the address of the picture and the mark for adult content, and it is apart from the title, as the nicknames are.
  - The titles in the memory of the store show the own cover, so every answer has it. They keep the values of the source in `sourceCover`. `Store::save` and the entries of the sync remove the own cover first (`without`), so the database, the cache, and the other computers get the title as its source gives it.
  - A title that does not come from the store needs `covers::apply`, and a search result or a card needs `apply_to_card`. A record with a copy of the address, such as a program, shows `covers::current`.
- `title_update.rs` updates the info of a title from its source, when the owner asks for it (`/api/media/{type}/{id}/update`). `GET` asks the source again, past the answers in memory, and gives the old and the new values with the status that a new length gives. `POST` saves exactly that answer, for 10 minutes after it.
  - A value that the source does not have anymore stays, and so does a title that it does not have (`found: false`). Own covers and nicknames are records of their own, so they stay too.
  - A plan to finish the title gets the new length, but a target that the owner typed stays.
- `own_titles.rs` keeps the visual novels and books that the owner adds by hand (`POST /api/own-titles`, `PUT` and `DELETE /api/own-titles/{id}`), because no source has them. Their IDs start with `own-`.
  - The record is the whole title. The store shows it between the logged titles, so it needs no row in `media` and stays without logs. `Store::apply` makes the record again when a log from a backup or from the deleted logs brings such a title.
  - `library.rs` never asks a source for such an ID, so the difficulty and the relations stay empty.
  - A new length checks the status again (`status::after_new_length`).
  - A title with logs cannot be deleted. The owner moves its logs to another title first, for example when a source has the work later. For this reason, the search shows the title of the source beside the own one.
- `kept_covers.rs` keeps the covers of the titles with a log or a status in `cache/covers/`, so the pages show them without internet. The names of the files are hashes of the addresses.
  - `App::keep_covers` looks for missing covers each 5 minutes and loads them one after another, with 2 seconds between them. `Images::download` checks the host and the size. The app asks a cover that its source refused again after a day.
  - The page asks for `GET /api/media/utils/kept-cover?url=` when a cover does not load. The phone port has this route too. The exported pictures use the kept cover in the same way.
  - The app removes a file when no title needs it. The backups and the sync skip these files, because each computer can load them again.
- `sources/youtube.rs` reads YouTube videos, playlists, and channels without a key. Each lookup tries these ways in this order, and a way runs only when the ways before it fail or find nothing:
  1. InnerTube, the API of the YouTube web page (`POST /youtubei/v1/player` and `/youtubei/v1/browse`). It gives the length, the playlists, and the channels. The server reads the client version from the YouTube page at most once a day and keeps it in memory. When the page does not give it, the server uses a known version.
  2. oEmbed. It gives the title, the image, and the channel of a video, but no length and no playlists. A video from oEmbed has no `episodeDuration`. Its channel can have a handle such as `@name` as its ID, and InnerTube and the Data API read such a channel too.
  3. The YouTube Data API, only when `YOUTUBE_API_KEY` is set.
  - An error comes only when no way answers. When a way answers that the item does not exist, the result is "not found".
  - A playlist from InnerTube reads at most 10 pages, 200 videos, and 20 channels. The other videos keep only the name of their channel.
- `GET /api/media/{type}/{id}/related` gives the relations and the recommendations that the users of the sources added. AniList has both, with the votes of each recommendation. VNDB has only relations. Other sources have none, so the lists are empty. The server keeps an answer in memory for a day.
- `catalogue.rs` keeps popular Japanese and Chinese titles of AniList, VNDB, and Jiten in `cache/catalogue.db` for Browse and the recommendations. The server reads them again each week in the background. The first time takes about 10 minutes. You can delete this file.
- `browse.rs`, `level_picks.rs`, and `taste.rs` only compute. They get the store and a snapshot of the catalogue, and they send no requests.
- A source that fails must not stop a log or a list.
- `GET /api/media/sources/check` asks each source for one known title (`sources/check.rs`). Only the check-up page calls it, because it sends a request to each source. A source without its key is `off` and not `failed`.
- `activity.rs` makes the feed from logs on each request. A feed entry has the ID of its log. The database stores only the pin.
- `texthooker.rs` keeps the sessions. Each line is a row of the table `lines`, and `attention.rs` analyzes a finished session. A session keeps its title in the cache, because it is not a log.
- The page of the texthooker is in the repository `nihongo-texthooker`. It forwards its requests to this server, so `/api/texthooker` and the events of `rooms.rs` are a contract with it.
- `rooms.rs` has the live rooms. They stay in memory for 24 hours, so a restart of the server ends them. The host device then opens the room again. Work in `rooms.rs` never waits, so all devices get the lines in the same order.
- The browser of a phone uses a port of its own (`PHONE_PORT`). It gives the frontend to everybody, because the files contain no data. Each request of `/api` and of the live rooms there needs the cookie of a paired phone or an API key, and a page of another site cannot use the cookie. `devices.rs` keeps only the hashes of both. Programs, backups, the sync, and the list of phones are only on the main port. A code of six digits from the settings connects one phone. It ends after 10 minutes or 5 wrong tries, and `hasCode` in `GET /api/phone` then turns false, so the settings hide it. The settings also draw it as a QR code with the address `http://<address>/#code=<code>`. The part after `#` never goes to a server. The page of the phone reads it once and removes it from the address (`Frontend/src/utils/pairingCode.ts`). `GET /api/phone` gives `fixedAddress`, the name of the computer with `.local`, and `addresses`, its numbers. The system answers to the name (mDNS), not the server: Windows does it by itself, and Linux needs Avahi or `systemd-resolved` with mDNS. The name is null without a network, or when it has characters that an address cannot have. When another program uses the port at the start, the server tries again every 20 seconds, the settings show the `problem`, and a notification comes after the second failure. The main port needs no cookie, also for a phone on a USB cable.
- `date` of a log places it on a day, and for a log of now it is the moment of the save. The real moments are apart from it (`Log::set_moments`):
  - `startedAt` and `endedAt` are the first and the last moment of the activity. The session timer, a play session, and the STEM problem timer give them, and other clients of `POST /api/logs` can send them too. There can be breaks between them, so `time` stays the amount. Without a measured moment the log has none, and nothing guesses one, also not for older logs. When the owner cuts the time of a forgotten session, the end moves back with it, and the log has no end when the cut goes over a break.
  - `dayOnly` marks a log with a chosen day, because its `date` has noon in place of a real time. Logs from before this field do not have the mark.
  - A new `date` removes both moments, because they belong to the old one. An end before the start means that a clock changed, so the log keeps neither.
  - The texthooker page sends no moments. It saves the log and then the session (`POST /api/texthooker/{id}/history`), so `log_with_moments` gives them to the log with the same title, time, and characters, from the first and the last line.
- An API key also lets a program with another origin, such as the browser extension, use the main port.
- All logs come through `POST /api/logs`, also the ones of the texthooker. `language` on a log or a session is optional, and a missing value means Japanese. Nothing reads it yet.
- `api/mod.rs` refuses pages of other sites, because the app has no sign-in.
- `programs.rs` links a program or a link (such as `steam://rungameid/...`) to a title, starts it, and counts play time. Only the main port has these routes, and `api/programs.rs` also refuses API keys, so no phone or other program can start a program.
- On Windows, the focus tracker reads the focused program (`foreground.rs`) every second. Time counts only for linked programs with tracking on, and not after 5 minutes without input. Input is the keyboard, the mouse, or an XInput controller, so games played with a gamepad keep their time. When programs share a file name, the last launched one gets the time. A session ends after 10 minutes without focus, and a session under a minute is deleted. Open sessions are saved every 30 seconds and when the server stops. A play session is not a log: the dashboard shows it, and the user logs it or discards it.
- A texthooker on this computer, such as chibipop, sends the characters that the user read (`POST /api/play-sessions/characters` with the `path` of the game, `characters`, and `lookups`). They go to the open play session or the detection of that program. The answer has `added: false` when there is none. The log form starts with the count, and only the user makes the log. `lookups` is the number of words that the user looked up, without the words. chibipop counts a word one time for each line. The log keeps the number, and a session or a log without it was not counted. The page of a title shows the lookups for 1,000 characters (`utils/lookups.ts`).
- `GET /api/play-sessions/current` gives the open play session that had the focus last, with `counts` while its time runs and the live reading `speed`. The small window of the timer reads it every second.
- A play session keeps its characters for each 5 minutes with the focus in `parts`. The live speed counts the last 3 parts and the one that runs now. The time before the first characters does not count, because the texthooker did not run then. It is null in the first 5 minutes with characters, because they give no steady number. With a speed comes `usualSpeed`: the last 10 logs of the title when they have an hour together, or else the usual speed of its type and language, which the XP also uses.
- `breaks.rs` counts the study without a break: the tracked programs, and the timer that a page reports (`PUT /api/breaks/timer`), because the timer is only in the browser. After `settings.breakMinutes` (default 50, null is off), it offers a break in a notification, at most 3 times without an answer, so a forgotten timer does not send them all night. 5 minutes without study are also a break. During a break, the pages pause their timer, also with a delay, at the moment of its start (`restingSince`), and the tracker counts no program. The break ends with `POST /api/breaks/end`, when a timer runs again, or with new input in a tracked program after 20 seconds.
- `slow_down.rs` finds when the reading gets slower in a session (`GET /api/insights/slow-down`). It reads `pace` of the logs, which has the characters of each 5 minutes and comes from `parts` of a play session, and the finished sessions of the texthooker page on this computer. It compares each 15 minutes of a session with the first 30 minutes of the same session, over the newest 60 sessions of an hour or more. The speed falls when the median is 10% lower and clearly more than half of the sessions got slower. With fewer than 10 long sessions, the answer is null and the pages show nothing. The owner cannot change `pace`, so the comparison of a backup does not read it.
- `notices.rs` has the notifications of the operating system. The desktop app gives a `Notifier` in `Options`, and the command-line server has none, so there only the small window offers the break.
- The `file-dialog` feature shows the file dialog of Windows to select a program. The app turns it on.
- `detection.rs` finds games without a program from the focused window: a known engine window class, an emulator, or Japanese or Chinese text in the title. Browsers, chat programs, and other common programs never count. After a minute of focus, the dashboard shows the game with a search text from the title (`search_text` removes versions, notes, and emulator names). The user picks the title once. That links the program, and its time moves to a play session (`detected` in the body of `PUT /api/programs/{type}/{id}`). `Kind::DetectedGame` keeps each shown detection, so a restart of the app does not lose its time. It goes away 3 days after the last focus.
- A program that tracks its own file matches only the same path, because many engines name their file `game.exe`. A launcher or a link matches by file name.
- A custom program has the type `custom`, a name of the user, and a log type, in place of a title of the database (`POST /api/programs`). Its play sessions become logs without a title, with the name as the description. To move a program to another title or name, the client saves the new one and deletes the old one.
- `game_folders.rs` finds the games in one folder that the owner chose (`GET` and `PUT /api/programs/games`), and only reads names and sizes. Each folder in it is a game, or a brand when it has no program and two or more folders with one. The best program comes first: not a setup or a settings tool, then the one with Unity data, the same name, the shortest path, and the largest size. The page `/programs/find` searches the titles, one every 1.5 seconds, and links nothing before the owner confirms it.
- `disk.rs` tells which linked programs are on the disk and counts the space of their folders in the background (`GET /api/programs/disk`). The page asks again while `isCounting`. A count is good for 10 minutes. The folder is the one of the program, or the `folder` that the owner chose for it. `away` is a drive that is not connected, and a link is `unknown`. The app never deletes a game: `POST /api/programs/{type}/{id}/open-folder` only opens the folder.
- `chibipop.rs` starts chibipop with a program that has `chibipop` on. Its path is one value of this computer (`PUT /api/programs/chibipop`, or `chibipopPath` when a program is saved). It does not start a second one. When it does not start, the game starts anyway and the answer of the launch has `chibipopError`. The app never closes chibipop.
- `game_saves.rs` copies the `savesFolder` of a program into `game-saves/<program>/<time>/` of the data folder when the game closed. The tracker tells which game had the focus (`Watch`), and every 5 seconds `App::copy_closed_saves` looks if its file still runs. A launcher that closes changes nothing, because the tracker follows the game. At the start of the app it looks at all games once. It copies only when a file changed, keeps the newest 10, and stops at 500 MB or 5000 files. A failure makes a notification. `POST /api/programs/{type}/{id}/saves/{name}/restore` copies the saves of now first, then writes the files of the copy, and never deletes a file of the game. The copies are not in the backup file and not in the sync. They go to the folder for backups on another drive.
- `game_pictures.rs` keeps the pictures that the owner takes in a game, in `game-pictures/<title>/<time>.jpg` of the data folder. They stay on this computer, out of the backup and the sync. `GET /api/game-pictures/{type}/{id}` lists them, also for a phone. `hotkey.rs` takes the key (`PUT /api/programs/screenshot-key`, Ctrl+F10 by default) only while a linked game has the focus, so other programs keep it the rest of the time. `screen.rs` copies the part of the screen with the window. When this gives one color, the window draws itself, and when this fails too, a notification says so and nothing is saved. A saved picture makes a sound and no message, because a message would be in the next picture. Two tests with `--ignored` try the real key and the real screen.
- `saved_lines.rs` keeps the lines that the owner likes on a title (`/api/saved-lines/title/{type}/{id}`), with a note and the name of a picture of `game_pictures.rs`. A line syncs and is in the backups, and its picture is not. When this computer does not have the picture, the answer has no picture, but the record keeps its name. `.../texthooker` gives the newest lines of the texthooker session of the title to choose from.
- `GET /api/programs/windows` lists the visible windows on Windows, so the user can pick a running program to add.
- `status.rs` keeps the status of each title and its repeats (rewatches, rereads, and replays). A repeat is a new pass. `POST /api/users/media/{type}/{id}/repeat` starts one for a completed title, `DELETE` cancels an open one and moves its logs to the pass before, and `PUT` with `count` sets the repeats, with the ones from before the app.
  - A log keeps its `pass`, and a missing value means the first one. A new log gets the current pass. An imported log gets the pass of its date. All logs count for XP, time, and statistics.
  - Progress and the automatic completion count only the logs of the current pass (`Log::pass`, `Passes`). A plan of the Immersion Planner keeps the pass of its start.
  - The recent logs (`GET /api/users/{name}/recentlogs`) give `episodesDone`, the episodes of the current pass, when the log belongs to it. The button that logs the same again needs it.
  - A repeat counts when it is finished. `finished` keeps the dates of the earlier passes, and Wrapped counts each date.
- `forecasts.rs` keeps the plans of the Immersion Planner. A plan keeps the target total of its start, and its progress comes from the logs of the title. Days are calendar days in the time zone of the plan, without the day start hour, as in the old TypeScript server. A plan keeps its title in the cache.
- `notifications.rs` keeps the notifications. Only the server makes them, and a notification can expire.
- `digest.rs` sends the weekly and monthly Insights digests, which count the time and the XP of the languages and of STEM. The title names the sides that have time. A check runs every 15 minutes. A digest is due after 09:00 local time on the first day of the next period. `settings.insightsDigest` keeps the key of the last sent period, so a period sends once, also when the server was off at that time.
- `vn_routes.rs` keeps the routes and endings of visual novels. The owner adds them by hand, so they have no votes, scores, or approvals. A route has a type, a spoiler level, and a finished state, and its numbers come from the VN logs that name it. A log keeps its route only while the route belongs to the VN of the log. Deleting a route removes it from its logs and endings. `PUT /api/vn-routes/media/{id}/order` saves the order to play them (`order`), and `nextRouteId` is the first one in it that is not finished. A route without a place comes last. `after` has the routes that must be finished before this one opens (`PATCH /api/vn-routes/{id}`), and the next route is an open one when there is one. A change cannot make a loop, but the changes of two computers together can, so read the links with a list of the visited routes. A new ending links to the oldest route of its character.
- `current_media.rs` gives the current media widget of the profile: up to three titles that the owner logged in the last 30 days and did not finish. Video and titles that are completed, dropped, paused, planned, or hidden do not count. Progress uses episodes, characters (from Jiten when the title has no count), movie minutes, or book pages. A title at its full length does not show, with the same rule as the automatic completion.
- `quizzes.rs` keeps the decks and the reports of the quizzes (`/api/quiz`), which sync. The page runs a quiz and checks the answers, so the server only stores the result.
  - The `channel` of a deck is the code of a language or the ID of a STEM subject. The server checks only the form of the ID, because it does not read `stem.db`.
  - The name of a deck is the word that starts it in a command. It is unique in its channel, and the words of the commands (`RESERVED`) are not free.
  - `POST /api/quiz/reports` takes an `Idempotency-Key`, so a repeated save gives the same report.
  - `GET /api/quiz/mistakes` counts the missed cards from all reports of a channel each time. A card leaves the list after three right answers in a row, or when its deck no longer has its question.
- `anki.rs` attaches Anki decks to languages (`/api/anki`). AnkiConnect, an add-on of Anki, gives the decks and their reviews. The server asks it, so the phone and the browser need no access to Anki and CORS does not apply.
  - A deck keeps `loggedUntil`, the ID of the newest review that a log or a skip covers. Anki review IDs are times in milliseconds, so a new deck starts at now, or at the start of the day with "Count today's reviews".
  - `GET /api/anki` reads the review time after `loggedUntil` of each deck and its subdecks with one `multi` request. `cardReviews` creates a deck that does not exist, so the server asks only for names that `deckNames` gives.
  - When a deck and one of its subdecks are both attached, the reviews of the subdeck count only for the subdeck. Each review counts once, for the most specific attached deck.
  - The owner logs the time by hand: the frontend creates an `anki` log with the language of the deck, then moves `loggedUntil` with `PATCH /api/anki/decks/{id}`. The operation ID of the log names the deck and its `loggedUntil`, so a repeated save makes no second log. Nothing logs on its own.
  - An `anki` log gives the XP of its time to the main level and to the level of its language. It is not reading or listening, so it changes neither of these levels. Older versions saved this time as `other` logs, which give no XP. The update to version 7 of the database and a restore change the `other` logs with a description that starts with "Anki:" to `anki` (`convert_anki_logs` in `store.rs`).
  - Reviews in a filtered deck count for the filtered deck, not for the home deck of the card.
- `backup::before_update` runs before the databases open. When this version will change `nihongotracker.db` or `stem.db`, it first writes `backups/before-update-<date>-v<versions>.ntbackup` in the data folder. The file has both databases without the images, and "Restore from backup" reads it. The newest five stay. When it cannot write the backup, the server does not start, and the data stays as it was.
- `backup::before_change` writes `backups/before-change-<date>.ntbackup`, in the same format, before a change of more than 20 logs (`MANY_LOGS`). The newest five stay, apart from the other kinds. When it fails, the request stops with `backup.beforeChange` and nothing changes. A handler that can change many logs calls `App::back_up_before` after its checks and before `Store::apply`. STEM calls it through `Stem::with_guard`. The sync and the repairs do not call it.
- `backup::weekly` makes `backups/weekly-<date>.ntbackup`, a full backup with the images, when the newest one is seven days old. The server checks one minute after the start and then each hour. The newest four stay. Data without logs makes no backup, so an accident does not replace the good ones. When it fails, a notification says why (`note_failure`), and the next good backup removes it. The server tries again each hour, and `POST /api/backup/weekly` tries at once. `GET /api/backup/saved` lists all kinds of automatic backups, `POST /api/backup/saved/{name}` restores one, and `DELETE` deletes one. After the newest weekly backup is deleted, the next check can make a new one. The folder is on the same disk as the data, so it does not help when the disk fails.
- `App::copy_backup` runs after each weekly check. It copies the newest weekly backup to `<folder>/NihongoTracker-<computer>`, when the folder does not have it yet, and keeps the newest four there. `PUT /api/backup/folder` sets the folder, and `null` stops the copies. The folder is in `sync_info` (`backupFolder`), so it stays on this computer and out of the backups. A missing folder is never made, because it can be a drive that is away. A failure does not touch the weekly backup. It has a problem of its own in `GET /api/backup/weekly` (`copy`) and a notification of its own. The copy does not hold the store, because a drive can answer slowly.
- Raise `SCHEMA_VERSION` in `store.rs` when the tables or the saved records change, or when a version removes data. Without this step, the update makes no backup. Remove data only in a step of the migration.
- `log_export.rs` writes all logs as CSV: `date`, `type`, `mediaId`, `time`, `characters`, `episodes`, `pages`, `description`, `tags` (names joined with `;`), `language`, `volume`, `mediaTitle`, `unknownDate`, `vnRoute`, `startedAt`, `endedAt`, and `dayOnly`. The date keeps its time. The import finds the columns by name, so it ignores the `private` column of older files.
- `log_import.rs` reads the CSV export back (the only import format). A date without a time is noon of that day of the user with `dayOnly`, and a time without a zone is a time of the user. Each imported log keeps a hash of its row as its operation ID, so an import of the same file again skips the rows that it already added. XP uses the history before the import. The message counts the rows with an unknown type and the titles that did not load. The import reads missing titles from the sources, creates missing tags, and sets the title statuses.
- `log_check.rs` finds the logs that look like typing errors and the reading logs that miss an amount (`GET /api/logs/check`, with the lists `odd` and `gaps`). Each list has its `total`, the newest `limit` logs, and the cursor `next` for `oddAfter` or `gapsAfter`.
  - A log is odd with more than 60,000 characters per hour, or with more than 24 hours. The speeds are the limits of Insights. Below 800 characters per hour, only a light novel, a book, and free reading are odd, because a VN, a game, or a manga can have little text. `Frontend/src/utils/oddLog.ts` has the same rule for the question before a save, and `tests/fixtures/log-check.json` tests both.
  - A gap is a reading log without a time, or without characters. Pages are enough for the types that have pages in `xp.rs`. A game without characters is no gap.
  - The owner takes a log out of a list with a mark in `checked` (`odd` or `gaps`), through `POST /api/logs` or `PATCH /api/logs/{id}`. An edit of the time, characters, pages, episodes, or type removes `odd`, unless the request sends it again. Only a new type removes `gaps`. A request with only `checked` does not compute the XP again. The CSV file has no marks.
  - `GET /api/logs/untitled` gives the logs that have only a name, in groups with the same type and name. It has `total`, the newest `limit` groups, and the cursor `next` for `after`. `log_view::typed_name` reads the name. Audio, free reading, and other activities have no title on purpose, so they are not in it.
- `api/move_logs.rs` moves logs to another title in one save. It also gives a title to logs with only a name. `POST /api/logs/move` takes the new title (`type`, `mediaId`, `mediaData`) and the logs (`ids`, or `from` with a `type` and a `mediaId` for all logs of a title). `POST /api/logs/move/preview` says what would change.
  - It reads the title and its difficulty before it locks the store, as a new log does. When Jiten does not answer, the log gets `difficultyPending`.
  - A log of another type needs one of the amounts in `log::amounts_of`. When one log has none, no log moves (`log.moveMissesAmount`).
  - The date, the tags, the language, the notes, and the amounts stay. The VN route goes away, and so does a description that only repeats the old name. The log joins the pass that the new title had on its date.
  - The new title gets a status as after a new log. An old title without logs loses the status `in_progress` when the owner did not choose it. The program, lists, favorites, and forecasts stay with the old title.
- `deleted_logs.rs` keeps each deleted log for 30 days, with its title and status (`GET /api/logs/deleted`). `POST /api/logs/deleted/restore` with `ids` brings logs back.
  - The records stay on the computer of the delete. A restored log is a new change, so the sync gives it a newer stamp than the delete, and the other computers get it again.
  - A title that is finished again keeps its old date. A deleted tag or VN route does not come back. A log that an import added again is not restored a second time.
- `whats_new.rs` gives the changes of each release from `changes.json`, newest first (`GET /api/whats-new`, only on this computer). `isNew` marks the releases after the version in `seenVersion`, up to the version of the desktop app. `POST /api/whats-new/seen` saves that version in `sync_info`, so it stays on this computer and a restore keeps it. A new install has nothing new. `Running::has_news` tells the desktop app to start on the page.
- `problems.rs` writes each problem to `errors.log` in the data folder, because the desktop app has no console. Use `problems::report` instead of `eprintln!`. At 1 MB the file becomes `errors.old.log`.
- `GET /api/problems` gives the problem report: the version, the system, the last problem, and the end of `errors.log`. `problems::text` hides paths, the name of the Windows user, and the sync repository. `POST /api/problems` adds an error of a page first. The desktop app gives its version with `problems::set_version`.
- `api/repairs.rs` runs every 30 minutes, and soon after an import with missing titles. It reads the titles of logs that have none, and adds the Jiten difficulty to logs that Jiten did not answer for (`difficultyPending`). Only the bonus of the XP changes, with the comfort of the save.
- `uploads.rs` keeps the pictures of the owner in `uploads/`: the avatar, the banner, the photos of the STEM exercises in `exercises/`, and the own covers of titles in `covers/`. A new file has a new name, and a file never changes.
  - The profile deletes its own old files at once. A photo of an exercise or an own cover stays for 30 days after no record names it (`forget_unused`), because a deleted photo can come back with a backup or from another computer.
  - To add a new kind of picture that a record names, add its folder to `NAMED_BY_RECORDS`, and its addresses to the ones that `forget_unused` and `sync_pictures` get. The backups take all of `uploads/`.
- `backup.rs` makes one backup file: a compact copy of the database (`VACUUM INTO`), with the uploaded images in `backup_files`. A restore checks the file, keeps the current data in `nihongotracker-before-restore.db` in the data folder, and replaces all tables in one transaction. Only this computer can download or restore a backup (`GET` and `POST /api/backup`).
- `bring_back.rs` compares an automatic backup with the app and brings single items back (`GET` and `POST /api/backup/saved/{name}/items`, only on this computer). The backup opens as a store of its own (`backup::open_saved`). A title brings its missing logs, status, routes, endings, and nicknames, and changes nothing that the app has. A changed log, status, or route goes back only when the request names it. The changes go through `Store::apply`, so the sync sends them as new ones.
- `sync.rs` syncs the computers of the owner through a private GitHub repository (`/api/sync`, only on this computer). The settings keep the repository and a fine-grained token with read and write access to Contents.
  - After the first connection, `Store::apply` records each change of a synced record in `sync_out`, with a stamp (milliseconds and device ID) that is larger than all stamps that the computer knows. `sync_stamps` keeps the newest stamp of each record, also of deleted ones.
  - Each computer writes its changes as new files in `nihongotracker/devices/<device>/` and never changes a file. So two computers never write the same file, and git has no conflicts.
  - Each computer applies the files of the others with `Store::apply_remote`. For each record, the newest change wins, so the order of the files does not matter. A computer can work offline and sync later.
  - Two computers can have different versions of the app. A log keeps the fields that its version does not know (`Log::extra`), so an edit on the older computer does not remove them. A file with records that the older version cannot read, or with damaged lines, gets the value `skipped`, and each start of the program reads such files again.
  - The owner is one record, but it syncs field by field: the fields at the top, the ones of `settings`, and the ones of `settings.insightsDigest`. The entry has the stamp of each field in `f`, and `sync_stamps` keeps them as `field/<path>`. So a change of the favorites on one computer and of the day start on another both stay. An entry of an older version has no `f`, and its stamp counts for all fields.
  - An answer of GitHub that is cut or not valid is an error, so the file is read again. When the repository has none of the files that this computer knows, the owner made it again. Then the computer sends all data with the old stamps (`Store::resend_all`).
  - A failed sync makes a notification: at once when only the owner can solve the problem (a refused token or a missing repository), else after one day of failures. The next good sync removes it.
  - Two computers can have the same log with different IDs, for example after the same import on both. The operation ID shows this. All computers keep the log with the lower ID and delete the other.
  - Logs, titles, the owner, tags, goals, statuses, lists, nicknames, own covers, own titles, saved lines, plans, VN routes, and Anki decks sync. AnkiWeb keeps the review IDs the same on all computers, so `loggedUntil` stays correct. Programs, play sessions, phones, API keys, texthooker sessions, and notifications stay on one computer.
  - Titles never sync as deleted. Each computer removes a title that has no log. A log entry contains its title, so a computer that removed the title gets it again.
  - The first computer writes its owner ID to `nihongotracker/owner.json`. Another computer changes its owner ID to this one before it sends records, and it does not send its profile, so the profile of the repository stays.
  - The avatar, the banner, the photos of the STEM exercises, and the own covers sync in `nihongotracker/uploads/` (`sync_pictures`). A sync gets the missing files after the records, and sends its own files before the records that name them. So a computer never gets a photo whose file is not there. A file that is missing on a computer comes back with the next sync.
  - The repository keeps the file of a deleted photo, because the sync deletes no file there.
  - The app syncs once on each day of the owner (`is_due` in `api/sync.rs`), and on "Sync now", which counts for the day too. It goes by the saved `lastSyncAt`, so a restart makes no second sync. After a failed sync, it tries again after 30 minutes. Nothing syncs when the app closes, so the changes of a day can reach GitHub on the next day. A connection to a repository syncs at once.
  - A restore of a backup takes the shared owner ID and records all its data again, so the other computers get it. A backup does not contain the sync values.
  - The phone uses the server of the computer that it is paired with. That computer sends the changes of the phone to the others.
- `tests/rules.rs` compares XP, levels, and days with results of the old TypeScript server, saved in `tests/fixtures`.
- `tests/sources.rs` does the same for title scores and the titles of the sources. `tests/discovery.rs` does it for Browse and the recommendations, and `tests/texthooker.rs` for the session analysis. `tests/common/sources.rs` is a small copy of the sources for the other tests. Scripts that read the old server made the saved results, and the repository no longer has them. Keep the saved results as they are, and change a result by hand only when a rule of this server changes on purpose.

### STEM

- The crate in `Stem/` tracks the study of STEM subjects. It has its own database (`stem.db`), rules, errors, and tests. Read `Stem/README.md`.
- `stem.rs` is the only module that connects it: the routes at `/api/stem`, the day rule of the user for the reviews, the sync, the backups, the files of the photos, and the checkpoint when the server stops. The Cargo feature `stem` turns it on. It is on by default, and without it `stem.db` stays as it is.
- `level.rs` returns the levels of both sides (`GET /api/levels`): the total, the languages, and STEM with its topics. The main level (`userLevel`) also counts STEM. The levels for reading and listening do not. Each language also has its own level, with levels for reading and listening.
- `study_day.rs` gives one day with its moments (`GET /api/study/day?day=`): the logs and the review sessions of both sides. Only a log with `startedAt` and `endedAt` has a place in the day. A session is on the day when it happened, also when its log was saved on the next day. The other logs come without a place, and `savedAt` is the moment of their save. Answers of reviews make one session until a pause of 10 minutes.
- `study.rs` joins the days of both sides (`GET /api/study`): the minutes of each day and the totals, also of each language, and the streaks of each language, each subject, each side, and both. A day counts for the streak of both only with study on both sides.
- `wrapped::both` has what both sides have together in a year or a month (`/api/study/wrapped`): the time, the XP, the days, the streak, and the main level at the start and the end. The streak counts only days with study on both sides.
- The three routes of Wrapped (languages, STEM, and both) take `year` and `month` (1 to 12). With a month, the answer is the recap of that month: `previous` or `previousMinutes` is the month before, and `daily` has the time of each day. A month that did not start yet is an error. The monthly digest opens the recap, and the weekly one opens Insights.
- The answer of the languages has `finished` for the poster: each title that was finished in the period, once, in the order of the dates. With a `language`, it and `completed` count only titles with logs in this language.
- `study_goals.rs` has the combined goals (`/api/study/goals`): the minutes of both sides together, each day or each week. Only one goal exists for each period. The time is the same as in `study.rs`. These goals are in `nihongotracker.db`, and they sync.
- One sync carries both databases. STEM has files of its own in `stem/devices/<device>/`. A version without STEM does not read them.
- A backup has the copy of `stem.db` in the table `backup_databases`. A version without STEM ignores this table. A backup from before STEM does not change the STEM data. A restore keeps the STEM data of before in `stem-before-restore.db`.

### Languages

- Each log has a language. `languages.rs` owns the rules. A log keeps no value for Japanese, so logs from before this change are Japanese.
- `settings.immersionLanguages` lists the languages of the user. The first one is the default.
- A new log without a language gets the language of the newest log of its title. The first log of a title gets the original language of the title, but only when the user learns it, because a Chinese VN can be read in Japanese. All other logs get the default. Clients that know no languages, such as older apps and the browser extension, depend on this rule. `GET /api/logs/language?type=&mediaId=` gives this language to the log forms, so the rule is only in `languages::for_new_log`.
- A title keeps its original language in `originalLanguage`. VNDB, TVmaze, and Google Books give it, AniList gives the country (Japan, China, Taiwan, Hong Kong, or Korea), and all titles of Jiten are Japanese. YouTube, Open Library, and IGDB give none. The background repair (`api/repairs.rs`) reads it for the titles from before this field. It asks once for each title after each start.
- The screens choose the font of a title by `originalLanguage`. An answer that is not a log or a search result gives the language of the newest log when the title has none (`languages::to_show`). The saved title does not change. The title of a log uses the `language` of the log instead.
- XP uses the reading speed, level, and comfort of the language of the log only. Only Japanese logs get the Jiten difficulty bonus, because Jiten rates Japanese text.
- A texthooker session can keep a language for its logs.
- A `language` parameter limits statistics, levels, streaks, the dashboard, Insights, Wrapped, the immersion list numbers, and the log list to one language. No value or `all` counts all languages. These requests read the store through `api::Scoped`, which filters `Store::logs` and gives no write access. `/users/me` always counts all languages.
- Daily and long-term goals can have a `language`. Null counts all languages.
- Pages without characters use the same characters per page in all languages.
- A media search looks for titles in all languages of the user, because the log form picks the title before the language. A `language` parameter limits it to one. VNDB, Google Books, Open Library, TVmaze, and IGDB keep titles in these languages. Jiten and the catalogue of popular titles have Japanese titles only, so they join only when the search has Japanese. AniList searches titles of all countries.
- A book search asks Google Books first when `GOOGLE_BOOKS_API_KEY` is set, and else Open Library. The other one answers when the first one fails or has no book. A work of Open Library has the ID `olib-OL…W`.
- `GET /api/media/search` takes a `source` for books: `open-library`, `google-books`, or `auto`. A chosen source answers alone, next to the titles of the user, and the search fails when it does not answer. Google Books without a key fails with `media.googleBooksKey`.
- `GET /api/media/search` and `GET /api/media/multi-search` fail with `media.sourceUnavailable` when a source does not answer and no other title fits. When other titles fit, the header `x-failed-sources` names the sources that did not answer, and the screens show them (`FailedSources`).
- Until the owner chooses a time zone, a start of the server replaces UTC with the zone of the computer (`user::take_time_zone`). `settings.timezoneChosen` keeps the choice, so UTC can also be a choice.
- Catalogue entries have `languages`. AniList lists of Japan are Japanese and lists of China are Chinese. A VN has the languages of the VNDB lists that have it. The Japanese list has VNs with a Japanese release. The Chinese list has only VNs whose original language is Chinese (`ORIGINAL_ONLY` in `vndb.rs`), and a search in Browse does the same. The search of the log form also finds translations. Browse and "For you" show titles in the `language` parameter, or else in all languages of the user. A logged title is in the languages of its logs.
- `voiced` of Browse (`full`, `partial`, `ero`, `none`, or `any`) filters VNs by the best voicing of their releases on VNDB. Other types ignore it. The page asks for `full` by default. Without a search, a logged VN outside the catalogue has no known voicing, so only `any` shows it.
- "For your level" needs Jiten difficulty, so another language than Japanese gets no titles and `languageWithoutDifficulty`.

### Story

- `story.rs` gives the big moments of the languages in order (`GET /api/users/{name}/story`, with `language`): the first log, the first finished title of each type, and each new level. It has no STEM moments.
- Nothing is saved, because a changed log can move a moment.
- A log without a date has no place in the order, but its XP counts before the first day. So the last level is the one of now. A finished title with only such logs is left out, because its finish date is the day of the save.

### Differences from the old TypeScript server

- The reading speed chart shows only the selected types.
- The average of all time counts calendar days, so the first day always counts.
- All cosmetics and tools are free, and the interface has no tiers. There are no name effects, themes, or profile themes. The avatar frames are petals, starlight, fireflies, and constellations, and another saved frame reads as none.
- There are no duels, posts, follows, friend recommendations, supporter plans, or moderation.
- There are no private logs, privacy settings, past totals, match page, likes or comments on feed entries, likes or comments on lists, reviews, user mentions, copies of lists, or ignored programs. The feed shows all entries in all scopes, and immersion presence always shows. A database of an older version loses these data when it opens (`remove_retired` in `store.rs`). Serde ignores the `private` and `matchDismissed` fields of older logs, so these logs count as usual.
- Wrapped has no percentile, because there are no other users.
- The estimated time of a plan uses the reading speed of the language of the title.
- The notifications have no changelog entry, and a digest never counts achievements.
- An import of the same file again skips the logs that it added before. The TypeScript server skipped only Manabe logs.
- The CSV export keeps the time of each log and its language, and the import reads both back.
- The import reads only the CSV export of this app. The files of TheMoeWay, Manabe, VN Club Resurrection, and Kechimochi, and the log sync from the Manabe API, are gone. The settings have no Discord ID field.
- VN routes and endings have no votes, moderation, or seed data. A route shows the characters, time, and logs of the owner, not a median of other readers.
- The owner stays an admin after the deletion of all data.
- All logs with a known date are in the feed, also older and imported ones.
- A failed search is tried again after 30 seconds, not after 10 minutes.
- A list or a status works while its source does not answer. The title follows later.
- There is no AniList account link or sync, and no VNDB list import. AniList and VNDB are only sources of titles. A database of an older version loses its AniList link when it opens.
- A phone connects once with a code and stays connected until the user removes it. Browsers keep a cookie for at most 400 days, so `GET /api/users/me` sends it again. There are no push messages.
- The texthooker does not create a nameless session again after its deletion.

## Progress

Done:

- [x] Account, profile, and feature flags
- [x] Profile and settings changes, customization, avatar and banner uploads, and the deletion of all data
- [x] Logs: create, edit, delete, bulk changes, filters, recent titles, and XP preview
- [x] XP, levels, streaks, dashboard, and log form totals
- [x] Daily, weekly, and long-term goals, tags, and title statuses from logs
- [x] Statistics, timeline, Insights, Wrapped, and the numbers of the immersion list
- [x] Media search (AniList, VNDB, Jiten, TVmaze, IGDB, Google Books, YouTube), media pages, VN characters, the cache, Jiten difficulty for new titles, and Jiten lengths for the estimates of the immersion list
- [x] Changes of the immersion list, media lists, and the feed with the pin
- [x] The catalogue of popular titles, Browse, and the recommendations for the level and the taste of the user
- [x] Texthooker sessions, live rooms, API keys, and immersion presence (LunaHook needs nothing from the server)
- [x] Phones: pairing, and the app in the browser of the phone
- [x] Languages on logs: the log forms, the texthooker, bulk edits, and per-language XP
- [x] Statistics, levels, streaks, goals, Insights, and Wrapped for each language and for all of them
- [x] Media search in the languages of the user
- [x] Browse and recommendations for the selected language, with Chinese titles in the catalogue
- [x] Removal of duels, posts, follows, Patreon, and moderation from the frontend, and wording that is not only about Japanese
- [x] Tauri desktop app (`App/`), Windows installer, and updates from GitHub Releases

To do:

- [x] Programs: link, launch, and focus tracking of play time on Windows
- [x] Detection of games without a program from the window title, with one confirmation of the title
- [x] The Programs page, programs with a custom name, and adding a program from the open windows
- [x] Forecasts (the Immersion Planner), the notification list, and the weekly and monthly Insights digests
- [x] VN routes and endings that the owner adds by hand, and the route of a VN log
- [x] The current media widget of the profile
- [x] CSV export, log file import, and backups
- [x] Delete `Backend/` and `Desktop/`
- [x] Sync between computers through a private GitHub repository
- [ ] STEM study tracking (`Stem/`): the server part is done. `docs/stem-plan.md` has the next phases

Decide later: achievements, because this repository has no achievement data.
