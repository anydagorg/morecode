//! The run's state machine under random sequences of inputs: starts, case lines (in order or
//! not, passing or not), lines about the whole run, unreadable lines, timeouts, crashes, the
//! memory limit, a broken sandbox and cancels. Whatever comes, the events start with `Started`,
//! carry the cases in order, and end in exactly one `Finished` once the run has ended or been
//! cancelled; and feeding the same inputs again gives the same events.

#[path = "../../tests/deep/mod.rs"]
mod deep;

use proptest::prelude::*;
use proptest_state_machine::{ReferenceStateMachine, StateMachineTest, prop_state_machine};
use serde_json::json;

use super::machine::{End, Ended, Input, Judged, Machine, Prepared, cap_json, cap_text};
use super::*;
use crate::harness::{RunError, UserException};
use crate::sandbox::Clock;

/// What the generator keeps track of, so that most case lines come in order.
#[derive(Debug, Clone)]
struct Model {
    mode: Mode,
    total: usize,
    next: usize,
}

struct Inputs;

fn verdict() -> impl Strategy<Value = Verdict> {
    prop_oneof![
        6 => Just(Verdict::Accepted),
        2 => Just(Verdict::WrongAnswer),
        1 => Just(Verdict::RuntimeError),
        1 => Just(Verdict::MemoryLimit),
        1 => Just(Verdict::InternalError),
    ]
}

fn end() -> impl Strategy<Value = End> {
    prop_oneof![
        4 => Just(End::Exited(0)),
        1 => (1..=255i32).prop_map(End::Exited),
        1 => Just(End::Exited(70)),
        1 => prop_oneof![Just(9), Just(11), Just(6)].prop_map(End::Signaled),
        1 => prop_oneof![Just(Clock::Cpu), Just(Clock::Wall)].prop_map(End::TimeLimit),
        1 => Just(End::MemoryLimit),
        1 => Just(End::Stopped),
        1 => Just(End::Broken("bwrap: cannot exec".to_owned())),
    ]
}

fn ended() -> impl Strategy<Value = Ended> {
    (
        end(),
        proptest::option::of(0..1u64 << 30),
        proptest::bool::weighted(0.1),
    )
        .prop_map(|(how, memory, truncated)| Ended {
            how,
            memory,
            cpu_time: Some(Duration::from_millis(5)),
            wall_time: Some(Duration::from_millis(9)),
            truncated,
            stdout: String::new(),
            stderr: String::new(),
        })
}

fn run_error() -> impl Strategy<Value = RunError> {
    prop_oneof![
        Just(RunError::SyntaxError(SyntaxError {
            type_name: "SyntaxError".to_owned(),
            line: Some(3),
            column: Some(9),
            message: "invalid syntax".to_owned(),
            text: Some("x =".to_owned()),
        })),
        Just(RunError::LoadError(UserException {
            type_name: "NameError".to_owned(),
            message: "no class".to_owned(),
            traceback: String::new(),
        })),
    ]
}

impl ReferenceStateMachine for Inputs {
    type State = Model;
    type Transition = Input;

    fn init_state() -> BoxedStrategy<Model> {
        (prop_oneof![Just(Mode::Run), Just(Mode::Submit)], 0..6usize)
            .prop_map(|(mode, total)| Model {
                mode,
                total,
                next: 0,
            })
            .boxed()
    }

    fn transitions(state: &Model) -> BoxedStrategy<Input> {
        let next = state.next;
        let anywhere = state.total + 2;
        let case = |index: BoxedStrategy<usize>| {
            (index, verdict(), 0..1_000_000u64)
                .prop_map(|(index, verdict, time_ns)| {
                    Input::Case(Judged {
                        index,
                        verdict,
                        time_ns,
                        output: Some(json!(index)),
                        message: None,
                        stdout: String::new(),
                        stderr: String::new(),
                    })
                })
                .boxed()
        };
        prop_oneof![
            8 => case(Just(next).boxed()),
            1 => case((0..anywhere).boxed()),
            1 => Just(Input::Start),
            1 => run_error().prop_map(Input::Run),
            1 => Just(Input::Protocol("not json".to_owned())),
            1 => Just(Input::Cancel),
            2 => ended().prop_map(Input::End),
        ]
        .boxed()
    }

