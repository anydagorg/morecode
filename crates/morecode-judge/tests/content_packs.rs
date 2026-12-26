//! Every bundled content pack (each directory of `packs/` but `starter`, which
//! `scripts/check-starter.py` covers until the judge runs packs) is valid, and each of its
//! reference solutions passes every one of its cases through the harness and the checkers.
//! The wiki pages of every bundled pack are checked too: their Python compiles, each has its example as
//! code that gives the result it shows, and the pages of each topic that is written as an overview and
//! its techniques have visuals, and templates that solve a bundled problem.
//!
//! The references are the pack's own, trusted code, so they run without a sandbox, with the
//! bundled Python (`scripts/fetch-runtime.sh`). How the cases are built is in
//! `docs/architecture/content.md`, "Building packs".

use std::collections::{BTreeMap, BTreeSet};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::Duration;

use morecode_judge::check::{CheckJob, CheckRun, CheckRunner, Observed, Verdict, check};
use morecode_judge::harness::{Harness, Outcome, RunOptions, run};
use morecode_judge::pack::{self, Difficulty, Problem, Subject, WikiPage, visual_references};
use morecode_judge::runtime::Runtime;
use pulldown_cmark::{CodeBlockKind, Event, Parser, Tag, TagEnd};
use serde_json::Value as Json;

/// Every directory of `packs/`, by name.
fn all_packs() -> Vec<PathBuf> {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../packs");
    let mut packs: Vec<PathBuf> = std::fs::read_dir(&root)
        .expect("the repository's packs/")
        .map(|entry| entry.expect("a packs/ entry").path())
        .filter(|path| path.is_dir())
        .collect();
    packs.sort();
    packs
}

/// The packs whose references are run here: all but `starter`.
fn content_packs() -> Vec<PathBuf> {
    let mut packs = all_packs();
    packs.retain(|path| !path.ends_with("starter"));
    packs
}

/// The bundled Python, run directly, for `check.py`.
struct Unsandboxed;

