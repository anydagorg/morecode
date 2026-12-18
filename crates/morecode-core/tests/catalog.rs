//! The catalog's acceptance tests, over real packs in temporary directories.

mod catalog_common;
mod deep;

use std::collections::BTreeSet;
use std::fs;
use std::path::Path;

use catalog_common::{Spec, TOPICS, WORDS, World, spec, write, write_pack, write_problem};
use morecode_core::catalog::{
    Catalog, CatalogError, Diagnostic, Difficulty, PackDirs, ProblemSummary, SearchQuery, Sort,
    Status,
};
use morecode_core::store::BLIND_SETTING;
use morecode_judge::pack;
use proptest::prelude::*;

fn reasons(diagnostics: &[Diagnostic]) -> Vec<String> {
    diagnostics
        .iter()
        .map(|d| format!("{}: {}", d.path.display(), d.reason))
        .collect()
}

#[test]
fn the_checkouts_packs_load_with_starter_in_its_order() {
    let world = World::new();
    let packs = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs");
    let dirs = PackDirs {
        bundled: Some(packs),
        user: world.user(),
    };
    let catalog = Catalog::load(dirs, &world.store).unwrap();

    // Nothing that ships is left out, such as a slug two packs share.
    assert_eq!(catalog.diagnostics(), []);
    let all = world.search(&catalog, &SearchQuery::default());
    let starter: Vec<&str> = all
        .iter()
        .filter(|p| p.pack == "starter")
        .map(|p| p.slug.as_str())
        .collect();
    assert_eq!(starter.len(), 18);
    assert_eq!(starter[0], "two-sum");
    assert_eq!(starter[17], "rotate-image");
    for problem in &all {
        let detail = catalog.get(&world.store, &problem.slug).unwrap().unwrap();
        assert_eq!(&detail.summary, problem);
        assert!(!detail.statement.is_empty() && !detail.solution.is_empty());
        assert!(!detail.hints.is_empty() && !detail.examples.is_empty());
    }
}

#[test]
fn get_returns_the_whole_problem_with_its_examples_and_progress() {
    let world = World::new();
    let pack = write_pack(&world.user(), "local", &[spec("double", "Double It")]);
    world.record("double", Status::Solved, true, Some(1_500));
    let catalog = world.load();

    let detail = catalog.get(&world.store, "double").unwrap().unwrap();
    assert_eq!(
        detail.summary,
        ProblemSummary {
            slug: "double".into(),
            pack: "local".into(),
            title: "Double It".into(),
            difficulty: Difficulty::Easy,
            topics: vec!["Math".into()],
            topics_hidden: false,
            status: Status::Solved,
            starred: true,
            best_runtime_ns: Some(1_500),
        }
    );
    assert_eq!(detail.statement, "Double `n`.\n");
    assert_eq!(detail.hints, ["Add it to itself."]);
    assert_eq!(detail.solution, "Return `n + n`.\n");
    assert_eq!(detail.limits.memory_mb, 256);
    assert_eq!(detail.signature.method, "double");
    assert!(detail.starter.starts_with("class Solution"));
    // With no `examples` in meta.toml, the first three.
    let numbers: Vec<u32> = detail.examples.iter().map(|e| e.number).collect();
    assert_eq!(numbers, [1, 2, 3]);
    assert_eq!(detail.examples[2].case.expected, 6);

    let meta = pack.join("problems/double/meta.toml");
    let text = fs::read_to_string(&meta).unwrap();
    fs::write(&meta, format!("examples = [4, 2]\n{text}")).unwrap();
    let detail = catalog.get(&world.store, "double").unwrap().unwrap();
    let numbers: Vec<u32> = detail.examples.iter().map(|e| e.number).collect();
    assert_eq!(numbers, [4, 2]);

    assert!(catalog.get(&world.store, "absent").unwrap().is_none());
    fs::remove_file(pack.join("problems/double/hints.md")).unwrap();
    let error = catalog.get(&world.store, "double").unwrap_err();
    assert!(
        matches!(&error, CatalogError::Unloadable { slug, .. } if slug == "double"),
        "{error}"
    );
    assert!(error.to_string().contains("hints.md"), "{error}");
}

