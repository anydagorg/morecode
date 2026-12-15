//! A new problem from a template, in the user's `local` pack: a small, valid problem to edit.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use morecode_judge::pack::{
    self, Case, Difficulty, Limits, Manifest, Meta, PROBLEMS_DIR, Param, ReturnType, Signature,
    ValueType, is_slug,
};

/// The user's pack that new problems go into.
pub const LOCAL_PACK: &str = "local";

/// The longest slug a new problem may have: it is a directory name.
const SLUG_LIMIT: usize = 80;

/// What a new problem starts with; everything else comes from the template.
#[derive(Debug, Clone)]
pub struct NewProblem {
    pub slug: String,
    /// `None`: made from the slug (`two-sum` gives `Two Sum`).
    pub title: Option<String>,
    pub difficulty: Difficulty,
    /// The main topic first.
    pub topics: Vec<String>,
}

/// Why no problem was created. Nothing is left behind.
#[derive(Debug, thiserror::Error)]
pub enum CreateError {
    #[error(
        "`{0}` is not a slug: use lowercase letters and digits in groups joined by single \
         hyphens, at most {SLUG_LIMIT} characters"
    )]
    BadSlug(String),

    /// The title or a topic is empty, or a topic is repeated; every reason.
    #[error("invalid problem: {}", .0.join("; "))]
    Invalid(Vec<String>),

    #[error("{} already exists", .0.display())]
    Exists(PathBuf),

    #[error("cannot write {}: {source}", .path.display())]
    Io {
        path: PathBuf,
        #[source]
        source: io::Error,
    },
}

fn title_of(slug: &str) -> String {
    slug.split('-')
        .map(|word| {
            let mut letters = word.chars();
            letters
                .next()
                .map(|first| first.to_ascii_uppercase().to_string() + letters.as_str())
                .unwrap_or_default()
        })
        .collect::<Vec<_>>()
        .join(" ")
}

fn write(path: PathBuf, contents: &str) -> Result<(), CreateError> {
    fs::write(&path, contents).map_err(|source| CreateError::Io { path, source })
}

fn make_dir(path: &Path) -> Result<(), CreateError> {
    fs::create_dir_all(path).map_err(|source| CreateError::Io {
        path: path.to_owned(),
        source,
    })
}

/// Writes the problem to `<user_packs>/local/problems/<slug>/`, creating the pack if needed, and
/// returns that directory. The caller has checked that no pack already has the slug, and reloads
/// the catalog afterwards.
pub fn create_problem(user_packs: &Path, new: &NewProblem) -> Result<PathBuf, CreateError> {
    let slug = &new.slug;
    if !is_slug(slug) || slug.len() > SLUG_LIMIT {
        return Err(CreateError::BadSlug(slug.clone()));
    }
    let meta = Meta {
        title: new.title.clone().unwrap_or_else(|| title_of(slug)),
        difficulty: new.difficulty,
        topics: new.topics.clone(),
        video: None,
        examples: Vec::new(),
        signature: Signature {
            class: "Solution".to_owned(),
            method: "solve".to_owned(),
            params: vec![Param {
                name: "nums".to_owned(),
                ty: ValueType::list(ValueType::Int),
            }],
            returns: ReturnType::Value(ValueType::Int),
        },
        checker: Default::default(),
        limits: Limits::default(),
        design: None,
        round_trip: None,
    };
    let errors = meta.errors();
    if !errors.is_empty() {
        return Err(CreateError::Invalid(errors));
    }

    let pack_dir = user_packs.join(LOCAL_PACK);
    let problems = pack_dir.join(PROBLEMS_DIR);
    let target = problems.join(slug);
    if target.symlink_metadata().is_ok() {
        return Err(CreateError::Exists(target));
    }
    make_dir(&problems)?;
    let manifest = pack_dir.join(pack::PACK_FILE);
    if manifest.symlink_metadata().is_err() {
        let text = Manifest {
            format: pack::FORMAT,
            name: LOCAL_PACK.to_owned(),
            version: "0.1.0".to_owned(),
            licence: "LicenseRef-personal".to_owned(),
            subject: Some(pack::DEFAULT_SUBJECT.to_owned()),
            problems: Vec::new(),
            sources: Vec::new(),
        }
        .to_toml();
        write(manifest, &text)?;
    }

    // Written aside under a hidden name, which packs ignore, and renamed into place whole.
    let staging = problems.join(format!(".new-{slug}-{}", std::process::id()));
    let written = fill(&staging, &meta).and_then(|()| {
        fs::rename(&staging, &target).map_err(|source| CreateError::Io {
            path: target.clone(),
            source,
        })
    });
    if written.is_err() {
        // The error that matters is the one being returned.
        let _ = fs::remove_dir_all(&staging);
    }
    written.map(|()| target)
}

