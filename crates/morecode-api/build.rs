//! A release build embeds `ui/dist` (see `src/ui.rs`), so it is built again when the UI is. A
//! debug build reads the files from disk and needs nothing.

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    if std::env::var("PROFILE").as_deref() == Ok("release") {
        println!("cargo:rerun-if-changed=../../ui/dist");
    }
}
