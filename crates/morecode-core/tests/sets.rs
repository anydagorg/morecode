//! Problem sets over real packs in temporary directories: the packs' sets and the user's own.

mod catalog_common;
mod deep;

use std::fs;

use catalog_common::{Spec, World, spec, write, write_pack};
use morecode_core::catalog::{Catalog, CatalogError, Difficulty, SearchQuery, Status};
use morecode_core::sets::{self, Counts, Missing, SetError, Tally, View};
use morecode_core::store::{DataDir, Store};
use proptest::prelude::*;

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
    assert_eq!(view.summary.pack.as_deref(), Some("starter"));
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
    assert_eq!(view.missing, []);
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
    assert_eq!(ids, ["blind", "other"]);
    assert_eq!(catalog.pack_set("blind").unwrap().pack, "starter");
    let found = reasons(&catalog);
    for wanted in [
        "sets/blind.toml: skipped: the pack `starter` already has a set `blind`",
        "sets/my-1.toml: the id `my-1` is kept for the user's own sets; rename the file",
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

#[test]
fn your_sets_are_made_changed_and_deleted() {
    let world = World::new();
    two_packs(&world);
    let catalog = world.load();
    let store = &world.store;

    let made = sets::create(&catalog, store, "  Redo on Friday ", "").unwrap();
    let id = made.summary.id.clone();
    assert_eq!(id, "my-1");
    assert_eq!(made.summary.title, "Redo on Friday");
    assert_eq!(made.summary.pack, None);
    assert_eq!(made.sections.len(), 1);
    assert_eq!(made.sections[0].title, None);
    assert_eq!(slugs(&made), Vec::<String>::new());
    // An empty set filters everything out, not nothing.
    let query = SearchQuery {
        set: Some(id.clone()),
        ..SearchQuery::default()
    };
    assert_eq!(world.slugs(&catalog, &query), Vec::<String>::new());

    for slug in ["d", "a", "d", "c"] {
        sets::add(&catalog, store, &id, slug).unwrap();
    }
    let view = sets::move_to(&catalog, store, &id, "c", 0).unwrap();
    assert_eq!(slugs(&view), ["c", "d", "a"]);
    let view = sets::move_to(&catalog, store, &id, "c", 99).unwrap();
    assert_eq!(slugs(&view), ["d", "a", "c"]);
    let view = sets::remove(&catalog, store, &id, "a").unwrap();
    assert_eq!(slugs(&view), ["d", "c"]);

    let view = sets::update(&catalog, store, &id, None, Some("the hard ones")).unwrap();
    assert_eq!(view.summary.title, "Redo on Friday");
    assert_eq!(view.summary.description, "the hard ones");
    let view = sets::update(&catalog, store, &id, Some("Friday"), None).unwrap();
    assert_eq!(view.summary.title, "Friday");
    assert_eq!(view.summary.description, "the hard ones");

    let ids: Vec<String> = sets::list(&catalog, store)
        .unwrap()
        .into_iter()
        .map(|s| s.id)
        .collect();
    assert_eq!(ids, ["blind", "my-1"], "the packs' first, then yours");

    // Still there after a restart.
    let data: DataDir = store.data_dir().clone();
    let reopened = Store::open(data).unwrap();
    assert_eq!(sets::view(&catalog, &reopened, &id).unwrap(), view);

    sets::delete(&catalog, store, &id).unwrap();
    assert!(matches!(
        sets::view(&catalog, store, &id),
        Err(SetError::Unknown(_))
    ));
    assert_eq!(
        sets::create(&catalog, store, "Next", "")
            .unwrap()
            .summary
            .id,
        "my-2"
    );
}

#[test]
fn what_is_refused_changes_nothing() {
    let world = World::new();
    two_packs(&world);
    let catalog = world.load();
    let store = &world.store;
    let before = sets::view(&catalog, store, "blind").unwrap();

    let read_only = |result: Result<(), SetError>| {
        let error = result.unwrap_err();
        assert!(matches!(error, SetError::ReadOnly { .. }), "{error}");
        assert_eq!(
            error.to_string(),
            "`blind` is a set of the pack `starter` and is read-only; create a set of your own \
             to change one"
        );
    };
    read_only(sets::update(&catalog, store, "blind", Some("Mine"), None).map(drop));
    read_only(sets::delete(&catalog, store, "blind"));
    read_only(sets::add(&catalog, store, "blind", "d").map(drop));
    read_only(sets::remove(&catalog, store, "blind", "a").map(drop));
    read_only(sets::move_to(&catalog, store, "blind", "a", 0).map(drop));
    assert_eq!(sets::view(&catalog, store, "blind").unwrap(), before);

    let id = sets::create(&catalog, store, "Mine", "")
        .unwrap()
        .summary
        .id;
    for stale in ["my-2", "my-01", "my-+1", "my-", "nope"] {
        for result in [
            sets::view(&catalog, store, stale).map(drop),
            sets::add(&catalog, store, stale, "a").map(drop),
            sets::remove(&catalog, store, stale, "a").map(drop),
            sets::update(&catalog, store, stale, Some("x"), None).map(drop),
            sets::delete(&catalog, store, stale),
        ] {
            assert!(matches!(result, Err(SetError::Unknown(_))), "{stale}");
        }
    }
    assert!(matches!(
        sets::add(&catalog, store, &id, "nope"),
        Err(SetError::UnknownProblem(_))
    ));
    assert!(matches!(
        sets::remove(&catalog, store, &id, "a"),
        Err(SetError::NotInSet { .. })
    ));
    assert!(matches!(
        sets::move_to(&catalog, store, &id, "a", 0),
        Err(SetError::NotInSet { .. })
    ));
    for title in ["", "   ", "two\nlines"] {
        assert!(matches!(
            sets::create(&catalog, store, title, ""),
            Err(SetError::Invalid(_))
        ));
        assert!(matches!(
            sets::update(&catalog, store, &id, Some(title), None),
            Err(SetError::Invalid(_))
        ));
    }
    assert_eq!(sets::list(&catalog, store).unwrap().len(), 2);
}

#[test]
fn a_problem_that_leaves_its_pack_stays_in_your_set() {
    let world = World::new();
    two_packs(&world);
    let mut catalog = world.load();
    let id = sets::create(&catalog, &world.store, "Mine", "")
        .unwrap()
        .summary
        .id;
    for slug in ["a", "d", "b"] {
        sets::add(&catalog, &world.store, &id, slug).unwrap();
    }

    fs::remove_dir_all(world.user().join("extra/problems/d")).unwrap();
    write(
        world.user().join("extra/pack.toml"),
        "format = 1\nname = \"extra\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\nsubject = \"algorithms\"\n",
    );
    catalog.reload(&world.store).unwrap();

    let view = sets::view(&catalog, &world.store, &id).unwrap();
    assert_eq!(slugs(&view), ["a", "b"]);
    assert_eq!(
        view.missing,
        [Missing {
            position: 1,
            slug: "d".into()
        }]
    );
    assert_eq!(view.summary.counts.total, 2);
    let positions: Vec<usize> = view.sections[0]
        .problems
        .iter()
        .map(|e| e.position)
        .collect();
    assert_eq!(positions, [0, 2]);

    let view = sets::remove(&catalog, &world.store, &id, "d").unwrap();
    assert_eq!(view.missing, []);
    assert_eq!(slugs(&view), ["a", "b"]);
}

#[derive(Debug, Clone)]
enum Op {
    Add(usize, usize),
    Remove(usize, usize),
    Move(usize, usize, usize),
}

/// Few sets and few problems, so that an operation often meets what an earlier one did.
const POOL: [&str; 5] = ["a", "b", "c", "d", "e"];

fn op() -> impl Strategy<Value = Op> {
    let set = || 0..2_usize;
    let slug = || 0..POOL.len();
    prop_oneof![
        3 => (set(), slug()).prop_map(|(s, p)| Op::Add(s, p)),
        1 => (set(), slug()).prop_map(|(s, p)| Op::Remove(s, p)),
        2 => (set(), slug(), 0..7_usize).prop_map(|(s, p, to)| Op::Move(s, p, to)),
    ]
}

proptest! {
    #![proptest_config(deep::cases(48))]

    /// After any adds, removes and moves, each set holds what a list would: no problem twice,
    /// in the order the operations give, numbered from 0 without gaps.
    #[test]
    fn a_set_holds_what_a_list_would(ops in prop::collection::vec(op(), 1..=40)) {
        let world = World::new();
        let specs: Vec<Spec> = POOL.iter().map(|s| spec(s, s)).collect();
        write_pack(&world.user(), "local", &specs);
        let catalog = world.load();
        let store = &world.store;
        let ids: Vec<String> = ["One", "Two"]
            .iter()
            .map(|title| sets::create(&catalog, store, title, "").unwrap().summary.id)
            .collect();
        let mut model: [Vec<&str>; 2] = Default::default();

        for op in ops {
            let (set, result, held) = match op {
                Op::Add(set, p) => {
                    if !model[set].contains(&POOL[p]) {
                        model[set].push(POOL[p]);
                    }
                    (set, sets::add(&catalog, store, &ids[set], POOL[p]), true)
                }
                Op::Remove(set, p) => {
                    let at = model[set].iter().position(|s| *s == POOL[p]);
                    if let Some(at) = at {
                        model[set].remove(at);
                    }
                    (set, sets::remove(&catalog, store, &ids[set], POOL[p]), at.is_some())
                }
                Op::Move(set, p, to) => {
                    let at = model[set].iter().position(|s| *s == POOL[p]);
                    if let Some(at) = at {
                        let moved = model[set].remove(at);
                        let to = to.min(model[set].len());
                        model[set].insert(to, moved);
                    }
                    (set, sets::move_to(&catalog, store, &ids[set], POOL[p], to), at.is_some())
                }
            };
            match result {
                Ok(view) => {
                    prop_assert!(held);
                    prop_assert_eq!(slugs(&view), model[set].clone());
                    let positions: Vec<usize> =
                        view.sections[0].problems.iter().map(|e| e.position).collect();
                    prop_assert_eq!(positions, (0..model[set].len()).collect::<Vec<_>>());
                }
                Err(error) => {
                    prop_assert!(!held && matches!(error, SetError::NotInSet { .. }), "{error}");
                }
            }
            for (set, id) in ids.iter().enumerate() {
                let view = sets::view(&catalog, store, id).unwrap();
                prop_assert_eq!(slugs(&view), model[set].clone());
            }
        }
    }
}
