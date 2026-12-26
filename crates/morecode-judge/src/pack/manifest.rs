//! `pack.toml`: the pack's name, version, licence, subject and where its content came from.

use serde::{Deserialize, Serialize};

/// The pack format this build reads and writes.
pub const FORMAT: u32 = 1;

/// What a pack teaches: `pack.toml`'s `subject`. Packs of the same subject are listed together,
/// and each subject has its own learning path. A pack that names none teaches
/// [`Subject::Algorithms`], as every pack made before there were subjects does.
#[derive(
    Debug, Clone, Copy, Default, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize,
)]
#[serde(rename_all = "kebab-case")]
pub enum Subject {
    /// Coding problems, and the lessons on their patterns.
    #[default]
    Algorithms,
    /// Designing systems: lessons, cards and quizzes.
    SystemDesign,
    /// Moving, modelling and storing data: lessons, cards and quizzes.
    DataEngineering,
    /// Learning from data: lessons, cards and quizzes.
    MachineLearning,
}

impl Subject {
    /// Every subject, in the order the app lists them.
    pub const ALL: [Subject; 4] = [
        Subject::Algorithms,
        Subject::SystemDesign,
        Subject::DataEngineering,
        Subject::MachineLearning,
    ];

    /// The slug `pack.toml` writes: `algorithms`, `system-design`, `data-engineering`, `machine-learning`.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Algorithms => "algorithms",
            Self::SystemDesign => "system-design",
            Self::DataEngineering => "data-engineering",
            Self::MachineLearning => "machine-learning",
        }
    }

    /// Its name as the app shows it: "Algorithms", "System design", "Data engineering", "Machine learning".
    pub fn name(self) -> &'static str {
        match self {
            Self::Algorithms => "Algorithms",
            Self::SystemDesign => "System design",
            Self::DataEngineering => "Data engineering",
            Self::MachineLearning => "Machine learning",
        }
    }

    /// The subject whose slug is `slug`.
    pub fn parse(slug: &str) -> Option<Self> {
        Self::ALL
            .into_iter()
            .find(|subject| subject.as_str() == slug)
    }
}

impl std::fmt::Display for Subject {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(self.as_str())
    }
}

/// The contents of `pack.toml`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Manifest {
    /// The pack format version; [`FORMAT`] for this build.
    pub format: u32,
    /// The pack's name: a slug, equal to its directory name (`starter`).
    pub name: String,
    /// The pack's version, `MAJOR.MINOR.PATCH`.
    pub version: String,
    /// The licence of the pack's own content, as an SPDX expression (`MIT`).
    pub licence: String,
    /// What the pack teaches; [`Subject::Algorithms`] when `pack.toml` names none.
    #[serde(default)]
    pub subject: Subject,
    /// The display order of the pack's problems, by slug. Problems not listed come after, sorted
    /// by slug. Every entry names a problem of the pack, once.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub problems: Vec<String>,
    /// Where content came from, for credits and `NOTICE`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub sources: Vec<Source>,
}

/// One upstream source of a pack's content.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Source {
    /// The source's name (`NeetCode`).
    pub name: String,
    /// Where it lives.
    pub url: String,
    /// The source's licence, as an SPDX expression.
    pub licence: String,
    /// What the pack took from it (`tests`, `hints, solutions and reference solutions`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub provides: Option<String>,
}

impl Manifest {
    /// Parses `pack.toml` text. Unknown keys are an error.
    pub fn parse(text: &str) -> Result<Manifest, toml::de::Error> {
        toml::from_str(text)
    }

    /// Writes this as `pack.toml` text that [`Manifest::parse`] reads back equal.
    pub fn to_toml(&self) -> String {
        toml::to_string(self).expect("a Manifest always serialises to TOML")
    }

