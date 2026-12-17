# Rust server

This server replaces `Backend/`. It is one program with a SQLite database and needs no Node.js or MongoDB. `Backend/` stays the server of the app until this one has all kept features.

## Run it

```bash
cargo test
cargo run --release
```

| Variable | Use | Default |
| --- | --- | --- |
| `DATA_PATH` | Folder of `nihongotracker.db` | The app data folder of the operating system |
| `FRONTEND_PATH` | Folder of the built frontend | None, so only the API runs |
| `HOST`, `PORT` | Address of the server | `127.0.0.1`, `3000` |
| `LOCAL_USERNAME` | Name of the account on the first start | `learner` |

## Design

- One person uses the app, so every request acts as the owner.
- `store.rs` keeps the data in SQLite and a copy in memory. `Store::apply` saves all changes of a request or none.
- Totals, levels, and streaks come from the logs on each request. The database does not store them.
- `api/mod.rs` refuses pages of other sites, because the app has no sign-in.
- `tests/rules.rs` compares XP, levels, and days with results of the TypeScript server. `tests/make-rules.mjs` makes these results.

## Progress

Done:

- [x] Account, profile, and feature flags (read only)
- [x] Logs: create, edit, delete, bulk changes, filters, recent titles, and XP preview
- [x] XP, levels, streaks, dashboard, and log form totals
- [x] Daily and weekly goals, tags, and title statuses from logs

To do:

- [ ] Profile and settings changes, avatar and banner uploads
- [ ] Statistics, long-term goals, forecasts, Insights, and Wrapped
- [ ] Media search (AniList, VNDB, Jiten, TVmaze, IGDB, YouTube), media pages, the cache, and Jiten difficulty for new titles
- [ ] Immersion list, media lists, reviews, notes on media, the feed, and VN routes and endings
- [ ] Browse and recommendations
- [ ] AniList sync and VNDB import
- [ ] Texthooker rooms, LunaHook, API keys, and immersion presence
- [ ] Android sessions, offline changes, and access from the phone
- [ ] CSV export, log import, and backups
- [ ] Remove duels, posts, follows, Patreon, and moderation from the frontend
- [ ] Tauri app and Windows installer, then delete `Backend/`, `Desktop/`, and the Docker files

Decide later: achievements, because this repository has no achievement data.
