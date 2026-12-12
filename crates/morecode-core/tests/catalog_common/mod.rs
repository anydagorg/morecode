//! Packs and a store in temporary directories, for the catalog's tests.
// Each test binary uses its own part of this.
#![allow(dead_code)]

use std::fs;
use std::path::{Path, PathBuf};

use morecode_core::catalog::{Catalog, Difficulty, PackDirs, ProblemSummary, SearchQuery, Status};
use morecode_core::store::{DataDir, Mode, NewSubmission, Progress, Store};
use tempfile::TempDir;

/// What generated titles and topics are made of.
pub const WORDS: &[&str] = &["Two", "Sum", "Café", "tree", "3Sum", "of", "Árbol", "a"];
pub const TOPICS: &[&str] = &["Math", "Arrays & Hashing", "Trees", "1-D DP"];

/// A problem to write into a pack.
#[derive(Debug, Clone)]
pub struct Spec {
    pub slug: String,
    pub title: String,
    pub difficulty: Difficulty,
    pub topics: Vec<String>,
}

pub fn spec(slug: &str, title: &str) -> Spec {
    Spec {
        slug: slug.into(),
        title: title.into(),
        difficulty: Difficulty::Easy,
        topics: vec!["Math".into()],
    }
}

pub fn write(path: PathBuf, text: &str) {
    fs::create_dir_all(path.parent().unwrap()).unwrap();
    fs::write(path, text).unwrap();
}

pub fn write_problem(pack: &Path, spec: &Spec) {
    let dir = pack.join("problems").join(&spec.slug);
    let difficulty = match spec.difficulty {
        Difficulty::Easy => "Easy",
        Difficulty::Medium => "Medium",
        Difficulty::Hard => "Hard",
    };
    let topics = serde_json::to_string(&spec.topics).unwrap();
    let title = serde_json::to_string(&spec.title).unwrap();
    write(
        dir.join("meta.toml"),
        &format!(
            "title = {title}\ndifficulty = \"{difficulty}\"\ntopics = {topics}\n\
             [signature]\nmethod = \"double\"\nreturns = \"int\"\n\
             params = [{{ name = \"n\", type = \"int\" }}]\n"
        ),
    );
    write(dir.join("problem.md"), "Double `n`.\n");
    write(dir.join("hints.md"), "## Hint 1\n\nAdd it to itself.\n");
    write(dir.join("solution.md"), "Return `n + n`.\n");
    let python = "class Solution:\n    def double(self, n: int) -> int:\n        return n + n\n";
    write(dir.join("reference.py"), python);
    write(dir.join("starter.py"), python);
    for n in 1..=4 {
        write(
            dir.join(format!("tests/{n:03}.json")),
            &format!("{{\"args\": [{n}], \"expected\": {}}}", n * 2),
        );
    }
}

/// Writes the pack `name` under `packs`, listing its problems in the order given.
pub fn write_pack(packs: &Path, name: &str, specs: &[Spec]) -> PathBuf {
    let pack = packs.join(name);
    let order: Vec<&str> = specs.iter().map(|s| s.slug.as_str()).collect();
    write(
        pack.join("pack.toml"),
        &format!(
            "format = 1\nname = \"{name}\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\n\
             problems = {}\n",
            serde_json::to_string(&order).unwrap()
        ),
    );
    fs::create_dir_all(pack.join("problems")).unwrap();
    for spec in specs {
        write_problem(&pack, spec);
    }
    pack
}

/// A data directory, a bundled packs directory and a store, all temporary.
pub struct World {
    tmp: TempDir,
    pub store: Store,
}

impl World {
    pub fn new() -> Self {
        let tmp = TempDir::new().unwrap();
        let store = Store::open(DataDir::new(tmp.path().join("data"))).unwrap();
        Self { tmp, store }
    }

    pub fn bundled(&self) -> PathBuf {
        self.tmp.path().join("bundled")
    }

    pub fn user(&self) -> PathBuf {
        self.store.data_dir().packs_dir()
    }

    /// The catalog over `bundled/` (if anything is written there) and the data directory's
    /// `packs/`.
    pub fn load(&self) -> Catalog {
        let bundled = self.bundled();
        let dirs = PackDirs {
            bundled: bundled.is_dir().then_some(bundled),
            user: self.user(),
        };
        Catalog::load(dirs, &self.store).unwrap()
    }

    pub fn search(&self, catalog: &Catalog, query: &SearchQuery) -> Vec<ProblemSummary> {
        catalog.search(&self.store, query).unwrap()
    }

    pub fn slugs(&self, catalog: &Catalog, query: &SearchQuery) -> Vec<String> {
        self.search(catalog, query)
            .into_iter()
            .map(|p| p.slug)
            .collect()
    }

    pub fn all(&self, catalog: &Catalog) -> Vec<String> {
        self.slugs(catalog, &SearchQuery::default())
    }

    /// Records progress, with a submission of `runtime_ns` as the best one if given.
    pub fn record(&self, slug: &str, status: Status, starred: bool, runtime_ns: Option<u64>) {
        let best_submission = runtime_ns.map(|runtime_ns| {
            let submission = NewSubmission {
                slug: slug.into(),
                language: "python".into(),
                mode: Mode::Submit,
                code: String::new(),
                verdict: "accepted".into(),
                passed: 1,
                total: 1,
                runtime_ns: Some(runtime_ns),
                memory_kb: None,
                ref_ratio: None,
                error: None,
                elapsed_seconds: None,
            };
            self.store.insert_submission(&submission, &[]).unwrap()
        });
        self.store
            .save_progress(&Progress {
                status,
                starred,
                best_submission,
                ..Progress::new(slug)
            })
            .unwrap();
    }
}
