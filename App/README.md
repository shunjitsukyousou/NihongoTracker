# NihongoTracker desktop app

The desktop app is a Tauri window around the Rust server in `../Server`. The server runs inside the app process and serves the frontend build from `../Frontend/dist`. The data stays in the data folder (`%APPDATA%\NihongoTracker` on Windows), so an update or a new install keeps it.

## Run and build

1. Build the frontend once: `cd Frontend`, then `npm ci` and `npm run build`.
2. Run the app from `App/`: `cargo run`. It uses `../Frontend/dist`.
3. Build the Windows installer: double-click `build-app.bat` in the repository folder, or run `npm ci` and `npx tauri build` in `App/`. The installer is in `App/target/release/bundle/nsis/`.

A local build has no updates. Only builds from the release workflow update themselves.

The build needs Node.js 22 or later, npm 11, and Rust. On Windows, Rust also needs the Visual Studio C++ build tools. The Rust installer offers them.

## How it works

- The server uses port 3000, so the address stays the same between starts. The saved settings of the window, the texthooker, and a phone on a USB cable need it. When another program uses the port, the app asks: try again, or use a free port for this run.
- `errors.log` in the data folder (**File > Data folder**) has the problems of the server and each crash. After a crash, the next start shows a message. **App check-up > Problem report** shows the end of this file without your folders and names, to copy it.
- **File > Settings file** opens `settings.txt`, which stays in the default data folder also when `DATA_PATH` names another one. The app reads it at start (`SettingsFile::load`, before other threads run). Values in the environment win. The page Settings > This computer changes the same file, and its button restarts the app through `background::restart`.
- Links to other sites open in the browser. A link to a title page of a source gets the mark `#nihongotracker` (`page_links::to_site`), so the browser extension leaves it on the site.
- The installer has the browser extension (`../Extension`) in its folder `extension`. The owner loads it from there, and the browser reads a new version at its next start. It asks the app on port 3000, so it does nothing while the app uses another port.
- When the window closes, the app stays in the tray and the server continues. The window is only hidden, so an open form stays. The first time, a message says this and offers to start the app with Windows.
- A click on the tray icon or a second start of the app shows the window.
- **View > Small timer window** or the same item of the tray opens and closes the small window (`src/small_window.rs`), which stays on top of other windows. It also opens and closes with a linked game (`small_window.rs` of the server). A game without borders is below it, and most games that only look like full screen too. A game with exclusive full screen draws over every window and still covers it. It has no commands of the app: it opens a page with `window.open`, and the app catches this and shows the page in the main window. It asks the server for its size. On Windows it has no frame of the system. The page draws one, and `app-region` in its CSS moves the window. With a key, it becomes see-through (`data-see-through`) and the clicks go to the game. A closed small window ends, and the app keeps its place.
- `src/notices.rs` shows the messages of the server as notifications, without a sound. Windows shows them only for an installed app, because the installer registers its name. A debug build uses the name of PowerShell. Windows can hold them back while a game is in full screen.
- `src/taskbar.rs` fills the icon in the taskbar with the average of all goals of today (`today_goals.rs` of the server). Without a goal for today, the icon stays as it is. The tray icon shows no progress. On Linux, only a desktop with `libunity` can show it.
- **File > Start with Windows** starts the app at sign-in with `--background`, which opens no window. The uninstaller removes this entry.
- **Quit** in the tray or in the **File** menu stops the server and closes the database before the program ends. When the user opens the app again in the meantime, the app starts again. A shutdown of Windows also stops the server first, for at most 4 seconds.
- On Linux, the tray needs `libayatana-appindicator3`. Without it, the app stops when the window closes.

The tests of the server and the frontend run on Linux. `.github/workflows/app-tests.yml` compiles the app on Windows for each pull request that changes `App/`, `Server/`, or `Stem/`.

## Updates with GitHub Releases

Installed apps read `latest.json` from the `desktop-latest` release of the repository. The repository must be public, because the app downloads the files without a sign-in.

Do these steps once:

1. In PowerShell, in `App/`, run `npx tauri signer generate -w "$HOME\.tauri\nihongotracker.key"`. Choose a password, or leave it empty. The key must stay outside the repository.
2. In the repository on GitHub, open **Settings > Secrets and variables > Actions**.
3. Add the secret `TAURI_SIGNING_PRIVATE_KEY` with the content of `nihongotracker.key`.
4. Add the secret `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` with the password. Skip it when the password is empty.
5. On the **Variables** tab, add `NT_UPDATE_PUBKEY` with the content of `nihongotracker.key.pub`. Copy the whole file. It is one long line that starts with `dW50cnVzdGVk`. The release workflow also accepts the bare key line (`RW...`) and stops with a clear error when the value is not a key.

Keep a copy of the key file in a safe place. Without it, installed apps cannot get updates, and each computer needs a new install.

Before a release, write a few lines about its changes at the top of `Server/changes.json`, with the version of the release. The app opens them on the page **What's new** after the update. Without them, the update shows no page.

To release a version, push a tag such as `desktop-v0.2.0`:

```bash
git tag desktop-v0.2.0
git push origin desktop-v0.2.0
```

You can also run the **Desktop release** workflow by hand in the **Actions** tab. Type a version, or leave it empty. The workflow then takes the newest version in `Server/changes.json`, or the next patch version when that release exists: `desktop-v1.0.6` gives `desktop-v1.0.7`. A version below the newest one in the file stops the release. The workflow writes the version into `tauri.conf.json`, builds the installer, makes the release `desktop-v0.2.0`, and copies its `latest.json` to `desktop-latest`. The version must be higher than the installed version, or the app does not offer it.

The workflow runs all tests first, and a failed test stops the release. A merge into `main` makes no release.

The app checks for updates at start, from **File > Check for updates**, and when its window gets the focus a day or more after the last check. It never asks while the window is hidden. It asks before it installs.
