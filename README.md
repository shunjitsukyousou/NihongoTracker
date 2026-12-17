# 🇯🇵 NihongoTracker

**Transform your Japanese immersion into a game**

[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18.0+-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://reactjs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-22+-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB-6.0+-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![License](https://img.shields.io/badge/License-ISC-blue?style=for-the-badge)](LICENSE)
[![Patreon](https://img.shields.io/badge/Support-Patreon-FF424D?style=for-the-badge&logo=patreon&logoColor=white)](https://www.patreon.com/nihongotracker)

A Japanese immersion tracker with auto-complete and focused on ease of use and gamification.
Earn XP, level up, and maintain streaks while immersing in Japanese.

This fork has no leaderboards or clubs. The server keeps its database and uploaded images in local folders, and you can export and import all data as one backup file.

---

## Table of Contents

- [Screenshots](#screenshots)
- [Technology Stack](#technology-stack)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Desktop App](#desktop-app)
  - [Quick Start on Windows (Recommended)](#quick-start-on-windows-recommended)
  - [Docker Setup](#docker-setup)
  - [Manual Setup](#manual-setup-for-development)
  - [Environment Variables](#environment-variables)
- [Local Database](#local-database)
- [Stored Media](#stored-media)
- [Backup Export and Import](#backup-export-and-import)
- [Support](#support)
- [License](#license)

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

### TextHooker

![TextHooker](./screenshots/texthooker-v3.png)

*Texthooker to easily log your visual novel immersion with one click*

## Technology Stack

### Frontend

- **Framework:** React 19 + TypeScript 5
- **Routing:** React Router v6
- **State Management:** Zustand + TanStack Query
- **Styling:** Tailwind CSS v4 + DaisyUI v5
- **Charts:** Chart.js / Recharts
- **Realtime:** Socket.IO client + WebSocket text capture
- **Build Tool:** Vite

### Backend

- **Runtime:** Node.js 22.13+ (24 LTS recommended)
- **Framework:** Express.js + TypeScript
- **Database:** MongoDB + Mongoose (a local `mongod` that the server downloads and starts on a data folder)
- **Authentication:** JWT + bcrypt
- **Realtime:** Socket.IO
- **Search:** built-in title search, plus live AniList, VNDB, Jiten, TVmaze, IGDB, and Google Books lookups
- **File Storage:** a local folder, or Cloudflare R2 (S3 API) when configured
- **External APIs:** GraphQL (AniList), REST (VNDB, YouTube)

## Getting Started

### Prerequisites

- **Node.js** 22.13 or higher (24 LTS recommended) with npm 11
- An internet connection on the first start, when the server downloads MongoDB. You do not install or run a database service.
- Optional: a **Cloudflare R2** bucket with a public custom domain. Without it, uploads stay in your [data folder](#data-folder).
- **API Keys** (optional): IGDB (game search), YouTube, AniList account sync

### Desktop App

The desktop app has its own window and needs no browser, terminal, Docker, or Node.js. Run `NihongoTracker-Setup-<version>.exe`. The installer has no code signature, so Windows can show a SmartScreen warning.

The app starts the server when you open it and stops the server when you close it. It uses the same [data folder](#data-folder) as `start.bat`, so both show the same data. When `start.bat` or Docker already runs the server on port 3000, the app connects to that server and shows its data. Docker keeps its data in its own database, so stop Docker before you open the app. To move your data, export a [backup](#backup-export-and-import) from the old server and import it in the app. Press Alt to show the menu with the settings file (API keys), the data folder, and the server log.

To build the installer from this repository, open `build-desktop.bat`. The result is in `Desktop/release/`. A new installer updates the installed app and keeps your data.

### Quick Start on Windows (Recommended)

Open `start.bat`. The first run installs the packages, creates `Backend/.env`, builds the app, downloads MongoDB, and opens `http://localhost:3000`. If Node.js is not installed, the file offers to install it. Later runs only start the app, and they build it again when the source changed.

Keep the window open while you use the app, and press Ctrl+C to stop it. On macOS and Linux, run `node setup/start.mjs`. Add `--no-start` to only install and build.

### Docker Setup

Docker Compose builds the image from this repository.

#### Requirements

- **Docker Engine** 24+
- **Docker Compose plugin** (or `docker compose` support)

#### Quick Start

```bash
# Clone the repository
git clone <your fork>
cd NihongoTracker

# Copy and configure environment variables
cp Backend/.env.example Backend/.env
# Edit Backend/.env with your configuration

# Build the image and start app + MongoDB
docker compose --env-file Backend/.env up -d --build
```

For Docker, make sure these values are correct in `Backend/.env`:

```env
DATABASE_URL=mongodb://mongo:27017/nihongotracker
BACKEND_URL=http://localhost:3000
FRONTEND_URL=http://localhost:3000
```

Services will be available at:

- **App + API:** `http://localhost:3000`
- MongoDB is accessible only on the container network. It does not publish a host port.

Use `--env-file Backend/.env` so Compose reads `FRONTEND_URL` for the build.
The nginx variant connects only the app to the proxy network. Data services use a separate internal network.

When using a reverse proxy, set `TRUST_PROXY` to its actual IP or CIDR so request limits use the client IP.
Do not trust arbitrary forwarding headers. Authentication and image request limits apply per process.
The average-color endpoint accepts HTTPS images only from the supported cover CDNs and the R2 public domain. It reads local uploads from the disk. Downloads are limited to 5 MB and five seconds per request.

#### Optional: Run Production Index Migration

```bash
docker compose --env-file Backend/.env --profile migration up migration
```

#### Optional: Use nginx external network compose

If you're running behind an existing nginx reverse proxy network:

```bash
docker network create nginx_default
docker compose --env-file Backend/.env -f docker-compose.nginx.yml up -d
```

#### Image publication

`.github/workflows/docker-publish.yml` builds `elaxdev/nihongotracker` on GitHub and pushes it to Docker Hub. It runs when a push to `main` changes `Backend/`, `Frontend/`, or the Docker files. You can also run it manually. Each image gets the `latest` tag and a `sha-<commit>` tag.

The workflow requires the `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` repository secrets. Use a Docker Hub personal access token with read and write access.

The image bakes `VITE_APP_ENV` and `VITE_DOMAIN_URL` into the frontend with the `nihongotracker.app` defaults. To build for another domain, pass `--build-arg VITE_DOMAIN_URL=https://example.com`.

### Manual Setup (for Development)

#### Backend Setup

```bash
cd Backend
npm install

# Configure environment (PowerShell: copy .env.example .env)
cp .env.example .env
# Edit .env with your settings (see Environment Variables below)
# Leave DATABASE_URL empty to keep the data in your app data folder

# Start development server
npm run dev
```

The API server runs on `http://localhost:3000` by default. On start, it runs `mongod` on the `db` folder of your [data folder](#data-folder) and stops it when the server stops. The first start downloads MongoDB to the `mongodb` folder there. See [Local Database](#local-database).

The app has no sign-in. It opens straight into your account. See [No Sign-In](#no-sign-in).

#### Frontend Setup

```bash
cd Frontend
npm install

# Tells the dev server where the API is
cp .env.local.example .env.local

# Start Vite dev server
npm run dev
```

The frontend runs on `http://localhost:5173` with HMR enabled.

#### Production Build

```bash
# Build frontend
cd Frontend
npm run build

# Build backend and copy frontend assets
cd ../Backend
npm run build:frontend  # Copies Frontend/dist to Backend/dist
npm run build           # Compile TypeScript

# Start production server
npm start
```

In production, Express serves both the API and static frontend from a single server.

IGDB game search and scheduled dump imports accept Japanese main games, standalone expansions, remakes, remasters, expanded games, and ports. Both use `game_type`, with legacy `category` as a fallback. After deploying a game filter change, an admin can request `POST /api/admin/igdb-dump/sync` with `{ "force": true }` to refresh the catalogue immediately. Otherwise, the next updated games dump applies the filter. First-page searches also query the live IGDB API when the local catalogue returns fewer results than requested.

### Environment Variables

Create a `Backend/.env` file with the following variables:

| Variable                        | Required | Description                                                           |
| ------------------------------- | -------- | --------------------------------------------------------------------- |
| `PORT`                          | No       | Server port (default: 3000)                                           |
| `NODE_ENV`                      | No       | `development` or `production`                                         |
| `TOKEN_SECRET`                  | No       | Signing secret for Android app sessions (use a secure random string). The web app does not need it. |
| `HOST`                          | No       | Network address that the server listens on (default `127.0.0.1`, only this computer). Anyone who can reach the server uses your account. |
| `LOCAL_USERNAME`                | No       | Username of the account that the app opens. Default: the oldest admin, then the oldest user, then a new account named `learner`. |
| `DATA_PATH`                     | No       | Folder for the database, the MongoDB program, and uploads. A relative path starts at `Backend/`. Default: the app data folder of your system. See [Data Folder](#data-folder). |
| `DATABASE_URL`                  | No       | MongoDB connection string. Leave it empty to use the local database folder. |
| `LOCAL_DB_PATH`                 | No       | Folder of the local database when `DATABASE_URL` is empty. A relative path starts at `DATA_PATH` (default: `db`). |
| `LOCAL_DB_PORT`                 | No       | Port of the local database on `127.0.0.1` (default: `27018`)          |
| `MONGOD_PATH`                   | No       | Path of an installed `mongod` program. When it is empty, the server downloads MongoDB to the `mongodb` folder of `DATA_PATH`. |
| `MONGOD_VERSION`                | No       | MongoDB version that the server downloads (default `7.0.24`). A data folder works only with the same or the next major version. |
| `PROD_DOMAIN`                   | No       | Production domain used for app links and metadata                     |
| `BACKEND_URL`                   | No       | Backend base URL (default local: `http://localhost:3000`)             |
| `FRONTEND_URL`                  | No       | Frontend base URL (default local: `http://localhost:5173`)            |
| `VITE_API_BASE_URL`             | No       | Capacitor build API URL. Set in the build terminal, including `/api/`. Local USB default: `http://localhost:3000/api/`. |
| `VITE_PUSH_ENABLED`             | No       | Capacitor build flag for push registration. The build script sets `true` when `android/app/google-services.json` exists. |
| `ANDROID_APP_ID`                | No       | Android package name for App Links (default: `app.nihongotracker.mobile`) |
| `ANDROID_APP_SHA256_FINGERPRINTS` | No     | Comma-separated SHA-256 fingerprints of the Android signing certificates. Serves `/.well-known/assetlinks.json` when set. |
| `UPLOADS_PATH`                  | No       | Folder for uploaded images when R2 is not set. A relative path starts at `DATA_PATH` (default `uploads`). |
| `UPLOADS_PUBLIC_URL`            | No       | Start of local upload URLs (default `/api/uploads`). Set a full URL, such as `http://192.168.0.2:3000/api/uploads`, when the Android app loads the images, and set `HOST` so the phone can reach the server. |
| `R2_ACCOUNT_ID`                 | No       | Cloudflare account ID that owns the R2 bucket. Set all five R2 variables to store uploads in R2. |
| `R2_ACCESS_KEY_ID`              | No       | R2 API token access key ID (Object Read & Write on the bucket)        |
| `R2_SECRET_ACCESS_KEY`          | No       | R2 API token secret access key                                        |
| `R2_BUCKET`                     | No       | R2 bucket name for uploaded images                                    |
| `R2_PUBLIC_URL`                 | No       | Public origin of the bucket custom domain, for example `https://cdn.example.com`. Do not use `r2.dev` in production, because it is rate limited. |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | No      | Firebase service account JSON on one line. Enables Android push notifications through FCM. |
| `YOUTUBE_API_KEY`               | No       | YouTube Data API key (for video metadata)                             |
| `GOOGLE_BOOKS_API_KEY`          | No       | Google Books API key (book search); keyless works at lower quota      |
| `JITEN_API_URL`                 | No       | Jiten API for difficulty ratings and their XP bonus (default `https://api.jiten.moe/api`) |
| `MEDIA_CACHE_ENABLED`           | No       | Set `false` to stop the weekly download of popular titles for Browse and the recommendations (default: `true`) |
| `MANABE_API_URL`                | No       | Manabe integration base URL                                           |
| `MANABE_WEBHOOK_TOKEN`          | No       | Shared token for Manabe webhook imports                               |
| `PATREON_CLIENT_ID`             | No       | Patreon OAuth client ID                                               |
| `PATREON_CLIENT_SECRET`         | No       | Patreon OAuth client secret                                           |
| `PATREON_WEBHOOK_SECRET`        | No       | Patreon webhook verification secret                                   |
| `PATREON_CREATOR_ACCESS_TOKEN`  | No       | Patreon creator access token                                          |
| `PATREON_CAMPAIGN_ID`           | No       | Patreon campaign ID                                                   |
| `ANILIST_CLIENT_ID`             | No       | AniList OAuth client ID (automatic anime logging)                     |
| `ANILIST_CLIENT_SECRET`         | No       | AniList OAuth client secret                                           |
| `IGDB_CLIENT_ID`                | No       | IGDB (Twitch) client ID for more results in game search |
| `IGDB_CLIENT_SECRET`            | No       | IGDB (Twitch) client secret                                           |
| `IGDB_DUMP_SYNC_ENABLED`        | No       | Set `true` to store the full IGDB catalogue (default: `false`, production only). |
| `VNDB_DUMP_SYNC_ENABLED`        | No       | Set `true` to store the full VNDB catalogue with characters (default: `false`, production only). |
| `ANILIST_TASTE_SYNC_ENABLED`    | No       | Set `true` to store popular AniList titles for the "For you" recommendations (default: `false`, production only). Run it by hand with `npm run sync:anilist-taste`. |
| `TRUST_PROXY`                   | No       | Trusted reverse proxy IPs or CIDRs, comma-separated. Default: none.    |

**Example `.env` file:**

```env
PORT=3000
NODE_ENV=development
# Empty: the data stays in your app data folder
DATABASE_URL=
BACKEND_URL=http://localhost:3000
FRONTEND_URL=http://localhost:5173

# Optional: Cloudflare R2 (file storage). Leave these out to keep uploads in your data folder.
# R2_ACCOUNT_ID=your-cloudflare-account-id
# R2_ACCESS_KEY_ID=your-r2-access-key-id
# R2_SECRET_ACCESS_KEY=your-r2-secret-access-key
# R2_BUCKET=nihongotracker
# R2_PUBLIC_URL=https://cdn.example.com

# Optional: External APIs
YOUTUBE_API_KEY=your-youtube-api-key
GOOGLE_BOOKS_API_KEY=your-google-books-api-key
```

## No Sign-In

The app has no sign-in, registration, email, or password reset. Every request uses one account, the local owner. On the first start with an empty database, the server creates an admin account named `learner`. Change the name in Settings, or set `LOCAL_USERNAME` to open another account.

Because nobody signs in, the server listens only on `127.0.0.1` by default. Set `HOST=0.0.0.0` only on a network that you trust, because anyone who can reach the server uses your account. API keys (for the browser extension) and Android app sessions still identify their own account. The Android app gets its session from the server without a password, and it needs `TOKEN_SECRET`.

## Data Folder

The database, the MongoDB program, and uploaded images are in one folder outside the repository, so a new clone, a `git clean`, or an update of the fork does not touch them:

| System  | Default folder                                   |
| ------- | ------------------------------------------------ |
| Windows | `%APPDATA%\NihongoTracker`                       |
| macOS   | `~/Library/Application Support/NihongoTracker`   |
| Linux   | `$XDG_DATA_HOME/nihongotracker`, else `~/.local/share/nihongotracker` |

Set `DATA_PATH` to use another folder, for example a synced drive. It holds `db/` (the database), `mongodb/` (the downloaded MongoDB program), and `uploads/` (images). If you used an older version that kept the data in `Backend/data`, the server shows a warning. Stop the server and move the contents of that folder to the data folder, or set `DATA_PATH=data`, which starts at `Backend/`.

## Local Database

When `DATABASE_URL` is empty, the server starts `mongod` with its data in the `db` folder of the [data folder](#data-folder) (or `LOCAL_DB_PATH`). It listens only on `127.0.0.1:27018`. The server stops it cleanly when you press Ctrl+C. To move your data to another computer, copy that folder while the server is stopped, or use a backup file.

The database stays MongoDB because the app uses MongoDB queries and aggregations in many places. Only the server process manages it, so you do not install or run a separate database service. The first start downloads MongoDB Community Server (about 100 MB) to the `mongodb` folder of the data folder, and later starts use that copy. To use a `mongod` that you installed, set `MONGOD_PATH`.

Scripts such as `npm run backup:export` start the same database when the server is stopped. When the server runs, they use its database on the same port.

Docker Compose still runs MongoDB in its own container and sets `DATABASE_URL`. It keeps uploads in a volume at `DATA_PATH=/data` and listens on all addresses in the container (`HOST=0.0.0.0`).

Uploaded images (avatars, banners, and post images) go to the `uploads` folder of the data folder (or `UPLOADS_PATH`) when R2 is not set, and the server serves them at `/api/uploads`. Copy this folder with the database folder, or use a backup file, which contains both.

These parts still use the internet or a separate program:

- **Media data:** AniList, VNDB, IGDB, YouTube, Google Books, and Jiten lookups and dump syncs need the internet. Your logs and stats do not.
- **Optional services:** Patreon, AniList account sync, and Android push notifications work only when you configure them. The app sends no email.

## Stored Media

The database holds only media that you logged. When you delete the last log of a title, the server also removes the title. Two kinds of titles stay: titles with a texthooker session, because the session refers to them, and titles from approved media requests, because no other source has them.

Everything else comes live from AniList, VNDB, Jiten, TVmaze, IGDB, and Google Books, and the server keeps some of it in a cache file, `cache/media.json.gz` in the [data folder](#data-folder):

- **Popular titles** for Browse, level recommendations, and "For you": anime, manga, light novels, and anime movies from AniList, VNs from VNDB, and books, TV shows, games, and other movies from Jiten. The server downloads them in the background on the first start and once a week, which takes about ten minutes.
- **Titles in your lists, favorites, and statuses** that you did not log.

You can delete the cache file while the server is stopped. The server downloads the titles again. VN characters are cached only in memory.

Without IGDB keys, game search finds only the games that Jiten has. The TVmaze and Jiten data are licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

## Backup Export and Import

A backup is one gzip file of JSON lines with every collection and the images in the local uploads folder. It leaves out sessions and caches that the server rebuilds. An import replaces all data and adds the images, so export the current data first. Images stored in R2 are not in the backup.

From the command line (in `Backend/`):

```bash
npm run backup:export -- my-backup.jsonl.gz
npm run backup:import -- my-backup.jsonl.gz --yes
```

In the app, admins have a Backup card in the System tab of the admin panel. To give your account the admin role, run `npm run make-admin -- <username>` in `Backend/`.

The import writes the file to temporary collections first. Your current data changes only after the whole file is read without errors.

## Support

Need help or have questions?

- Check the [Issues](https://github.com/HitogiDev/NihongoTracker/issues) page
- [Report a bug](https://github.com/HitogiDev/NihongoTracker/issues/new?template=bug_report.md)
- [Request a feature](https://github.com/HitogiDev/NihongoTracker/issues/new?template=feature_request.md)
- Support development on [Patreon](https://www.patreon.com/nihongotracker)

## Acknowledgements

- [Jiten](https://github.com/Sirush/Jiten) - Difficulty, character count, and data of books, TV shows, games, and movies.

### XP formula

NihongoTracker awards 135 base XP per credited immersion hour. Reading quantities can estimate or validate credited time, and game time without character evidence receives a 0.75 factor. Content with Jiten difficulty can earn a relative challenge bonus from 0% to 30%. The full bonus is reached 0.5 Jiten points above the user's effective comfort, capped at Jiten 5. Effective comfort starts from the reading or listening level and may move by at most 0.25 Jiten based on the hours-weighted median difficulty consumed during the last 90 days, after 10 tagged hours. This estimates relative challenge and does not measure comprehension.

Before deploying XP formula changes, back up the database and pause log writes and automatic sync. Preview XP v3 impact with `cd Backend && npm run migrate:xp -- --dry-run`, run `npm run migrate:xp`, then grant newly eligible achievements with `npm run backfill:achievements -- --no-revoke`. If validation fails, restore the backup and previous application version before reopening writes.

- [Texthooker-ui](https://github.com/Renji-XD/texthooker-ui) - Texthooker inspiration.
- [VNDB](https://vndb.org/) - Visual Novel data.
- [Anilist](https://anilist.co/) - Anime, manga and light novels data.
- [TVmaze](https://www.tvmaze.com/) - TV show data.

## License

This project is licensed under the **ISC License** — see the [LICENSE](LICENSE) file for details.

---

**Built with ❤️ for Japanese learners worldwide**

⭐ Star this repo if NihongoTracker helps your learning journey!
