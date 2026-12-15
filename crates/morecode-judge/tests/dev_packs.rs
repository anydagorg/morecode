//! The development packs (`testdata/dev-packs/`), which only debug builds and the tests load, are
//! valid, and none of them is in `packs/`, which every package ships
//! (`docs/architecture/content.md`, "The development pack").

use std::path::{Path, PathBuf};

use morecode_judge::pack;

fn dirs(under: &str) -> Vec<PathBuf> {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .join(under);
    let mut dirs: Vec<PathBuf> = std::fs::read_dir(&root)
        .unwrap_or_else(|error| panic!("{}: {error}", root.display()))
        .map(|entry| entry.expect("an entry").path())
        .filter(|path| path.is_dir())
        .collect();
    dirs.sort();
    dirs
}

#[test]
fn every_development_pack_is_valid() {
    let packs = dirs("testdata/dev-packs");
    assert!(!packs.is_empty());
    for dir in packs {
        assert_eq!(pack::validate(&dir), [], "{}", dir.display());
    }
}

#[test]
fn no_package_ships_a_development_pack() {
    let shipped: Vec<_> = dirs("packs")
        .into_iter()
        .map(|dir| {
            pack::load_index(&dir)
                .expect("a bundled pack loads")
                .0
                .manifest
        })
        .collect();
    for dir in dirs("testdata/dev-packs") {
        let dev = pack::load(&dir).expect("a development pack loads").manifest;
        for bundled in &shipped {
            assert_ne!(bundled.name, dev.name, "packs/ has the development pack");
            // A subject only the development packs teach must not reach a release either.
            assert_ne!(
                bundled.subject(),
                dev.subject(),
                "packs/ teaches {}",
                dev.subject()
            );
        }
    }
}
