mod activities;
mod anilist;
mod devices;
mod discover;
mod forecasts;
mod lists;
pub(crate) mod logs;
mod media;
mod notifications;
mod params;
mod programs;
mod settings;
mod statistics;
mod sync;
mod tags;
mod texthooker;
mod titles;
mod transfer;
mod vn_routes;

use std::net::IpAddr;
use std::path::{Path as FilePath, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::Duration;

use axum::extract::{DefaultBodyLimit, FromRequest, OriginalUri, Path, RawQuery, Request, State};
use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
use axum::middleware::{from_fn_with_state, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, patch, post, put};
use axum::{Json, Router};
use chrono::Utc;
use serde_json::{json, Value};
use socketioxide::layer::SocketIoLayer;
use socketioxide::SocketIo;
use tower_http::services::{ServeDir, ServeFile};
use tower_http::set_header::SetResponseHeaderLayer;

use crate::catalogue::Catalogue;
use crate::devices::PairingCode;
use crate::error::{ApiError, Result};
use crate::expiring::Expiring;
use crate::images::Images;
use crate::library::Library;
use crate::presence::Presence;
use crate::programs::Tracker;
use crate::rooms::Rooms;
use crate::sources::Config;
use crate::store::Store;
use crate::{goals, languages, long_term_goals, stats, title_match, uploads, user};
use params::Params;

pub const DEFAULT_PHONE_PORT: u16 = 3001;
/// A digest is due at a local hour, so the check runs more often than once an hour.
const DIGEST_INTERVAL: Duration = Duration::from_secs(15 * 60);
/// A restored session can send many lines in one message.
const MAX_SOCKET_MESSAGE: usize = 8 * 1024 * 1024;
/// The events that wait for a slow device.
const MAX_SOCKET_EVENTS: usize = 2048;

/// Marks a request that arrived on the phone port.
#[derive(Clone)]
struct FromPhone;

/// The paired phone that sent a request or opened a live room.
#[derive(Clone)]
struct PhoneId(String);

#[derive(Clone)]
pub struct App {
    store: Arc<Mutex<Store>>,
    /// The folder of the avatar and banner files.
    uploads: Arc<PathBuf>,
    library: Arc<Library>,
    images: Arc<Images>,
    /// The open AniList sign-ins, with the address that AniList returns to.
    sign_ins: Arc<Expiring<String>>,
    /// Only one AniList sync runs at a time.
    syncing: Arc<tokio::sync::Mutex<()>>,
    sockets: SocketIo,
    socket_layer: SocketIoLayer,
    rooms: Arc<Rooms>,
    presence: Arc<Presence>,
    pairing: Arc<PairingCode>,
    phone_port: u16,
    phone_server: Arc<Mutex<Option<devices::PhoneServer>>>,
    tracker: Arc<Mutex<Tracker>>,
    /// Only one sync with GitHub runs at a time.
    sync_lock: Arc<tokio::sync::Mutex<()>>,
}

impl App {
    pub fn new(store: Store, uploads: PathBuf, sources: Config, catalogue: Catalogue) -> Self {
        let (socket_layer, sockets) = SocketIo::builder()
            .max_payload(MAX_SOCKET_MESSAGE as u64)
            .ws_max_message_size(MAX_SOCKET_MESSAGE)
            .ws_max_frame_size(MAX_SOCKET_MESSAGE)
            .max_buffer_size(MAX_SOCKET_EVENTS)
            .build_layer();
        let app = Self {
            store: Arc::new(Mutex::new(store)),
            uploads: Arc::new(uploads),
            library: Arc::new(Library::new(sources, catalogue)),
            images: Arc::default(),
            sign_ins: Arc::new(Expiring::new(anilist::MAX_SIGN_INS)),
            syncing: Arc::default(),
            sockets,
            socket_layer,
            rooms: Arc::default(),
            presence: Arc::default(),
            pairing: Arc::default(),
            phone_port: DEFAULT_PHONE_PORT,
            phone_server: Arc::default(),
            tracker: Arc::default(),
            sync_lock: Arc::default(),
        };
        app.serve_rooms();
        app
    }

    /// Sets the port that phones connect to. With 0, the system selects one.
    pub fn with_phone_port(mut self, port: u16) -> Self {
        self.phone_port = port;
        self
    }

    /// Starts the work that needs no request: the AniList sync, the GitHub sync, and the catalogue of
    /// popular titles.
    pub fn start_background_work(&self, with_catalogue: bool) {
        self.start_focus_tracker();
        self.start_sync();
        let app = self.clone();
        tokio::spawn(async move {
            loop {
                app.sync_anilist_when_due().await;
                tokio::time::sleep(Duration::from_secs(60)).await;
            }
        });
        let app = self.clone();
        tokio::spawn(async move {
            loop {
                app.send_digests();
                tokio::time::sleep(DIGEST_INTERVAL).await;
            }
        });
        if !with_catalogue {
            return;
        }
        let app = self.clone();
        tokio::spawn(async move {
            loop {
                app.refresh_catalogue().await;
                tokio::time::sleep(Duration::from_secs(60 * 60)).await;
            }
        });
    }

    fn send_digests(&self) {
        if let Err(error) = crate::digest::run(&mut self.store(), Utc::now()) {
            eprintln!("Insights digests failed: {error}");
        }
    }

    pub async fn refresh_catalogue(&self) {
        self.library.catalogue.refresh(&self.library.sources).await;
    }

    /// A panic in another request does not break the store, because SQLite saves before memory.
    pub fn store(&self) -> MutexGuard<'_, Store> {
        self.store.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    /// Checks that a profile address is the one of the owner.
    pub fn owner(&self, username: &str) -> Result<MutexGuard<'_, Store>> {
        let store = self.store();
        let name = user::owner(&store)["username"].as_str().unwrap_or_default().to_lowercase();
        if name != username.to_lowercase() {
            return Err(ApiError::new("user.notFound", 404, "User not found"));
        }
        Ok(store)
    }

    /// The store of the owner with the logs of one language, from the `language` parameter.
    /// No value or `all` means all languages.
    pub fn owner_in(&self, username: &str, params: &params::Params) -> Result<Scoped<'_>> {
        let language = read_scope(params)?;
        let mut store = self.owner(username)?;
        store.set_scope(language);
        Ok(Scoped(store))
    }

    pub fn store_in(&self, params: &params::Params) -> Result<Scoped<'_>> {
        let language = read_scope(params)?;
        let mut store = self.store();
        store.set_scope(language);
        Ok(Scoped(store))
    }
}

