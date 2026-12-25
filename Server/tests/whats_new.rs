use nihongotracker::api::router;
use nihongotracker::catalogue::Catalogue;
use nihongotracker::sources::Config;
use nihongotracker::store::Store;
use serde_json::{json, Value};

use crate::common::{app_with, call, get};

#[tokio::test]
async fn an_update_is_new_until_the_owner_sees_it() {
    let app = app_with(Store::in_memory().unwrap(), Config::default(), Catalogue::in_memory());
    let with = |version: &str| router(app.clone().with_version(Some(version.into())), None);
    let new = |view: &Value| -> Vec<String> {
        let releases = view["releases"].as_array().unwrap().iter().filter(|release| release["isNew"] == true);
        releases.map(|release| release["version"].as_str().unwrap().to_string()).collect()
    };
    let without_app = get(&router(app.clone(), None), "/whats-new").await;
    assert!(new(&without_app).is_empty() && without_app["version"].is_null());
    let version = |index: usize| without_app["releases"][index]["version"].as_str().unwrap().to_string();
    let (newest, before) = (version(0), version(1));

    let server = with(&before);
    let view = get(&server, "/whats-new").await;
    assert_eq!((view["version"].as_str(), new(&view)), (Some(before.as_str()), vec![before.clone()]));
    assert_eq!(call(&server, "POST", "/whats-new/seen", json!({})).await.0, 200);
    assert!(new(&get(&server, "/whats-new").await).is_empty());

    assert_eq!(new(&get(&with(&newest), "/whats-new").await), [newest]);
}
