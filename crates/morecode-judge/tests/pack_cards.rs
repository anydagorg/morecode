//! A pack's decks (`cards/<topic>.toml`): a bad one makes the pack fail to load, with a message that
//! names the file and what is wrong, and a partial load leaves that deck out and keeps the rest.

use std::fs;
use std::path::{Path, PathBuf};

use morecode_judge::pack;
use tempfile::TempDir;

fn sample() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/dev-packs/system-design")
}

fn copy_dir(from: &Path, to: &Path) {
    fs::create_dir_all(to).unwrap();
    for entry in fs::read_dir(from).unwrap() {
        let entry = entry.unwrap();
        let target = to.join(entry.file_name());
        if entry.file_type().unwrap().is_dir() {
            copy_dir(&entry.path(), &target);
        } else {
            fs::copy(entry.path(), &target).unwrap();
        }
    }
}

/// A copy of the sample pack, under a directory named as the pack.
fn copy_of_sample() -> (TempDir, PathBuf) {
    let tmp = TempDir::new().unwrap();
    let dir = tmp.path().join("system-design");
    copy_dir(&sample(), &dir);
    (tmp, dir)
}

/// What `pack::load` says of the pack in `dir`, as `path: reason` lines.
fn refusal(dir: &Path) -> Vec<String> {
    pack::load(dir)
        .expect_err("the pack does not load")
        .iter()
        .map(ToString::to_string)
        .collect()
}

fn deck_slugs(dir: &Path) -> Vec<String> {
    let (pack, _) = pack::load_partial(dir).expect("the rest of the pack loads");
    pack.decks.into_iter().map(|deck| deck.slug).collect()
}

const CARD: &str = "[[cards]]\nid = \"a\"\nquestion = \"Q?\"\nanswer = \"A.\"\n";

#[test]
fn the_sample_pack_has_a_deck_per_topic_in_file_order() {
    let pack = pack::load(&sample()).unwrap();
    let slugs: Vec<&str> = pack.decks.iter().map(|deck| deck.slug.as_str()).collect();
    assert_eq!(
        slugs,
        [
            "caching",
            "load-balancing",
            "partitioning-data",
            "requirements"
        ]
    );
    let caching = &pack.decks[0];
    assert_eq!(caching.topic, "Caching");
    assert_eq!(caching.cards[0].id, "when-to-cache");
    assert_eq!(caching.cards[0].part.as_deref(), Some("caching"));
    // A card need not name the part it comes from.
    assert!(caching.cards.iter().any(|card| card.part.is_none()));
}

#[test]
fn a_card_id_twice_in_a_deck_fails_the_pack() {
    let (_tmp, dir) = copy_of_sample();
    fs::write(dir.join("cards/caching.toml"), format!("{CARD}\n{CARD}")).unwrap();
    assert_eq!(
        refusal(&dir),
        ["cards/caching.toml: card 2: the id `a` is in the deck twice"]
    );
    assert_eq!(
        deck_slugs(&dir),
        ["load-balancing", "partitioning-data", "requirements"]
    );
}

#[test]
fn a_card_id_in_two_decks_fails_the_pack() {
    let (_tmp, dir) = copy_of_sample();
    let first = fs::read_to_string(dir.join("cards/caching.toml")).unwrap();
    fs::write(
        dir.join("cards/load-balancing.toml"),
        first.replace("id = \"lru\"", "id = \"lru-again\""),
    )
    .unwrap();
    let found = refusal(&dir);
    assert!(
        found.contains(
            &"cards/load-balancing.toml: card 1: the id `when-to-cache` is a card of \
              `cards/caching.toml` already: an id is unique in the pack"
                .to_owned()
        ),
        "{found:?}"
    );
}

#[test]
fn a_deck_of_no_topic_of_the_pack_fails_it_and_says_which_there_are() {
    let (_tmp, dir) = copy_of_sample();
    fs::write(dir.join("cards/cachng.toml"), CARD).unwrap();
    assert_eq!(
        refusal(&dir),
        [
            "cards/cachng.toml: `cachng` is not a topic of the pack: a deck is \
             `cards/<topic>.toml`, the topic as a slug, one of `caching`, `load-balancing`, \
             `partitioning-data`, `requirements`"
        ]
    );
    assert_eq!(deck_slugs(&dir).len(), 4);
}

#[test]
fn a_part_that_is_no_page_of_the_topic_fails_the_pack() {
    let (_tmp, dir) = copy_of_sample();
    fs::write(
        dir.join("cards/caching.toml"),
        "[[cards]]\nid = \"a\"\nquestion = \"Q?\"\nanswer = \"A.\"\npart = \"replication\"\n\n\
         [[cards]]\nid = \"b\"\nquestion = \"Q?\"\nanswer = \"A.\"\npart = \"nowhere\"\n",
    )
    .unwrap();
    assert_eq!(
        refusal(&dir),
        [
            "cards/caching.toml: card `a`: `part` is `replication`, a page that is not about \
             Caching: a part is a page of the deck's topic",
            "cards/caching.toml: card `b`: `part` is `nowhere`, which is no wiki page of the pack",
        ]
    );
}

#[test]
fn a_deck_that_is_not_toml_or_has_unknown_keys_or_a_bad_name_fails_the_pack() {
    let (_tmp, dir) = copy_of_sample();
    fs::write(dir.join("cards/caching.toml"), "[[cards]]\nid = \"a\"\n").unwrap();
    fs::write(
        dir.join("cards/requirements.toml"),
        format!("{CARD}hint = \"h\"\n"),
    )
    .unwrap();
    fs::write(dir.join("cards/Load Balancing.toml"), CARD).unwrap();
    fs::write(dir.join("cards/notes.txt"), "").unwrap();
    // Not part of the pack.
    fs::write(dir.join("cards/.DS_Store"), "").unwrap();
    let found = refusal(&dir);
    assert_eq!(found.len(), 4, "{found:?}");
    assert!(found[0].starts_with("cards/Load Balancing.toml: cards/ holds one file per topic"));
    assert!(found[1].starts_with("cards/caching.toml: line 1, column 1: missing field"));
    assert!(found[2].starts_with("cards/notes.txt: cards/ holds one file per topic"));
    assert!(found[3].contains("unknown field `hint`"), "{}", found[3]);
}

#[test]
fn a_pack_without_cards_has_no_deck_and_an_empty_deck_is_refused() {
    let (_tmp, dir) = copy_of_sample();
    fs::remove_dir_all(dir.join("cards")).unwrap();
    assert!(pack::load(&dir).unwrap().decks.is_empty());
    fs::create_dir(dir.join("cards")).unwrap();
    fs::write(dir.join("cards/caching.toml"), "cards = []\n").unwrap();
    assert_eq!(refusal(&dir), ["cards/caching.toml: has no cards"]);
}
