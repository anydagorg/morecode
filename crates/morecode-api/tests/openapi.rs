//! `docs/api/openapi.json` is the document the server generates. `ui/` builds its client's types
//! from it.

use std::fs;
use std::path::Path;

#[test]
fn the_checked_in_document_is_current() {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../docs/api/openapi.json");
    let generated = morecode_api::openapi_json();
    if std::env::var_os("MORECODE_UPDATE_OPENAPI").is_some() {
        fs::write(&path, generated).expect("writing docs/api/openapi.json");
    }
    let checked_in = fs::read_to_string(&path).expect("docs/api/openapi.json");
    assert!(
        checked_in == generated,
        "docs/api/openapi.json is stale. Regenerate it and the UI's types:\n  \
         MORECODE_UPDATE_OPENAPI=1 cargo test -p morecode-api --test openapi\n  \
         (cd ui && npm run gen:api)"
    );
}

#[test]
fn the_document_is_openapi_3_1_and_names_every_route() {
    let document: serde_json::Value = serde_json::from_str(morecode_api::openapi_json()).unwrap();
    assert_eq!(document["openapi"], "3.1.0");
    let routes = morecode_api::routes();
    for route in [
        "GET /api/problems",
        "POST /api/problems",
        "GET /api/runs/{id}/events",
        "DELETE /api/problems/{slug}/cases/{id}",
        "GET /api/openapi.json",
    ] {
        assert!(
            routes.iter().any(|r| r == route),
            "{route} not in {routes:#?}"
        );
    }
    // Every `$ref` points at something the document holds.
    let mut pending = vec![&document];
    while let Some(value) = pending.pop() {
        match value {
            serde_json::Value::Object(map) => {
                if let Some(target) = map.get("$ref").and_then(|r| r.as_str()) {
                    let pointer = target.strip_prefix('#').expect("a local reference");
                    assert!(document.pointer(pointer).is_some(), "dangling {target}");
                }
                pending.extend(map.values());
            }
            serde_json::Value::Array(items) => pending.extend(items),
            _ => {}
        }
    }
}