#[test]
fn topics_are_hidden_until_solved_only_while_the_user_asks_for_it() {
    let world = World::new();
    let specs = [
        spec("todo", "Todo"),
        spec("tried", "Tried"),
        spec("done", "Done"),
    ];
    write_pack(&world.user(), "local", &specs);
    world.record("tried", Status::Attempted, false, None);
    world.record("done", Status::Solved, false, None);
    let catalog = world.load();
    // Read from the list and from each problem, which must agree.
    let hidden = || -> Vec<(String, bool)> {
        let all = world.search(&catalog, &SearchQuery::default());
        for problem in &all {
            let detail = catalog.get(&world.store, &problem.slug).unwrap().unwrap();
            assert_eq!(&detail.summary, problem);
            assert_eq!(problem.topics, ["Math"], "still told, with the field");
        }
        all.into_iter().map(|p| (p.slug, p.topics_hidden)).collect()
    };
    let expected = |todo: bool, tried: bool| {
        [("todo", todo), ("tried", tried), ("done", false)]
            .map(|(slug, hidden)| (slug.to_owned(), hidden))
    };

    assert_eq!(hidden(), expected(false, false), "off by default");
    for (value, on) in [("true", true), ("false", false), ("\"nonsense\"", false)] {
        world.store.set_setting(BLIND_SETTING, value).unwrap();
        assert_eq!(world.store.blind().unwrap(), on, "{value}");
        assert_eq!(hidden(), expected(on, on), "{value}");
    }

    world.store.set_setting(BLIND_SETTING, "true").unwrap();
    world.record("tried", Status::Solved, false, None);
    assert_eq!(hidden(), expected(true, false), "solved: shown at once");
}

/// A pack groups its problems by topic, so an order that followed it would give topics away.
#[test]
fn easiest_first_does_not_follow_the_packs_order() {
    let hard = |slug: &str, title: &str| Spec {
        difficulty: Difficulty::Hard,
        ..spec(slug, title)
    };
    let mut specs = [
        hard("b", "Apple"),
        spec("e", "same title"),
        spec("d", "Same Title"),
        spec("c", "apple"),
        hard("a", "Árbol"),
        spec("f", "Banana"),
    ];
    let query = SearchQuery {
        sort: Sort::Easiest,
        ..SearchQuery::default()
    };
    for _ in 0..specs.len() {
        specs.rotate_left(1);
        let world = World::new();
        let (first, second) = specs.split_at(3);
        write_pack(&world.user(), "one", first);
        write_pack(&world.user(), "two", second);
        assert_eq!(
            world.slugs(&world.load(), &query),
            ["c", "f", "d", "e", "b", "a"]
        );
    }
}

#[test]
fn what_is_invalid_is_left_out_and_reported() {
    let world = World::new();
    let pack = write_pack(
        &world.user(),
        "local",
        &[spec("good", "Good"), spec("bad", "Bad")],
    );
    fs::remove_file(pack.join("problems/bad/hints.md")).unwrap();
    write(world.user().join("broken/pack.toml"), "format = 1\n");
    write(world.user().join("notes.txt"), "not a pack");
    fs::create_dir_all(world.user().join(".hidden")).unwrap();

    let catalog = world.load();

    assert_eq!(world.all(&catalog), ["good"]);
    let found = catalog.diagnostics();
    assert_eq!(
        found.iter().map(|d| &d.pack_dir).collect::<BTreeSet<_>>(),
        BTreeSet::from([&world.user().join("broken"), &pack])
    );
    let found = reasons(found);
    assert!(
        found.contains(&"problems/bad/hints.md: missing".to_owned()),
        "{found:#?}"
    );
    assert!(
        found.iter().any(|r| r.starts_with("pack.toml: ")),
        "{found:#?}"
    );
}

