//! The frontend shows its own text for each error code.
use std::collections::BTreeSet;
use std::fs;
use std::path::Path;

use serde_json::Value;

#[test]
fn has_a_text_for_each_error_code() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"));
    let file = root.join("../Frontend/src/i18n/locales/en/errors.json");
    let texts: Value = serde_json::from_str(&fs::read_to_string(file).unwrap()).unwrap();
    let mut codes = BTreeSet::new();
    for entry in fs::read_dir(root.join("src")).unwrap() {
        let code = fs::read_to_string(entry.unwrap().path()).unwrap();
        codes.extend(code.split('"').filter_map(|word| word.strip_prefix("stem.")).filter(|name| *name != "db").map(String::from));
    }
    let known: BTreeSet<String> = texts["stem"].as_object().unwrap().keys().cloned().collect();
    assert!(codes.len() > 20, "{codes:?}");
    assert_eq!(codes, known);
    for code in ["validationError", "internal"] {
        assert!(texts["common"][code].is_string());
    }
}
