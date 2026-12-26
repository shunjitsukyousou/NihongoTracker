# 🇯🇵 NihongoTracker

**Transform your immersion into a game**

[![Rust](https://img.shields.io/badge/Rust-server-000000?style=for-the-badge&logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![Tauri](https://img.shields.io/badge/Tauri-desktop-24C8DB?style=for-the-badge&logo=tauri&logoColor=white)](https://tauri.app/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![SQLite](https://img.shields.io/badge/SQLite-local-003B57?style=for-the-badge&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![License](https://img.shields.io/badge/License-ISC-blue?style=for-the-badge)](LICENSE)

An immersion tracker that turns your reading, watching, and listening into XP, levels, streaks, and goals. It tracks Japanese and other languages, such as Chinese, with statistics for each language and for all of them.

This is a fork of [HitogiDev/NihongoTracker](https://github.com/HitogiDev/NihongoTracker) for one person. It is a desktop app with a local database: it has no sign-in, no public site, and no social features. A Rust server keeps all data in one SQLite file, and the browser of your phone can open the app from it.

---

## Table of Contents

- [Use the App](#use-the-app)
  - [Desktop App](#desktop-app)
  - [On Your Phone](#on-your-phone)
  - [Data Folder](#data-folder)
  - [Backups](#backups)
  - [Stored Media](#stored-media)
- [Build and Develop](#build-and-develop)
- [Set Up From a Copy of the Files](#set-up-from-a-copy-of-the-files)
- [Screenshots](#screenshots)
- [Technology Stack](#technology-stack)
- [Acknowledgements](#acknowledgements)
- [XP Formula](#xp-formula)
- [License](#license)

---

## Use the App

### Desktop App

Download `NihongoTracker_<version>_x64-setup.exe` from the newest `desktop-v*` release and run it. The installer has no code signature, so Windows can show a SmartScreen warning. The app checks for updates when it starts and asks before it installs one.

The app opens straight into your account, because it has no sign-in. On the first start it makes an account named `learner`. Change the name in Settings.

**Settings > This computer** has the API keys, the data folder, and the other settings of this computer. They are in the file `settings.txt`, which **File > Settings file** opens. [Server/README.md](Server/README.md#run-it) lists all settings.

The app plays the role of the server for the phone and the browser on the same computer. Only the app on this computer can start programs, track play time, and download or restore a backup.

### On Your Phone

The browser of your phone opens the app from your computer. There is nothing to install.

1. In the desktop app, open **Settings > Data Management** and turn on **Phone**. If Windows asks, allow access on private networks.
2. Open the address that it shows, such as `http://my-pc.local:3001`, in the browser of the phone. If the phone does not find this name, use one of the addresses with numbers below it.
3. Press **Show code** on the computer. Scan the QR code with the camera of the phone, or type the address and the code. The phone stays connected in the browser that you used.

The name of the computer stays the same, so the phone stays connected when the network gives the computer a new number. An address with numbers can change, except the one of a VPN such as Tailscale. The browser keeps the connection for one address, so a phone needs a new code for each other address. After you change the name of the computer in the system, the phone needs the new name and a new code too.

Add the page to the home screen of the phone to open it like an app. The computer must be on, and both devices must be in the same network. A VPN such as Tailscale also works, for example away from home. The connection uses HTTP without encryption, so use it only on a network that you trust.

### Data Folder

The database, uploaded images, the title cache, and `settings.txt` are in one folder outside the repository, so an update or a new install keeps them:

| System  | Folder                                           |
| ------- | ------------------------------------------------ |
| Windows | `%APPDATA%\NihongoTracker`                       |
| macOS   | `~/Library/Application Support/NihongoTracker`   |
| Linux   | `$XDG_DATA_HOME/nihongotracker`, else `~/.local/share/nihongotracker` |

**Settings > This computer > Data folder** moves the data to another folder at the next start. `settings.txt` stays in the first folder, and so does a copy of the old data. The folder holds `nihongotracker.db` (all language data), `stem.db` (all STEM data), `uploads/` (avatars and banners), and `cache/` (titles from the sources, which the app downloads again when it is lost).

### Backups

**Settings > Data Management > Backup** downloads one `.ntbackup` file with all data and images. **Restore from backup** replaces all data with a backup file. Before it changes anything, it keeps the current data in `nihongotracker-before-restore.db` in the data folder.

When an update of the app changes the database, the app first makes a backup in the folder `backups` of the data folder. It keeps the newest five. They hold no images.

The app does the same before a change that touches more than 20 logs: an import, or an edit or a delete of many logs, for the languages and STEM. It keeps the newest five of these too. When it cannot make the backup, it changes nothing.

The app also makes a full backup in the same folder each week and keeps the newest four. **Settings > Data Management > Backup** lists all of these backups, with a button to restore one. They are on the same disk as your data, so choose a folder on another drive under **Copy the weekly backup to another drive**. The app then copies each weekly backup there too, in a folder with the name of the computer, and keeps the newest four. When the drive is not connected, the app tells you and tries again each hour.

**Choose items** beside an automatic backup compares it with the app. It lists the titles and logs that the app does not have, and the ones that changed since, with both values. You can bring back one title or one log, and all other data stays as it is. To do this with a file that you downloaded, restore the whole file instead.

**Export as CSV** writes all logs to a CSV file, and the import in the same tab reads such a file back. An import of the same file again skips the logs that it already added.

### Stored Media

The database holds only the titles that you logged. When you delete the last log of a title, the app also removes the title. Titles of your lists, favorites, statuses, reviews, and plans stay in the cache.

Everything else comes live from AniList, VNDB, Jiten, TVmaze, IGDB, Open Library, Google Books, and YouTube. The app also downloads popular titles once a week for Browse and the recommendations. Your logs and statistics need no internet.

Without IGDB keys, game search finds only the games that Jiten has. The TVmaze and Jiten data are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Build and Develop

To build the Windows installer, double-click `build-app.bat`. It installs Node.js and Rust with winget when they are missing, and it opens the folder of the installer at the end. [App/README.md](App/README.md) shows the steps by hand and the release workflow.

To work on the code, run the server and the Vite dev server:

```bash
cd Server
cargo run              # the API on http://localhost:3000

cd Frontend
npm ci
cp .env.local.example .env.local   # tells the dev server where the API is
npm run dev            # the app on http://localhost:5173
```

Run `cargo test` and `cargo clippy --all-targets` in `Server/` and `Stem/`, and `npm test`, `npm run lint`, and `npm run build` in `Frontend/`. `CLAUDE.md` holds the rules of the repository.

## Set Up From a Copy of the Files

Use this when you still have the project folder, but the GitHub repository is lost or you move to a new account.

### What to keep outside the repository

The repository does not hold these files, so keep your own copies:

| File | Where it is | Why you need it |
| --- | --- | --- |
| Desktop update key | `%USERPROFILE%\.tauri\nihongotracker.key` and `nihongotracker.key.pub` | Installed apps accept only updates signed with this key. |
| Your data | `%APPDATA%\NihongoTracker` | The database, uploaded images, and `settings.txt` with your API keys. A [backup](#backups) file holds the database and the images. |

Without the update key, each computer needs one new install by hand, and then updates work again with a new key.

### With the script

Double-click `setup-repo.bat` in the project folder. It asks before each change and does these steps:

1. It installs Git, GitHub CLI, and Node.js with winget when they are missing.
2. It opens GitHub in the browser to sign you in.
3. It commits the files. It stops if a key or `.env` file would go into the commit.
4. It pushes the files to the old repository, or it makes a new public repository. Updates need a public repository, because the app downloads them without a sign-in.
5. It adds the desktop update key as the secret `TAURI_SIGNING_PRIVATE_KEY` (and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` when the key has a password) and the variable `NT_UPDATE_PUBKEY`. When the key is missing, it can make a new one.
6. Optional: it builds the Windows installer on your computer.

You can run it again at any time, for example to change a key. It does not push tags, because each tag starts a release build.

### By hand

1. Install [Git](https://git-scm.com), [GitHub CLI](https://cli.github.com), and [Node.js](https://nodejs.org) LTS. For local installer builds, also install [Rust](https://rustup.rs) with the Visual Studio C++ build tools.
2. Sign in: `gh auth login --web --scopes workflow`. The `workflow` scope lets Git push the files in `.github/workflows`.
3. In the project folder, make the repository and push it:

   ```powershell
   git init --initial-branch=main   # only when the folder has no .git folder
   git add --all
   git commit -m "Set up the repository"
   gh repo create NihongoTracker --public --source . --remote origin
   git push --set-upstream origin main
   ```

4. Add the desktop update secrets. [App/README.md](App/README.md#updates-with-github-releases) shows how to make a new key.

   ```powershell
   gh secret set TAURI_SIGNING_PRIVATE_KEY --body (Get-Content -Raw "$HOME\.tauri\nihongotracker.key").Trim()
   gh secret set TAURI_SIGNING_PRIVATE_KEY_PASSWORD --body "your key password"   # skip when there is no password
   gh variable set NT_UPDATE_PUBKEY --body (Get-Content -Raw "$HOME\.tauri\nihongotracker.key.pub").Trim()
   ```

### Release a version

Push a tag. The **Desktop release** workflow builds the installer and publishes the update:

```powershell
git tag desktop-v0.2.0
git push origin desktop-v0.2.0
```

The workflow runs from the files of the tagged commit. Commit and push your changes first, then make the tag. You can also run the workflow by hand in the **Actions** tab. An empty version gives the next patch version after the newest tag. A merge into `main` makes no release. The workflow runs all tests first, and a failed test stops the release.

---

---

## Screenshots

All screenshots below are in the dark theme.

### Dashboard

![Dashboard](./screenshots/dashboard-v3.png)

*Main dashboard showing your recent activity, a feed and some useful stats*

### Log Tracking

![Log Tracking](./screenshots/log-tracking-v3.png)

*Track your immersion across multiple media types with autocomplete*

### Stats

![Stats](./screenshots/user-stats-v3.png)

*Detailed charts and stats of your immersion*

### Media Stats

![Media Stats](./screenshots/media-stats-v3.png)

*Media-specific breakdowns and progress analytics*


## Technology Stack

- **Server:** Rust, axum, SQLite (rusqlite), Socket.IO (socketioxide)
- **Desktop app:** Tauri
- **Frontend:** React 19, TypeScript, Vite, React Router, TanStack Query, Zustand, Tailwind CSS v4, daisyUI v5, Chart.js and Recharts
- **Sources:** AniList (GraphQL), VNDB, Jiten, TVmaze, IGDB, Open Library, Google Books, YouTube

## Acknowledgements

- [Jiten](https://github.com/Sirush/Jiten) - Difficulty, character count, and data of books, TV shows, games, and movies.
- [VNDB](https://vndb.org/) - Visual Novel data.
- [Anilist](https://anilist.co/) - Anime, manga and light novels data.
- [TVmaze](https://www.tvmaze.com/) - TV show data.

## XP Formula

NihongoTracker awards 135 base XP per credited immersion hour. Reading quantities can estimate or validate credited time, and game time without character evidence receives a 0.75 factor. Content with Jiten difficulty can earn a relative challenge bonus from 0% to 30%. The full bonus is reached 0.5 Jiten points above the user's effective comfort, capped at Jiten 5. Effective comfort starts from the reading or listening level and may move by at most 0.25 Jiten based on the hours-weighted median difficulty consumed during the last 90 days, after 10 tagged hours. This estimates relative challenge and does not measure comprehension. XP uses the level and speed of the language of each log, and only Japanese logs get the Jiten bonus, because Jiten rates Japanese text.

## License

This project is licensed under the **ISC License**. See the [LICENSE](LICENSE) file for details.

The achievement icons come from [game-icons.net](https://game-icons.net) under [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
