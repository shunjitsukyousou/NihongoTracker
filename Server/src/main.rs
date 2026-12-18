use nihongotracker::server::{start, Options};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let running = start(Options::from_env()).await?;
    println!("Database: {}", running.database.display());
    println!("Server on {}", running.url());
    let _ = tokio::signal::ctrl_c().await;
    running.stop().await;
    Ok(())
}