fn read_scope(params: &params::Params) -> Result<Option<String>> {
    match params.one("language").filter(|value| *value != "all") {
        None => Ok(None),
        Some(text) => languages::parse(text).map(Some).ok_or_else(|| ApiError::invalid("Invalid language")),
    }
}

/// The store while statistics read the logs of one language. It gives no write access, because
/// XP and other changes need all logs. The scope ends with the guard.
pub struct Scoped<'a>(MutexGuard<'a, Store>);

impl std::ops::Deref for Scoped<'_> {
    type Target = Store;

    fn deref(&self) -> &Store {
        &self.0
    }
}

impl Drop for Scoped<'_> {
    fn drop(&mut self) {
        self.0.set_scope(None);
    }
}

/// A JSON body with errors in the format of the other errors.
pub struct Body(pub Value);

impl<S: Send + Sync> FromRequest<S> for Body {
    type Rejection = ApiError;

    async fn from_request(request: Request, state: &S) -> Result<Self> {
        let Json(value) = Json::<Value>::from_request(request, state)
            .await
            .map_err(|error| ApiError::invalid(error.body_text()))?;
        if !value.is_object() {
            return Err(ApiError::invalid("The request body must be an object"));
        }
        Ok(Self(value))
    }
}

fn host_name(authority: &str) -> &str {
    let authority = authority.rsplit_once("://").map_or(authority, |(_, rest)| rest);
    if let Some(rest) = authority.strip_prefix('[') {
        return rest.split(']').next().unwrap_or(rest);
    }
    authority.split([':', '/']).next().unwrap_or(authority)
}