    fn apply(mut state: Model, input: &Input) -> Model {
        if let Input::Case(judged) = input
            && judged.index == state.next
        {
            state.next += 1;
        }
        state
    }
}

/// The inputs so far, and the events a machine gave for them.
struct Run {
    mode: Mode,
    cases: Vec<Prepared>,
    inputs: Vec<Input>,
    events: Vec<Event>,
}

impl StateMachineTest for Run {
    type SystemUnderTest = Self;
    type Reference = Inputs;

    fn init_test(model: &Model) -> Self {
        let cases = (0..model.total)
            .map(|i| Prepared {
                case: pack::Case {
                    args: vec![json!(i)],
                    expected: json!(i),
                },
                missing: None,
            })
            .collect();
        Self {
            mode: model.mode,
            cases,
            inputs: Vec::new(),
            events: Vec::new(),
        }
    }

    fn apply(mut run: Self, _: &Model, input: Input) -> Self {
        run.inputs.push(input.clone());
        // Fed one input at a time, as the pipeline does.
        let fresh = {
            let mut machine = Machine::new(run.mode, &run.cases);
            let mut events = Vec::new();
            for input in &run.inputs {
                events.extend(machine.feed(input.clone()));
            }
            events
        };
        // What was sent stays sent: the new events only add to the old.
        assert!(
            fresh.starts_with(&run.events),
            "{:#?} then {fresh:#?}",
            run.events
        );
        run.events = fresh;
        run
    }

    fn check_invariants(run: &Self, _: &Model) {
        check(run);
    }
}

fn check(run: &Run) {
    let events = &run.events;
    let total = run.cases.len();
    if run.inputs.is_empty() {
        assert!(events.is_empty());
        return;
    }
    // One `Started`, first.
    assert_eq!(
        events.first(),
        Some(&Event::Started { total }),
        "{events:#?}"
    );
    let started = events
        .iter()
        .filter(|e| matches!(e, Event::Started { .. }))
        .count();
    assert_eq!(started, 1);
    // At most one `Finished`, last.
    let finished: Vec<&Summary> = events
        .iter()
        .filter_map(|e| match e {
            Event::Finished(summary) => Some(summary),
            _ => None,
        })
        .collect();
    assert!(finished.len() <= 1, "{events:#?}");
    if !finished.is_empty() {
        assert!(matches!(events.last(), Some(Event::Finished(_))));
    }
    // Cases in order from 0, each one of the run's.
    let cases: Vec<&CaseReport> = events
        .iter()
        .filter_map(|e| match e {
            Event::Case(case) => Some(case),
            _ => None,
        })
        .collect();
    for (i, case) in cases.iter().enumerate() {
        assert_eq!(case.index, i, "{events:#?}");
        assert!(case.index < total);
        assert_eq!(case.input, [json!(i)]);
    }
    // Submit reports nothing after a case that failed.
    if run.mode == Mode::Submit {
        let failed = cases.iter().position(|c| c.verdict != Verdict::Accepted);
        if let Some(failed) = failed {
            assert_eq!(failed, cases.len() - 1, "{events:#?}");
        }
    }
    // Exactly one terminal verdict once the run ended or was cancelled; none before.
    let terminal = run
        .inputs
        .iter()
        .position(|i| matches!(i, Input::End(_) | Input::Cancel));
    assert_eq!(
        finished.len(),
        usize::from(terminal.is_some()),
        "{events:#?}"
    );
    let Some(summary) = finished.first() else {
        return;
    };
    let terminal_at = terminal.expect("finished");
    // What came after the terminal input is ignored.
    let before = &run.inputs[..terminal_at];
    let terminal = &run.inputs[terminal_at];
    let accepted = cases
        .iter()
        .filter(|c| c.verdict == Verdict::Accepted)
        .count();
    assert_eq!(summary.passed as usize, accepted);
    assert_eq!(summary.total as usize, total);
    let times: Vec<u64> = cases.iter().filter_map(|c| c.time_ns).collect();
    let runtime = (!times.is_empty()).then(|| times.iter().sum::<u64>());
    assert_eq!(summary.runtime_ns, runtime, "{events:#?}");
    if let Some(failed) = summary.failed_case {
        assert_eq!(cases[failed].verdict, summary.verdict, "{events:#?}");
    }
    match summary.verdict {
        Verdict::Accepted => {
            assert_eq!(accepted, total, "{events:#?}");
            assert!(
                matches!(
                    terminal,
                    Input::End(Ended {
                        how: End::Exited(0),
                        truncated: false,
                        ..
                    })
                ),
                "{events:#?}"
            );
            assert!(
                !before
                    .iter()
                    .any(|i| matches!(i, Input::Run(_) | Input::Protocol(_))),
                "{events:#?}"
            );
        }
        Verdict::Cancelled => assert_eq!(terminal, &Input::Cancel),
        Verdict::SyntaxError => assert!(cases.is_empty()),
        _ => {}
    }
    // Cancelled before anything came back: cancelled.
    if terminal == &Input::Cancel
        && !before
            .iter()
            .any(|i| matches!(i, Input::Case(_) | Input::Run(_) | Input::Protocol(_)))
    {
        assert_eq!(summary.verdict, Verdict::Cancelled);
    }
}

