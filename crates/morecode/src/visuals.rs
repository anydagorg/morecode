//! A wiki page's visuals in words, for a terminal and for an agent: their captions, and what is
//! written in the drawings of a system.

use std::fmt::Write;

use morecode_judge::pack;
use serde_json::Value;

/// The Markdown of `page`, an answer of `GET /api/wiki/{slug}`, with the captions of each visual in
/// its place, and the words of a drawing.
pub fn page_markdown(page: &Value) -> String {
    let text = |value: &Value| value.as_str().unwrap_or_default().to_owned();
    pack::replace_visuals(&text(&page["markdown"]), |shown| {
        let of = &page["visuals"][&shown.path];
        let mut words = format!("**{}**", shown.label);
        if let Some(steps) = of["visual"]["steps"].as_array() {
            let _ = writeln!(words, " (an animation, {} steps)", steps.len());
            for (n, step) in (1..).zip(steps) {
                let _ = write!(words, "\n{n}. {}", text(&step["say"]));
            }
        } else if let Some(caption) = of["visual"]["caption"].as_str() {
            let _ = write!(words, " (a drawing)\n\n{caption}");
            let columns = of["visual"]["columns"].as_array();
            let lines: Vec<String> = columns
                .into_iter()
                .flatten()
                .map(column_words)
                .filter(|line| !line.is_empty())
                .collect();
            if !lines.is_empty() {
                let _ = write!(words, "\n\n- {}", lines.join("\n- "));
            }
        } else {
            let _ = write!(words, " (cannot be shown: {})", text(&of["error"]));
        }
        words
    })
}

/// What is not empty of `all`, once each, with `between` two of them.
fn joined(all: impl IntoIterator<Item = String>, between: &str) -> String {
    let mut kept: Vec<String> = Vec::new();
    for one in all {
        if !one.is_empty() && !kept.contains(&one) {
            kept.push(one);
        }
    }
    kept.join(between)
}

/// A column of a drawing: its title, what its pictures say, and its note. Nothing when its pictures
/// are of an algorithm, whose caption says what they show. `ui/src/screens/wiki/visual/words.ts`
/// says the same to a screen reader.
fn column_words(column: &Value) -> String {
    let text = |value: &Value| value.as_str().unwrap_or_default().to_owned();
    let said = joined(items(&column["pictures"]).map(picture_words), "; ");
    let note = text(&column["note"]);
    if said.is_empty() && note.is_empty() {
        return String::new();
    }
    let title = text(&column["title"]);
    let title = if title.is_empty() {
        title
    } else {
        format!("**{title}**")
    };
    joined([title, said, note], ". ")
}

fn items(of: &Value) -> impl Iterator<Item = &Value> {
    of.as_array().into_iter().flatten()
}

/// The grids of a matrix, each with its size, the names of its columns and, where the numbers are
/// written, its rows, and the signs between them: `image (6 × 6): 0 9 | 9 0 × filter (3 × 3): …`.
/// `words.ts` says the same to a screen reader.
fn matrix_words(picture: &Value) -> String {
    let text = |value: &Value| value.as_str().unwrap_or_default().to_owned();
    let names = |value: &Value| items(value).map(text).collect::<Vec<_>>();
    let signs: Vec<String> = items(&picture["signs"]).map(text).collect();
    let mut words = String::new();
    for (n, grid) in items(&picture["grids"]).enumerate() {
        if let Some(sign) = n.checked_sub(1).and_then(|n| signs.get(n)) {
            words.push_str(&format!(" {sign} "));
        }
        let rows: Vec<&Value> = items(&grid["cells"]).collect();
        let columns = rows.first().map_or(0, |row| items(row).count());
        let title = text(&grid["title"]);
        let title = if title.is_empty() { "grid" } else { &title };
        words.push_str(&format!("{title} ({} × {columns})", rows.len()));
        let (row_names, col_names) = (names(&grid["rows"]), names(&grid["cols"]));
        let written = rows
            .iter()
            .any(|row| items(row).any(|cell| cell["text"].is_string()));
        if !col_names.is_empty() {
            let both = if row_names == col_names {
                "rows and "
            } else {
                ""
            };
            words.push_str(&format!(", {both}columns {}", col_names.join(", ")));
        }
        if !row_names.is_empty() && row_names != col_names && !written {
            words.push_str(&format!(", rows {}", row_names.join(", ")));
        }
        if written {
            let line = |(i, row): (usize, &&Value)| {
                let cells: Vec<String> = items(row)
                    .map(|cell| match cell["text"].as_str() {
                        _ if cell.is_null() => "hidden".to_owned(),
                        Some(number) => number.to_owned(),
                        None => "blank".to_owned(),
                    })
                    .collect();
                match row_names.get(i) {
                    Some(name) => format!("{name}: {}", cells.join(" ")),
                    None => cells.join(" "),
                }
            };
            let lines: Vec<String> = rows.iter().enumerate().map(line).collect();
            words.push_str(&format!(": {}", lines.join(" | ")));
        }
    }
    words
}