fn is_local(name: &str) -> bool {
    name == "localhost" || name.ends_with(".localhost") || name.parse::<IpAddr>().is_ok()
}

/// The app has no sign-in, so a web page on another site must not use the account. The check of
/// the host also stops a site that points its own name at this computer. The browser extension has
/// an address of its own, so it sends an API key.
async fn only_local_pages(State(app): State<App>, request: Request, next: Next) -> Response {
    if is_from_app(request.headers()) || devices::has_key(&app, request.headers()) {
        next.run(request).await
    } else {
        ApiError::new("auth.forbidden", 403, "This address cannot use the app").into_response()
    }
}

fn is_from_app(headers: &HeaderMap) -> bool {
    let name = |header| headers.get(header).and_then(|value| value.to_str().ok()).map(host_name);
    let host = name(header::HOST);
    let same_computer = |name: &str| name == "localhost" || name.ends_with(".localhost") || name == "127.0.0.1";
    host.is_none_or(is_local)
        && name(header::ORIGIN).is_none_or(|origin| same_computer(origin) || Some(origin) == host)
}

async fn me(State(app): State<App>) -> Json<Value> {
    Json(user::authenticated(&app.store()))
}

async fn profile(State(app): State<App>, Path(name): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    app.restore().await;
    Ok(Json(user::profile(&*app.owner_in(&name, &params::Params::new(query))?)))
}

/// The search field and the mentions also look for users. This app has only the owner.
async fn search_users(State(app): State<App>, RawQuery(query): RawQuery) -> Json<Value> {
    let params = Params::new(query);
    let text = params.one("q").map(str::trim).filter(|text| text.chars().count() >= 2).unwrap_or_default();
    let store = app.store();
    let owner = user::owner(&store);
    let names = ["username", "displayName"].into_iter().filter_map(|field| owner[field].as_str());
    let found = title_match::score(text, names) > 0.0;
    Json(json!(found.then(|| crate::media::author(&store)).into_iter().collect::<Vec<_>>()))
}

async fn dashboard(State(app): State<App>, Path(name): Path<String>, RawQuery(query): RawQuery) -> Result<Json<Value>> {
    let store = app.owner_in(&name, &params::Params::new(query))?;
    Ok(Json(stats::dashboard(&store, user::day_rule(&store), Utc::now())))
}

async fn daily_goals(State(app): State<App>, Path(name): Path<String>) -> Result<Json<Value>> {
    Ok(Json(goals::list(&*app.owner(&name)?, Utc::now())))
}

async fn create_goal(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    Ok((StatusCode::CREATED, Json(goals::create(&mut app.store(), &body)?)))
}

async fn update_goal(State(app): State<App>, Path(id): Path<String>, Body(body): Body) -> Result<Json<Value>> {
    Ok(Json(goals::update(&mut app.store(), &id, &body)?))
}

async fn delete_goal(State(app): State<App>, Path(id): Path<String>) -> Result<StatusCode> {
    goals::delete(&mut app.store(), &id)?;
    Ok(StatusCode::NO_CONTENT)
}

async fn long_term_goals(State(app): State<App>, Path(name): Path<String>) -> Result<Json<Value>> {
    Ok(Json(long_term_goals::list(&*app.owner(&name)?, Utc::now())))
}

async fn create_long_term_goal(State(app): State<App>, Body(body): Body) -> Result<(StatusCode, Json<Value>)> {
    Ok((StatusCode::CREATED, Json(long_term_goals::create(&mut app.store(), &body)?)))
}

async fn update_long_term_goal(
    State(app): State<App>,
    Path(id): Path<String>,
    Body(body): Body,
) -> Result<Json<Value>> {
    Ok(Json(long_term_goals::update(&mut app.store(), &id, &body)?))
}

async fn delete_long_term_goal(State(app): State<App>, Path(id): Path<String>) -> Result<Json<Value>> {
    long_term_goals::delete(&mut app.store(), &id)?;
    Ok(Json(json!({ "message": "Long-term goal deleted successfully" })))
}

async fn missing(OriginalUri(uri): OriginalUri) -> ApiError {
    ApiError::new("common.routeNotFound", 404, format!("Not Found - {uri}")).params(json!({ "path": uri.to_string() }))
}

