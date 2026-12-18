//! Problem sets over real packs in temporary directories: the packs' sets.

mod catalog_common;

use std::fs;

use catalog_common::{Spec, World, spec, write, write_pack};
use morecode_core::catalog::{Catalog, CatalogError, Difficulty, SearchQuery, Status};
use morecode_core::sets::{self, Counts, SetError, Tally, View};

fn set_file(world: &World, pack: &str, id: &str, text: &str) {
    let dir = if pack == "starter" {
        world.bundled()
    } else {
        world.user()
    };
    write(dir.join(pack).join("sets").join(format!("{id}.toml")), text);
}

/// The set `blind` in the bundled pack, in two sections, naming problems of two packs and one
/// that no pack has.
fn two_packs(world: &World) {
    write_pack(
        &world.bundled(),
        "starter",
        &[spec("a", "A"), spec("b", "B")],
    );
    let hard = Spec {
        difficulty: Difficulty::Hard,
        ..spec("c", "C")
    };
    write_pack(&world.user(), "extra", &[hard, spec("d", "D")]);
    set_file(
        world,
        "starter",
        "blind",
        "title = \"Blind\"\ndescription = \"A fixture.\"\n\
         [[sections]]\ntitle = \"First\"\nproblems = [\"c\", \"nope\", \"a\"]\n\
         [[sections]]\ntitle = \"Second\"\nproblems = [\"b\"]\n",
    );
}

/// `(section title, [(position, slug, status, starred)])` of a view.
type Shape = Vec<(Option<String>, Vec<(usize, String, Status, bool)>)>;

fn shape(view: &View) -> Shape {
    view.sections
        .iter()
        .map(|section| {
            let problems = section
                .problems
                .iter()
                .map(|e| {
                    let p = &e.problem;
                    (e.position, p.slug.clone(), p.status, p.starred)
                })
                .collect();
            (section.title.clone(), problems)
        })
        .collect()
}

/// The slugs of a view of a set without sections.
fn slugs(view: &View) -> Vec<String> {
    view.sections
        .iter()
        .flat_map(|s| &s.problems)
        .map(|e| e.problem.slug.clone())
        .collect()
}

fn reasons(catalog: &Catalog) -> Vec<String> {
    catalog
        .diagnostics()
        .iter()
        .map(|d| format!("{}: {}", d.path.display(), d.reason))
        .collect()
}

#[test]
fn a_set_spanning_two_packs_lists_its_problems_in_order_with_their_status() {
    let world = World::new();
    two_packs(&world);
    world.record("a", Status::Solved, true, None);
    world.record("c", Status::Attempted, false, None);
    let catalog = world.load();

    assert_eq!(
        reasons(&catalog),
        ["sets/blind.toml: left out `nope`: no pack has that problem"]
    );
    let view = sets::view(&catalog, &world.store, "blind").unwrap();
    assert_eq!(view.summary.title, "Blind");
    assert_eq!(view.summary.description, "A fixture.");
    assert_eq!(view.summary.pack, "starter");
    assert_eq!(
        shape(&view),
        [
            (
                Some("First".into()),
                vec![
                    (0, "c".into(), Status::Attempted, false),
                    (1, "a".into(), Status::Solved, true)
                ]
            ),
            (
                Some("Second".into()),
                vec![(2, "b".into(), Status::Todo, false)]
            ),
        ]
    );
    assert_eq!(
        view.summary.counts,
        Counts {
            total: 3,
            solved: 1,
            attempted: 1,
            easy: Tally {
                total: 2,
                solved: 1
            },
            medium: Tally::default(),
            hard: Tally {
                total: 1,
                solved: 0
            },
        }
    );
    assert_eq!(
        sets::list(&catalog, &world.store).unwrap().as_slice(),
        std::slice::from_ref(&view.summary)
    );

    // The search lists them in the set's order or the display order, as asked.
    let query = SearchQuery {
        set: Some("blind".into()),
        sort: morecode_core::catalog::Sort::Set,
        ..SearchQuery::default()
    };
    assert_eq!(world.slugs(&catalog, &query), ["c", "a", "b"]);
    let query = SearchQuery {
        set: Some("blind".into()),
        sort: morecode_core::catalog::Sort::Title,
        ..SearchQuery::default()
    };
    assert_eq!(world.slugs(&catalog, &query), ["a", "b", "c"]);
    let unknown = SearchQuery {
        set: Some("nope".into()),
        ..SearchQuery::default()
    };
    assert!(matches!(
        catalog.search(&world.store, &unknown),
        Err(CatalogError::UnknownSet(id)) if id == "nope"
    ));
    assert!(matches!(
        sets::view(&catalog, &world.store, "nope"),
        Err(SetError::Unknown(_))
    ));
}

#[test]
fn an_id_belongs_to_the_first_pack_and_an_invalid_set_is_left_out() {
    let world = World::new();
    two_packs(&world);
    let flat = "title = \"Mine\"\ndescription = \"\"\nproblems = [\"d\"]\n";
    set_file(&world, "extra", "blind", flat);
    set_file(&world, "extra", "other", flat);
    set_file(&world, "extra", "my-1", flat);
    set_file(&world, "extra", "broken", "title = \"Broken\"\n");
    write(world.user().join("extra/sets/notes.txt"), "not a set");

    let catalog = world.load();

    let ids: Vec<&str> = catalog.pack_sets().iter().map(|s| s.id.as_str()).collect();
    assert_eq!(ids, ["blind", "my-1", "other"]);
    assert_eq!(catalog.pack_set("blind").unwrap().pack, "starter");
    let found = reasons(&catalog);
    for wanted in [
        "sets/blind.toml: skipped: the pack `starter` already has a set `blind`",
        "sets/notes.txt: not a set file; sets/ holds files named <id>.toml",
    ] {
        assert!(found.contains(&wanted.to_owned()), "{wanted}: {found:#?}");
    }
    assert!(
        found.iter().any(|r| r.starts_with("sets/broken.toml: ")),
        "{found:#?}"
    );
    // The problems of a pack with a bad set still load.
    assert_eq!(catalog.len(), 4);
}

#[test]
fn a_reload_picks_up_a_changed_set() {
    let world = World::new();
    two_packs(&world);
    let mut catalog = world.load();

    set_file(
        &world,
        "extra",
        "later",
        "title = \"Later\"\ndescription = \"\"\nproblems = [\"a\", \"d\"]\n",
    );
    let reload = catalog.reload(&world.store).unwrap();
    assert_eq!(reload.read, [world.user().join("extra")]);
    assert!(!reload.index_written);
    assert_eq!(
        slugs(&sets::view(&catalog, &world.store, "later").unwrap()),
        ["a", "d"]
    );

    fs::remove_dir_all(world.user().join("extra/sets")).unwrap();
    catalog.reload(&world.store).unwrap();
    assert!(catalog.pack_set("later").is_none());
}