fn picture_words(picture: &Value) -> String {
    let text = |value: &Value| value.as_str().unwrap_or_default().to_owned();
    let pair =
        |of: &Value, name: &str, value: &str| joined([text(&of[name]), text(&of[value])], ": ");
    match picture["kind"].as_str() {
        Some("scene") => {
            let parts = items(&picture["parts"]).map(|part| pair(part, "name", "note"));
            let wires = items(&picture["wires"]).map(|wire| text(&wire["label"]));
            joined(parts.chain(wires), "; ")
        }
        Some("bars") => joined(
            items(&picture["bars"]).map(|bar| pair(bar, "name", "text")),
            "; ",
        ),
        Some("records") => {
            let row = |row: &Value| items(row).map(text).collect::<Vec<_>>().join(", ");
            let rows = std::iter::once(&picture["cols"]).chain(items(&picture["rows"]));
            joined(rows.map(row), "; ")
        }
        Some("curves") => {
            let number = |value: &Value| value.as_f64().unwrap_or_default();
            let line = |line: &Value| {
                let end = items(&line["points"]).last().unwrap_or(&Value::Null);
                let along = |axis: &str, at: &str| {
                    format!("{} {}", number(&end[at]), text(&picture[axis]["name"]))
                };
                let (up, across) = (along("up", "y"), along("across", "x"));
                format!("{}: {up} at {across}", text(&line["name"]))
            };
            joined(items(&picture["lines"]).map(line), "; ")
        }
        Some("matrix") => matrix_words(picture),
        Some("plot") => {
            let shapes = ["circles", "squares", "triangles"];
            let groups = items(&picture["groups"])
                .zip(shapes)
                .map(|(group, shape)| format!("{} ({shape})", text(group)));
            let names = items(&picture["lines"]).map(|line| text(&line["name"]));
            let labels = items(&picture["points"]).map(|point| text(&point["label"]));
            let axes = format!(
                "{} against {}",
                text(&picture["up"]["name"]),
                text(&picture["across"]["name"])
            );
            joined(
                std::iter::once(axes)
                    .chain(groups)
                    .chain(names)
                    .chain(labels),
                "; ",
            )
        }
        Some("ring") => {
            let hidden: Vec<&Value> = items(&picture["hidden"]).collect();
            let there = items(&picture["nodes"]).filter(|node| !hidden.contains(&&node["id"]));
            let nodes = there.map(|node| format!("{} at {}", text(&node["name"]), node["at"]));
            let middle = joined([text(&picture["title"]), text(&picture["note"])], ", ");
            joined(std::iter::once(middle).chain(nodes), "; ")
        }
        _ => String::new(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn captions_take_the_place_of_what_is_drawn() {
        let page = json!({
            "markdown": "Before.\n\n![A walk](v/a.json)\n\n![Two](v/b.json)\n\n![C](v/c.json)\n\n\
                         ![p](p.png)",
            "visuals": {
                "v/a.json": {"visual": {"steps": [{"say": "Take `a`."}, {"say": "Done."}]}},
                "v/b.json": {"visual": {"caption": "Left and right."}},
                "v/c.json": {"visual": null, "error": "missing"},
            },
        });
        assert_eq!(
            page_markdown(&page),
            "Before.\n\n**A walk** (an animation, 2 steps)\n\n1. Take `a`.\n2. Done.\n\n\
             **Two** (a drawing)\n\nLeft and right.\n\n**C** (cannot be shown: missing)\n\n\
             ![p](p.png)"
        );
    }

    #[test]
    fn what_is_written_in_a_drawing_of_a_system_is_said() {
        let page = json!({
            "markdown": "![Two](v/a.json)",
            "visuals": {"v/a.json": {"visual": {"caption": "Look.", "columns": [
                {"title": "One", "note": "It is **fast**.", "pictures": [{
                    "kind": "scene",
                    "parts": [{"name": "Cache", "note": "1 ms"}, {"note": "copy"}, {"note": "copy"}],
                    "wires": [{"label": "read"}, {"label": null}],
                }]},
                {"title": "Two", "pictures": [
                    {"kind": "bars", "bars": [{"name": "Disk", "text": "9 ms"}]},
                    {"kind": "records", "cols": ["key", "read"], "rows": [["a", "1"], ["b", "1"]]},
                    {"kind": "ring", "title": "key 10", "note": "goes to 2", "hidden": ["c"], "nodes": [
                        {"id": "a", "name": "1", "at": 0},
                        {"id": "b", "name": "2", "at": 25},
                        {"id": "c", "name": "3", "at": 50},
                    ]},
                ]},
                {"title": "Costs", "pictures": [{
                    "kind": "curves",
                    "across": {"name": "items", "most": 20.0},
                    "up": {"name": "steps", "most": 100.0},
                    "lines": [
                        {"name": "O(n²)", "points": [{"x": 0.0, "y": 0.0}, {"x": 10.0, "y": 100.0}]},
                        {"name": "O(n)", "points": [{"x": 0.0, "y": 0.0}, {"x": 20.0, "y": 20.0}]},
                    ],
                }]},
                {"title": "Sides", "pictures": [{
                    "kind": "plot",
                    "across": {"name": "size", "from": 0.0, "to": 10.0},
                    "up": {"name": "price", "from": -1.0, "to": 5.0},
                    "groups": ["spam", "ham"],
                    "points": [
                        {"x": 1.0, "y": 2.0, "group": "spam", "label": null},
                        {"x": 2.0, "y": 3.0, "group": "ham", "label": "king"},
                    ],
                    "lines": [{"points": [], "name": "fit"}, {"points": [], "name": null}],
                }]},
                {"title": "Weights", "pictures": [{
                    "kind": "matrix",
                    "signs": ["="],
                    "grids": [
                        {"title": "weights", "rows": ["a", "b"], "cols": ["a", "b"], "cells": [
                            [{"shade": 1.0, "text": "1"}, null],
                            [{"shade": 0.4, "text": "0.4"}, {"shade": 0.6, "text": "0.6"}],
                        ]},
                        {"rows": [], "cols": ["x", "y"], "cells": [
                            [{"shade": 0.0, "text": null}, {"shade": 1.0, "text": null}],
                        ]},
                    ],
                }]},
                {"title": "Three", "pictures": [{"kind": "array", "cells": ["1"]}]},
            ]}}},
        });
        assert_eq!(
            page_markdown(&page),
            "**Two** (a drawing)\n\nLook.\n\n\
             - **One**. Cache: 1 ms; copy; read. It is **fast**.\n\
             - **Two**. Disk: 9 ms; key, read; a, 1; b, 1; key 10, goes to 2; 1 at 0; \
             2 at 25\n\
             - **Costs**. O(n²): 100 steps at 10 items; O(n): 20 steps at 20 items\n\
             - **Sides**. price against size; spam (circles); ham (squares); fit; king\n\
             - **Weights**. weights (2 × 2), rows and columns a, b: a: 1 hidden | b: 0.4 0.6 \
             = grid (1 × 2), columns x, y"
        );
    }
}