    /// Every rule this manifest breaks on its own, as reasons; empty when it is valid.
    pub fn errors(&self) -> Vec<String> {
        let mut errors = Vec::new();
        if self.format != FORMAT {
            errors.push(format!(
                "pack format {} is not supported; this build reads format {FORMAT}",
                self.format
            ));
        }
        if !is_slug(&self.name) {
            errors.push(format!(
                "name `{}` is not a slug (lowercase letters, digits and single hyphens)",
                self.name
            ));
        }
        let parts: Vec<&str> = self.version.split('.').collect();
        if parts.len() != 3
            || parts
                .iter()
                .any(|p| p.is_empty() || !p.bytes().all(|b| b.is_ascii_digit()))
        {
            errors.push(format!(
                "version `{}` is not MAJOR.MINOR.PATCH",
                self.version
            ));
        }
        if self.licence.trim().is_empty() {
            errors.push("licence is empty".to_owned());
        }
        for (i, slug) in self.problems.iter().enumerate() {
            if self.problems[..i].contains(slug) {
                errors.push(format!("problems lists `{slug}` twice"));
            }
        }
        for source in &self.sources {
            if source.name.trim().is_empty() || source.licence.trim().is_empty() {
                errors.push("a source needs a name and a licence".to_owned());
            }
            if !(source.url.starts_with("https://") || source.url.starts_with("http://")) {
                errors.push(format!(
                    "source `{}` has url `{}`, which is not an http(s) URL",
                    source.name, source.url
                ));
            }
        }
        errors
    }
}

/// Whether `text` is a slug: lowercase ASCII letters and digits in groups joined by single
/// hyphens (`two-sum`, `3sum`).
pub fn is_slug(text: &str) -> bool {
    !text.is_empty()
        && text.split('-').all(|part| {
            !part.is_empty()
                && part
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slugs() {
        assert!(is_slug("two-sum"));
        assert!(is_slug("3sum"));
        assert!(!is_slug("Two-Sum"));
        assert!(!is_slug("two--sum"));
        assert!(!is_slug("-two"));
        assert!(!is_slug(""));
    }

    #[test]
    fn round_trips_and_checks() {
        let text = r#"
format = 1
name = "starter"
version = "0.1.0"
licence = "MIT"
subject = "algorithms"
problems = ["two-sum", "3sum"]

[[sources]]
name = "openleetcode"
url = "https://example.org/tests"
licence = "MIT"
provides = "tests"
"#;
        let manifest = Manifest::parse(text).unwrap();
        assert!(manifest.errors().is_empty(), "{:?}", manifest.errors());
        assert_eq!(Manifest::parse(&manifest.to_toml()).unwrap(), manifest);

        assert_eq!(manifest.problems, ["two-sum", "3sum"]);
        let bad = Manifest {
            format: 2,
            version: "1.0".to_owned(),
            problems: vec!["a".to_owned(), "b".to_owned(), "a".to_owned()],
            ..manifest
        };
        let errors = bad.errors();
        assert_eq!(errors.len(), 3, "{errors:?}");
        assert!(errors.contains(&"problems lists `a` twice".to_owned()));
    }

    #[test]
    fn a_pack_that_names_no_subject_teaches_algorithms() {
        let older =
            Manifest::parse("format = 1\nname = \"old\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\n")
                .unwrap();
        assert_eq!(older.subject, Subject::Algorithms);
        let design = Manifest::parse(
            "format = 1\nname = \"sd\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\n\
             subject = \"system-design\"\n",
        )
        .unwrap();
        assert_eq!(design.subject, Subject::SystemDesign);
        assert!(design.to_toml().contains("subject = \"system-design\""));
        let data = Manifest::parse(
            "format = 1\nname = \"de\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\n\
             subject = \"data-engineering\"\n",
        )
        .unwrap();
        assert_eq!(data.subject, Subject::DataEngineering);
        assert!(data.to_toml().contains("subject = \"data-engineering\""));
        let wrong = Manifest::parse(
            "format = 1\nname = \"x\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\n\
             subject = \"cooking\"\n",
        )
        .unwrap_err()
        .to_string();
        for subject in Subject::ALL {
            assert!(wrong.contains(subject.as_str()), "{wrong}");
        }
    }

    #[test]
    fn a_subject_reads_back_from_its_slug() {
        for subject in Subject::ALL {
            assert_eq!(Subject::parse(subject.as_str()), Some(subject));
        }
        assert_eq!(Subject::parse("System design"), None);
        assert_eq!(Subject::SystemDesign.name(), "System design");
        assert_eq!(Subject::DataEngineering.name(), "Data engineering");
        // The order of `ALL`, in which everything lists the subjects, is the order of the values.
        assert!(Subject::ALL.is_sorted());
    }
}