/// Start-up must not read the cases of the packs that ship with the app: they are what it would
/// spend its time on. What is wrong with one is found when the problem is used.
#[test]
fn a_bundled_problem_is_listed_without_reading_its_code_and_cases() {
    let world = World::new();
    let specs = |first: &str, second: &str| [spec(first, "Cases"), spec(second, "Code")];
    let bundled = write_pack(&world.bundled(), "starter", &specs("cases", "code"));
    let local = write_pack(&world.user(), "local", &specs("my-cases", "my-code"));
    for (pack, cases, code) in [(&bundled, "cases", "code"), (&local, "my-cases", "my-code")] {
        write(
            pack.join("problems").join(cases).join("tests/002.json"),
            "not a case",
        );
        fs::remove_file(pack.join("problems").join(code).join("reference.py")).unwrap();
    }

    let catalog = world.load();

    // The user's problems are read in full; they are what the user edits.
    assert_eq!(world.all(&catalog), ["cases", "code"]);
    assert!(catalog.diagnostics().iter().all(|d| d.pack_dir == local));
    assert_eq!(catalog.diagnostics().len(), 2);
    for (slug, file) in [("cases", "tests/002.json"), ("code", "reference.py")] {
        let used = [
            catalog.get(&world.store, slug).unwrap_err(),
            catalog.problem(slug).unwrap_err(),
        ];
        for error in used {
            assert!(matches!(&error, CatalogError::Unloadable { .. }), "{error}");
            assert!(error.to_string().contains(file), "{error}");
        }
    }
}

/// The files a break can hit, and whether the index reads them.
const FILES: [(&str, bool); 7] = [
    ("meta.toml", true),
    ("problem.md", true),
    ("hints.md", true),
    ("solution.md", true),
    ("reference.py", false),
    ("starter.py", false),
    ("tests/001.json", false),
];

proptest! {
    #![proptest_config(deep::cases(32))]

    /// Whatever is broken, the index load lists what the full one does and more, never a
    /// different row, and reports only what the full one reports.
    #[test]
    fn an_index_load_is_a_full_load_that_reads_less(
        // (problem, file, whether it is removed rather than garbled)
        breaks in prop::collection::vec((0..3_usize, 0..FILES.len(), any::<bool>()), 0..=5),
    ) {
        let world = World::new();
        let slugs = ["a", "b", "c"];
        let specs: Vec<Spec> = slugs.iter().map(|slug| spec(slug, slug)).collect();
        let dir = write_pack(&world.user(), "local", &specs);
        for &(problem, file, remove) in &breaks {
            let path = dir.join("problems").join(slugs[problem]).join(FILES[file].0);
            if remove {
                let _ = fs::remove_file(path);
            } else {
                write(path, "");
            }
        }

        let (index, index_found) = pack::load_index(&dir).unwrap();
        let (full, full_found) = pack::load_partial(&dir).unwrap();

        let broken_for_the_index: BTreeSet<&str> = breaks
            .iter()
            .filter(|(_, file, _)| FILES[*file].1)
            .map(|(problem, _, _)| slugs[*problem])
            .collect();
        let listed: Vec<&str> = index.problems.iter().map(|p| p.slug.as_str()).collect();
        let expected: Vec<&str> = slugs
            .into_iter()
            .filter(|slug| !broken_for_the_index.contains(slug))
            .collect();
        prop_assert_eq!(listed, expected);
        for problem in full.into_index().problems {
            prop_assert!(index.problems.contains(&problem), "{}", problem.slug);
        }
        for found in index_found {
            prop_assert!(full_found.contains(&found), "{found}");
        }
    }
}