fn fill(dir: &Path, meta: &Meta) -> Result<(), CreateError> {
    let tests = dir.join(pack::TESTS_DIR);
    make_dir(&tests)?;
    let case = Case {
        args: vec![serde_json::json!([1, 2, 3])],
        expected: serde_json::json!(6),
    };
    let case = serde_json::to_string(&case).expect("a case is plain JSON");
    write(tests.join(pack::case_file_name(1)), &format!("{case}\n"))?;
    write(dir.join(pack::META_FILE), &meta.to_toml())?;
    write(
        dir.join(pack::STATEMENT_FILE),
        "You get a list of integers `nums`. Return their sum.\n\n\
         Replace this statement, the signature in `meta.toml`, the solutions and the cases with \
         your own.\n",
    )?;
    write(
        dir.join(pack::HINTS_FILE),
        "## Hint 1\n\nAdd the numbers one at a time.\n",
    )?;
    write(
        dir.join(pack::SOLUTION_FILE),
        "Keep a running total while walking the list once.\n",
    )?;
    write(
        dir.join(pack::REFERENCE_FILE),
        "class Solution:\n    def solve(self, nums: list[int]) -> int:\n        return sum(nums)\n",
    )?;
    write(
        dir.join(pack::STARTER_FILE),
        "class Solution:\n    def solve(self, nums: list[int]) -> int:\n        pass\n",
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    fn new(slug: &str) -> NewProblem {
        NewProblem {
            slug: slug.to_owned(),
            title: None,
            difficulty: Difficulty::Easy,
            topics: vec!["Math".to_owned()],
        }
    }

    #[test]
    fn the_template_is_a_valid_pack_and_a_second_problem_joins_it() {
        let tmp = TempDir::new().unwrap();
        for slug in ["add-them", "3-more"] {
            let dir = create_problem(tmp.path(), &new(slug)).unwrap();
            assert_eq!(dir, tmp.path().join("local/problems").join(slug));
        }
        let pack = pack::load(&tmp.path().join(LOCAL_PACK)).expect("a valid pack");
        assert_eq!(pack.problems.len(), 2);
        assert_eq!(pack.problems[1].meta.title, "Add Them");
    }

    #[test]
    fn a_bad_slug_an_empty_title_a_repeated_topic_and_a_taken_directory_write_nothing() {
        let tmp = TempDir::new().unwrap();
        for slug in ["../up", "Two Sum", "", &"a".repeat(81)] {
            assert!(matches!(
                create_problem(tmp.path(), &new(slug)),
                Err(CreateError::BadSlug(_))
            ));
        }
        let blank = NewProblem {
            title: Some(" ".to_owned()),
            ..new("blank")
        };
        assert!(matches!(
            create_problem(tmp.path(), &blank),
            Err(CreateError::Invalid(_))
        ));
        let twice = NewProblem {
            topics: vec!["Math".to_owned(), "Math".to_owned()],
            ..new("twice")
        };
        assert!(matches!(
            create_problem(tmp.path(), &twice),
            Err(CreateError::Invalid(reasons)) if reasons == ["topic `Math` is listed twice"]
        ));
        assert!(!tmp.path().join(LOCAL_PACK).exists());

        create_problem(tmp.path(), &new("once")).unwrap();
        assert!(matches!(
            create_problem(tmp.path(), &new("once")),
            Err(CreateError::Exists(_))
        ));
    }
}