impl CheckRunner for Unsandboxed {
    fn run(&self, job: &CheckJob) -> io::Result<CheckRun> {
        let python = Runtime::resolve().map_err(io::Error::other)?.python();
        let dir = tempfile::tempdir()?;
        for (name, contents) in &job.files {
            std::fs::write(dir.path().join(name), contents)?;
        }
        // The shell makes file descriptor 3 the pipe we read, and sends prints elsewhere.
        let mut child = Command::new("/bin/sh")
            .args(["-c", r#"exec "$@" 3>&1 1>&2"#, "sh"])
            .arg(python)
            .args(&job.args)
            .current_dir(dir.path())
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()?;
        child
            .stdin
            .take()
            .expect("stdin is piped")
            .write_all(&job.stdin)?;
        let output = child.wait_with_output()?;
        Ok(CheckRun {
            results: output.stdout,
            exit: if output.status.success() {
                Ok(())
            } else {
                Err(output.status.to_string())
            },
        })
    }
}

/// What is wrong when `problem`'s reference runs on its cases, one line per finding.
fn run_reference(runtime: &Runtime, problem: &Problem) -> Vec<String> {
    let slug = &problem.slug;
    let harness = Harness::for_problem(&problem.meta);
    let dir = tempfile::tempdir().expect("a temporary directory");
    let args = problem.cases.iter().map(|case| case.args.as_slice());
    harness
        .prepare(dir.path(), &problem.reference, args)
        .expect("the harness's files");
    let options = RunOptions {
        timeout: Some(Duration::from_secs(300)),
        ..RunOptions::default()
    };
    let output = run(Harness::command(runtime, dir.path()), options).expect("the harness runs");
    let report = match output.report() {
        Ok(report) => report,
        Err(error) => return vec![format!("{slug}: {error}: {}", output.stderr.text)],
    };
    if let Some(error) = report.error {
        return vec![format!("{slug}: the run failed: {error:?}")];
    }
    let mut failures = Vec::new();
    if report.cases.len() != problem.cases.len() {
        failures.push(format!(
            "{slug}: {} results for {} cases",
            report.cases.len(),
            problem.cases.len()
        ));
    }
    for (result, case) in report.cases.iter().zip(&problem.cases) {
        let n = result.case + 1;
        let (output, after) = match &result.outcome {
            Outcome::Ok {
                rejected: Some(why),
                ..
            } => {
                failures.push(format!("{slug}: case {n}: the harness rejected it: {why}"));
                continue;
            }
            Outcome::Ok { output, after, .. } => (output, after.as_deref().unwrap_or(&[])),
            Outcome::Exception(error) => {
                failures.push(format!("{slug}: case {n} raised {error:?}"));
                continue;
            }
        };
        match check(problem, case, Observed { output, after }, &Unsandboxed) {
            Ok(Verdict::Pass) => {}
            Ok(Verdict::Fail(why)) => failures.push(format!("{slug}: case {n}: {why}")),
            Err(error) => failures.push(format!("{slug}: case {n}: {error}")),
        }
    }
    failures
}

#[test]
fn every_content_pack_is_valid() {
    for dir in content_packs() {
        let diagnostics = pack::validate(&dir);
        assert!(
            diagnostics.is_empty(),
            "{}: {diagnostics:#?}",
            dir.display()
        );
    }
}

#[test]
fn every_reference_passes_every_case_through_the_harness() {
    let runtime = Runtime::resolve().expect("the bundled runtime: run scripts/fetch-runtime.sh");
    let mut failures = Vec::new();
    let mut cases = 0;
    for dir in content_packs() {
        let pack = pack::load(&dir).unwrap_or_else(|d| panic!("{}: {d:#?}", dir.display()));
        for problem in &pack.problems {
            assert!(!problem.cases.is_empty(), "{}: no cases", problem.slug);
            cases += problem.cases.len();
            failures.extend(run_reference(&runtime, problem));
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
    assert!(cases > 0, "no content pack has a case");
}

/// The test above can fail: a reference that is wrong on one case is caught, by case number.
#[test]
fn a_wrong_expected_value_is_caught() {
    let runtime = Runtime::resolve().expect("the bundled runtime: run scripts/fetch-runtime.sh");
    // A pack of lessons has no problems, so it is the first problem of any pack.
    let mut problem = content_packs()
        .iter()
        .flat_map(|dir| {
            let pack = pack::load(dir).unwrap_or_else(|d| panic!("{}: {d:#?}", dir.display()));
            pack.problems
        })
        .next()
        .expect("a content pack with a problem");
    let wrong = &mut problem.cases[0].expected;
    *wrong = match wrong {
        Json::Bool(b) => Json::Bool(!*b),
        Json::Number(n) => Json::from(n.as_i64().unwrap_or(0) + 1),
        _ => Json::Array(vec![Json::from("not the answer")]),
    };
    let failures = run_reference(&runtime, &problem);
    assert_eq!(failures.len(), 1, "{failures:#?}");
    assert!(failures[0].contains("case 1:"), "{failures:#?}");
}

/// Without `check.py`'s `expected`, a custom case saved with no expected value is refused.
#[test]
fn every_custom_check_derives_expected() {
    let mut missing = Vec::new();
    for dir in all_packs() {
        let pack = pack::load(&dir).unwrap_or_else(|d| panic!("{}: {d:#?}", dir.display()));
        for problem in pack.problems {
            if !problem.derives_expected() {
                missing.push(problem.slug);
            }
        }
    }
    assert!(
        missing.is_empty(),
        "check.py has no `def expected(args, after, returned)`: {missing:?}"
    );
}

fn wiki_pages() -> Vec<WikiPage> {
    let mut pages = Vec::new();
    for dir in all_packs() {
        let (found, diagnostics) = pack::load_wiki(&dir);
        assert!(
            diagnostics.is_empty(),
            "{}: {diagnostics:#?}",
            dir.display()
        );
        pages.extend(found);
    }
    pages
}

/// The wiki pages of the packs that teach code, Algorithms'. The wiki of any other subject is prose
/// lessons, with no Python examples, visuals or templates, so the tests of those read only this list.
fn algorithm_wiki_pages() -> Vec<WikiPage> {
    let mut pages = Vec::new();
    for dir in all_packs() {
        let manifest = std::fs::read_to_string(dir.join(pack::PACK_FILE)).unwrap();
        if pack::Manifest::parse(&manifest).unwrap().subject != Subject::Algorithms {
            continue;
        }
        let (found, diagnostics) = pack::load_wiki(&dir);
        assert!(
            diagnostics.is_empty(),
            "{}: {diagnostics:#?}",
            dir.display()
        );
        pages.extend(found);
    }
    pages
}

/// About three lines of the lesson's column on a laptop, 760 px wide.
const PARAGRAPH: usize = 280;

#[test]
fn every_paragraph_of_an_algorithm_page_is_short() {
    for page in algorithm_wiki_pages() {
        let mut code = false;
        let mut paragraph = String::new();
        for line in page.body.lines().chain([""]) {
            let fence = line.starts_with("```");
            code ^= fence;
            if !code && !fence && !line.is_empty() {
                paragraph.push_str(line);
                paragraph.push('\n');
                continue;
            }
            let list = paragraph.trim_start_matches(|c: char| c.is_ascii_digit());
            let text = !paragraph.starts_with(['#', '>', '!', '-', '|']) && !list.starts_with(". ");
            assert!(
                !text || paragraph.trim_end().chars().count() <= PARAGRAPH,
                "{}.md: a paragraph is over {PARAGRAPH} characters: {paragraph}",
                page.slug
            );
            paragraph.clear();
        }
    }
}

/// A code block fenced as `python`, or as `python example`: a page's example, with its results.
#[derive(serde::Serialize)]
struct Block {
    example: bool,
    source: String,
}

fn blocks(markdown: &str) -> Vec<Block> {
    let mut blocks = Vec::new();
    let mut open: Option<Block> = None;
    for event in Parser::new(markdown) {
        match event {
            Event::Start(Tag::CodeBlock(CodeBlockKind::Fenced(info))) => {
                let mut words = info.split_whitespace();
                if words.next() == Some("python") {
                    open = Some(Block {
                        example: words.next() == Some("example"),
                        source: String::new(),
                    });
                }
            }
            Event::Text(text) => {
                if let Some(block) = &mut open {
                    block.source.push_str(&text);
                }
            }
            Event::End(TagEnd::CodeBlock) => blocks.extend(open.take()),
            _ => {}
        }
    }
    blocks
}

/// The text of every block of Python, the examples included.
fn python_blocks(markdown: &str) -> Vec<String> {
    let sources = blocks(markdown).into_iter().map(|block| block.source);
    sources.collect()
}

/// What `script` prints when the bundled Python runs it with `input` as its standard input.
fn python(runtime: &Runtime, script: &str, input: &[u8]) -> String {
    let mut child = Command::new(runtime.python())
        .args(["-I", "-B", "-c", script])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .expect("the bundled Python runs");
    child
        .stdin
        .take()
        .expect("stdin is piped")
        .write_all(input)
        .expect("Python reads its input");
    let output = child.wait_with_output().expect("Python finishes");
    assert!(output.status.success(), "{}", output.status);
    String::from_utf8_lossy(&output.stdout).into_owned()
}

/// What the bundled Python's `compile()` refuses of `blocks`, given as (name, source) pairs.
fn compile_errors(runtime: &Runtime, blocks: &[(String, String)]) -> String {
    const COMPILE: &str = "
import json, sys
for name, source in json.load(sys.stdin):
    try:
        compile(source, name, 'exec')
    except SyntaxError as error:
        print(f'{name}, line {error.lineno}: {error.msg}')
";
    let json = serde_json::to_vec(blocks).expect("the blocks as JSON");
    python(runtime, COMPILE, &json)
}

#[test]
fn every_python_block_of_a_wiki_page_compiles() {
    let runtime = Runtime::resolve().expect("the bundled runtime: run scripts/fetch-runtime.sh");
    let mut blocks = Vec::new();
    for page in wiki_pages() {
        for (n, source) in python_blocks(&page.body).into_iter().enumerate() {
            blocks.push((format!("{}.md, python block {}", page.slug, n + 1), source));
        }
    }
    assert!(!blocks.is_empty(), "no wiki page has a python block");
    let errors = compile_errors(&runtime, &blocks);
    assert!(errors.is_empty(), "{errors}");
}

/// The test above can fail: a block that is not Python is named.
#[test]
fn a_python_block_that_does_not_compile_is_caught() {
    let runtime = Runtime::resolve().expect("the bundled runtime: run scripts/fetch-runtime.sh");
    let markdown = "```python\nx = 1\n```\n\n```\nnot python\n```\n\n```python\nreturn x\n```\n";
    let blocks: Vec<(String, String)> = python_blocks(markdown)
        .into_iter()
        .enumerate()
        .map(|(n, source)| (format!("block {}", n + 1), source))
        .collect();
    assert_eq!(blocks.len(), 2);
    let errors = compile_errors(&runtime, &blocks);
    assert_eq!(errors, "block 2, line 1: 'return' outside function\n");
}

/// What is wrong with the examples of `pages`, given as (name, blocks), one line per finding.
///
/// The blocks of a page run one after the other, as a reader would paste them. In an example, an
/// expression at the top level shows what it gives in a comment after it, or in the lines below it
/// when it is long: a Python value, and then a remark if `: ` stands between them. Only what gives
/// `None`, as a call that changes a list does, may stay without one.
fn wrong_examples(runtime: &Runtime, pages: &[(String, Vec<Block>)]) -> Vec<String> {
    const RUN: &str = r#"
import ast, json, sys

class ListNode:
    def __init__(self, val=0, next=None):
        self.val, self.next = val, next

class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val, self.left, self.right = val, left, right

def shown(comment):
    # The value a comment starts with. Its remark may hold a ': ' too, so the longest value counts.
    parts = comment.split(': ')
    for end in range(len(parts), 0, -1):
        try:
            return [ast.literal_eval(': '.join(parts[:end]).strip())]
        except (SyntaxError, ValueError):
            pass
    return []

def comment_after(lines, node):
    after = lines[node.end_lineno - 1].encode()[node.end_col_offset:].decode().strip()
    if after:
        return after.lstrip('#').strip()
    below = []
    for line in lines[node.end_lineno:]:
        if not line.startswith('#'):
            break
        below.append(line.lstrip('#').strip())
    return ' '.join(below)

def same(a, b):
    return a == b and isinstance(a, bool) == isinstance(b, bool)

def problems(blocks):
    names, results = {'ListNode': ListNode, 'TreeNode': TreeNode}, 0
    for block in blocks:
        source, lines = block['source'], block['source'].splitlines()
        for node in ast.parse(source).body:
            if not (block['example'] and isinstance(node, ast.Expr)):
                exec(compile(ast.Module([node], []), 'page', 'exec'), names)
                continue
            code = ast.get_source_segment(source, node)
            value = eval(compile(ast.Expression(node.value), 'page', 'eval'), names)
            comment = comment_after(lines, node)
            if not comment and value is None:
                continue
            claim = shown(comment)
            if not claim:
                yield f'`{code}` gives {value!r}, and shows no value'
            elif not same(value, claim[0]):
                yield f'`{code}` gives {value!r}, not {claim[0]!r}'
            else:
                results += 1
    if not results:
        yield 'no `python example` block shows a result'

for name, blocks in json.load(sys.stdin):
    try:
        for problem in problems(blocks):
            print(f'{name}: {problem}')
    except Exception as error:
        print(f'{name}: {type(error).__name__}: {error}')
"#;
    let json = serde_json::to_vec(pages).expect("the pages as JSON");
    python(runtime, RUN, &json)
        .lines()
        .map(str::to_owned)
        .collect()
}

#[test]
fn every_wiki_page_has_an_example_that_gives_what_it_shows() {
    let runtime = Runtime::resolve().expect("the bundled runtime: run scripts/fetch-runtime.sh");
    let pages: Vec<(String, Vec<Block>)> = algorithm_wiki_pages()
        .into_iter()
        .map(|page| (format!("{}.md", page.slug), blocks(&page.body)))
        .collect();
    assert!(!pages.is_empty(), "no pack has a wiki page");
    let wrong = wrong_examples(&runtime, &pages);
    assert!(wrong.is_empty(), "{}", wrong.join("\n"));
}

/// The test above can fail: on a page without an example, on one without a result, and on a result
/// that is missing or not what the code gives.
#[test]
fn an_example_that_shows_the_wrong_result_is_caught() {
    let runtime = Runtime::resolve().expect("the bundled runtime: run scripts/fetch-runtime.sh");
    let page = |name: &str, markdown: &str| (name.to_owned(), blocks(markdown));
    let example = |code: &str| {
        format!("```python\ndef f(x): return x\n```\n\n```python example\n{code}\n```\n")
    };
    let right: Vec<_> = [
        "f(1)  # 1",
        "f(1)  # 1: a remark: with a colon",
        "f({1: 2})  # {1: 2}",
        "f([1,\n   2])  # [1, 2]",
        "f([1, 2])\n# [1,\n#  2]",
        "f(TreeNode(3).val)  # 3\n[].append(1)",
        "f(None)  # None: nothing there",
        "f('é')  # 'é'",
    ]
    .iter()
    .map(|code| page(code, &example(code)))
    .collect();
    let none: [&str; 0] = [];
    assert_eq!(wrong_examples(&runtime, &right), none);

    let wrong = [
        page("no code", "Only text."),
        page("no example", "```python\n1 + 1  # 3\n```\n"),
        page("no result", &example("x = f(1)")),
        page("wrong", &example("f(1)  # 2")),
        page("a bool", &example("f(True)  # 1")),
        page("not shown", &example("f(0)")),
        page("only words", &example("f(0)  # nothing")),
        page("fails", &example("f(1)  # 1\nf()  # 1")),
    ];
    let no_result = "no `python example` block shows a result";
    assert_eq!(
        wrong_examples(&runtime, &wrong),
        [
            format!("no code: {no_result}"),
            format!("no example: {no_result}"),
            format!("no result: {no_result}"),
            "wrong: `f(1)` gives 1, not 2".into(),
            format!("wrong: {no_result}"),
            "a bool: `f(True)` gives True, not 1".into(),
            format!("a bool: {no_result}"),
            "not shown: `f(0)` gives 0, and shows no value".into(),
            format!("not shown: {no_result}"),
            "only words: `f(0)` gives 0, and shows no value".into(),
            format!("only words: {no_result}"),
            "fails: TypeError: f() missing 1 required positional argument: 'x'".into(),
        ]
    );
}

/// The anchor GitHub gives a heading: lowercase, punctuation dropped, a hyphen per space.
fn anchor(heading: &str) -> String {
    heading
        .to_lowercase()
        .chars()
        .filter(|c| c.is_alphanumeric() || matches!(c, ' ' | '-' | '_'))
        .map(|c| if c == ' ' { '-' } else { c })
        .collect()
}

fn anchors(markdown: &str) -> Vec<String> {
    let mut found = Vec::new();
    let mut open: Option<String> = None;
    for event in Parser::new(markdown) {
        match event {
            Event::Start(Tag::Heading { .. }) => open = Some(String::new()),
            Event::Text(text) | Event::Code(text) => {
                if let Some(heading) = &mut open {
                    heading.push_str(&text);
                }
            }
            Event::End(TagEnd::Heading(_)) => found.extend(open.take().map(|h| anchor(&h))),
            _ => {}
        }
    }
    found
}

/// The catalog checks that a linked page exists, not that it has the section named.
#[test]
fn every_wiki_link_to_a_section_names_a_heading_of_its_page() {
    let pages = wiki_pages();
    let headings: BTreeMap<&str, Vec<String>> = pages
        .iter()
        .map(|page| (page.slug.as_str(), anchors(&page.body)))
        .collect();
    for page in &pages {
        for event in Parser::new(&page.body) {
            let Event::Start(Tag::Link { dest_url, .. }) = event else {
                continue;
            };
            let Some(target) = dest_url.strip_prefix(pack::WIKI_SCHEME) else {
                continue;
            };
            if let Some((slug, section)) = target.split_once('#') {
                assert!(
                    headings
                        .get(slug)
                        .is_some_and(|h| h.iter().any(|a| a == section)),
                    "{}.md links to `{dest_url}`, a section that does not exist",
                    page.slug
                );
            }
        }
    }
}

/// The topics of the packs' paths that have no overview or several, among the pages of their own
/// subject: two subjects may have a topic of the same name, each with its overview.
fn topics_without_one_overview(packs: &[pack::Pack]) -> Vec<String> {
    let mut topics: BTreeMap<(Subject, &str), Vec<&str>> = BTreeMap::new();
    for pack in packs {
        for topic in pack.roadmaps.iter().flat_map(|file| &file.roadmap.topics) {
            topics
                .entry((pack.manifest.subject, &topic.name))
                .or_default();
        }
    }
    for pack in packs {
        for page in pack.wiki.iter().filter(|page| page.overview.is_some()) {
            let topic = page
                .topics
                .first()
                .map(|name| (pack.manifest.subject, &**name));
            if let Some(overviews) = topic.and_then(|topic| topics.get_mut(&topic)) {
                overviews.push(&page.slug);
            }
        }
    }
    topics
        .into_iter()
        .filter(|(_, overviews)| overviews.len() != 1)
        .map(|((subject, topic), overviews)| format!("{}/{topic}: {overviews:?}", subject.as_str()))
        .collect()
}

#[test]
fn a_topic_s_overview_is_counted_within_its_subject() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../testdata/same-topics");
    let load = |name: &str| pack::load(&root.join(name)).unwrap();
    let mut packs = [
        load("system-design-small"),
        load("data-engineering-small"),
        load("machine-learning-small"),
    ];
    assert_eq!(topics_without_one_overview(&packs), [""; 0]);

    // The overview of the other subject's Foundations does not stand in for a missing one.
    packs[1].wiki.retain(|page| page.slug != "de-foundations");
    assert_eq!(
        topics_without_one_overview(&packs),
        ["data-engineering/Foundations: []"]
    );
    // The same for the third subject: the other Foundations do not stand in for its own.
    packs[2].wiki.retain(|page| page.slug != "ml-foundations");
    assert_eq!(
        topics_without_one_overview(&packs),
        [
            "data-engineering/Foundations: []",
            "machine-learning/Foundations: []"
        ]
    );
    packs[2] = load("machine-learning-small");
    // And a second one in the same subject is still too many.
    let again = packs[0].wiki[0].clone();
    assert!(again.overview.is_some(), "{}", again.slug);
    packs[0].wiki.push(again);
    assert_eq!(topics_without_one_overview(&packs).len(), 2);
}

#[test]
fn each_roadmap_topic_has_one_overview_and_every_page_lists_its_problems_easiest_first() {
    let pages = wiki_pages();
    let packs: Vec<pack::Pack> = all_packs()
        .iter()
        .map(|dir| pack::load(dir).unwrap_or_else(|d| panic!("{}: {d:#?}", dir.display())))
        .collect();
    assert!(
        packs.iter().any(|pack| !pack.roadmaps.is_empty()),
        "no pack has a roadmap"
    );
    assert_eq!(topics_without_one_overview(&packs), [""; 0]);

    let mut difficulties = BTreeMap::new();
    for pack in packs {
        for problem in pack.problems {
            let rank = match problem.meta.difficulty {
                Difficulty::Easy => 0,
                Difficulty::Medium => 1,
                Difficulty::Hard => 2,
            };
            difficulties.insert(problem.slug, rank);
        }
    }
    for page in &pages {
        let ranks: Vec<u8> = page
            .problems
            .iter()
            .map(|slug| difficulties[slug.as_str()])
            .collect();
        assert!(
            ranks.is_sorted(),
            "{}.md: problems are not from easiest to hardest: {:?}",
            page.slug,
            page.problems
        );
    }
}

/// The pages of the topics written as an overview and a page per technique: every topic with more
/// than one page. A topic that has only its overview is still to be written that way. A new topic
/// needs no change here: its second page brings all of it under the tests below.
fn written_topics(pages: &[WikiPage]) -> BTreeMap<&str, Vec<&WikiPage>> {
    let mut topics: BTreeMap<&str, Vec<&WikiPage>> = BTreeMap::new();
    for page in pages {
        if let Some(topic) = page.topics.first() {
            topics.entry(topic).or_default().push(page);
        }
    }
    topics.retain(|_, pages| pages.len() > 1);
    topics
}

#[test]
fn the_pages_of_a_written_topic_have_a_visual_and_a_place() {
    let pages = algorithm_wiki_pages();
    let topics = written_topics(&pages);
    assert!(topics.contains_key("Sliding Window"), "{:?}", topics.keys());
    let mut wrong = Vec::new();
    for (topic, pages) in topics {
        for page in &pages {
            if visual_references(&page.body).is_empty() {
                wrong.push(format!("{topic}: {}.md has no visual", page.slug));
            }
        }
        let mut places: Vec<_> = pages
            .iter()
            .filter(|page| page.overview.is_none())
            .map(|page| page.order)
            .collect();
        places.sort();
        let expected: Vec<_> = (1..pages.len()).map(|n| n.try_into().ok()).collect();
        if places != expected {
            wrong.push(format!(
                "{topic}: `order` is not 1 to {} but {places:?}",
                pages.len() - 1
            ));
        }
    }
    assert!(wrong.is_empty(), "{}", wrong.join("\n"));
}

/// `content/<pack>/wiki/templates/<page>/<problem>.py`: how the templates of a page solve a problem,
/// as (page, problem, source).
fn template_uses() -> Vec<(String, String, String)> {
    let content = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../content");
    let entries = |dir: &Path| -> Vec<PathBuf> {
        let Ok(found) = std::fs::read_dir(dir) else {
            return Vec::new(); // a pack with no templates
        };
        let mut paths: Vec<PathBuf> = found.map(|entry| entry.expect("an entry").path()).collect();
        paths.sort();
        paths
    };
    let stem = |path: &Path| path.file_stem().unwrap().to_string_lossy().into_owned();
    let mut uses = Vec::new();
    for pack in all_packs() {
        let templates = content
            .join(pack.file_name().unwrap())
            .join("wiki/templates");
        for page in entries(&templates) {
            for file in entries(&page) {
                let source = std::fs::read_to_string(&file)
                    .unwrap_or_else(|error| panic!("{}: {error}", file.display()));
                uses.push((stem(&page), stem(&file), source));
            }
        }
    }
    uses
}

/// The functions and classes at the top level of `template` that none of `uses` reaches, by itself
/// or through another part of the template.
fn unused(runtime: &Runtime, template: &str, uses: &[&str]) -> Vec<String> {
    const UNUSED: &str = "
import ast, json, sys
template, uses = json.load(sys.stdin)
names = lambda tree: {node.id for node in ast.walk(tree) if isinstance(node, ast.Name)}
parts = {part.name: names(part) for part in ast.parse(template).body
         if isinstance(part, (ast.FunctionDef, ast.ClassDef))}
reached, ahead = set(), set().union(*(names(ast.parse(use)) for use in uses))
while ahead:
    name = ahead.pop()
    if name in parts and name not in reached:
        reached.add(name)
        ahead |= parts[name]
print('\\n'.join(name for name in parts if name not in reached))
";
    let json = serde_json::to_vec(&(template, uses)).expect("the sources as JSON");
    python(runtime, UNUSED, &json)
        .lines()
        .filter(|line| !line.is_empty())
        .map(str::to_owned)
        .collect()
}

/// A page's templates are what a reader copies, so what runs here is the page's own text: all of its
/// Python blocks, with a file that calls them for one problem after them. Its examples run too, but
/// what only an example defines needs no file: the test of the examples checks what it gives.
#[test]
fn every_template_of_a_written_topic_solves_a_problem_it_is_for() {
    let runtime = Runtime::resolve().expect("the bundled runtime: run scripts/fetch-runtime.sh");
    let pages = algorithm_wiki_pages();
    let problems: BTreeMap<String, Problem> = all_packs()
        .iter()
        .flat_map(|dir| {
            let pack = pack::load(dir).unwrap_or_else(|d| panic!("{}: {d:#?}", dir.display()));
            pack.problems
        })
        .map(|problem| (problem.slug.clone(), problem))
        .collect();
    let uses = template_uses();
    let mut wrong = Vec::new();

    for page in written_topics(&pages).into_values().flatten() {
        let template: String = blocks(&page.body)
            .into_iter()
            .filter(|block| !block.example)
            .map(|block| block.source + "\n\n")
            .collect();
        if template.is_empty() && page.overview.is_none() {
            wrong.push(format!("{}.md has no template", page.slug));
        }
        let calls: Vec<&str> = uses
            .iter()
            .filter(|(slug, ..)| *slug == page.slug)
            .map(|(.., source)| source.as_str())
            .collect();
        for name in unused(&runtime, &template, &calls) {
            wrong.push(format!(
                "{}.md: no file in templates/{}/ runs `{name}`",
                page.slug, page.slug
            ));
        }
    }

    let written: BTreeSet<&str> = uses.iter().map(|(page, ..)| page.as_str()).collect();
    for slug in written {
        if !pages.iter().any(|page| page.slug == slug) {
            wrong.push(format!("templates/{slug}/ is for no page"));
        }
    }
    for (slug, problem, source) in &uses {
        let Some(page) = pages.iter().find(|page| page.slug == *slug) else {
            continue;
        };
        let what = format!("{slug}.md on {problem}");
        if !page.problems.contains(problem) {
            wrong.push(format!("{what}: the page does not list the problem"));
        }
        let Some(problem) = problems.get(problem) else {
            wrong.push(format!("{what}: there is no such problem"));
            continue;
        };
        let template = python_blocks(&page.body).join("\n\n");
        let solution = Problem {
            reference: format!("{template}\n\n{source}"),
            ..problem.clone()
        };
        let failures = run_reference(&runtime, &solution);
        wrong.extend(failures.iter().map(|why| format!("{what}: {why}")));
    }
    assert!(!uses.is_empty(), "no template is run");
    assert!(wrong.is_empty(), "{}", wrong.join("\n"));
}

/// The test above can fail: a part of a template that nothing calls is named.
#[test]
fn a_template_that_is_never_run_is_caught() {
    let runtime = Runtime::resolve().expect("the bundled runtime: run scripts/fetch-runtime.sh");
    let template = "def helper(): pass\ndef used(): helper()\ndef alone(): alone()\n";
    assert_eq!(
        unused(&runtime, template, &["x = used()", "y = 1"]),
        ["alone"]
    );
    assert_eq!(unused(&runtime, template, &[]), ["helper", "used", "alone"]);
}
