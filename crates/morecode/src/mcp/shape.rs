//! The routes' answers cut down to what is worth a model's context.

use serde_json::{Value, json};

/// A value longer than this, in bytes of text, is cut: one large test case would otherwise fill
/// the context.
const LONG: usize = 2000;

/// What is kept of the end of a cut value: a traceback says what happened in its last lines.
const TAIL: usize = 500;

fn shorten(value: &mut Value) {
    let text = match &*value {
        Value::String(text) => text.clone(),
        other => other.to_string(),
    };
    if text.len() <= LONG {
        return;
    }
    let head = text.floor_char_boundary(LONG - TAIL);
    let tail = text.ceil_char_boundary(text.len() - TAIL);
    *value = format!(
        "{} […cut, {} characters in all…] {}",
        &text[..head],
        text.chars().count(),
        &text[tail..]
    )
    .into();
}

/// Cuts the long fields of one case, of a run or the user's own; `input` argument by argument.
pub fn long_fields(case: &mut Value) {
    let Some(fields) = case.as_object_mut() else {
        return;
    };
    for (name, value) in fields {
        match (name.as_str(), value) {
            ("input", Value::Array(arguments)) => arguments.iter_mut().for_each(shorten),
            ("input" | "expected" | "output" | "stdout" | "stderr" | "message", value) => {
                shorten(value);
            }
            _ => {}
        }
    }
}

/// A judged case: one that passed keeps only what says so and what it printed.
fn case(case: &mut Value) {
    if let Some(fields) = case.as_object_mut() {
        fields.remove("event");
        if fields.get("verdict").is_some_and(|it| it == "accepted") {
            fields.retain(|name, value| match name.as_str() {
                "index" | "name" | "verdict" | "time_ns" => true,
                "stdout" | "stderr" => value.as_str().is_some_and(|text| !text.is_empty()),
                _ => false,
            });
        }
    }
    long_fields(case);
}

/// A finished Run or Submit. A Submit has too many cases to list the ones that passed, which
/// `finished.passed` counts.
pub fn judged(queued: &Value, cases: Vec<Value>, mut finished: Value, submit: bool) -> Value {
    let mut cases: Vec<Value> = cases
        .into_iter()
        .filter(|case| !submit || case["verdict"] != "accepted")
        .collect();
    cases.iter_mut().for_each(case);
    if let Some(fields) = finished.as_object_mut() {
        fields.remove("event");
        for name in ["error", "stdout", "stderr"] {
            if let Some(value) = fields.get_mut(name) {
                shorten(value);
            }
        }
    }
    let mut result = queued.clone();
    result["cases"] = cases.into();
    result["finished"] = finished;
    result
}

/// One recorded submission: the code whole, the cases as a run's.
pub fn submission(mut submission: Value) -> Value {
    if let Some(cases) = submission["cases"].as_array_mut() {
        cases.iter_mut().for_each(case);
    }
    submission
}

/// Without the problems that nothing has happened to; the counts still cover them.
pub fn progress(mut progress: Value) -> Value {
    if let Some(problems) = progress["problems"].as_array_mut() {
        problems.retain(|problem| {
            problem["status"] != "todo"
                || problem["starred"] == true
                || problem["time_spent_seconds"] != 0
        });
    }
    progress
}

/// The line and column, from 1, of an offset in UTF-16 code units, which is how lint counts.
fn position(code: &str, offset: u64) -> (u64, u64) {
    let (mut units, mut line, mut column) = (0, 1, 1);
    for character in code.chars() {
        if units >= offset {
            break;
        }
        units += character.len_utf16() as u64;
        if character == '\n' {
            line += 1;
            column = 1;
        } else {
            column += 1;
        }
    }
    (line, column)
}