#[test]
fn the_bundled_pack_wins_a_slug_and_keeps_its_name() {
    let world = World::new();
    write_pack(
        &world.bundled(),
        "starter",
        &[spec("shared", "From Starter")],
    );
    write_pack(
        &world.user(),
        "local",
        &[spec("shared", "From Local"), spec("mine", "Mine")],
    );
    write_pack(
        &world.user(),
        "other",
        &[spec("mine", "Mine Too"), spec("theirs", "Theirs")],
    );
    write_pack(&world.user(), "starter", &[spec("impostor", "Impostor")]);

    let catalog = world.load();

    // By pack name; `local` comes first among the user packs, so it keeps `mine`.
    assert_eq!(world.all(&catalog), ["mine", "theirs", "shared"]);
    let shared = catalog.get(&world.store, "shared").unwrap().unwrap();
    assert_eq!(shared.summary.title, "From Starter");
    assert_eq!(shared.summary.pack, "starter");
    assert!(catalog.get(&world.store, "impostor").unwrap().is_none());
    let found = reasons(catalog.diagnostics());
    assert_eq!(found.len(), 3, "{found:#?}");
    assert!(found[0].starts_with("problems/shared: skipped: the pack `starter`"));
    assert!(found[1].starts_with("problems/mine: skipped: the pack `local`"));
    assert!(found[2].contains("belongs to the bundled pack"));
}

#[test]
fn every_bundled_pack_loads_starter_first_then_by_name_before_the_user_packs() {
    let world = World::new();
    // The names are such that load order is not alphabetical order.
    let alpha = write_pack(
        &world.bundled(),
        "alpha",
        &[spec("shared", "From Alpha"), spec("both", "From Alpha")],
    );
    let starter = write_pack(
        &world.bundled(),
        "starter",
        &[spec("shared", "From Starter")],
    );
    let aaa = write_pack(
        &world.user(),
        "aaa",
        &[
            spec("shared", "From User"),
            spec("both", "From User"),
            spec("mine", "Mine"),
        ],
    );
    write(world.bundled().join("NOTICE"), "not a pack");
    fs::create_dir_all(world.bundled().join(".hidden")).unwrap();

    let mut catalog = world.load();

    assert_eq!(world.all(&catalog), ["mine", "both", "shared"]);
    for (slug, pack) in [("shared", "starter"), ("both", "alpha"), ("mine", "aaa")] {
        let detail = catalog.get(&world.store, slug).unwrap().unwrap();
        assert_eq!(detail.summary.pack, pack, "{slug}");
    }
    let found: Vec<_> = catalog
        .diagnostics()
        .iter()
        .map(|d| (d.pack_dir.clone(), d.to_string()))
        .collect();
    let expected = [
        (&alpha, "shared", "starter"),
        (&aaa, "shared", "starter"),
        (&aaa, "both", "alpha"),
    ];
    assert_eq!(found.len(), expected.len(), "{found:#?}");
    for ((dir, text), (pack, slug, owner)) in found.iter().zip(expected) {
        assert_eq!(dir, pack);
        let reason = format!("skipped: the pack `{owner}` already has a problem `{slug}`");
        assert!(text.ends_with(&reason), "{text}");
    }

    // A bundled pack added later is read; the order of loading is the order of `read`.
    for dir in [&alpha, &starter, &aaa] {
        write_problem(dir, &spec("shared", "Renamed"));
    }
    let beta = write_pack(&world.bundled(), "beta", &[spec("new", "New")]);
    let reload = catalog.reload(&world.store).unwrap();
    assert_eq!(reload.read, [starter, alpha, beta, aaa]);
    assert!(catalog.contains("new"));
}

#[test]
fn only_the_starter_directory_may_be_named_starter() {
    let world = World::new();
    write_pack(&world.bundled(), "starter", &[spec("first", "First")]);
    let copy = write_pack(&world.bundled(), "copy", &[spec("impostor", "Impostor")]);
    let manifest = copy.join("pack.toml");
    let text = fs::read_to_string(&manifest).unwrap();
    fs::write(
        &manifest,
        text.replace("name = \"copy\"", "name = \"starter\""),
    )
    .unwrap();

    let catalog = world.load();

    assert_eq!(world.all(&catalog), ["first"]);
    assert!(
        catalog.diagnostics().iter().any(|d| d.pack_dir == copy),
        "{:#?}",
        catalog.diagnostics()
    );
}