prop_state_machine! {
    #![proptest_config(ProptestConfig {
        failure_persistence: None,
        ..deep::cases(512)
    })]

    #[test]
    fn every_sequence_ends_in_one_verdict_with_events_in_order(sequential 1..24 => Run);
}

fn judged(index: usize, verdict: Verdict) -> Input {
    Input::Case(Judged {
        index,
        verdict,
        time_ns: 10,
        output: Some(json!(index)),
        message: None,
        stdout: String::new(),
        stderr: String::new(),
    })
}

fn prepared(n: usize) -> Vec<Prepared> {
    (0..n)
        .map(|i| Prepared {
            case: pack::Case {
                args: vec![json!(i)],
                expected: json!(i),
            },
            missing: None,
        })
        .collect()
}

fn summary(events: &[Event]) -> &Summary {
    match events.last() {
        Some(Event::Finished(summary)) => summary,
        other => panic!("no summary: {other:?}"),
    }
}

#[test]
fn a_process_stopped_mid_run_reports_the_case_it_was_on() {
    let cases = prepared(3);
    for (how, verdict) in [
        (End::TimeLimit(Clock::Cpu), Verdict::TimeLimit),
        (End::MemoryLimit, Verdict::MemoryLimit),
        (End::Signaled(11), Verdict::RuntimeError),
        (End::Exited(1), Verdict::RuntimeError),
        (End::Exited(0), Verdict::RuntimeError),
        // The harness's failure code, but the installation was found to work: the solution's.
        (End::Exited(70), Verdict::RuntimeError),
    ] {
        let mut machine = Machine::new(Mode::Run, &cases);
        machine.feed(judged(0, Verdict::WrongAnswer));
        let events = machine.feed(Input::End(Ended::new(how.clone())));
        let Event::Case(case) = &events[0] else {
            panic!("{events:#?}");
        };
        assert_eq!((case.index, case.verdict, case.time_ns), (1, verdict, None));
        // The process's own end outranks an earlier wrong answer.
        assert_eq!(summary(&events).verdict, verdict, "{how:?}");
        assert_eq!(summary(&events).failed_case, Some(1));
    }
}

#[test]
fn a_wrong_answer_decides_submit_and_the_kill_that_follows_does_not_change_it() {
    let cases = prepared(3);
    let mut machine = Machine::new(Mode::Submit, &cases);
    machine.feed(judged(0, Verdict::Accepted));
    machine.feed(judged(1, Verdict::WrongAnswer));
    assert!(machine.wants_stop());
    assert!(machine.feed(judged(2, Verdict::Accepted)).is_empty());
    let events = machine.feed(Input::End(Ended::new(End::Stopped)));
    let summary = summary(&events);
    assert_eq!(summary.verdict, Verdict::WrongAnswer);
    assert_eq!((summary.passed, summary.failed_case), (1, Some(1)));
}

