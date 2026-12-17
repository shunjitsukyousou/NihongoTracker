use std::path::PathBuf;
use std::{env, fs};

use nihongotracker::api::{router, App, DEFAULT_PHONE_PORT};
use nihongotracker::catalogue::Catalogue;
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use nihongotracker::{paths, user};

fn setting(name: &str) -> Option<String> {
    env::var(name).ok().map(|value| value.trim().to_string()).filter(|value| !value.is_empty())
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let folder = paths::data_folder();
    fs::create_dir_all(&folder)?;
    let file = folder.join("nihongotracker.db");
    let mut store = Store::open(&file)?;
    user::ensure_owner(&mut store, setting("LOCAL_USERNAME"))?;

    let host = setting("HOST").unwrap_or_else(|| "127.0.0.1".into());
    let port: u16 = setting("PORT").and_then(|port| port.parse().ok()).unwrap_or(3000);
    let listener = tokio::net::TcpListener::bind((host.as_str(), port)).await?;
    println!("Database: {}", file.display());
    println!("Server on http://{}", listener.local_addr()?);
    let catalogue = Catalogue::open(&folder.join("cache").join("catalogue.db"));
    let phone_port = setting("PHONE_PORT").and_then(|port| port.parse().ok()).unwrap_or(DEFAULT_PHONE_PORT);
    let app = App::new(store, folder.join("uploads"), Config::from_env(), catalogue).with_phone_port(phone_port);
    app.resume_phone_access().await;
    app.start_background_work(setting("MEDIA_CACHE_ENABLED").is_none_or(|value| !value.eq_ignore_ascii_case("false")));
    axum::serve(listener, router(app.clone(), setting("FRONTEND_PATH").map(PathBuf::from)))
        .with_graceful_shutdown(async move {
            let _ = tokio::signal::ctrl_c().await;
            app.close().await;
        })
        .await?;
    Ok(())
}