#[test]
fn a_reload_picks_up_what_changed_in_a_pack() {
    let world = World::new();
    let starter = write_pack(&world.bundled(), "starter", &[spec("first", "First")]);
    let local = write_pack(&world.user(), "local", &[spec("second", "Second")]);
    let mut catalog = world.load();

    let reload = catalog.reload(&world.store).unwrap();
    assert!(
        reload.read.is_empty() && !reload.index_written,
        "{reload:?}"
    );

    // A new title and a new problem.
    write_problem(&local, &spec("second", "Second, renamed"));
    write_problem(&local, &spec("third", "Third"));
    let reload = catalog.reload(&world.store).unwrap();
    assert_eq!(reload.read, std::slice::from_ref(&local));
    assert!(reload.index_written);
    assert_eq!(world.all(&catalog), ["second", "third", "first"]);
    let renamed = SearchQuery {
        text: Some("renamed".into()),
        ..SearchQuery::default()
    };
    assert_eq!(world.slugs(&catalog, &renamed), ["second"]);

    // A change the index does not hold is read, and nothing is written.
    write(starter.join("problems/first/problem.md"), "New text.\n");
    let reload = catalog.reload(&world.store).unwrap();
    assert_eq!(reload.read, std::slice::from_ref(&starter));
    let first = catalog.get(&world.store, "first").unwrap().unwrap();
    assert_eq!(first.statement, "New text.\n");

    // A case of a user's pack changes the problem's hash, so the index is written again.
    let before = world.store.problem("second").unwrap().unwrap().hash;
    let case = r#"{"args": [9], "expected": 18}"#;
    write(local.join("problems/second/tests/001.json"), case);
    let reload = catalog.reload(&world.store).unwrap();
    assert_eq!(reload.read, std::slice::from_ref(&local));
    assert!(reload.index_written);
    assert_ne!(world.store.problem("second").unwrap().unwrap().hash, before);

    // A bundled pack's cases are read only when they are used: there is nothing to reload.
    write(starter.join("problems/first/tests/001.json"), case);
    let reload = catalog.reload(&world.store).unwrap();
    assert!(
        reload.read.is_empty() && !reload.index_written,
        "{reload:?}"
    );
    let first = catalog.get(&world.store, "first").unwrap().unwrap();
    assert_eq!(first.examples[0].case.args, [9]);

    // What the index holds of a bundled pack is read again: a title, and a new problem.
    write_problem(&starter, &spec("first", "First, renamed"));
    write_problem(&starter, &spec("fourth", "Fourth"));
    let reload = catalog.reload(&world.store).unwrap();
    assert_eq!(reload.read, std::slice::from_ref(&starter));
    assert_eq!(world.slugs(&catalog, &renamed), ["second", "first"]);
    assert!(catalog.contains("fourth"));
    fs::remove_dir_all(starter.join("problems/fourth")).unwrap();
    assert!(catalog.reload(&world.store).unwrap().index_written);
    assert!(!catalog.contains("fourth"));

    // A problem that breaks leaves the list, and comes back when it is repaired.
    fs::remove_file(local.join("problems/third/hints.md")).unwrap();
    catalog.reload(&world.store).unwrap();
    assert_eq!(world.all(&catalog), ["second", "first"]);
    assert_eq!(catalog.diagnostics().len(), 1);
    write(
        local.join("problems/third/hints.md"),
        "## Hint 1\n\nBack.\n",
    );
    catalog.reload(&world.store).unwrap();
    assert_eq!(world.all(&catalog), ["second", "third", "first"]);
    assert_eq!(catalog.diagnostics(), []);

    // A pack that is deleted is forgotten; progress on its problems is kept.
    world.record("second", Status::Attempted, true, None);
    fs::remove_dir_all(&local).unwrap();
    catalog.reload(&world.store).unwrap();
    assert_eq!(world.all(&catalog), ["first"]);
    assert!(catalog.get(&world.store, "second").unwrap().is_none());
    assert!(world.store.progress("second").unwrap().unwrap().starred);
}

