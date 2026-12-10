//! Node identity (#56): the fixture pack `tests/fixtures/node-identity/` has a problem per
//! encoding (`CyclicListNode`, `RandomListNode`, `GraphNode`, `TreeNode in <param>`). It is
//! valid, every reference is Accepted through the judge in this machine's sandbox, and an answer
//! that returns its input where a copy is due, or a new node where a node of the tree is due, is a
//! wrong answer.

mod pipeline_common;

use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Duration;

use morecode_judge::pack::{self, Pack, Problem};
use morecode_judge::pipeline::{Control, Limits, Mode, TestCase, Verdict};
use pipeline_common::{cases_of, judge, run_with};
use serde_json::json;

fn fixture() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/node-identity")
}

fn load() -> Pack {
    pack::load(&fixture()).unwrap_or_else(|diagnostics| panic!("{diagnostics:#?}"))
}

fn problem(slug: &str) -> Problem {
    pack::load_problem(&fixture(), slug).unwrap_or_else(|errors| panic!("{errors:#?}"))
}

fn limits() -> Limits {
    // Roomy: this checks the answers, not the speed.
    Limits::new(Duration::from_secs(10), 256)
}

#[test]
fn the_fixture_pack_is_valid_and_has_a_problem_per_encoding() {
    let diagnostics = pack::validate(&fixture());
    assert!(diagnostics.is_empty(), "{diagnostics:#?}");
    let types: BTreeSet<String> = load()
        .problems
        .iter()
        .flat_map(|p| p.meta.signature.types().map(ToString::to_string))
        .collect();
    for ty in [
        "CyclicListNode",
        "RandomListNode",
        "GraphNode",
        "TreeNode in root",
    ] {
        assert!(types.contains(ty), "no problem uses {ty}: {types:?}");
    }
}

#[test]
fn every_reference_is_accepted_and_derives_the_stored_expected_values() {
    let Some(judge) = judge("every_reference_is_accepted_and_derives_the_stored_expected_values")
    else {
        return;
    };
    let mut failures = Vec::new();
    for problem in &load().problems {
        let cases = TestCase::all_of(problem);
        let (events, summary) = run_with(
            judge,
            problem,
            &problem.reference,
            Mode::Submit,
            &cases,
            limits(),
            &Control::default(),
        );
        if summary.verdict != Verdict::Accepted || summary.passed as usize != cases.len() {
            failures.push(format!("{}: {summary:?}\n  {events:?}", problem.slug));
            continue;
        }
        // The same cases without their expected values: the reference gives them, equal.
        let without: Vec<TestCase> = cases
            .iter()
            .map(|case| TestCase {
                expected: None,
                ..case.clone()
            })
            .collect();
        let (events, summary) = run_with(
            judge,
            problem,
            &problem.reference,
            Mode::Submit,
            &without,
            limits(),
            &Control::default(),
        );
        let derived: Vec<_> = cases_of(&events)
            .iter()
            .map(|c| c.expected.clone())
            .collect();
        let stored: Vec<_> = cases.iter().map(|c| c.expected.clone()).collect();
        if summary.verdict != Verdict::Accepted || derived != stored {
            failures.push(format!("{} derived: {derived:?}", problem.slug));
        }
    }
    assert!(failures.is_empty(), "{}", failures.join("\n"));
}

/// Runs (not submits, which stops at the first failure) `code` on every case of `slug` and
/// returns each case's verdict and message.
fn submit(test: &str, slug: &str, code: &str) -> Option<Vec<(Verdict, Option<String>)>> {
    let judge = judge(test)?;
    let problem = problem(slug);
    let (events, _) = run_with(
        judge,
        &problem,
        code,
        Mode::Run,
        &TestCase::all_of(&problem),
        limits(),
        &Control::default(),
    );
    Some(
        cases_of(&events)
            .iter()
            .map(|c| (c.verdict, c.message.clone()))
            .collect(),
    )
}

#[test]
fn a_clone_graph_answer_that_returns_its_input_fails() {
    let code = "class Solution:\n    def cloneGraph(self, node):\n        return node\n";
    let Some(results) = submit(
        "a_clone_graph_answer_that_returns_its_input_fails",
        "clone-graph",
        code,
    ) else {
        return;
    };
    let shared = "the returned graph shares nodes with the input graph: a clone must be made of \
                  new nodes";
    assert_eq!(
        results,
        [
            (Verdict::WrongAnswer, Some(shared.to_owned())),
            (Verdict::WrongAnswer, Some(shared.to_owned())),
            // An empty graph is `None`: there is nothing to share.
            (Verdict::Accepted, None),
        ]
    );
}

