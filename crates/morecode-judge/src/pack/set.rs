//! `sets/<id>.toml`: a problem set a pack ships, such as the Blind 75.
//!
//! A set names problems by slug, and a slug may belong to any pack, so whether it exists is not
//! checked here: the catalog resolves the names once every pack has loaded.

use std::collections::BTreeSet;

use serde::Deserialize;

use super::manifest::is_slug;

/// A problem set as its file writes it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProblemSet {
    /// The file's name without `.toml` (`blind-75`): what the set is called everywhere.
    pub id: String,
    pub title: String,
    pub description: String,
    /// The problems in order. A set written as `problems = [...]` has one section with no title.
    pub sections: Vec<SetSection>,
}

/// One part of a set.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SetSection {
    /// `None` only for the one section of a set with no sections.
    pub title: Option<String>,
    /// Slugs, in order.
    pub problems: Vec<String>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct File {
    title: String,
    description: String,
    problems: Option<Vec<String>>,
    sections: Option<Vec<Section>>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Section {
    title: String,
    problems: Vec<String>,
}

/// Whether `id` has the form of the ids of the user's own sets (`my-7`), which a pack may
/// therefore not use.
pub fn is_own_set_id(id: &str) -> bool {
    id.strip_prefix(OWN_SET_PREFIX)
        .is_some_and(|number| !number.is_empty() && number.bytes().all(|b| b.is_ascii_digit()))
}

/// What the ids of the user's own sets start with, before their number.
pub const OWN_SET_PREFIX: &str = "my-";

impl ProblemSet {
    /// The set in `text`, the contents of `sets/<id>.toml`. Fails with a TOML error.
    pub(super) fn parse(id: &str, text: &str) -> Result<Self, toml::de::Error> {
        let file: File = toml::from_str(text)?;
        let sections = match (file.problems, file.sections) {
            (Some(_), Some(_)) => {
                return Err(serde::de::Error::custom(
                    "give `problems` or `[[sections]]`, not both",
                ));
            }
            (Some(problems), None) => vec![SetSection {
                title: None,
                problems,
            }],
            (None, Some(sections)) => sections
                .into_iter()
                .map(|section| SetSection {
                    title: Some(section.title),
                    problems: section.problems,
                })
                .collect(),
            (None, None) => {
                return Err(serde::de::Error::custom(
                    "a set needs `problems` or `[[sections]]`",
                ));
            }
        };
        Ok(Self {
            id: id.to_owned(),
            title: file.title,
            description: file.description,
            sections,
        })
    }

    /// Every rule this set breaks, as reasons; empty when it is valid.
    pub(super) fn errors(&self) -> Vec<String> {
        let mut errors = Vec::new();
        if !is_slug(&self.id) {
            errors.push(
                "the file name is not a slug (lowercase letters, digits and single hyphens)"
                    .to_owned(),
            );
        } else if is_own_set_id(&self.id) {
            errors.push(format!(
                "the id `{}` is kept for the user's own sets; rename the file",
                self.id
            ));
        }
        if self.title.trim().is_empty() {
            errors.push("title is empty".to_owned());
        }
        if self.sections.is_empty() {
            errors.push("sections is empty".to_owned());
        }
        let mut seen = BTreeSet::new();
        for section in &self.sections {
            if section
                .title
                .as_deref()
                .is_some_and(|t| t.trim().is_empty())
            {
                errors.push("a section's title is empty".to_owned());
            }
            if section.problems.is_empty() {
                errors.push(match &section.title {
                    Some(title) => format!("the section `{title}` has no problems"),
                    None => "problems is empty".to_owned(),
                });
            }
            for slug in &section.problems {
                if !is_slug(slug) {
                    errors.push(format!("`{slug}` is not a slug"));
                } else if !seen.insert(slug) {
                    errors.push(format!("lists `{slug}` twice"));
                }
            }
        }
        errors
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn check(id: &str, text: &str) -> Vec<String> {
        match ProblemSet::parse(id, text) {
            Ok(set) => set.errors(),
            Err(error) => vec![error.message().to_owned()],
        }
    }

    #[test]
    fn a_flat_set_is_one_section_without_a_title() {
        let set = ProblemSet::parse(
            "easy-ones",
            "title = \"Easy ones\"\ndescription = \"\"\nproblems = [\"two-sum\", \"3sum\"]\n",
        )
        .unwrap();
        assert_eq!(set.errors(), Vec::<String>::new());
        assert_eq!(set.sections.len(), 1);
        assert_eq!(set.sections[0].title, None);
        assert_eq!(set.sections[0].problems, ["two-sum", "3sum"]);
    }

    #[test]
    fn sections_keep_their_titles_and_order() {
        let set = ProblemSet::parse(
            "blind",
            "title = \"B\"\ndescription = \"d\"\n\
             [[sections]]\ntitle = \"One\"\nproblems = [\"b\"]\n\
             [[sections]]\ntitle = \"Two\"\nproblems = [\"a\"]\n",
        )
        .unwrap();
        assert_eq!(set.errors(), Vec::<String>::new());
        let titles: Vec<_> = set.sections.iter().map(|s| s.title.as_deref()).collect();
        assert_eq!(titles, [Some("One"), Some("Two")]);
    }

    #[test]
    fn what_a_set_may_not_do() {
        let head = "title = \"T\"\ndescription = \"d\"\n";
        let twice = format!(
            "{head}[[sections]]\ntitle = \"a\"\nproblems = [\"x\"]\n\
             [[sections]]\ntitle = \"b\"\nproblems = [\"x\"]\n"
        );
        assert_eq!(check("s", &twice), ["lists `x` twice"]);
        for (id, text, reason) in [
            ("s", head.to_owned(), "a set needs"),
            (
                "s",
                format!("{head}problems = [\"x\"]\nsections = []\n"),
                "not both",
            ),
            ("s", format!("{head}problems = []\n"), "problems is empty"),
            ("s", format!("{head}sections = []\n"), "sections is empty"),
            (
                "s",
                format!("{head}problems = [\"x\"]\nauthor = \"me\"\n"),
                "unknown field",
            ),
            (
                "s",
                "title = \"T\"\nproblems = [\"x\"]\n".to_owned(),
                "description",
            ),
            (
                "s",
                format!("{head}problems = [\"Not A Slug\"]\n"),
                "not a slug",
            ),
            ("Bad", format!("{head}problems = [\"x\"]\n"), "file name"),
            ("my-3", format!("{head}problems = [\"x\"]\n"), "own sets"),
        ] {
            let errors = check(id, &text);
            assert!(
                errors.iter().any(|e| e.contains(reason)),
                "{id} {text:?}: {errors:?}"
            );
        }
        // Only the exact form of an own set's id is kept.
        assert!(check("my-favourites", &format!("{head}problems = [\"x\"]\n")).is_empty());
    }
}