#[test]
fn an_emptied_index_is_filled_again() {
    let world = World::new();
    write_pack(&world.user(), "local", &[spec("only", "Only")]);
    let mut catalog = world.load();
    world.store.replace_index(&[]).unwrap();

    let reload = catalog.reload(&world.store).unwrap();

    assert!(reload.read.is_empty() && reload.index_written, "{reload:?}");
    assert_eq!(world.all(&catalog), ["only"]);
}

/// An index from before topics kept their order holds them sorted; the problem's files, and so its
/// hash, are the same.
#[test]
fn an_index_with_the_topics_in_another_order_is_written_again() {
    let world = World::new();
    let two = Spec {
        topics: vec!["Trees".into(), "Math".into()],
        ..spec("two", "Two")
    };
    write_pack(&world.user(), "local", &[two]);
    let mut catalog = world.load();
    let mut rows = world.store.problems().unwrap();
    rows[0].topics.sort();
    world.store.replace_index(&rows).unwrap();

    let reload = catalog.reload(&world.store).unwrap();

    assert!(reload.read.is_empty() && reload.index_written, "{reload:?}");
    let listed = world.search(&catalog, &SearchQuery::default());
    assert_eq!(listed[0].topics, ["Trees", "Math"]);
    let detail = catalog.get(&world.store, "two").unwrap().unwrap();
    assert_eq!(detail.summary, listed[0]);
    assert!(!catalog.reload(&world.store).unwrap().index_written);
}

#[test]
fn text_matches_a_part_of_the_name_or_the_starts_of_its_words() {
    let world = World::new();
    write_pack(
        &world.user(),
        "local",
        &[
            spec("two-sum", "Two Sum"),
            spec("3sum", "3Sum"),
            spec("cafe", "Café Éclair"),
            spec("longest-substring", "Longest Run"),
        ],
    );
    let catalog = world.load();
    let find = |text: &str| {
        world.slugs(
            &catalog,
            &SearchQuery {
                text: Some(text.into()),
                ..SearchQuery::default()
            },
        )
    };

    assert_eq!(find("um"), ["two-sum", "3sum"]);
    assert_eq!(find("sum tw"), ["two-sum"]);
    assert_eq!(find("  TWO SUM "), ["two-sum"]);
    assert_eq!(find("écl"), ["cafe"]);
    assert_eq!(find("ÉCLAIR"), ["cafe"]);
    assert_eq!(find("eclair cafe"), ["cafe"]);
    assert_eq!(find("substr"), ["longest-substring"]);
    assert_eq!(find("-"), ["two-sum", "longest-substring"]);
    assert_eq!(
        find("   "),
        ["two-sum", "3sum", "cafe", "longest-substring"]
    );
    for nothing in ["xyz", "\"", "*", "%", "_", "sum OR cafe"] {
        assert_eq!(find(nothing), Vec::<String>::new(), "{nothing:?}");
    }
}

// The property test: the search against a plain reading of what each filter means.

const QUERIES: &[&str] = &[
    "two", "SUM", "um", "su tw", "cafe", "café", "É", "ar", "3", "a", "of tree", "-", "p-0", "zzz",
    "\"two\"", "",
];

#[derive(Debug, Clone)]
struct Generated {
    spec: Spec,
    pack: usize,
    /// `None`: no progress row at all.
    progress: Option<(Status, bool, Option<u64>)>,
}

fn difficulty() -> impl Strategy<Value = Difficulty> {
    prop::sample::select(Difficulty::ALL)
}

fn status() -> impl Strategy<Value = Status> {
    prop::sample::select(Status::ALL)
}

fn topics() -> impl Strategy<Value = Vec<String>> {
    prop::sample::subsequence(TOPICS.to_vec(), 0..=3)
        .prop_shuffle()
        .prop_map(|t| t.into_iter().map(str::to_owned).collect())
}