/// Serves the uploaded images.
fn images(folder: &FilePath) -> Router<App> {
    let header = |name, value| SetResponseHeaderLayer::if_not_present(name, HeaderValue::from_static(value));
    let files = tower::ServiceBuilder::new()
        .layer(header(header::CACHE_CONTROL, "public, max-age=31536000, immutable"))
        // An SVG file can hold a script. This blocks it when a browser opens the file directly.
        .layer(header(
            header::CONTENT_SECURITY_POLICY,
            "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        ))
        .layer(header(header::X_CONTENT_TYPE_OPTIONS, "nosniff"))
        .service(ServeDir::new(folder).append_index_html_on_directories(false));
    Router::new().nest_service(uploads::URL, files)
}

fn api() -> Router<App> {
    Router::new()
        .route("/", get(|| async { Json(json!({ "message": "API Working" })) }))
        .route("/features", get(|| async { Json(json!({ "wrapped": true, "posts": false })) }))
        .route(
            "/users",
            put(settings::update_profile).layer(DefaultBodyLimit::max(settings::MAX_FORM_BYTES)),
        )
        .route("/users/me", get(me))
        .route("/users/me/customization", get(settings::customization).patch(settings::customize))
        .route("/users/me/custom-themes", put(settings::custom_themes))
        .route("/users/me/immersion-languages", put(settings::immersion_languages))
        .route("/users/me/immersion-totals", post(settings::manual_immersion))
        .route("/users/settings/stats-layout", patch(settings::stats_layout))
        .route("/users/settings/profile-layout", patch(settings::profile_layout))
        .route("/users/settings/social-privacy", patch(settings::social_privacy))
        .route("/users/settings/hidden-media", get(settings::hidden_media).patch(settings::hide_media))
        .route("/users/favorites", patch(settings::favorites))
        .route("/users/cleardata", post(settings::clear_data))
        .route("/users/search", get(search_users))
        .route("/users/export/csv", get(transfer::export_csv))
        .route("/users/me/immersion-presence", put(devices::share_presence))
        .route("/users/friends/immersion-presence", get(|| async { Json(json!([])) }))
        .route("/users/{name}/immersion-presence", get(devices::presence))
        .route("/users/{name}", get(profile))
        .route("/users/{name}/dashboard", get(dashboard))
        .route("/users/{name}/logs", get(logs::list))
        .route("/users/{name}/recentlogs", get(logs::recent))
        .route("/users/{name}/stats", get(statistics::report))
        .route("/users/{name}/gantt", get(statistics::timeline))
        .route("/users/{name}/wrapped", get(statistics::wrapped))
        .route("/users/{name}/immersionlist", get(statistics::immersion_list))
        .route("/users/{name}/current-media", get(statistics::current_media))
        .route("/users/{name}/immersionlist/stats", get(statistics::immersion_list_stats))
        .route("/users/{name}/reviews", get(media::user_reviews))
        .route("/users/{name}/lists", get(lists::of_user))
        .route("/users/media/status", post(media::set_status))
        .route("/users/media/vndb-import", post(media::import_vndb))
        .route("/users/media/vndb-import/preview", post(media::preview_vndb_import))
        .route("/users/media/{type}/{id}", delete(media::unlist))
        .route("/insights", get(statistics::insights))
        .route("/insights/compare", get(statistics::compare_periods))
        .route("/insights/digest", put(settings::digest))
        .route("/logs", post(logs::create))
        .route("/logs/preview-xp", post(logs::preview))
        .route("/logs/stats/logscreen", get(logs::log_screen))
        .route("/logs/bulk", patch(logs::update_many).delete(logs::delete_many))
        .route("/logs/stats/media", get(logs::title_stats))
        .route("/logs/stats/media/global", get(logs::title_stats))
        .route("/logs/media/recent", get(logs::of_title))
        .route("/logs/untrackedlogs", get(logs::without_title))
        .route("/logs/assign-media", put(logs::assign))
        .route("/logs/dismiss-match", put(logs::dismiss))
        .route(
            "/logs/logfileimport",
            post(transfer::import_file).layer(DefaultBodyLimit::max(crate::log_import::MAX_BYTES + 64 * 1024)),
        )
        .route("/logs/{id}", get(logs::read).patch(logs::update).delete(logs::delete))
        .route("/goals/daily", post(create_goal))
        // The same place in the address holds a username for GET and an ID for changes.
        .route("/goals/daily/{id}", get(daily_goals).patch(update_goal).delete(delete_goal))
        .route("/goals/long-term", post(create_long_term_goal))
        .route(
            "/goals/long-term/{id}",
            get(long_term_goals).patch(update_long_term_goal).delete(delete_long_term_goal),
        )
        .route("/goals/forecasts", get(forecasts::list).post(forecasts::create))
        .route("/goals/forecasts/target-availability", get(forecasts::availability))
        .route("/goals/forecasts/preview", post(forecasts::preview))
        .route("/goals/forecasts/{id}", patch(forecasts::update).delete(forecasts::delete))
        .route("/notifications/summary", get(notifications::summary))
        .route("/notifications/list", get(notifications::list))
        .route("/notifications/read", patch(notifications::read))
        .route("/notifications/unread", patch(notifications::unread))
        .route("/notifications/{id}", delete(notifications::delete))
        .route("/tags", post(tags::create))
        .route("/tags/{id}", patch(tags::update).delete(tags::delete))
        .route("/tags/user/{name}", get(tags::list))
        .route("/media/search", get(media::search))
        .route("/media/browse", get(discover::browse))
        .route("/media/browse/genres", get(discover::genres))
        .route("/media/multi-search", get(media::search_all))
        .route("/media/youtube/video", get(media::youtube_video))
        .route("/media/youtube/playlist", get(media::youtube_playlist))
        .route("/media/utils/avgcolor", get(media::average_color))
        .route("/media/utils/card-image", get(media::card_image))
        .route("/media/reviews/{id}", get(media::review))
        .route("/media/{type}/{id}", get(media::read))
        .route("/media/{type}/{id}/community", get(media::community))
        .route("/media/{type}/{id}/reviews", get(media::reviews).post(media::add_review))
        .route("/media/{type}/{id}/reviews/{review}", put(media::edit_review).delete(media::delete_review))
        .route("/media/{type}/{id}/reviews/{review}/like", post(media::like_review))
        .route("/media-recommendations/level", get(discover::level))
        .route("/media-recommendations/level/dismissals", post(discover::hide))
        .route("/media-recommendations/level/dismissals/{type}/{id}", delete(discover::show_again))
        .route("/media-recommendations/taste", get(discover::taste))
        .route("/anilist/status", get(anilist::status))
        .route("/anilist/logs", get(anilist::logs))
        .route("/anilist/settings", patch(anilist::settings))
        .route("/anilist/unlink", post(anilist::unlink))
        .route("/anilist/sync", post(anilist::sync))
        .route("/anilist/backfill", post(anilist::sync_all))
        .route("/anilist/oauth/init", get(anilist::sign_in))
        .route("/anilist/oauth/callback", get(anilist::signed_in))
        .route("/admin/media/{id}", patch(media::update))
        .route("/vn-routes/media/{id}", get(vn_routes::routes).post(vn_routes::add_route))
        .route("/vn-routes/media/{id}/endings", get(vn_routes::endings).post(vn_routes::add_ending))
        .route("/vn-routes/endings/{id}", delete(vn_routes::delete_ending))
        .route("/vn-routes/{id}", patch(vn_routes::update_route).delete(vn_routes::delete_route))
        .route("/vn-routes/{id}/completion", put(vn_routes::finish).delete(vn_routes::unfinish))
        .route("/lists", get(lists::browse).post(lists::create))
        .route("/lists/mine", get(lists::mine))
        .route("/lists/user/{name}", get(lists::of_user))
        .route("/lists/{id}", get(lists::read).put(lists::update).delete(lists::delete))
        .route("/lists/{id}/entries", post(lists::add_entry))
        .route("/lists/{id}/entries/{type}/{media}", delete(lists::remove_entry))
        .route("/lists/{id}/like", post(lists::like))
        .route("/lists/{id}/clone", post(lists::copy))
        .route("/lists/{id}/comments", get(lists::comments).post(lists::add_comment))
        .route("/lists/{id}/comments/{comment}", delete(lists::delete_comment))
        .route("/texthooker/recent", get(texthooker::recent))
        .route("/texthooker/blank", post(texthooker::create))
        .route("/texthooker/room/{id}/exists", get(texthooker::room_exists))
        .route("/texthooker/{id}", get(texthooker::read).patch(texthooker::update).delete(texthooker::delete))
        .route("/texthooker/{id}/timer", patch(texthooker::set_timer))
        .route("/texthooker/{id}/lines", post(texthooker::add_lines).delete(texthooker::delete_lines))
        .route("/texthooker/{id}/lines/all", delete(texthooker::clear))
        .route("/texthooker/{id}/history", post(texthooker::add_history))
        .route("/phone", get(devices::access).put(devices::set_access))
        .route("/phone/code", post(devices::create_code))
        .route("/phone/{id}", delete(devices::remove_phone))
        .route("/auth/mobile/session", post(devices::pair))
        .route("/auth/mobile/refresh", post(devices::refresh))
        .route("/auth/mobile/logout", post(devices::leave))
        .route("/api-keys", get(devices::keys).post(devices::create_key))
        .route("/api-keys/{id}", delete(devices::delete_key))
        .route("/activities", get(activities::feed))
        .route("/activities/pin", delete(activities::unpin))
        .route("/activities/logs/{id}", post(activities::of_log))
        .route("/activities/{id}/pin", put(activities::pin))
        .route("/activities/{id}/reaction", put(activities::react).delete(activities::unreact))
        .route("/activities/{id}/comments", get(activities::comments).post(activities::add_comment))
        .route(
            "/activities/{id}/comments/{comment}",
            patch(activities::edit_comment).delete(activities::delete_comment),
        )
        .route(
            "/activities/{id}/comments/{comment}/like",
            put(activities::like_comment).delete(activities::unlike_comment),
        )
        .fallback(missing)
        .method_not_allowed_fallback(missing)
}

/// Serves the built frontend. File names contain a hash, so browsers can keep them.
fn frontend(folder: PathBuf) -> Router<App> {
    let keep = SetResponseHeaderLayer::overriding(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=31536000, immutable"),
    );
    let refresh = SetResponseHeaderLayer::if_not_present(
        header::CACHE_CONTROL,
        HeaderValue::from_static("no-cache, no-store, must-revalidate"),
    );
    Router::new()
        .nest_service("/assets", tower::ServiceBuilder::new().layer(keep).service(ServeDir::new(folder.join("assets"))))
        .fallback_service(
            tower::ServiceBuilder::new()
                .layer(refresh)
                .service(ServeDir::new(&folder).fallback(ServeFile::new(folder.join("index.html")))),
        )
}

/// The API with its images and the live rooms. Only the computer gets the routes of programs and
/// backups.
fn services(app: &App, on_computer: bool) -> Router<App> {
    let api = if on_computer {
        api().merge(programs::routes()).merge(transfer::routes()).merge(sync::routes())
    } else {
        api()
    };
    Router::new().merge(images(&app.uploads)).nest("/api", api)
}

pub fn router(app: App, frontend_folder: Option<PathBuf>) -> Router {
    let mut router = services(&app, true);
    if let Some(folder) = frontend_folder {
        router = router.merge(frontend(folder));
    }
    router
        .layer(DefaultBodyLimit::max(2 * 1024 * 1024))
        .layer(app.socket_layer.clone())
        .layer(from_fn_with_state(app.clone(), only_local_pages))
        .with_state(app)
}

/// The server for phones. It has no frontend, because the Android app contains it.
pub fn phone_router(app: App) -> Router {
    services(&app, false)
        .fallback(missing)
        .layer(DefaultBodyLimit::max(2 * 1024 * 1024))
        .layer(app.socket_layer.clone())
        .layer(from_fn_with_state(app.clone(), devices::only_paired))
        .with_state(app)
}