#[test]
fn a_clean_end_with_every_case_is_accepted_and_one_short_is_not() {
    let cases = prepared(2);
    let mut machine = Machine::new(Mode::Submit, &cases);
    machine.feed(judged(0, Verdict::Accepted));
    machine.feed(judged(1, Verdict::Accepted));
    let events = machine.feed(Input::End(Ended::new(End::Exited(0))));
    assert_eq!(summary(&events).verdict, Verdict::Accepted);
    assert_eq!(summary(&events).runtime_ns, Some(20));

    let mut machine = Machine::new(Mode::Submit, &cases);
    machine.feed(judged(0, Verdict::Accepted));
    let mut truncated = Ended::new(End::Exited(0));
    truncated.truncated = true;
    let events = machine.feed(Input::End(truncated));
    assert_eq!(summary(&events).verdict, Verdict::RuntimeError);
    assert!(
        summary(&events)
            .error
            .as_deref()
            .unwrap()
            .contains("output limit")
    );
}

#[test]
fn verdicts_are_named_in_snake_case() {
    for verdict in Verdict::ALL {
        let json = serde_json::to_value(verdict).unwrap();
        assert_eq!(json, json!(verdict.as_str()));
        assert_eq!(verdict.to_string(), verdict.as_str());
    }
    assert_eq!(Verdict::Accepted.as_str(), "accepted");
    let event = serde_json::to_value(Event::Started { total: 2 }).unwrap();
    assert_eq!(event, json!({"event": "started", "total": 2}));
}

#[test]
fn lines_are_cut_where_their_newlines_are() {
    let mut lines = Lines::default();
    assert!(lines.push(b"ab").is_empty());
    assert_eq!(
        lines.push(b"c\nde\n\nf"),
        [b"abc".to_vec(), b"de".to_vec(), Vec::new()]
    );
    assert_eq!(lines.rest, b"f");
    assert_eq!(lines.seen, 9);
}

#[test]
fn a_run_that_wrote_nothing_and_could_not_start_is_broken() {
    let outcome = |ending, stderr: &str, results: &[u8]| Outcome {
        ending,
        usage: sandbox::Usage {
            wall_time: Duration::ZERO,
            cpu_time: None,
            peak_memory: None,
            peak_tasks: None,
        },
        stdout: sandbox::Output::default(),
        stderr: sandbox::Output {
            bytes: stderr.as_bytes().to_vec(),
            truncated: false,
        },
        results: sandbox::Output {
            bytes: results.to_vec(),
            truncated: false,
        },
    };
    let bwrap = "bwrap: execvp /x/python3: No such file or directory\n";
    assert!(broken(&outcome(Ending::Exited(1), bwrap, b"")).is_some());
    assert!(broken(&outcome(Ending::Exited(127), "", b"")).is_some());
    assert!(broken(&outcome(Ending::Exited(126), "", b"")).is_some());
    // The user's own exit, or a line already written, is the user's.
    assert!(broken(&outcome(Ending::Exited(1), "Traceback", b"")).is_none());
    assert!(broken(&outcome(Ending::Exited(127), "", b"{}\n")).is_none());
}

#[test]
fn the_output_limit_grows_with_the_cases_within_bounds() {
    assert_eq!(output_limit(0), 16 << 20);
    assert_eq!(output_limit(100), 108 << 20);
    assert_eq!(output_limit(10_000), 256 << 20);
}

#[test]
fn a_line_in_many_chunks_is_split_in_time_linear_in_its_length() {
    // 64 MiB in 64 KiB chunks, as fd 3 delivers a large result. Searching the whole buffer for
    // every chunk took minutes; searching the new bytes alone takes well under a second, even
    // unoptimised.
    let chunk = vec![b'a'; 64 << 10];
    let mut lines = Lines::default();
    let start = std::time::Instant::now();
    for _ in 0..1024 {
        assert!(lines.push(&chunk).is_empty());
    }
    let done = lines.push(b"a\nb");
    let took = start.elapsed();
    assert_eq!(done.len(), 1);
    assert_eq!(done[0].len(), (64 << 20) + 1);
    assert_eq!(lines.rest, b"b");
    assert_eq!(lines.seen, (64 << 20) + 3);
    assert!(took < Duration::from_secs(10), "splitting took {took:?}");

    // Skipped bytes are counted and not kept.
    lines.skip(b"cd\n");
    assert!(lines.rest.is_empty());
    assert_eq!(lines.seen, (64 << 20) + 6);
}

