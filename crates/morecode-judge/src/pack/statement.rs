//! The Markdown and Python files of a problem: `problem.md`, `hints.md`, `solution.md`,
//! `reference.py`, `starter.py`.

/// The text without a leading UTF-8 byte order mark, which some editors write and which would
/// otherwise hide a heading or a `class` on the first line.
pub(super) fn strip_bom(text: &str) -> &str {
    text.strip_prefix('\u{feff}').unwrap_or(text)
}

/// Tracks fenced code blocks line by line, as CommonMark does: a fence is a run of three or more
/// backticks or tildes, and it is closed only by a run of the same character at least as long,
/// with nothing after it. So a ```` ```` ```` block can show a ```` ``` ```` fence inside it.
#[derive(Default)]
struct Fences {
    open: Option<(u8, usize)>,
}

impl Fences {
    /// Whether `line` is a fence or inside a fenced block, and so cannot be a heading.
    fn is_code(&mut self, line: &str) -> bool {
        let trimmed = line.trim_start();
        let fence = trimmed
            .bytes()
            .next()
            .filter(|&c| c == b'`' || c == b'~')
            .map(|c| (c, trimmed.bytes().take_while(|&b| b == c).count()))
            .filter(|&(_, len)| len >= 3);
        match (self.open, fence) {
            (None, Some(fence)) => {
                self.open = Some(fence);
                true
            }
            (Some((c, len)), Some((c2, len2)))
                if c == c2 && len2 >= len && trimmed[len2..].trim().is_empty() =>
            {
                self.open = None;
                true
            }
            (open, _) => open.is_some(),
        }
    }
}

/// Splits `hints.md` into its hints, in order.
///
/// The file is a sequence of `## Hint 1`, `## Hint 2`, … headings, numbered from 1 without gaps,
/// each followed by a non-empty Markdown body. Nothing but blank lines may come before the first
/// heading, and no other level-2 heading may appear. Lines inside fenced code blocks are not
/// headings. The returned bodies are trimmed.
pub fn parse_hints(text: &str) -> Result<Vec<String>, String> {
    let mut hints: Vec<String> = Vec::new();
    let mut body: Option<Vec<&str>> = None;
    let mut fences = Fences::default();
    for (index, line) in strip_bom(text).lines().enumerate() {
        let number = index + 1;
        let code = fences.is_code(line);
        if !code && let Some(heading) = line.strip_prefix("## ") {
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
    for line in level_one_headings(text) {
        errors.push(format!(
            "line {line}: a level-1 heading; the title comes from meta.toml"
        ));
    }
    errors
}

/// The numbers, from 1, of the lines of `text` that are level-1 headings outside fenced code.
pub(super) fn level_one_headings(text: &str) -> Vec<usize> {
    let mut fences = Fences::default();
    (1..)
        .zip(strip_bom(text).lines())
        .filter(|&(_, line)| !fences.is_code(line) && is_level_one_heading(line))
        .map(|(number, _)| number)
        .collect()
}

/// Whether `line` is an ATX level-1 heading: up to three spaces, `#`, then a space, a tab or the
/// end of the line.
fn is_level_one_heading(line: &str) -> bool {
    let indent = line.len() - line.trim_start_matches(' ').len();
    indent <= 3
        && line[indent..]
            .strip_prefix('#')
            .is_some_and(|rest| rest.is_empty() || rest.starts_with([' ', '\t']))
}

/// Checks that Python source defines `class <class>` with a `def <method>(`. A text check only:
/// nothing is run or parsed as Python.
pub fn defines_method(source: &str, class: &str, method: &str) -> Result<(), String> {
    let source = strip_bom(source);
    let has_class = source.lines().any(|line| {
        line.strip_prefix("class ")
            .and_then(|rest| rest.trim_start().strip_prefix(class))
            .map(str::trim_start)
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

/// Whether `check.py` defines `expected(args, after, returned)`, which derives a case's expected
/// value from the reference solution's call. A text check only: a line starting, unindented, with
/// `def expected(`. A function bound any other way (assigned, imported, indented) is not seen.
pub fn defines_expected(script: &str) -> bool {
    strip_bom(script).lines().any(|line| {
        line.strip_prefix("def")
            .filter(|rest| rest.starts_with([' ', '\t']))
            .and_then(|rest| rest.trim_start().strip_prefix("expected"))
            .is_some_and(|rest| rest.trim_start().starts_with('('))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn expected_is_found_by_text_at_the_top_level_only() {
        for script in [
            "def expected(args, after, returned):\n    return 1\n",
            "x = 1\ndef  expected (a, b, c): return 1\n",
            "\u{feff}def expected(a, b, c): return 1\r\n",
        ] {
            assert!(defines_expected(script), "{script:?}");
        }
        for script in [
            "def check(args, after, returned, expected):\n    return None\n",
            "    def expected(a, b, c): return 1\n",
            "def expected_value(a, b, c): return 1\n",
            "defexpected(a, b, c)\n",
            "# def expected(a, b, c)\n",
            "expected = len\n",
        ] {
            assert!(!defines_expected(script), "{script:?}");
        }
    }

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
        assert_eq!(statement_errors("Text\n  #\tTwo Sum\n").len(), 1);
        assert!(statement_errors("#hashtag\n").is_empty());
    }

    #[test]
    fn a_bom_does_not_hide_the_first_line() {
        assert_eq!(
            statement_errors("\u{feff}# Two Sum\n\nGiven"),
            ["line 1: a level-1 heading; the title comes from meta.toml"]
        );
        assert_eq!(
            parse_hints("\u{feff}## Hint 1\nx"),
            Ok(vec!["x".to_owned()])
        );
        let source = "\u{feff}class Solution:\n    def f(self):\n        pass\n";
        assert_eq!(defines_method(source, "Solution", "f"), Ok(()));
    }

    #[test]
    fn a_longer_fence_shows_a_shorter_one() {
        // A four-backtick block showing a three-backtick fence: `## x` and `# T` inside are code.
        let text = "Intro\n\n````markdown\n```\n# T\n## x\n```\n````\n\n# Real\n";
        assert_eq!(
            statement_errors(text),
            ["line 10: a level-1 heading; the title comes from meta.toml"]
        );
        let hints = "## Hint 1\n\n````\n```\n## x\n```\n````\n\n## Hint 2\ny\n";
        let parsed = parse_hints(hints).unwrap();
        assert_eq!(parsed.len(), 2, "{parsed:?}");
        assert!(parsed[0].contains("## x"));
        // A tilde run does not close a backtick fence.
        assert!(statement_errors("```\n~~~\n# T\n```\n").is_empty());
    }

    #[test]
    fn method_is_found_by_text() {
        let source = "class Solution:\n    def twoSum(self, nums, target):\n        pass\n";
        assert_eq!(defines_method(source, "Solution", "twoSum"), Ok(()));
        assert!(defines_method(source, "Solution", "twoSumX").is_err());
        assert!(defines_method(source, "Sol", "twoSum").is_err());
        let spaced = "class Solution :\n    def twoSum (self):\n        pass\n";
        assert_eq!(defines_method(spaced, "Solution", "twoSum"), Ok(()));
        let based = "class Solution (Base):\n    def twoSum(self):\n        pass\n";
        assert_eq!(defines_method(based, "Solution", "twoSum"), Ok(()));
        assert!(
            defines_method(
                "class SolutionX:\n    def twoSum(self):\n",
                "Solution",
                "twoSum"
            )
            .is_err()
        );
    }
}