fn problems() -> impl Strategy<Value = Vec<Generated>> {
    let one = (
        prop::collection::vec(prop::sample::select(WORDS), 1..=3),
        difficulty(),
        topics(),
        0..2_usize,
        prop::option::of((status(), any::<bool>(), prop::option::of(1..1_000_000_u64))),
    );
    prop::collection::vec(one, 1..=12).prop_map(|all| {
        all.into_iter()
            .enumerate()
            .map(
                |(i, (words, difficulty, topics, pack, progress))| Generated {
                    spec: Spec {
                        slug: format!("p-{i}"),
                        title: words.join(" "),
                        difficulty,
                        topics,
                    },
                    pack,
                    progress,
                },
            )
            .collect()
    })
}

/// The sets of the search test: one a pack ships, and the user's first.
const SETS: [&str; 2] = ["fixture", "my-1"];

fn query() -> impl Strategy<Value = SearchQuery> {
    (
        prop::option::of(prop::sample::select(QUERIES)),
        prop::collection::vec(difficulty(), 0..=2),
        topics(),
        prop::collection::vec(status(), 0..=2),
        prop::option::of(any::<bool>()),
        prop::option::of(prop::sample::select(SETS.to_vec())),
        prop::sample::select(Sort::ALL),
    )
        .prop_map(
            |(text, difficulties, topics, statuses, starred, set, sort)| SearchQuery {
                text: text.map(str::to_owned),
                difficulties,
                topics,
                statuses,
                starred,
                set: set.map(str::to_owned),
                sort,
            },
        )
}

/// Easy, then Medium, then Hard.
fn rank(difficulty: Difficulty) -> u8 {
    match difficulty {
        Difficulty::Easy => 0,
        Difficulty::Medium => 1,
        Difficulty::Hard => 2,
    }
}

/// What a set holds: some of the generated problems (by number, those that exist), in any order.
fn members() -> impl Strategy<Value = Vec<usize>> {
    prop::sample::subsequence((0..12).collect::<Vec<usize>>(), 0..=12).prop_shuffle()
}

/// The words of `text`, without case or accents.
fn words(text: &str) -> Vec<String> {
    text.to_lowercase()
        .replace('é', "e")
        .replace('á', "a")
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .map(str::to_owned)
        .collect()
}

fn name_matches(spec: &Spec, text: &str) -> bool {
    let text = text.trim().to_lowercase();
    if text.is_empty() || spec.title.to_lowercase().contains(&text) || spec.slug.contains(&text) {
        return true;
    }
    let (wanted, title) = (words(&text), words(&spec.title));
    !wanted.is_empty()
        && wanted
            .iter()
            .all(|w| title.iter().any(|t| t.starts_with(w.as_str())))
}

fn passes(problem: &Generated, query: &SearchQuery) -> bool {
    let Generated { spec, progress, .. } = problem;
    let (status, starred) = progress.map_or((Status::Todo, false), |p| (p.0, p.1));
    query.text.as_deref().is_none_or(|t| name_matches(spec, t))
        && (query.difficulties.is_empty() || query.difficulties.contains(&spec.difficulty))
        && (query.topics.is_empty() || query.topics.iter().any(|t| spec.topics.contains(t)))
        && (query.statuses.is_empty() || query.statuses.contains(&status))
        && query.starred.is_none_or(|wanted| wanted == starred)
}

