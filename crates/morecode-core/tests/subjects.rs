//! Subjects: what the packs teach, the development packs a debug build adds, and the wiki and the
//! roadmaps by subject.

mod catalog_common;

use std::fs;
use std::path::Path;

use catalog_common::{World, spec, write, write_pack};
use morecode_core::catalog::{Catalog, LOCAL_PACK, NewProblem, PackDirs, Status, create_problem};

fn dev_packs() -> std::path::PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/dev-packs")
}

fn with_dev(world: &World) -> Catalog {
    let bundled = world.bundled();
    let dirs = PackDirs {
        bundled: bundled.is_dir().then_some(bundled),
        dev: Some(dev_packs()),
        user: world.user(),
    };
    Catalog::load(dirs, &world.store).unwrap()
}

fn ids(catalog: &Catalog, world: &World) -> Vec<String> {
    catalog
        .subjects(&world.store)
        .unwrap()
        .into_iter()
        .map(|subject| subject.id)
        .collect()
}

#[test]
fn the_development_pack_is_a_second_subject_after_the_bundled_ones() {
    let world = World::new();
    write_pack(
        &world.bundled(),
        "starter",
        &[spec("one", "One"), spec("two", "Two")],
    );
    world.record("one", Status::Solved, false, None);
    let catalog = with_dev(&world);
    assert_eq!(catalog.diagnostics(), []);
    assert_eq!(ids(&catalog, &world), ["algorithms", "system-design"]);

    let subjects = catalog.subjects(&world.store).unwrap();
    assert_eq!(subjects[0].title, "Algorithms");
    assert_eq!((subjects[0].problems, subjects[0].solved), (2, 1));
    assert_eq!(subjects[1].title, "System design");
    assert_eq!(subjects[1].roadmaps, ["foundations"]);
    assert_eq!((subjects[1].topics, subjects[1].pages), (2, 2));
    assert_eq!(subjects[1].problems, 0);

    let lessons = catalog
        .wiki(&world.store, None, Some("system-design"))
        .unwrap();
    let slugs: Vec<_> = lessons.iter().map(|page| page.slug.as_str()).collect();
    assert_eq!(slugs, ["requirements", "caching"]);
    assert!(
        catalog
            .wiki(&world.store, None, Some("algorithms"))
            .unwrap()
            .is_empty()
    );
    assert_eq!(catalog.roadmaps(Some("system-design")).len(), 1);
    assert!(catalog.roadmaps(Some("algorithms")).is_empty());
    assert!(catalog.has_subject("system-design"));
    assert!(!catalog.has_subject("nowhere"));

    let roadmap = catalog
        .roadmap(&world.store, "foundations")
        .unwrap()
        .unwrap();
    assert_eq!(roadmap.subject, "system-design");
    let order: Vec<_> = roadmap
        .topics
        .iter()
        .map(|t| (t.name.as_str(), t.order))
        .collect();
    assert_eq!(order, [("Requirements", 0), ("Caching", 1)]);
}

#[test]
fn a_pack_without_a_subject_is_read_as_algorithms_and_says_so() {
    let world = World::new();
    let pack = write_pack(&world.user(), "older", &[spec("one", "One")]);
    let manifest = fs::read_to_string(pack.join("pack.toml")).unwrap();
    write(
        pack.join("pack.toml"),
        &manifest.replace("subject = \"algorithms\"\n", ""),
    );
    let catalog = world.load();
    assert_eq!(ids(&catalog, &world), ["algorithms"]);
    assert_eq!(catalog.len(), 1);
    let reasons: Vec<_> = catalog
        .diagnostics()
        .iter()
        .map(|d| d.reason.as_str())
        .collect();
    assert_eq!(reasons.len(), 1);
    assert!(reasons[0].starts_with("subject is missing"), "{reasons:?}");
}

#[test]
fn a_new_problem_makes_a_local_pack_of_algorithms() {
    let world = World::new();
    let new = NewProblem {
        slug: "mine".into(),
        title: None,
        difficulty: morecode_judge::pack::Difficulty::Easy,
        topics: vec!["Math".into()],
    };
    create_problem(&world.user(), &new).unwrap();
    let manifest = fs::read_to_string(world.user().join(LOCAL_PACK).join("pack.toml")).unwrap();
    assert!(manifest.contains("subject = \"algorithms\""), "{manifest}");
    let catalog = world.load();
    assert_eq!(catalog.diagnostics(), []);
    assert_eq!(ids(&catalog, &world), ["algorithms"]);
}

#[test]
fn packs_that_teach_nothing_loaded_list_no_subject() {
    let world = World::new();
    write(world.user().join("broken/pack.toml"), "format = 1\n");
    let catalog = world.load();
    assert!(catalog.subjects(&world.store).unwrap().is_empty());
}
