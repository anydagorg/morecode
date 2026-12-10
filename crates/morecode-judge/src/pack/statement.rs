//! The Markdown and Python files of a problem: `problem.md`, `hints.md`, `solution.md`,
//! `reference.py`, `starter.py`.

/// Splits `hints.md` into its hints, in order.
///
/// The file is a sequence of `## Hint 1`, `## Hint 2`, … headings, numbered from 1 without gaps,
/// each followed by a non-empty Markdown body. Nothing but blank lines may come before the first
/// heading, and no other level-2 heading may appear. Lines inside fenced code blocks are not
/// headings. The returned bodies are trimmed.
pub fn parse_hints(text: &str) -> Result<Vec<String>, String> {
    let mut hints: Vec<String> = Vec::new();
    let mut body: Option<Vec<&str>> = None;
    let mut in_fence = false;
    for (index, line) in text.lines().enumerate() {
        let number = index + 1;
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_fence = !in_fence;
        }
        if !in_fence && let Some(heading) = line.strip_prefix("## ") {
            let n = heading
                .trim()
                .strip_prefix("Hint ")
                .and_then(|n| n.parse::<usize>().ok())
                .ok_or_else(|| format!("line {number}: `{line}` is not a `## Hint N` heading"))?;
            if let Some(lines) = body.take() {
                hints.push(finish(lines, hints.len() + 1)?);
            }
            if n != hints.len() + 1 {
                return Err(format!(
                    "line {number}: `## Hint {n}` should be `## Hint {}`",
                    hints.len() + 1
                ));
            }
            body = Some(Vec::new());
        } else if let Some(lines) = body.as_mut() {
            lines.push(line);
        } else if !line.trim().is_empty() {
            return Err(format!(
                "line {number}: text before the first `## Hint 1` heading"
            ));
        }
    }
    if let Some(lines) = body {
        hints.push(finish(lines, hints.len() + 1)?);
    }
    if hints.is_empty() {
        return Err("no `## Hint 1` heading".to_owned());
    }
    Ok(hints)
}

fn finish(lines: Vec<&str>, n: usize) -> Result<String, String> {
    let body = lines.join("\n").trim().to_owned();
    if body.is_empty() {
        Err(format!("hint {n} is empty"))
    } else {
        Ok(body)
    }
}

/// Checks `problem.md`: non-empty, and no level-1 heading, since the title comes from
/// `meta.toml`.
pub fn statement_errors(text: &str) -> Vec<String> {
    let mut errors = Vec::new();
    if text.trim().is_empty() {
        errors.push("is empty".to_owned());
    }
    let mut in_fence = false;
    for (index, line) in text.lines().enumerate() {
        let trimmed = line.trim_start();
        if trimmed.starts_with("```") || trimmed.starts_with("~~~") {
            in_fence = !in_fence;
        }
        if !in_fence && line.starts_with("# ") {
            errors.push(format!(
                "line {}: a level-1 heading; the title comes from meta.toml",
                index + 1
            ));
        }
    }
    errors
}

/// Checks that Python source defines `class <class>` with a `def <method>(`. A text check only:
/// nothing is run or parsed as Python.
pub fn defines_method(source: &str, class: &str, method: &str) -> Result<(), String> {
    let has_class = source.lines().any(|line| {
        line.strip_prefix("class ")
            .and_then(|rest| rest.trim_start().strip_prefix(class))
            .is_some_and(|rest| rest.starts_with(':') || rest.starts_with('('))
    });
    if !has_class {
        return Err(format!("does not define `class {class}`"));
    }
    let has_method = source.lines().any(|line| {
        line.trim_start()
            .strip_prefix("def ")
            .and_then(|rest| rest.trim_start().strip_prefix(method))
            .is_some_and(|rest| rest.trim_start().starts_with('('))
    });
    if !has_method {
        return Err(format!("does not define `def {method}(`"));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hints_split_on_numbered_headings() {
        let text =
            "\n## Hint 1\n\nUse a map.\n\n## Hint 2\n\nStore each\n```\n## not a heading\n```\n";
        assert_eq!(
            parse_hints(text),
            Ok(vec![
                "Use a map.".to_owned(),
                "Store each\n```\n## not a heading\n```".to_owned()
            ])
        );
    }

    #[test]
    fn hints_reject_gaps_strays_and_empties() {
        assert!(
            parse_hints("## Hint 2\nx")
                .unwrap_err()
                .contains("should be `## Hint 1`")
        );
        assert!(
            parse_hints("intro\n## Hint 1\nx")
                .unwrap_err()
                .contains("before the first")
        );
        assert!(
            parse_hints("## Hint 1\n\n## Hint 2\nx")
                .unwrap_err()
                .contains("hint 1 is empty")
        );
        assert!(
            parse_hints("## Tip\nx")
                .unwrap_err()
                .contains("not a `## Hint N`")
        );
        assert!(parse_hints("").is_err());
    }

    #[test]
    fn statement_has_no_title() {
        assert!(statement_errors("Given an array…\n\n## Examples\n").is_empty());
        assert_eq!(statement_errors("# Two Sum\n\nGiven").len(), 1);
        assert_eq!(statement_errors("  \n").len(), 1);
    }

    #[test]
    fn method_is_found_by_text() {
        let source = "class Solution:\n    def twoSum(self, nums, target):\n        pass\n";
        assert_eq!(defines_method(source, "Solution", "twoSum"), Ok(()));
        assert!(defines_method(source, "Solution", "twoSumX").is_err());
        assert!(defines_method(source, "Sol", "twoSum").is_err());
    }
}