proptest! {
    #![proptest_config(deep::cases(48))]

    #[test]
    fn a_search_returns_exactly_what_passes_every_filter(
        generated in problems(),
        shipped in members(),
        own in members(),
        queries in prop::collection::vec(query(), 1..=24),
    ) {
        let world = World::new();
        for (index, pack) in ["alpha", "beta"].iter().enumerate() {
            let specs: Vec<Spec> = generated
                .iter()
                .filter(|g| g.pack == index)
                .map(|g| g.spec.clone())
                .collect();
            if !specs.is_empty() {
                write_pack(&world.user(), pack, &specs);
            }
        }
        for problem in &generated {
            if let Some((status, starred, runtime)) = problem.progress {
                world.record(&problem.spec.slug, status, starred, runtime);
            }
        }
        let slugs = |members: &[usize]| -> Vec<String> {
            members
                .iter()
                .filter_map(|&i| generated.get(i).map(|g| g.spec.slug.clone()))
                .collect()
        };
        // Each set also names a problem no pack has, which is never listed.
        let in_sets = [slugs(&shipped), slugs(&own)];
        let mut listed = in_sets[0].clone();
        listed.push("gone".into());
        let pack = ["alpha", "beta"][generated[0].pack];
        write(
            world.user().join(pack).join("sets/fixture.toml"),
            &format!(
                "title = \"Fixture\"\ndescription = \"\"\nproblems = {}\n",
                serde_json::to_string(&listed).unwrap()
            ),
        );
        let number = world.store.create_set("Own", "").unwrap();
        for slug in in_sets[1].iter().map(String::as_str).chain(["gone"]) {
            world.store.add_set_item(number, slug).unwrap();
        }
        let catalog = world.load();
        prop_assert_eq!(
            reasons(catalog.diagnostics()),
            ["sets/fixture.toml: left out `gone`: no pack has that problem"]
        );

        for query in queries {
            let found = world.search(&catalog, &query);

            // Display order is pack by pack, each in the order its pack.toml lists.
            let set: Option<&Vec<String>> = query
                .set
                .as_ref()
                .map(|id| &in_sets[SETS.iter().position(|s| s == id).unwrap()]);
            let mut expected: Vec<&Generated> = generated
                .iter()
                .filter(|g| passes(g, &query))
                .filter(|g| set.is_none_or(|set| set.contains(&g.spec.slug)))
                .collect();
            expected.sort_by_key(|g| g.pack);
            if let Some(set) = set {
                prop_assert!(found.iter().all(|p| set.contains(&p.slug)), "{:?}", query);
            }
            match query.sort {
                // These packs have no roadmap, so no problem has a place on a path.
                Sort::Pack | Sort::Path => {}
                Sort::Set => {
                    if let Some(set) = set {
                        expected.sort_by_key(|g| set.iter().position(|s| *s == g.spec.slug));
                    }
                }
                Sort::Title => expected.sort_by_key(|g| g.spec.title.to_lowercase()),
                Sort::Difficulty => expected.sort_by_key(|g| rank(g.spec.difficulty)),
                Sort::Easiest => expected.sort_by_key(|g| {
                    let Spec { slug, title, difficulty, .. } = &g.spec;
                    (rank(*difficulty), title.to_lowercase(), slug)
                }),
            }
            prop_assert_eq!(
                found.iter().map(|p| p.slug.as_str()).collect::<Vec<_>>(),
                expected.iter().map(|g| g.spec.slug.as_str()).collect::<Vec<_>>(),
                "{:?}", query
            );

            // Every unsolved one it found can be picked, and nothing else.
            let unsolved: Vec<&ProblemSummary> =
                found.iter().filter(|p| p.status != Status::Solved).collect();
            for (at, wanted) in unsolved.iter().enumerate() {
                let picked = catalog
                    .pick(&world.store, &query, |count| {
                        assert_eq!(count, unsolved.len());
                        at
                    })
                    .unwrap();
                prop_assert_eq!(picked.as_ref(), Some(*wanted), "{:?}", query);
            }
            if unsolved.is_empty() {
                let picked = catalog.pick(&world.store, &query, |_| unreachable!()).unwrap();
                prop_assert_eq!(picked, None, "{:?}", query);
            }
            for (summary, wanted) in found.iter().zip(expected) {
                let (status, starred, runtime) =
                    wanted.progress.unwrap_or((Status::Todo, false, None));
                prop_assert_eq!(&summary.title, &wanted.spec.title);
                prop_assert_eq!(summary.difficulty, wanted.spec.difficulty);
                prop_assert_eq!(&summary.topics, &wanted.spec.topics, "in the file's order");
                prop_assert_eq!(summary.status, status);
                prop_assert_eq!(summary.starred, starred);
                prop_assert_eq!(summary.best_runtime_ns, runtime);
            }
        }
    }
}