/// Lint's diagnostics, each also saying the line and column it starts at.
pub fn lint(code: &str, mut answer: Value) -> Value {
    for diagnostic in answer["diagnostics"].as_array_mut().into_iter().flatten() {
        if let Some(from) = diagnostic["span"]["from"].as_u64() {
            let (line, column) = position(code, from);
            diagnostic["line"] = json!(line);
            diagnostic["column"] = json!(column);
        }
    }
    answer
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_short_value_is_left_alone_and_a_long_one_keeps_both_ends() {
        let mut short = json!([1, 2]);
        shorten(&mut short);
        assert_eq!(short, json!([1, 2]));

        // Two bytes each, so a cut must not split one.
        let mut long = json!(format!("<{}>", "é".repeat(LONG)));
        shorten(&mut long);
        let text = long.as_str().unwrap();
        assert!(text.len() < LONG + 100, "{}", text.len());
        assert!(text.starts_with("<é") && text.ends_with("é>"), "{text}");
        assert!(text.contains("2002 characters in all"), "{text}");
    }

    #[test]
    fn a_submit_lists_only_what_did_not_pass() {
        let queued = json!({"id": 3, "total": 2, "skipped": []});
        let cases = vec![
            json!({"event": "case", "index": 0, "verdict": "accepted", "input": [1],
                   "stdout": "", "stderr": ""}),
            json!({"event": "case", "index": 1, "verdict": "wrong_answer",
                   "input": [vec![7; LONG], 9], "output": [0]}),
        ];
        let finished = json!({"event": "finished", "verdict": "wrong_answer", "passed": 1});

        let submitted = judged(&queued, cases.clone(), finished.clone(), true);
        assert_eq!(submitted["cases"].as_array().unwrap().len(), 1);
        assert_eq!(submitted["cases"][0]["index"], 1);
        // The arguments stay apart, and only the long one is cut.
        assert!(submitted["cases"][0]["input"][0].is_string());
        assert_eq!(submitted["cases"][0]["input"][1], 9);
        assert_eq!(
            submitted["finished"],
            json!({"verdict": "wrong_answer", "passed": 1})
        );

        let ran = judged(&queued, cases, finished, false);
        assert_eq!(ran["cases"][0], json!({"index": 0, "verdict": "accepted"}));
        assert_eq!(ran["id"], 3);
    }

    #[test]
    fn a_passing_case_keeps_what_it_printed() {
        let mut passed =
            json!({"verdict": "accepted", "output": 1, "stdout": "here\n", "stderr": ""});
        case(&mut passed);
        assert_eq!(passed, json!({"verdict": "accepted", "stdout": "here\n"}));
    }

    #[test]
    fn progress_leaves_out_the_untouched() {
        let problem = |slug: &str, status: &str, starred: bool, seconds: u64| json!({"slug": slug, "status": status, "starred": starred, "time_spent_seconds": seconds});
        let all = json!({"solved": 1, "todo": 3, "problems": [
            problem("a", "todo", false, 0),
            problem("b", "solved", false, 0),
            problem("c", "todo", true, 0),
            problem("d", "todo", false, 5),
        ]});

        let kept = progress(all);

        let slugs: Vec<&str> = kept["problems"]
            .as_array()
            .unwrap()
            .iter()
            .map(|problem| problem["slug"].as_str().unwrap())
            .collect();
        assert_eq!(slugs, ["b", "c", "d"]);
        assert_eq!(kept["todo"], 3);
    }

    #[test]
    fn lint_offsets_count_utf16_units() {
        // `𝑥` is one character and two code units.
        let code = "a = '𝑥'\nimport os\n";
        assert_eq!(position(code, 0), (1, 1));
        assert_eq!(position(code, 7), (1, 7));
        assert_eq!(position(code, 16), (2, 8));

        let answer = lint(
            code,
            json!({"diagnostics": [{"span": {"from": 16, "to": 18}}]}),
        );
        assert_eq!(answer["diagnostics"][0]["line"], 2);
        assert_eq!(answer["diagnostics"][0]["column"], 8);
    }
}
