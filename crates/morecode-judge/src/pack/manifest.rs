//! `pack.toml`: the pack's name, version, licence and where its content came from.

use serde::{Deserialize, Serialize};

/// The pack format this build reads and writes.
pub const FORMAT: u32 = 1;

/// The subject of a pack whose `pack.toml` names none, as packs made before 0.5.0 do. `validate`
/// still refuses such a pack; loading it reads it as this, so that a user's pack keeps working.
pub const DEFAULT_SUBJECT: &str = "algorithms";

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
    /// What the pack teaches, a slug (`algorithms`, `system-design`): packs with the same subject
    /// are listed together. Required; [`Manifest::subject`] reads a missing one as
    /// [`DEFAULT_SUBJECT`].
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub subject: Option<String>,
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

    /// The subject the pack teaches: the one it names, or [`DEFAULT_SUBJECT`].
    pub fn subject(&self) -> &str {
        self.subject.as_deref().unwrap_or(DEFAULT_SUBJECT)
    }

    /// Every rule this manifest breaks on its own, as reasons; empty when it is valid. A missing
    /// `subject` is not one of them: the loader reports it apart, as it leaves the pack usable.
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
        if let Some(subject) = &self.subject
            && !is_slug(subject)
        {
            errors.push(format!(
                "subject `{subject}` is not a slug (lowercase letters, digits and single hyphens)"
            ));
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
        assert_eq!(manifest.subject(), "algorithms");
        let bad = Manifest {
            format: 2,
            version: "1.0".to_owned(),
            subject: Some("System Design".to_owned()),
            problems: vec!["a".to_owned(), "b".to_owned(), "a".to_owned()],
            ..manifest.clone()
        };
        let errors = bad.errors();
        assert_eq!(errors.len(), 4, "{errors:?}");
        assert!(errors.contains(&"problems lists `a` twice".to_owned()));

        let older = Manifest {
            subject: None,
            ..manifest
        };
        assert!(older.errors().is_empty());
        assert_eq!(older.subject(), DEFAULT_SUBJECT);
        assert!(!older.to_toml().contains("subject"));
    }
}
