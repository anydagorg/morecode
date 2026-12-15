//! What the CLI and the MCP server leave out while the user hides topics until a problem is
//! solved. Which problems that covers is the server's to say (`topics_hidden`).

use serde_json::{Value, json};

use crate::client::{Client, Error, path};

/// Said where a hidden topic would be.
pub const HIDDEN: &str = "topic hidden";

/// Whether the server says to hide the topics of `problem`, a row of a list or a whole one.
pub fn hidden(problem: &Value) -> bool {
    problem["topics_hidden"] == true
}

/// Takes out of `problem` what names its topics, when they are hidden.
pub fn hide(problem: &mut Value) {
    if !hidden(problem) {
        return;
    }
    if let Some(fields) = problem.as_object_mut() {
        fields.remove("topics");
        fields.remove("wiki");
        if let Some(Value::String(statement)) = fields.get_mut("statement") {
            *statement = without_wiki_links(statement);
        }
    }
}

/// `markdown` with each link to a wiki page, words and all, replaced by a note that it is there.
pub fn without_wiki_links(markdown: &str) -> String {
    let mut kept = String::with_capacity(markdown.len());
    let mut rest = markdown;
    while let Some(target) = rest.find("](wiki:") {
        let Some(end) = rest[target..].find(')') else {
            break;
        };
        let start = rest[..target].rfind('[').unwrap_or(target);
        kept.push_str(&rest[..start]);
        kept.push_str(&format!("[{HIDDEN}]"));
        rest = &rest[target + end + 1..];
    }
    kept + rest
}

/// The set `id` as the server gives it or, while the user hides topics and unless `show`, as one
/// list in the order of the problem list: its sections and its order may group it by topic.
pub fn read_set(client: &Client, id: &str, show: bool) -> Result<Value, Error> {
    let mut set = client.get(&path(&["sets", id]), &[])?;
    if !show && client.get(&path(&["settings"]), &[])?["blind"] == true {
        let listed = client.get(&path(&["problems"]), &[("set", id)])?;
        flatten(&mut set, &listed);
    }
    Ok(set)
}

/// Makes one section without a title of `set`, in the order of `listed`. A problem's number in a
/// pack's set is dropped, as it says which problems are beside it; in a set of the user's own it
/// stays, because moving a problem takes it.
fn flatten(set: &mut Value, listed: &Value) {
    let packed = !set["pack"].is_null();
    let mut problems: Vec<Value> = set["sections"]
        .as_array_mut()
        .into_iter()
        .flatten()
        .filter_map(|section| section["problems"].as_array_mut().map(std::mem::take))
        .flatten()
        .collect();
    let order: Vec<&Value> = listed
        .as_array()
        .into_iter()
        .flatten()
        .map(|problem| &problem["slug"])
        .collect();
    problems.sort_by_key(|problem| {
        let at = order.iter().position(|slug| **slug == problem["slug"]);
        at.unwrap_or(usize::MAX)
    });
    if packed {
        for problem in &mut problems {
            if let Some(fields) = problem.as_object_mut() {
                fields.remove("position");
            }
        }
    }
    set["sections"] = json!([{"title": null, "problems": problems}]);
}

/// [`hide`] for every problem in `answer`, wherever it is: a set's, a review's.
pub fn hide_all(answer: &mut Value) {
    hide(answer);
    match answer {
        Value::Array(items) => items.iter_mut().for_each(hide_all),
        Value::Object(fields) => fields.values_mut().for_each(hide_all),
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_hidden_problem_keeps_nothing_that_names_its_topics() {
        let whole = json!({
            "slug": "a", "topics": ["Trees"], "topics_hidden": true,
            "wiki": [{"slug": "trees"}],
            "statement": "A [tree](wiki:trees) and a [link](https://example.org), [b][(c)].",
            "hints": ["See [trees](wiki:trees)."],
        });
        let mut problem = whole.clone();
        hide(&mut problem);
        assert_eq!(
            problem,
            json!({
                "slug": "a", "topics_hidden": true,
                "statement": "A [topic hidden] and a [link](https://example.org), [b][(c)].",
                "hints": ["See [trees](wiki:trees)."],
            })
        );

        let mut shown = whole.clone();
        shown["topics_hidden"] = false.into();
        let before = shown.clone();
        hide(&mut shown);
        assert_eq!(shown, before);
    }

    #[test]
    fn a_wiki_link_is_replaced_wherever_it_stands() {
        for (markdown, left) in [
            ("[a](wiki:a)", "[topic hidden]"),
            (
                "[a](wiki:a) é [b](wiki:b \"B\")",
                "[topic hidden] é [topic hidden]",
            ),
            ("](wiki:a) [x]", "[topic hidden] [x]"),
            ("[a](wiki:a", "[a](wiki:a"),
            ("plain", "plain"),
        ] {
            assert_eq!(without_wiki_links(markdown), left);
        }
    }

    #[test]
    fn a_set_becomes_one_list_and_only_a_packs_loses_its_numbers() {
        let set = |pack: Value| {
            json!({
                "id": "s", "pack": pack,
                "sections": [
                    {"title": "Trees", "problems": [{"slug": "c", "position": 0}]},
                    {"title": "Graphs", "problems": [
                        {"slug": "a", "position": 1}, {"slug": "b", "position": 3},
                    ]},
                ],
            })
        };
        let listed = json!([{"slug": "a"}, {"slug": "b"}, {"slug": "c"}]);

        let mut packed = set("starter".into());
        flatten(&mut packed, &listed);
        assert_eq!(
            packed["sections"],
            json!([{"title": null, "problems": [{"slug": "a"}, {"slug": "b"}, {"slug": "c"}]}])
        );

        let mut own = set(Value::Null);
        flatten(&mut own, &listed);
        assert_eq!(
            own["sections"],
            json!([{"title": null, "problems": [
                {"slug": "a", "position": 1}, {"slug": "b", "position": 3},
                {"slug": "c", "position": 0},
            ]}])
        );
    }
}