#[test]
fn a_clone_graph_answer_that_returns_another_node_of_the_clone_fails() {
    // A whole, correct clone, but the copy of node 2 comes back instead of the copy of node 1.
    let code = "\
class Solution:
    def cloneGraph(self, node):
        if node is None:
            return None
        copies = {}

        def copy(n):
            if n not in copies:
                copies[n] = Node(n.val)
                copies[n].neighbors = [copy(m) for m in n.neighbors]
            return copies[n]

        copy(node)
        return copies[node.neighbors[0]] if node.neighbors else copies[node]
";
    let Some(results) = submit(
        "a_clone_graph_answer_that_returns_another_node_of_the_clone_fails",
        "clone-graph",
        code,
    ) else {
        return;
    };
    let not_start = "the returned node is not the clone of the given node: return the copy of \
                     node 1, the node you were given";
    assert_eq!(
        results,
        [
            (Verdict::WrongAnswer, Some(not_start.to_owned())),
            // One node with no neighbours: its own copy is the right answer.
            (Verdict::Accepted, None),
            (Verdict::Accepted, None),
        ]
    );
}

#[test]
fn a_random_list_copy_that_returns_its_input_fails() {
    let code = "class Solution:\n    def copyRandomList(self, head):\n        return head\n";
    let Some(results) = submit(
        "a_random_list_copy_that_returns_its_input_fails",
        "copy-random-list",
        code,
    ) else {
        return;
    };
    let verdicts: Vec<Verdict> = results.iter().map(|(v, _)| *v).collect();
    assert_eq!(
        verdicts,
        [
            Verdict::WrongAnswer,
            Verdict::WrongAnswer,
            Verdict::Accepted
        ]
    );
}

#[test]
fn an_ancestor_that_is_a_new_node_fails() {
    let code = "\
class Solution:
    def lowestCommonAncestor(self, root, p, q):
        node = root
        while True:
            if p.val < node.val and q.val < node.val:
                node = node.left
            elif p.val > node.val and q.val > node.val:
                node = node.right
            else:
                return TreeNode(node.val)
";
    let Some(results) = submit("an_ancestor_that_is_a_new_node_fails", "bst-ancestor", code) else {
        return;
    };
    for (verdict, message) in results {
        assert_eq!(verdict, Verdict::WrongAnswer);
        assert!(
            message
                .as_deref()
                .is_some_and(|m| m.starts_with("the returned node is not a node of the tree")),
            "{message:?}"
        );
    }
}

#[test]
fn a_cycle_answer_judges_the_cycle_it_was_given() {
    // Says "no cycle" whenever the list ends: wrong exactly on the cases with a cycle... which it
    // would never finish, so it gives up after a few steps instead.
    let code = "\
class Solution:
    def hasCycle(self, head):
        for _ in range(10):
            if head is None:
                return False
            head = head.next
        return False
";
    let Some(results) = submit(
        "a_cycle_answer_judges_the_cycle_it_was_given",
        "has-cycle",
        code,
    ) else {
        return;
    };
    let verdicts: Vec<Verdict> = results.iter().map(|(v, _)| *v).collect();
    assert_eq!(
        verdicts,
        [
            Verdict::WrongAnswer,
            Verdict::WrongAnswer,
            Verdict::Accepted,
            Verdict::WrongAnswer,
            Verdict::Accepted,
        ]
    );
}

#[test]
fn a_case_file_with_a_node_outside_its_tree_is_reported() {
    let dir = tempfile::tempdir().unwrap();
    let root = dir.path().join("node-identity");
    copy_dir(&fixture(), &root);
    let tests = root.join("problems/bst-ancestor/tests");
    fs::write(
        tests.join("005.json"),
        json!({"args": [[2, 1, 3], 2, 7], "expected": 2}).to_string(),
    )
    .unwrap();
    fs::write(
        tests.join("006.json"),
        json!({"args": [[2, 1, 3], 2, 1], "expected": 9}).to_string(),
    )
    .unwrap();
    let graph = root.join("problems/clone-graph/tests");
    fs::write(
        graph.join("004.json"),
        json!({"args": [[[2], [1], []]], "expected": [[2], [1], []]}).to_string(),
    )
    .unwrap();
    let reasons: Vec<String> = pack::validate(&root)
        .into_iter()
        .map(|d| format!("{}: {}", d.path.display(), d.reason))
        .collect();
    assert_eq!(
        reasons,
        [
            "problems/bst-ancestor/tests/005.json: args[2] (`q`, TreeNode in root): 7 is not the \
             value of a node of `root`",
            "problems/bst-ancestor/tests/006.json: expected (TreeNode in root): 9 is not the \
             value of a node of `root`",
            "problems/clone-graph/tests/004.json: args[0] (`node`, GraphNode): at [2]: node 3 \
             cannot be reached from node 1, the node the method gets",
            "problems/clone-graph/tests/004.json: expected (GraphNode): at [2]: node 3 cannot \
             be reached from node 1, the node the method gets",
        ]
    );
}

fn copy_dir(from: &Path, to: &Path) {
    fs::create_dir_all(to).unwrap();
    for entry in fs::read_dir(from).unwrap() {
        let entry = entry.unwrap();
        let target = to.join(entry.file_name());
        if entry.file_type().unwrap().is_dir() {
            copy_dir(&entry.path(), &target);
        } else {
            fs::copy(entry.path(), target).unwrap();
        }
    }
}
