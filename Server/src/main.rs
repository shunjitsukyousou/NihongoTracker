use std::sync::Arc;

use nihongotracker::server::{setting, start, Options};
use nihongotracker::settings_file::SettingsFile;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    // The file changes the environment, so read it before the threads of the server start.
    let settings = setting("SETTINGS_FILE").map(|path| Arc::new(SettingsFile::load_from(path.into())));
    let options = Options { settings, ..Options::from_env() };
    tokio::runtime::Builder::new_multi_thread().enable_all().build()?.block_on(run(options))
}

async fn run(options: Options) -> Result<(), Box<dyn std::error::Error>> {
    let running = start(options).await?;
    println!("Database: {}", running.database.display());
    println!("Server on {}", running.url());
    let _ = tokio::signal::ctrl_c().await;
    running.stop().await;
    Ok(())
}