#[test]
fn a_memory_error_at_load_is_a_memory_limit() {
    let cases = prepared(2);
    let mut machine = Machine::new(Mode::Submit, &cases);
    machine.feed(Input::Run(RunError::LoadError(UserException {
        type_name: "MemoryError".to_owned(),
        message: String::new(),
        traceback: "MemoryError\n".to_owned(),
    })));
    let events = machine.feed(Input::End(Ended::new(End::Exited(0))));
    assert_eq!(summary(&events).verdict, Verdict::MemoryLimit);
}

#[test]
fn the_summary_carries_the_process_times() {
    let cases = prepared(1);
    let mut machine = Machine::started(Mode::Run, &cases);
    assert!(machine.feed(judged(0, Verdict::Accepted)).len() == 1);
    let mut ended = Ended::new(End::Exited(0));
    ended.cpu_time = Some(Duration::from_millis(12));
    ended.wall_time = Some(Duration::from_millis(30));
    let events = machine.feed(Input::End(ended));
    let summary = summary(&events);
    assert_eq!(summary.verdict, Verdict::Accepted);
    assert_eq!(summary.cpu_time_ns, Some(12_000_000));
    assert_eq!(summary.wall_time_ns, Some(30_000_000));
}

#[test]
fn a_started_machine_sends_no_second_started() {
    let cases = prepared(1);
    let mut machine = Machine::started(Mode::Run, &cases);
    let events = machine.feed(Input::Cancel);
    assert_eq!(events.len(), 1, "{events:#?}");
    assert_eq!(summary(&events).verdict, Verdict::Cancelled);
}

#[test]
fn large_outputs_and_messages_are_cut_in_reports_but_judged_whole() {
    let small = json!([1, 2, 3]);
    assert_eq!(cap_json(small.clone()), (small, false));
    let text = "é".repeat(REPORTED_KEPT);
    let (cut, was_cut) = cap_json(json!(text));
    assert!(was_cut);
    let Json::String(cut) = cut else {
        panic!("{cut:?}")
    };
    assert!(cut.len() < REPORTED_KEPT + 100, "{}", cut.len());
    assert!(cut.starts_with("\"éé"));
    assert!(cut.ends_with(&format!("(cut: {} bytes of JSON in all)", text.len() + 2)));
    // Escapes count: control characters six bytes each.
    let (_, was_cut) = cap_json(json!("\u{1}".repeat(REPORTED_KEPT / 4)));
    assert!(was_cut);
    let nested = json!(vec![vec![0u32; 1000]; 100]);
    assert!(cap_json(nested).1);

    assert_eq!(cap_text("short".to_owned()), "short");
    let long = cap_text("x".repeat(REPORTED_KEPT * 2));
    assert!(long.len() < REPORTED_KEPT + 100);
    assert!(long.ends_with(&format!("(cut: {} bytes in all)", REPORTED_KEPT * 2)));

    // Through the machine: the checker saw the whole output; the report carries the cut one.
    let cases = prepared(1);
    let mut machine = Machine::new(Mode::Run, &cases);
    let events = machine.feed(Input::Case(Judged {
        index: 0,
        verdict: Verdict::WrongAnswer,
        time_ns: 1,
        output: Some(json!("a".repeat(1 << 20))),
        message: Some("m".repeat(1 << 20)),
        stdout: String::new(),
        stderr: String::new(),
    }));
    let Event::Case(case) = &events[1] else {
        panic!("{events:#?}")
    };
    assert!(case.output_truncated);
    assert!(case.output.as_ref().unwrap().as_str().unwrap().len() < REPORTED_KEPT + 100);
    assert!(case.message.as_ref().unwrap().len() < REPORTED_KEPT + 100);
}
