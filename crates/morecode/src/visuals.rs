//! A wiki page's visuals in words, for a terminal and for an agent: their captions.

use std::fmt::Write;

use morecode_judge::pack;
use serde_json::Value;

/// The Markdown of `page`, an answer of `GET /api/wiki/{slug}`, with the captions of each visual in
/// its place.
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
        } else {
            let _ = write!(words, " (cannot be shown: {})", text(&of["error"]));
        }
        words
    })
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
}
