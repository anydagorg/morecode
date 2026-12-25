//! The server's answers as a person reads them in a terminal. Pure: JSON in, text out. A field
//! this version does not know is ignored.

use std::fmt::Write;
use std::path::Path;

use morecode::client::Judged;
use morecode::position::line_column;
use morecode::topics;
use morecode::visuals::page_markdown;
use serde_json::{Value, json};

/// A value longer than this is cut where it is shown in a line.
const SHOWN: usize = 80;

/// How many lines of a traceback or of what a case printed are shown: the end says the most.
const LINES: usize = 12;

fn text(value: &Value) -> &str {
    value.as_str().unwrap_or_default()
}

fn items(value: &Value) -> impl Iterator<Item = &Value> {
    value.as_array().into_iter().flatten()
}

fn capitalised(word: &str) -> String {
    let mut letters = word.chars();
    letters
        .next()
        .map(|first| first.to_uppercase().chain(letters).collect())
        .unwrap_or_default()
}

pub fn verdict(code: &str) -> &str {
    match code {
        "accepted" => "Accepted",
        "too_slow" => "Works, but too slow",
        "too_much_memory" => "Works, but uses too much memory",
        "too_slow_and_too_much_memory" => "Works, but too slow and uses too much memory",
        "wrong_answer" => "Wrong answer",
        "time_limit" => "Too slow to finish",
        "memory_limit" => "Memory limit exceeded",
        "runtime_error" => "Runtime error",
        "syntax_error" => "Syntax error",
        "cancelled" => "Cancelled",
        "internal_error" => "Internal error",
        other => other,
    }
}

/// Nanoseconds, at the precision worth reading.
fn runtime(ns: u64) -> String {
    let ms = ns as f64 / 1e6;
    if ms >= 1000.0 {
        format!("{:.1} s", ms / 1000.0)
    } else if ms >= 10.0 {
        format!("{ms:.0} ms")
    } else if ms >= 0.1 {
        format!("{ms:.1} ms")
    } else {
        format!("{} µs", ns / 1000)
    }
}

/// A runtime over the reference solution's: `1.2×`, `852×`. A second decimal keeps a tiny one from
/// reading as nothing.
fn times(ratio: f64) -> String {
    if ratio >= 9.95 {
        format!("{ratio:.0}×")
    } else if ratio < 0.095 {
        format!("{ratio:.2}×")
    } else {
        format!("{ratio:.1}×")
    }
}

pub fn megabytes(bytes: u64) -> String {
    format!("{:.1} MB", bytes as f64 / f64::from(1u32 << 20))
}

/// Seconds as a timer shows them: `18:42`, `1:02:03`.
pub fn clock(seconds: u64) -> String {
    let (hours, minutes, seconds) = (seconds / 3600, seconds / 60 % 60, seconds % 60);
    if hours > 0 {
        format!("{hours}:{minutes:02}:{seconds:02}")
    } else {
        format!("{minutes:02}:{seconds:02}")
    }
}

/// A value on one line, cut when long.
fn short(value: &Value) -> String {
    let whole = value.to_string();
    match whole.char_indices().nth(SHOWN) {
        Some((end, _)) => format!("{}…", &whole[..end]),
        None => whole,
    }
}

/// `nums = [2,7], target = 9`, with the problem's parameter names.
fn arguments(input: &Value, problem: &Value) -> String {
    let names: Vec<&str> = items(&problem["signature"]["params"])
        .map(|param| text(&param["name"]))
        .collect();
    match input.as_array() {
        Some(values) => values
            .iter()
            .enumerate()
            .map(|(at, value)| match names.get(at) {
                Some(name) => format!("{name} = {}", short(value)),
                None => short(value),
            })
            .collect::<Vec<_>>()
            .join(", "),
        None => short(input),
    }
}

/// The last lines of `block`, indented under a case.
fn indented(block: &str) -> String {
    let lines: Vec<&str> = block.trim_end().lines().collect();
    let skipped = lines.len().saturating_sub(LINES);
    let mut shown = String::new();
    if skipped > 0 {
        shown.push_str("\n    …");
    }
    for line in &lines[skipped..] {
        let _ = write!(shown, "\n    {line}");
    }
    shown
}

/// A case's number as a person counts it, from 1.
fn number(case: &Value) -> u64 {
    case["index"].as_u64().unwrap_or(0) + 1
}

fn custom(name: &str) -> &'static str {
    if name.starts_with("custom:") {
        " (yours)"
    } else {
        ""
    }
}

/// One failing case: `case 4  s = "abba"   got 3   expected 2`, and what explains it.
fn failing(case: &Value, problem: &Value) -> String {
    let verdict_code = text(&case["verdict"]);
    let mut shown = format!("  case {}{}", number(case), custom(text(&case["name"])));
    if !case["input"].is_null() {
        let _ = write!(shown, "  {}", arguments(&case["input"], problem));
    }
    if verdict_code != "wrong_answer" {
        let _ = write!(shown, "   {}", verdict(verdict_code).to_lowercase());
    }
    if !case["output"].is_null() {
        let _ = write!(shown, "   got {}", short(&case["output"]));
    }
    if !case["expected"].is_null() {
        let _ = write!(shown, "   expected {}", short(&case["expected"]));
    }
    // A wrong answer is explained by the two values, unless the problem's own checker judged it,
    // there is nothing to compare with, or it is a design problem, whose reason names the call
    // that went wrong in a sequence too long to compare by eye.
    let explains = verdict_code != "wrong_answer"
        || case["expected"].is_null()
        || problem["checker"]["kind"] == "custom"
        || !problem["design"].is_null();
    if explains && let Some(message) = case["message"].as_str() {
        shown.push_str(&indented(message));
    }
    for stream in ["stdout", "stderr"] {
        let printed = text(&case[stream]);
        if !printed.trim().is_empty() {
            let _ = write!(shown, "\n  {stream}:{}", indented(printed));
        }
    }
    shown
}

/// A case as it ends, while the run goes on.
pub fn case_progress(case: &Value) -> String {
    let passed = case["verdict"] == "accepted";
    let mut shown = format!(
        "  {} case {}{}",
        if passed { '✓' } else { '✗' },
        number(case),
        custom(text(&case["name"])),
    );
    if let Some(ns) = case["time_ns"].as_u64() {
        let _ = write!(shown, "  {}", runtime(ns));
    }
    if !passed {
        let _ = write!(
            shown,
            "  {}",
            verdict(text(&case["verdict"])).to_lowercase()
        );
    }
    shown
}

/// What a correct solution costs too much of, or that a faster approach is likely; what the one
/// the time limit stopped had reached. `None` when there is nothing to say.
fn cost(finished: &Value) -> Option<String> {
    let compared = &finished["comparison"];
    let ratio = times(compared["ratio"].as_f64()?);
    if compared["stopped"] == true {
        let reference = compared["reference_runtime_ns"].as_u64().map(runtime)?;
        return (compared["too_slow"] == true).then(|| {
            format!(
                "  Stopped at {ratio} the CPU time of the reference solution, which finishes every \
                 case in {reference}."
            )
        });
    }
    let mut over = Vec::new();
    let mut less = Vec::new();
    if compared["too_slow"] == true {
        let limit = times(compared["time_factor"].as_f64()?);
        over.push(format!(
            "takes {ratio} the CPU time of the reference solution (limit {limit})"
        ));
        less.push("does less work");
    }
    if compared["too_much_memory"] == true {
        let more = finished["memory_bytes"]
            .as_u64()?
            .saturating_sub(compared["reference_memory_bytes"].as_u64()?);
        let limit = compared["extra_memory_bytes"].as_u64()?;
        over.push(format!(
            "uses {} more memory than the reference solution (limit {})",
            megabytes(more),
            megabytes(limit)
        ));
        less.push("keeps less at once");
    }
    if !over.is_empty() {
        return Some(format!(
            "  Your logic is right: every case gave the correct answer. It is not accepted because \
             it {}.\n  Look for an approach that {}.",
            over.join(" and "),
            less.join(" and ")
        ));
    }
    (compared["faster_approach"] == true).then(|| {
        format!(
            "  There is probably a faster approach: this one takes {ratio} the CPU time of the \
             reference solution."
        )
    })
}

/// What a Submit is doing, as it goes on to it.
pub fn step(step: &str) -> Option<&'static str> {
    match step {
        "reference" => Some("  running the reference solution"),
        "solution" => Some("  running your solution"),
        "comparing" => Some("  comparing the two"),
        _ => None,
    }
}

/// The end of a Run or a Submit. `spent` is the time the user took to solve it, in seconds.
pub fn result(slug: &str, problem: &Value, judged: &Judged, spent: Option<u64>) -> String {
    let finished = &judged.finished;
    let mut shown = format!(
        "  {}  {}/{} cases",
        verdict(text(&finished["verdict"])),
        finished["passed"],
        finished["total"],
    );
    if let Some(ns) = finished["runtime_ns"].as_u64() {
        let _ = write!(shown, "   {}", runtime(ns));
    }
    if let Some(bytes) = finished["memory_bytes"].as_u64() {
        let _ = write!(shown, "   {}", megabytes(bytes));
    }
    // One that is not accepted says it below, with what it means.
    let compared = finished["ref_ratio"]
        .as_f64()
        .filter(|_| finished["verdict"] == "accepted")
        .map(|ratio| format!("{} the reference", times(ratio)));
    let solved = spent.map(|seconds| format!("solved in {}", clock(seconds)));
    let after: Vec<String> = compared.into_iter().chain(solved).collect();
    if !after.is_empty() {
        let _ = write!(shown, "\n  {}", after.join(" · "));
    }
    if let Some(cost) = cost(finished) {
        let _ = write!(shown, "\n{cost}");
    }
    let syntax = &finished["syntax_error"];
    if !syntax.is_null() {
        let _ = write!(shown, "\n  {}", text(&syntax["type"]));
        if let Some(line) = syntax["line"].as_u64() {
            let _ = write!(shown, " on line {line}");
        }
        let _ = write!(shown, ": {}", text(&syntax["message"]));
        if let Some(source) = syntax["text"].as_str() {
            shown.push_str(&indented(source));
        }
    } else if let Some(error) = finished["error"].as_str() {
        let _ = write!(shown, "\n  {}", error.trim_end());
    }
    for case in judged.cases.iter().filter(|c| c["verdict"] != "accepted") {
        let _ = write!(shown, "\n{}", failing(case, problem));
    }
    // Only a recorded run has cases to keep, and a case of the user's is kept already.
    let to_keep = judged
        .cases
        .iter()
        .find(|c| c["verdict"] != "accepted" && custom(text(&c["name"])).is_empty());
    if let Some(case) = to_keep
        && !finished["submission"].is_null()
    {
        let number = number(case);
        let _ = write!(shown, "\n  keep it: morecode case keep {slug} {number}");
    }
    shown
}

fn table(rows: &[Vec<String>]) -> String {
    let columns = rows.iter().map(Vec::len).max().unwrap_or(0);
    let widths: Vec<usize> = (0..columns)
        .map(|column| {
            rows.iter()
                .filter_map(|row| row.get(column))
                .map(|cell| cell.chars().count())
                .max()
                .unwrap_or(0)
        })
        .collect();
    rows.iter()
        .map(|row| {
            let mut line = String::new();
            for (cell, width) in row.iter().zip(&widths) {
                let _ = write!(line, "  {cell:<width$}");
            }
            line.trim_end().to_owned()
        })
        .collect::<Vec<_>>()
        .join("\n")
}

fn listed(problem: &Value) -> Vec<String> {
    let solved = problem["status"] == "solved";
    let mut how = match text(&problem["status"]) {
        "attempted" => "tried".to_owned(),
        _ => problem["best_runtime_ns"]
            .as_u64()
            .filter(|_| solved)
            .map(runtime)
            .unwrap_or_default(),
    };
    if problem["starred"] == true {
        how = format!("{how} ★").trim_start().to_owned();
    }
    vec![
        if solved { "✓" } else { "·" }.to_owned(),
        text(&problem["slug"]).to_owned(),
        capitalised(text(&problem["difficulty"])),
        how,
    ]
}

/// A row of `problem` with, when `named`, its topics in the last column: "topic hidden" for a
/// hidden one, unless `show`.
fn with_topics(problem: &Value, named: bool, show: bool) -> Vec<String> {
    let mut row = listed(problem);
    if named {
        row.push(topic_names(problem, show));
    }
    row
}

/// The topics of `problem` on one line, or that they are hidden.
fn topic_names(problem: &Value, show: bool) -> String {
    if topics::hidden(problem) && !show {
        return topics::HIDDEN.to_owned();
    }
    let names: Vec<&str> = items(&problem["topics"]).map(text).collect();
    names.join(", ")
}

/// Lists name topics only when asked to, or when one of them is hidden.
fn names_topics<'a>(mut problems: impl Iterator<Item = &'a Value>, show: bool) -> bool {
    show || problems.any(topics::hidden)
}

pub fn problems(found: &Value, show: bool) -> String {
    let named = names_topics(items(found), show);
    let rows: Vec<_> = items(found)
        .map(|problem| with_topics(problem, named, show))
        .collect();
    if rows.is_empty() {
        "  no problem matches".to_owned()
    } else {
        table(&rows)
    }
}

pub fn picked(problem: &Value) -> String {
    table(&[vec![
        text(&problem["title"]).to_owned(),
        capitalised(text(&problem["difficulty"])),
        text(&problem["slug"]).to_owned(),
    ]])
}

pub fn progress(progress: &Value) -> String {
    let mut shown = format!(
        "  {} solved · {} attempted · {} not started",
        progress["solved"], progress["attempted"], progress["todo"]
    );
    let started: Vec<_> = items(&progress["problems"])
        .filter(|problem| problem["status"] != "todo" || problem["starred"] == true)
        .map(listed)
        .collect();
    if !started.is_empty() {
        let _ = write!(shown, "\n{}", table(&started));
    }
    shown
}

/// A topic of the stats, with its subject when it is not Algorithms.
fn stats_topic(topic: &Value) -> String {
    topic_of(text(&topic["name"]), text(&topic["subject"]), "algorithms")
}

/// The stats as the plan shows them: the solved counts, the last 12 weeks and the ranked topics.
pub fn stats(stats: &Value) -> String {
    if stats["solved"].as_u64() == Some(0) {
        return "Nothing solved yet.".to_owned();
    }
    let by = &stats["by_difficulty"];
    let tally = |name: &str| {
        let of = &by[name];
        format!(
            "{} {} of {}",
            capitalised(name),
            of["solved"].as_u64().unwrap_or(0),
            of["total"].as_u64().unwrap_or(0)
        )
    };
    let mut shown = format!(
        "Solved {} of {}   {}   {}   {}",
        stats["solved"].as_u64().unwrap_or(0),
        stats["total"].as_u64().unwrap_or(0),
        tally("easy"),
        tally("medium"),
        tally("hard"),
    );

    let weeks: Vec<&Value> = items(&stats["weeks"]).collect();
    let count = weeks.len();
    let _ = write!(
        shown,
        "\n\n{:<20}{:>4}{:>11}",
        "Last 12 weeks", "New", "Reviewed"
    );
    for (at, week) in weeks.into_iter().enumerate() {
        let label = if at + 1 == count {
            "this week".to_owned()
        } else {
            short_date(text(&week["start"]))
        };
        let _ = write!(
            shown,
            "\n  {:<18}{:>4}{:>11}",
            label,
            week["new"].as_u64().unwrap_or(0),
            week["reviewed"].as_u64().unwrap_or(0)
        );
    }

    let topics: Vec<&Value> = items(&stats["topics"]).collect();
    if !topics.is_empty() {
        let headers = [
            "Topics to work on",
            "Solved",
            "Right first time",
            "Usual time",
        ];
        let rows: Vec<Vec<String>> = topics
            .iter()
            .filter(|topic| topic["ranked"] == true)
            .map(|topic| {
                let solved = topic["solved"].as_u64().unwrap_or(0);
                vec![
                    // Indented under its heading, and counted in the column's width.
                    format!("  {}", stats_topic(topic)),
                    format!("{solved} of {}", topic["total"].as_u64().unwrap_or(0)),
                    format!(
                        "{} of {solved}",
                        topic["right_first_time"].as_u64().unwrap_or(0)
                    ),
                    topic["usual_time_seconds"]
                        .as_f64()
                        .map_or_else(|| "–".to_owned(), |seconds| clock(seconds.round() as u64)),
                ]
            })
            .collect();
        let mut widths: Vec<usize> = headers
            .iter()
            .map(|header| header.chars().count())
            .collect();
        for row in &rows {
            for (at, cell) in row.iter().enumerate() {
                widths[at] = widths[at].max(cell.chars().count());
            }
        }
        let line = |cells: &[String]| {
            cells
                .iter()
                .enumerate()
                .map(|(at, cell)| {
                    let width = widths[at];
                    if at + 1 == cells.len() {
                        cell.clone()
                    } else {
                        format!("{cell:<width$}  ")
                    }
                })
                .collect::<String>()
                .trim_end()
                .to_owned()
        };
        let headings: Vec<String> = headers.iter().map(|header| (*header).to_owned()).collect();
        let _ = write!(shown, "\n\n{}", line(&headings));
        for row in &rows {
            let _ = write!(shown, "\n{}", line(row));
        }
        let unranked: Vec<String> = topics
            .iter()
            .filter(|topic| topic["ranked"] != true)
            .map(|topic| stats_topic(topic))
            .collect();
        if !unranked.is_empty() {
            let _ = write!(
                shown,
                "\nNot ranked yet (under three solved): {}",
                unranked.join(", ")
            );
        }
    }
    shown
}

/// `2026-09-28` as `28 Sep`.
fn short_date(iso: &str) -> String {
    const MONTHS: [&str; 12] = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
    ];
    let mut parts = iso.split('-');
    let (Some(_year), Some(month), Some(day)) = (parts.next(), parts.next(), parts.next()) else {
        return iso.to_owned();
    };
    let Some(month) = month
        .parse::<usize>()
        .ok()
        .and_then(|month| month.checked_sub(1))
    else {
        return iso.to_owned();
    };
    let Some(name) = MONTHS.get(month) else {
        return iso.to_owned();
    };
    let Some(day) = day.parse::<u32>().ok() else {
        return iso.to_owned();
    };
    format!("{day} {name}")
}

/// A subject's name, as `GET /api/subjects` gives it, from its id.
fn subject_name(id: &str) -> &str {
    match id {
        "algorithms" => "Algorithms",
        "system-design" => "System design",
        "data-engineering" => "Data engineering",
        other => other,
    }
}

/// The topic `name` of `subject`, which is named after it unless it is `usual`, the one the command
/// takes when none is given: two subjects may have a topic of the same name.
fn topic_of(name: &str, subject: &str, usual: &str) -> String {
    if subject.is_empty() || subject == usual {
        name.to_owned()
    } else {
        format!("{name} · {}", subject_name(subject))
    }
}

/// The subjects, each with its id (what `--subject` takes), its packs and its counts.
pub fn subjects(found: &Value) -> String {
    let rows: Vec<_> = items(found)
        .map(|subject| {
            let count = |key: &str| subject[key].as_u64().unwrap_or(0);
            let mut done = vec![format!(
                "{} of {} topics done",
                count("topics_done"),
                count("topics")
            )];
            done.push(format!(
                "{} of {} pages read",
                count("pages_read"),
                count("pages")
            ));
            if count("problems") > 0 {
                done.push(format!(
                    "{} of {} problems solved",
                    count("solved"),
                    count("problems")
                ));
            }
            let packs: Vec<&str> = items(&subject["packs"]).map(text).collect();
            vec![
                text(&subject["name"]).to_owned(),
                text(&subject["id"]).to_owned(),
                done.join(", "),
                format!("packs: {}", packs.join(", ")),
            ]
        })
        .collect();
    if rows.is_empty() {
        "  no subjects: no pack is installed".to_owned()
    } else {
        table(&rows)
    }
}

/// The decks, one row each: the topic and its slug, the subject, the cards, how many are known and
/// how many are due.
pub fn decks(found: &Value) -> String {
    let rows: Vec<_> = items(found)
        .map(|deck| {
            vec![
                text(&deck["name"]).to_owned(),
                text(&deck["topic"]).to_owned(),
                subject_name(text(&deck["subject"])).to_owned(),
                cards_count(deck),
                known_of(deck),
                due_of(deck),
            ]
        })
        .collect();
    if rows.is_empty() {
        "  no decks: no installed pack has flashcards, or none is due".to_owned()
    } else {
        table(&rows)
    }
}

fn cards_count(deck: &Value) -> String {
    match deck["cards"].as_u64() {
        Some(1) => "1 card".to_owned(),
        count => format!("{} cards", count.unwrap_or(0)),
    }
}

/// "6 of 14 known", or "new" for a deck never studied.
fn known_of(deck: &Value) -> String {
    if deck["new"] == deck["cards"] {
        "new".to_owned()
    } else {
        format!("{} of {} known", deck["known"], deck["cards"])
    }
}

fn due_of(deck: &Value) -> String {
    match deck["due"].as_u64() {
        Some(0) | None => String::new(),
        Some(due) => format!("{due} due"),
    }
}

/// When a card comes back, as a list says it.
fn card_day(card: &Value) -> String {
    match text(&card["state"]) {
        "new" => "new".to_owned(),
        "mastered" => "mastered".to_owned(),
        "due" if card["known"] == false => "due: answered wrong last".to_owned(),
        "due" if card["days"] == 0 => "due today".to_owned(),
        "due" => format!("due, {}", review_day(card)),
        _ if card["days"] == 1 => "back tomorrow".to_owned(),
        _ => format!("back on {}", review_day(card)),
    }
}

/// What a right answer gives a card: "back tomorrow", "back in 3 days", or "mastered".
fn if_right(card: &Value) -> String {
    let next = &card["if_right"];
    match (text(&next["kind"]), next["days"].as_u64()) {
        ("mastered", _) => "mastered".to_owned(),
        (_, Some(1)) => "back tomorrow".to_owned(),
        (_, days) => format!("back in {} days", days.unwrap_or(1)),
    }
}

/// A card as a deck or a session shows it: its question, its answer under it, and where it stands.
fn card(card: &Value, number: usize) -> String {
    let mut shown = format!(
        "{number}. {}  ({})",
        text(&card["question"]).trim(),
        text(&card["id"])
    );
    for line in text(&card["answer"]).trim().lines() {
        let _ = write!(shown, "\n   {line}");
    }
    let mut facts = vec![card_day(card)];
    if let Some(part) = card["part"].as_object() {
        let title = part["title"]
            .as_str()
            .unwrap_or_else(|| text(&part["slug"]));
        facts.push(format!("from {title}"));
    }
    let _ = write!(shown, "\n   {}", facts.join(" · "));
    shown
}

/// A deck's lesson parts, one row each in the lesson's order: the part and its slug (what `morecode
/// study --part` takes), its cards, how many are known and how many are due.
fn deck_parts(deck: &Value) -> String {
    let rows: Vec<_> = items(&deck["parts"])
        .map(|part| {
            vec![
                part["title"]
                    .as_str()
                    .unwrap_or_else(|| text(&part["slug"]))
                    .to_owned(),
                text(&part["slug"]).to_owned(),
                cards_count(part),
                known_of(part),
                due_of(part),
            ]
        })
        .collect();
    table(&rows)
}

/// A deck: its counts, its lesson parts when its cards come from two or more, then every card.
pub fn deck(found: &Value) -> String {
    let deck = &found["deck"];
    let mut facts = vec![
        subject_name(text(&deck["subject"])).to_owned(),
        cards_count(deck),
        known_of(deck),
    ];
    facts.extend(Some(due_of(deck)).filter(|due| !due.is_empty()));
    let mut shown = format!(
        "{} ({}) · {}",
        text(&deck["name"]),
        text(&deck["topic"]),
        facts.join(" · ")
    );
    if items(&deck["parts"]).count() >= 2 {
        let _ = write!(shown, "\n\nParts\n{}", deck_parts(deck));
    }
    for (at, found) in items(&found["cards"]).enumerate() {
        let _ = write!(shown, "\n\n{}", card(found, at + 1));
    }
    shown
}

/// A session: how far it is, then its next card and how to answer it, or that it is over.
pub fn card_session(session: &Value) -> String {
    let id = session["id"].as_i64().unwrap_or(0);
    // A session of every due card of a subject has no deck: its cards say their topic.
    let section = session["deck"].is_null();
    let topic = |name: &Value| topic_of(text(name), text(&session["subject"]), "system-design");
    let name = if section {
        format!(
            "the due cards of {}",
            subject_name(text(&session["subject"]))
        )
    } else if let Some(part) = session["part"].as_object() {
        let title = part["title"]
            .as_str()
            .unwrap_or_else(|| text(&part["slug"]));
        format!("{} · {title}", topic(&session["deck"]["name"]))
    } else {
        topic(&session["deck"]["name"])
    };
    let total = items(&session["cards"]).count();
    let left = items(&session["left"]).count();
    let wrong = match session["wrong"].as_u64() {
        Some(1) => "1 wrong answer".to_owned(),
        count => format!("{} wrong answers", count.unwrap_or(0)),
    };
    if session["over"] == true {
        let mut over = format!(
            "Session {id} of {name} is over: {} of {total} right, {wrong}.",
            session["right"]
        );
        if !section {
            // A part's session says how far the part is; a deck's, the deck.
            let of = if session["part"].is_object() {
                &session["part"]
            } else {
                &session["deck"]
            };
            let _ = write!(over, " {} of {} cards known.", of["known"], of["cards"]);
        }
        return over;
    }
    let mut shown = format!(
        "Session {id} of {name}: {} of {total} right, {left} left, {wrong}",
        session["right"]
    );
    let next = text(&session["next"]);
    if let Some((at, found)) = items(&session["cards"])
        .enumerate()
        .find(|(_, card)| text(&card["id"]) == next)
    {
        if section {
            let _ = write!(shown, "\n\n{}", text(&found["topic_name"]));
        }
        let _ = write!(
            shown,
            "\n\n{}\n\nRight: {}. Wrong: again before the session ends.\n  morecode study answer {id} {next} right|wrong",
            card(found, at + 1),
            if_right(found),
        );
    }
    shown
}

/// A card just answered, then its session.
pub fn card_answered(answered: &Value) -> String {
    let found = &answered["card"];
    let id = text(&found["id"]);
    let said = if found["known"] == true {
        format!("{id}: right, {}", card_day(found))
    } else {
        format!("{id}: wrong, it comes back before the session ends")
    };
    format!("{said}\n{}", card_session(&answered["session"]))
}

/// The learning path: the topics in order, under their group's heading, with a `✓` on a topic
/// that is done and a `▶` on the current one.
pub fn path(path: &Value) -> String {
    let current = path["current"].as_str();
    let rows: Vec<_> = items(&path["topics"])
        .map(|topic| {
            let mark = if topic["state"] == "done" {
                "✓"
            } else if Some(text(&topic["slug"])) == current {
                "▶"
            } else {
                "·"
            };
            let state = match text(&topic["state"]) {
                "done" => "done",
                "in_progress" => "in progress",
                _ => "not started",
            };
            let lesson = &topic["lesson"];
            let parts = items(&lesson["parts"]).count();
            let read = items(&lesson["parts"])
                .filter(|part| part["read"] == true)
                .count();
            let lesson_state = match (parts, read) {
                (0, _) => "no lesson".to_owned(),
                (_, 0) => "lesson not read".to_owned(),
                _ if lesson["read"] == true => "lesson read".to_owned(),
                _ => format!("lesson {read}/{parts} read"),
            };
            let minutes = if parts == 0 {
                String::new()
            } else {
                format!("{} min", lesson["minutes"])
            };
            let problems = match (topic["total"].as_u64(), topic["cards"].as_u64()) {
                (Some(0) | None, Some(1..)) => String::new(),
                (Some(0) | None, _) => "no problems".to_owned(),
                (Some(total), _) => format!("{}/{total} solved", topic["solved"]),
            };
            let cards = match topic["cards"].as_u64() {
                Some(0) | None => String::new(),
                Some(cards) => format!("{}/{cards} known", topic["known"]),
            };
            vec![
                mark.to_owned(),
                format!("{}. {}", topic["number"], text(&topic["name"])),
                state.to_owned(),
                lesson_state,
                minutes,
                [problems, cards]
                    .into_iter()
                    .filter(|it| !it.is_empty())
                    .collect::<Vec<_>>()
                    .join(", "),
            ]
        })
        .collect();
    // Algorithms, the subject left out, is not named; another is.
    let of = match text(&path["subject"]) {
        "" | "algorithms" => String::new(),
        subject => format!(" of {}", subject_name(subject)),
    };
    let mut shown = match path["total"].as_u64() {
        Some(0) | None => return format!("  there is no learning path{of}: no pack has one"),
        Some(total) => format!(
            "  Learning path{of}: {} of {total} topics done",
            path["done"]
        ),
    };
    if let Some(current) = items(&path["topics"]).find(|t| Some(text(&t["slug"])) == current) {
        let _ = write!(
            shown,
            ", now {}. {}",
            current["number"],
            text(&current["name"])
        );
    }
    let mut group: Option<Option<&str>> = None;
    for (topic, line) in items(&path["topics"]).zip(table(&rows).lines()) {
        let this = topic["group"].as_str();
        if group != Some(this) {
            group = Some(this);
            if let Some(name) = this {
                let _ = write!(shown, "\n\n  {name}");
            } else {
                // No group is named: one list, under the heading.
                shown.push('\n');
            }
        }
        let _ = write!(shown, "\n{line}");
    }
    shown
}

/// `nums: list[int], target: int`.
fn parameters(params: &Value) -> Vec<String> {
    items(params)
        .map(|param| format!("{}: {}", text(&param["name"]), text(&param["type"])))
        .collect()
}

/// What the user writes: `Solution.twoSum(nums: list[int], target: int) -> list[int]`; a design
/// problem's constructor and the methods its calls name; a round trip's two methods.
fn interface(problem: &Value) -> String {
    let signature = &problem["signature"];
    let class = text(&signature["class"]);
    let mut params = parameters(&signature["params"]);
    if let Some(methods) = problem["design"].as_array() {
        // The last input is the calls, not a parameter of the constructor.
        params.pop();
        let calls = items(&signature["params"])
            .last()
            .map_or("calls", |param| text(&param["name"]));
        let mut shown = format!(
            "{class}({}), then the calls in `{calls}`, each one of:",
            params.join(", ")
        );
        for method in methods {
            let _ = write!(
                shown,
                "\n  {}({}) -> {}",
                text(&method["name"]),
                parameters(&method["params"]).join(", "),
                text(&method["returns"])
            );
        }
        return shown;
    }
    let method = text(&signature["method"]);
    let returns = text(&signature["returns"]);
    let mut shown = format!("{class}.{method}({}) -> {returns}", params.join(", "));
    if let Some(decode) = problem["round_trip"]["decode"].as_str() {
        let given = items(&signature["params"]).next();
        let (name, ty) = given.map_or(("x", ""), |p| (text(&p["name"]), text(&p["type"])));
        let _ = write!(
            shown,
            "\n{class}.{decode}(data: {returns}) -> {ty}, so that {decode}({method}({name})) == {name}"
        );
    }
    shown
}

/// `show` names the topics even when they are hidden.
pub fn problem(problem: &Value, hints: bool, solution: bool, show: bool) -> String {
    let hidden = topics::hidden(problem) && !show;
    let names = topic_names(problem, show);
    let mut facts = vec![capitalised(text(&problem["difficulty"]))];
    if !names.is_empty() {
        facts.push(names);
    }
    facts.push(match text(&problem["status"]) {
        "todo" => "not started".to_owned(),
        status => status.to_owned(),
    });
    if problem["starred"] == true {
        facts.push("starred".to_owned());
    }
    if let Some(cases) = problem["case_count"].as_u64() {
        facts.push(format!(
            "{cases} {}",
            if cases == 1 { "case" } else { "cases" }
        ));
    }
    let statement = text(&problem["statement"]);
    let statement = if hidden {
        topics::without_wiki_links(statement)
    } else {
        statement.to_owned()
    };
    let mut shown = format!(
        "{} ({})\n{}\n{}\n\n{}",
        text(&problem["title"]),
        text(&problem["slug"]),
        facts.join(" · "),
        interface(problem),
        statement.trim_end(),
    );
    if let Some(video) = problem["video"].as_str() {
        let _ = write!(shown, "\n\nVideo (needs internet): {video}");
    }
    let count = items(&problem["hints"]).count();
    if hints {
        for (number, hint) in items(&problem["hints"]).enumerate() {
            let _ = write!(shown, "\n\nHint {}\n{}", number + 1, text(hint).trim_end());
        }
    }
    if solution {
        let _ = write!(shown, "\n\n{}", text(&problem["solution"]).trim_end());
    }
    let pages: Vec<&str> = items(&problem["wiki"])
        .map(|page| text(&page["slug"]))
        .collect();
    if !pages.is_empty() && !hidden {
        let _ = write!(shown, "\n\nWiki: {}", pages.join(", "));
    }
    let mut more = Vec::new();
    if !hints && count > 0 {
        more.push(format!("--hints shows {count}"));
    }
    if !solution {
        more.push("--solution explains it".to_owned());
    }
    if hidden {
        more.push("--topics names the topics".to_owned());
    }
    if !more.is_empty() {
        let _ = write!(shown, "\n\n({})", more.join(", "));
    }
    shown
}

/// One line a page: its slug, title and topics, and what an overview says of its topic.
fn pages(found: &Value) -> String {
    let rows: Vec<_> = items(found)
        .map(|page| {
            let topics: Vec<&str> = items(&page["topics"]).map(text).collect();
            vec![
                text(&page["slug"]).to_owned(),
                text(&page["title"]).to_owned(),
                topics.join(", "),
                text(&page["overview"]).to_owned(),
                if page["read"] == true { "read" } else { "" }.to_owned(),
            ]
        })
        .collect();
    table(&rows)
}

pub fn wiki(found: &Value) -> String {
    if items(found).next().is_none() {
        "  no wiki page matches".to_owned()
    } else {
        pages(found)
    }
}

/// What marking a page read, or taking the mark away, did.
pub fn lesson_read(answer: &Value) -> String {
    let slug = text(&answer["slug"]);
    if answer["read"] == true {
        format!("marked {slug} read")
    } else {
        format!("unmarked {slug}")
    }
}

pub fn wiki_page(page: &Value, now: i64) -> String {
    let mut shown = format!("{} ({})", text(&page["title"]), text(&page["slug"]));
    let topics: Vec<&str> = items(&page["topics"]).map(text).collect();
    if !topics.is_empty() {
        let _ = write!(shown, "\n{}", topics.join(", "));
    }
    if let Some(at) = page["read_at"].as_i64() {
        let _ = write!(shown, "\nRead {}", ago(at, now));
    }
    let _ = write!(shown, "\n\n{}", page_markdown(page).trim_end());
    if items(&page["problems"]).next().is_some() {
        // The page is about a topic: nothing is hidden here.
        let rows: Vec<_> = items(&page["problems"]).map(listed).collect();
        let _ = write!(shown, "\n\nProblems\n{}", table(&rows));
    }
    if items(&page["backlinks"]).next().is_some() {
        let _ = write!(shown, "\n\nLinked from\n{}", pages(&page["backlinks"]));
    }
    let beside: Vec<String> = [("Previous", "previous"), ("Next", "next")]
        .into_iter()
        .filter_map(|(label, key)| Some(format!("{label}: {}", page[key]["slug"].as_str()?)))
        .collect();
    if !beside.is_empty() {
        let _ = write!(shown, "\n\n{}", beside.join("\n"));
    }
    shown
}

/// The letter of choice `index` (from 0): `A`, `B`, …
fn letter(index: &Value) -> String {
    let index = index.as_u64().unwrap_or(0);
    u8::try_from(index)
        .ok()
        .and_then(|i| b'A'.checked_add(i))
        .map_or_else(|| index.to_string(), |b| char::from(b).to_string())
}

/// A quiz's best score and whether it is passed: "best 8 of 10, passed", or "not taken".
fn quiz_standing(quiz: &Value) -> String {
    let best = &quiz["best"];
    if !best.is_object() {
        return "not taken".to_owned();
    }
    let mut standing = format!(
        "best {} of {}",
        best["score"].as_u64().unwrap_or(0),
        best["questions"].as_u64().unwrap_or(0)
    );
    if quiz["passed"] == true {
        standing.push_str(", passed");
    }
    standing
}

/// How many right answers pass a quiz of `questions` at `percent`.
fn pass_line(questions: u64, percent: u64) -> u64 {
    (questions * percent).div_ceil(100)
}

/// The quizzes, each with its topic, its questions and the best score.
pub fn quizzes(found: &Value) -> String {
    let rows: Vec<_> = items(found)
        .map(|quiz| {
            vec![
                text(&quiz["slug"]).to_owned(),
                text(&quiz["title"]).to_owned(),
                format!(
                    "{} · {}",
                    text(&quiz["topic"]),
                    subject_name(text(&quiz["subject"]))
                ),
                format!("{} questions", quiz["question_count"].as_u64().unwrap_or(0)),
                quiz_standing(quiz),
            ]
        })
        .collect();
    if rows.is_empty() {
        "  no quiz matches".to_owned()
    } else {
        table(&rows)
    }
}

/// A quiz's questions, each with its choices by letter, and how to answer them.
pub fn quiz(quiz: &Value) -> String {
    let slug = text(&quiz["slug"]);
    let questions = quiz["questions"].as_array().map_or(0, Vec::len) as u64;
    let percent = quiz["pass_percent"].as_u64().unwrap_or(80);
    let mut shown = format!(
        "{} ({slug})\n{} · {questions} questions · {} · passed at {} of {questions}",
        text(&quiz["title"]),
        topic_of(
            text(&quiz["topic"]),
            text(&quiz["subject"]),
            "system-design"
        ),
        quiz_standing(quiz),
        pass_line(questions, percent),
    );
    for question in items(&quiz["questions"]) {
        let _ = write!(
            shown,
            "\n\n{}. {}",
            question["number"].as_u64().unwrap_or(0),
            text(&question["question"])
        );
        for (at, choice) in items(&question["choices"]).enumerate() {
            let _ = write!(shown, "\n   {}. {}", letter(&at.into()), text(choice));
        }
    }
    let _ = write!(
        shown,
        "\n\nAnswer them all with `morecode quiz take {slug} <a letter each>`, or check one with \
         `morecode quiz check {slug} <number> <letter>`."
    );
    shown
}

/// Why the right choice is right, and the lesson part to read.
fn why(checked: &Value) -> String {
    let mut shown = text(&checked["why"]).to_owned();
    if let Some(part) = checked["part"].as_str() {
        let page = part.split_once('#').map_or(part, |(page, _)| page);
        let _ = write!(shown, "\nRead more: morecode wiki {page}");
    }
    shown
}

/// One answer, checked.
pub fn quiz_check(checked: &Value) -> String {
    let verdict = if checked["right"] == true {
        "Right.".to_owned()
    } else {
        format!("Not quite: the answer is {}.", letter(&checked["answer"]))
    };
    format!("{verdict}\n{}", why(checked))
}

/// An attempt: its score, the best, and each question.
pub fn quiz_result(result: &Value) -> String {
    let attempt = &result["attempt"];
    let quiz = &result["quiz"];
    let mut shown = format!(
        "{} of {}, {}",
        attempt["score"].as_u64().unwrap_or(0),
        attempt["questions"].as_u64().unwrap_or(0),
        if attempt["passed"] == true {
            "passed"
        } else {
            "not passed"
        },
    );
    let _ = write!(
        shown,
        ". {}{}.",
        capitalised(&quiz_standing(quiz)),
        if result["new_best"] == true {
            " (a new best)"
        } else {
            ""
        }
    );
    for checked in items(&result["results"]) {
        let number = checked["number"].as_u64().unwrap_or(0);
        if checked["right"] == true {
            let _ = write!(shown, "\n\n✓ {number}. {}", letter(&checked["answer"]));
        } else {
            let _ = write!(
                shown,
                "\n\n✕ {number}. {}, but the answer is {}",
                letter(&checked["choice"]),
                letter(&checked["answer"])
            );
        }
        shown.push_str(&indented(&why(checked)));
    }
    shown
}

/// How to add MoreCode to each agent, or to `only` that one (`claude-code`, `opencode` or
/// `other`). With every agent, the AppImage's link comes first, when there is one, and the last
/// use at the end.
pub fn agents(agents: &Value, only: Option<&str>, now: i64) -> String {
    let mut shown = Vec::new();
    if let Some(link) = agents["link"].as_array()
        && only.is_none()
    {
        let commands: Vec<&str> = link.iter().map(text).collect();
        shown.push(format!(
            "First, link this AppImage as the `morecode` command:\n{}",
            under_step(&commands.join("\n"))
        ));
    }
    for agent in items(&agents["setup"]).filter(|agent| only.is_none_or(|id| agent["agent"] == id))
    {
        let mut block = text(&agent["name"]).to_owned();
        for step in items(&agent["steps"]) {
            let _ = write!(
                block,
                "\n  {}\n{}",
                text(&step["what"]),
                under_step(text(&step["text"]))
            );
        }
        shown.push(block);
    }
    if only.is_some() {
        return shown.join("\n\n");
    }
    let used = &agents["last_use"];
    shown.push(if used.is_object() {
        format!(
            "Last used by an agent {}: {}, calling {}",
            ago(used["at"].as_i64().unwrap_or(0), now),
            text(&used["client"]),
            text(&used["tool"]),
        )
    } else {
        "No agent has used MoreCode yet.".to_owned()
    });
    shown.join("\n\n")
}

/// Each line of `text` indented to go under a step, none left out.
fn under_step(text: &str) -> String {
    text.lines()
        .map(|line| format!("    {line}"))
        .collect::<Vec<_>>()
        .join("\n")
}

/// How long ago `then` was, both in milliseconds since the Unix epoch.
fn ago(then: i64, now: i64) -> String {
    let seconds = now.saturating_sub(then).max(0) / 1000;
    match seconds {
        0..60 => "just now".to_owned(),
        60..3600 => format!("{} min ago", seconds / 60),
        3600..86_400 => format!("{} h ago", seconds / 3600),
        86_400..172_800 => "1 day ago".to_owned(),
        _ => format!("{} days ago", seconds / 86_400),
    }
}

fn summary(submission: &Value) -> Vec<String> {
    if submission["not_run"] == true {
        let mut row = vec![String::new(); 8];
        row[1] = text(&submission["slug"]).to_owned();
        // Its id is not a submission's, so say what takes it.
        row[3] = format!("Not run (--not-run {})", submission["id"]);
        return row;
    }
    vec![
        format!("#{}", submission["id"]),
        text(&submission["slug"]).to_owned(),
        text(&submission["mode"]).to_owned(),
        verdict(text(&submission["verdict"])).to_owned(),
        format!("{}/{}", submission["passed"], submission["total"]),
        submission["runtime_ns"]
            .as_u64()
            .map(runtime)
            .unwrap_or_default(),
        submission["memory_kb"]
            .as_u64()
            .map(|kb| megabytes(kb * 1024))
            .unwrap_or_default(),
        submission["ref_ratio"]
            .as_f64()
            .map(|ratio| format!("{} ref", times(ratio)))
            .unwrap_or_default(),
    ]
}

pub fn history(found: &Value, now: i64) -> String {
    let rows: Vec<_> = items(found)
        .map(|submission| {
            let mut row = summary(submission);
            row.push(ago(submission["created_at"].as_i64().unwrap_or(0), now));
            row
        })
        .collect();
    if rows.is_empty() {
        "  nothing run yet".to_owned()
    } else {
        table(&rows)
    }
}

/// A problem's solve times, oldest first, with the best one marked.
pub fn solve_times(found: &Value, now: i64) -> String {
    let best = found["best"]["submission"].as_i64();
    let rows: Vec<_> = items(&found["times"])
        .map(|time| {
            let mut row = vec![
                format!("#{}", time["submission"]),
                clock(time["seconds"].as_u64().unwrap_or(0)),
                ago(time["created_at"].as_i64().unwrap_or(0), now),
            ];
            if time["submission"].as_i64() == best && best.is_some() {
                row.push("best".to_owned());
            }
            row
        })
        .collect();
    if rows.is_empty() {
        "  no accepted submission carried a time".to_owned()
    } else {
        table(&rows)
    }
}

pub fn submission(submission: &Value, problem: &Value) -> String {
    let mut shown = table(&[summary(submission)]);
    if let Some(error) = submission["error"].as_str() {
        let _ = write!(shown, "\n  {}", error.trim_end());
    }
    for case in items(&submission["cases"]).filter(|case| case["verdict"] != "accepted") {
        let _ = write!(shown, "\n{}", failing(case, problem));
    }
    let _ = write!(shown, "\n\n{}", text(&submission["code"]).trim_end());
    shown
}

/// Code that was kept and never run.
pub fn not_run(code: &Value, now: i64) -> String {
    format!(
        "  {}  Not run  {}\n\n{}",
        text(&code["slug"]),
        ago(code["created_at"].as_i64().unwrap_or(0), now),
        text(&code["code"]).trim_end()
    )
}

/// `2027-01-04` as `4 January 2027`, with its weekday.
fn date(day: &str) -> Option<(String, &'static str)> {
    const MONTHS: [&str; 12] = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
    ];
    const WEEKDAYS: [&str; 7] = [
        "Sunday",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
    ];
    let mut parts = day.split('-').map(str::parse::<usize>);
    let (year, month, day) = (
        parts.next()?.ok()?,
        parts.next()?.ok()?,
        parts.next()?.ok()?,
    );
    let name = MONTHS.get(month.checked_sub(1)?)?;
    // Sakamoto's: a year begins in March.
    let before = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4][month - 1];
    let from = if month < 3 {
        year.checked_sub(1)?
    } else {
        year
    };
    let weekday = WEEKDAYS[(from + from / 4 - from / 100 + from / 400 + before + day) % 7];
    Some((format!("{day} {name} {year}"), weekday))
}

/// The day of a review in a list: how late, today, tomorrow, the weekday within a week, the date.
fn review_day(review: &Value) -> String {
    let day = text(&review["day"]);
    match review["days"].as_i64() {
        Some(-1) => "1 day late".to_owned(),
        Some(days @ ..-1) => format!("{} days late", -days),
        Some(0) => "today".to_owned(),
        Some(1) => "tomorrow".to_owned(),
        Some(2..7) => date(day).map_or(day, |(_, weekday)| weekday).to_owned(),
        _ => date(day).map_or(day.to_owned(), |(date, _)| date),
    }
}

/// The step of a review as the plan names it: Day 1, Day 3, Day 7 or Day 30 (`step` is 0 to 3).
fn step_name(review: &Value) -> Option<&'static str> {
    const NAMES: [&str; 4] = ["Day 1", "Day 3", "Day 7", "Day 30"];
    NAMES.get(review["step"].as_u64()? as usize).copied()
}

/// What a pass gives: "back in 3 days", or "mastered".
fn if_passed(review: &Value) -> Option<String> {
    let passed = &review["if_passed"];
    match text(&passed["kind"]) {
        "next_step" => Some(format!("back in {} days", passed["days"].as_u64()?)),
        "mastered" => Some("mastered".to_owned()),
        _ => None,
    }
}

fn review_row(review: &Value) -> Vec<String> {
    let problem = &review["problem"];
    vec![
        text(&problem["slug"]).to_owned(),
        capitalised(text(&problem["difficulty"])),
        step_name(review).unwrap_or_default().to_owned(),
        review_day(review),
        if_passed(review).map_or(String::new(), |passed| format!("if you pass: {passed}")),
    ]
}

/// A deck with cards due, as a row of the review queue: its topic, how many cards are due, how
/// many are known, how late its earliest due card is, and what a pass gives, which is each card's
/// own.
fn deck_row(deck: &Value) -> Vec<String> {
    let due = match deck["due"].as_u64() {
        Some(1) => "1 card".to_owned(),
        count => format!("{} cards", count.unwrap_or(0)),
    };
    let when = json!({"day": deck["due_day"], "days": deck["due_days"]});
    vec![
        text(&deck["topic"]).to_owned(),
        due,
        format!("{} of {} known", deck["known"], deck["cards"]),
        review_day(&when),
        format!(
            "{}: each card on its own",
            subject_name(text(&deck["subject"]))
        ),
    ]
}

/// A row of today's queue: a problem or a deck.
fn queue_row(row: &Value) -> Vec<String> {
    if row["kind"] == "deck" {
        deck_row(row)
    } else {
        review_row(row)
    }
}

/// The day a problem was mastered, as in a date: "17 December 2026".
fn mastered_row(review: &Value) -> Vec<String> {
    let problem = &review["problem"];
    let day = text(&review["mastered_on"]);
    vec![
        text(&problem["slug"]).to_owned(),
        capitalised(text(&problem["difficulty"])),
        format!(
            "mastered {}",
            date(day).map_or(day.to_owned(), |(date, _)| date)
        ),
    ]
}

/// What to review today, then every coming date, then what is mastered.
pub fn reviews(found: &Value) -> String {
    // The queue has the decks with cards due among the problems; a server before it had `today`.
    let today: Vec<_> = if found["queue"].is_array() {
        items(&found["queue"]).map(queue_row).collect()
    } else {
        items(&found["today"]).map(review_row).collect()
    };
    let coming: Vec<_> = items(&found["coming"]).map(review_row).collect();
    let mastered: Vec<_> = items(&found["mastered"]).map(mastered_row).collect();
    if today.is_empty() && coming.is_empty() && mastered.is_empty() {
        return "  nothing to review yet: a solved problem comes back the next day, then on day 3, \
                7 and 30, and is then mastered"
            .to_owned();
    }
    // One table, so that every part lines up.
    let lines = table(&[today.as_slice(), coming.as_slice()].concat());
    let mut lines = lines.lines();
    let mut shown = if today.is_empty() {
        "Nothing to review today".to_owned()
    } else {
        "To review today".to_owned()
    };
    for line in lines.by_ref().take(today.len()) {
        let _ = write!(shown, "\n{line}");
    }
    if !coming.is_empty() {
        shown.push_str("\nNext");
    }
    for line in lines {
        let _ = write!(shown, "\n{line}");
    }
    if !mastered.is_empty() {
        shown.push_str("\nMastered");
        for line in table(&mastered).lines() {
            let _ = write!(shown, "\n{line}");
        }
    }
    shown
}

/// How long, in minutes: at least one.
fn about(seconds: u64) -> String {
    format!("about {} min", seconds.div_ceil(60).max(1))
}

/// The weekday of the day `YYYY-MM-DD`, Monday being 0; `None` for text that is no date.
fn weekday(iso: &str) -> Option<usize> {
    let mut parts = iso.split('-').map(|part| part.parse::<i64>().ok());
    let (year, month, day) = (parts.next()??, parts.next()??, parts.next()??);
    // Howard Hinnant's `days_from_civil`; the Unix epoch was a Thursday.
    let year = year - i64::from(month <= 2);
    let era = year.div_euclid(400);
    let yoe = year.rem_euclid(400);
    let doy = (153 * ((month + 9) % 12) + 2) / 5 + day - 1;
    let days = era * 146_097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719_468;
    usize::try_from((days + 3).rem_euclid(7)).ok()
}

/// What was done on each of the last weeks as a heat map, a column for each week, Monday at the
/// top, and the streak.
pub fn activity(found: &Value) -> String {
    const NAMES: [&str; 7] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    let count = |day: &Value, key: &str| day[key].as_u64().unwrap_or(0);
    let days: Vec<&Value> = items(&found["days"]).collect();
    let first = days
        .first()
        .and_then(|day| weekday(text(&day["date"])))
        .unwrap_or(0);
    let mut rows = vec![String::new(); 7];
    for (at, day) in days.iter().enumerate() {
        let row = (first + at) % 7;
        // A column begins on Monday; the first one is whatever the first day left of its week.
        if at == 0 {
            for blank in &mut rows[..first] {
                blank.push_str("  ");
            }
        }
        rows[row].push_str(match count(day, "amount") {
            0 => "· ",
            1 => "░ ",
            2 => "▒ ",
            3..=4 => "▓ ",
            _ => "█ ",
        });
    }
    let weeks = days.len() / 7;
    let mut shown = format!(
        "Last {weeks} {} (oldest first, this one last)",
        if weeks == 1 { "week" } else { "weeks" }
    );
    for (name, row) in NAMES.iter().zip(&rows) {
        let _ = write!(shown, "\n  {name}  {}", row.trim_end());
    }
    let sum = |key: &str| days.iter().map(|day| count(day, key)).sum::<u64>();
    let _ = write!(
        shown,
        "\n\n  {} solved, {} reviewed, {} read, {} cards, {} quizzes\n  less · ░ ▒ ▓ █ more (1, 2, 3 to 4, 5 or more a day; ten cards are one)",
        sum("solved"),
        sum("reviewed"),
        sum("read"),
        sum("cards"),
        sum("quizzes")
    );
    let streak = &found["streak"];
    let current = streak["current"].as_u64().unwrap_or(0);
    let longest = streak["longest"].as_u64().unwrap_or(0);
    let plural = |days: u64| if days == 1 { "day" } else { "days" };
    let done = streak["today_done"].as_bool().unwrap_or(false);
    let _ = write!(
        shown,
        "\n\nStreak: {current} {}, longest {longest} {}",
        plural(current),
        plural(longest)
    );
    shown.push_str(match (done, current) {
        (true, _) => "; done today",
        (false, 0) => "; nothing done today",
        (false, _) => "; nothing yet today: one more keeps it",
    });
    shown
}

/// What to do today in each area: a line for each step, in order.
pub fn today(found: &Value, now: i64) -> String {
    let areas: Vec<String> = items(&found["areas"])
        .map(|area| {
            let count = |key: &str| area[key].as_u64().unwrap_or(0);
            // An area with no problems of its own (any but Algorithms') says only its cards.
            let problems = area["id"].as_str().is_none_or(|id| id == "algorithms");
            let mut shown = if problems || count("total") > 0 {
                format!(
                    "{}: {} of {} solved, {} this week",
                    text(&area["name"]),
                    count("solved"),
                    count("total"),
                    count("solved_this_week"),
                )
            } else {
                text(&area["name"]).to_owned()
            };
            if count("cards") > 0 {
                let _ = write!(
                    shown,
                    "{}{} of {} cards known",
                    if shown.contains(':') { ", " } else { ": " },
                    count("cards_known"),
                    count("cards"),
                );
            }
            let steps: Vec<&Value> = items(&area["steps"]).collect();
            if steps.is_empty() {
                shown.push_str("\n  nothing to do today");
            }
            for (at, step) in steps.into_iter().enumerate() {
                let _ = write!(shown, "\n  {}. {}", at + 1, today_step(step, now));
            }
            shown
        })
        .collect();
    areas.join("\n\n")
}

fn today_step(step: &Value, now: i64) -> String {
    match text(&step["kind"]) {
        "review" => {
            let due: Vec<_> = items(&step["problems"])
                .map(review_row)
                .chain(items(&step["decks"]).map(deck_row))
                .collect();
            let mut shown = format!("Review: {} due", due.len());
            if let Some(seconds) = step["estimate_seconds"].as_u64() {
                let _ = write!(shown, ", {}", about(seconds));
            }
            for line in table(&due).lines() {
                // `table` indents its rows by two.
                let _ = write!(shown, "\n     {line}");
            }
            shown
        }
        "continue" => {
            let problem = &step["problem"];
            let mut shown = format!(
                "Continue: {} ({})",
                text(&problem["slug"]),
                capitalised(text(&problem["difficulty"])),
            );
            let at = step["last_worked_at"].as_i64().unwrap_or(0);
            match step["draft_saved_at"].as_i64() {
                Some(saved) => {
                    let _ = write!(shown, ", draft saved {}", ago(saved, now));
                }
                None => {
                    let _ = write!(shown, ", last worked on {}", ago(at, now));
                }
            }
            if let Some(seconds) = step["usual_seconds"].as_u64() {
                let _ = write!(shown, ", usually {}", clock(seconds));
            }
            shown
        }
        "next_topic" => {
            let mut shown = format!(
                "Next topic: {}, {} of {} solved",
                text(&step["topic"]),
                step["solved"].as_u64().unwrap_or(0),
                step["total"].as_u64().unwrap_or(0),
            );
            if step["lesson"].is_object() {
                let lesson = &step["lesson"];
                let _ = write!(
                    shown,
                    "\n       read first: {}  (morecode wiki {})",
                    text(&lesson["title"]),
                    text(&lesson["slug"]),
                );
            }
            shown
        }
        other => other.to_owned(),
    }
}

fn struggle(why: &str) -> &str {
    match why {
        "solution" => "the solution was opened",
        "hint" => "a hint was opened",
        "older_code" => "older code was opened",
        "failed_submits" => "two or more submits were not accepted",
        "slow" => "it took long",
        other => other,
    }
}

/// When one problem comes back, and how it was last solved.
pub fn review(review: &Value, now: i64) -> String {
    let slug = text(&review["problem"]["slug"]);
    let days = review["days"].as_i64().unwrap_or(0);
    let mut shown = match text(&review["state"]) {
        "unsolved" => return format!("  {slug} is not solved yet: it comes back once it is"),
        "finished" => {
            let day = text(&review["mastered_on"]);
            let day = date(day).map_or(day.to_owned(), |(date, _)| date);
            format!("  {slug} is mastered since {day}: it does not come back")
        }
        "never" => format!("  {slug} never comes back"),
        "due" if days == 0 => format!("  {slug} is to review today"),
        "due" => format!("  {slug} is to review: {}", review_day(review)),
        _ if days == 1 => format!("  {slug} comes back tomorrow"),
        _ => {
            let day = text(&review["day"]);
            let day = date(day).map_or(day.to_owned(), |(date, _)| date);
            format!("  {slug} comes back in {days} days, on {day}")
        }
    };
    if review["by_hand"] == true {
        shown.push_str(" (set by hand)");
    }
    if let (Some(step), Some(passed)) = (step_name(review), if_passed(review)) {
        let _ = write!(shown, "\n  on {step}; if you pass: {passed}");
    }
    if review["started_at"].is_i64() {
        shown.push_str("\n  its review is started");
    }
    if let Some(at) = review["solved_at"].as_i64() {
        let _ = write!(shown, "\n  last solved {}", ago(at, now));
        if let Some(seconds) = review["solve_time_seconds"].as_u64() {
            let _ = write!(shown, " in {}", clock(seconds));
        }
        let why: Vec<&str> = items(&review["struggles"])
            .map(|why| struggle(text(why)))
            .collect();
        if !why.is_empty() {
            let _ = write!(shown, ", with a struggle: {}", why.join(", "));
        }
    }
    shown
}

/// What starting a review did.
pub fn review_started(answer: &Value, now: i64) -> String {
    let slug = text(&answer["review"]["problem"]["slug"]);
    if answer["started"] == true {
        let mut shown = format!("  started: {slug} is back to its starter code");
        if let Some(id) = answer["not_run"].as_i64() {
            let _ = write!(
                shown,
                "\n  the code you never ran is kept: morecode history --not-run {id}"
            );
        }
        return shown;
    }
    format!("  nothing changed\n{}", review(&answer["review"], now))
}

pub fn cases(found: &Value, problem: &Value) -> String {
    let rows: Vec<_> = items(found)
        .map(|case| {
            vec![
                format!("#{}", case["id"]),
                arguments(&case["input"], problem),
                if case["expected"].is_null() {
                    "ask the reference".to_owned()
                } else {
                    format!("expects {}", short(&case["expected"]))
                },
                text(&case["origin"]).to_owned(),
            ]
        })
        .collect();
    if rows.is_empty() {
        "  no case of yours".to_owned()
    } else {
        table(&rows)
    }
}

/// One setting's value, as `config set` takes it.
pub fn setting(value: &Value) -> String {
    value
        .as_str()
        .map_or_else(|| value.to_string(), str::to_owned)
}

pub fn settings(settings: &Value) -> String {
    let rows: Vec<_> = settings
        .as_object()
        .into_iter()
        .flatten()
        .map(|(key, value)| vec![key.clone(), setting(value)])
        .collect();
    table(&rows)
}

/// What `POST /api/restore` answered, for a restore of `file`.
pub fn restored(file: &Path, restored: &Value) -> String {
    let rows = &restored["rows"];
    let count = |table: &str, one: &str, many: &str| {
        let n = rows[table].as_u64().unwrap_or(0);
        format!("{n} {}", if n == 1 { one } else { many })
    };
    let from = restored["from_version"].as_i64().unwrap_or(0);
    let to = restored["schema_version"].as_i64().unwrap_or(0);
    let migrated = if from < to {
        format!(" It was from an older MoreCode (schema version {from}) and is now up to date.")
    } else {
        String::new()
    };
    let source = if file == Path::new("-") {
        "the backup".to_owned()
    } else {
        file.display().to_string()
    };
    format!(
        "restored your data from {source}: {}, {} and {} of your own.{migrated}\n\
         Your data as it was before is in {}",
        count("submissions", "submission", "submissions"),
        count("drafts", "draft", "drafts"),
        count("custom_cases", "case", "cases"),
        text(&restored["before_restore"]),
    )
}

/// What `POST /api/reset` answered.
pub fn reset(reset: &Value) -> String {
    let cleared = &reset["cleared"];
    let count = |table: &str, one: &str, many: &str| {
        let n = cleared[table].as_u64().unwrap_or(0);
        format!("{n} {}", if n == 1 { one } else { many })
    };
    let copy = text(&reset["before_reset"]);
    format!(
        "cleared all your progress: {}, {} and {} removed. Your settings and sets stay.\n\
         Your data as it was before is in {copy}; `morecode restore {copy}` puts it back",
        count("submissions", "submission", "submissions"),
        count("drafts", "draft", "drafts"),
        count("custom_cases", "case of your own", "cases of your own"),
    )
}

pub fn machine(machine: &Value) -> String {
    let load = &machine["load"];
    let workers = machine["workers"].as_u64().unwrap_or(1);
    format!(
        "  {} cores · {} MB of memory\n  \
         up to {workers} run{} at once, in {} MB; a Submit runs alone\n  \
         {} running, {} queued\n  \
         your data is in {}\n{}",
        machine["cores"],
        machine["memory_mb"],
        if workers == 1 { "" } else { "s" },
        machine["memory_budget_mb"],
        load["running"],
        load["queued"],
        text(&machine["data_dir"]),
        text(&machine["sandbox"]["report"]).trim_end(),
    )
}

/// ruff's findings in `code`, read from `file`: `sol.py:3:8: F401 `os` imported but unused`, and
/// the fix below when ruff has one.
pub fn diagnostics(answer: &Value, file: &str, code: &str) -> String {
    let mut found = Vec::new();
    for one in items(&answer["diagnostics"]) {
        let (line, column) = line_column(code, one["span"]["from"].as_u64().unwrap_or(0));
        let mut shown = format!(
            "{file}:{line}:{column}: {} {}",
            text(&one["code"]),
            text(&one["message"]),
        );
        let fix = text(&one["fix"]["message"]);
        if !fix.is_empty() {
            let _ = write!(shown, "\n  fix: {fix}");
        }
        found.push(shown);
    }
    if found.is_empty() {
        "  no problem found".to_owned()
    } else {
        found.join("\n")
    }
}

pub fn created(created: &Value) -> String {
    format!(
        "created {} in {}",
        text(&created["slug"]),
        text(&created["path"])
    )
}

pub fn pack_report(directory: &Path, report: &Value) -> String {
    if report["valid"] == true {
        return format!("{} is a valid pack", directory.display());
    }
    let mut shown = format!("{} is not a valid pack", directory.display());
    for found in items(&report["diagnostics"]) {
        let _ = write!(
            shown,
            "\n  {}: {}",
            text(&found["path"]),
            text(&found["reason"])
        );
    }
    shown
}

/// `3/75 solved`, with those tried when there are any.
fn done(counts: &Value) -> String {
    let mut done = format!("{}/{} solved", counts["solved"], counts["total"]);
    if counts["attempted"].as_u64() > Some(0) {
        let _ = write!(done, ", {} tried", counts["attempted"]);
    }
    done
}

/// Where a set comes from: its pack.
fn owner(set: &Value) -> &str {
    text(&set["pack"])
}

pub fn sets(found: &Value) -> String {
    let rows: Vec<_> = items(found)
        .map(|set| {
            vec![
                text(&set["id"]).to_owned(),
                text(&set["title"]).to_owned(),
                done(&set["counts"]),
                owner(set).to_owned(),
            ]
        })
        .collect();
    if rows.is_empty() {
        "  no sets; no pack ships one".to_owned()
    } else {
        table(&rows)
    }
}

/// `show` names the topics, even the hidden ones.
pub fn set(set: &Value, show: bool) -> String {
    let counts = &set["counts"];
    let mut shown = format!(
        "  {}  ({}, {})",
        text(&set["title"]),
        text(&set["id"]),
        owner(set)
    );
    for line in text(&set["description"]).lines() {
        let _ = write!(shown, "\n  {line}");
    }
    let _ = write!(shown, "\n  {}", done(counts));
    for difficulty in ["easy", "medium", "hard"] {
        let of = &counts[difficulty];
        if of["total"].as_u64() > Some(0) {
            let _ = write!(
                shown,
                "   {} {}/{}",
                capitalised(difficulty),
                of["solved"],
                of["total"]
            );
        }
    }
    // One table, so the columns line up across the sections.
    let problems = || items(&set["sections"]).flat_map(|section| items(&section["problems"]));
    let named = names_topics(problems(), show);
    let rows: Vec<_> = problems()
        .map(|problem| {
            // Without a number where it would give the set's order away.
            let number = problem["position"]
                .as_u64()
                .map(|at| format!("{:>3}", at + 1));
            let mut row: Vec<String> = number.into_iter().collect();
            row.extend(with_topics(problem, named, show));
            row
        })
        .collect();
    let lines = table(&rows);
    let mut lines = lines.lines();
    for section in items(&set["sections"]) {
        if let Some(title) = section["title"].as_str() {
            let _ = write!(shown, "\n\n  {title}");
        } else {
            shown.push('\n');
        }
        for line in lines.by_ref().take(items(&section["problems"]).count()) {
            let _ = write!(shown, "\n{line}");
        }
    }
    shown.trim_end().to_owned()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn a_restore_says_what_came_back_and_where_the_old_data_went() {
        let answer = json!({
            "from_version": 4, "schema_version": 5,
            "rows": {"submissions": 214, "drafts": 1, "custom_cases": 0, "sets": 2},
            "before_restore": "/d/backups/morecode-before-restore-2026-12-15-101112.db",
        });
        assert_eq!(
            restored(Path::new("old.db"), &answer),
            "restored your data from old.db: 214 submissions, 1 draft and 0 cases of your own. \
             It was from an older MoreCode (schema version 4) and is now up to date.\n\
             Your data as it was before is in \
             /d/backups/morecode-before-restore-2026-12-15-101112.db"
        );
    }

    #[test]
    fn a_topic_is_named_with_its_subject_unless_it_is_the_usual_one() {
        for subject in morecode_judge::pack::Subject::ALL {
            assert_eq!(subject_name(subject.as_str()), subject.name());
        }
        let quiz = |subject: &str| {
            quiz(
                &json!({"slug": "basics", "title": "Basics", "topic": "Foundations",
                         "subject": subject, "questions": [{}, {}]}),
            )
        };
        assert!(quiz("system-design").contains("\nFoundations · 2 questions"));
        assert!(
            quiz("data-engineering").contains("\nFoundations · Data engineering · 2 questions"),
            "{}",
            quiz("data-engineering")
        );
        assert_eq!(
            stats_topic(&json!({"name": "Graphs", "subject": "algorithms"})),
            "Graphs"
        );
        assert_eq!(
            stats_topic(&json!({"name": "Graphs", "subject": "data-engineering"})),
            "Graphs · Data engineering"
        );
    }

    fn substring() -> Value {
        json!({"signature": {"params": [{"name": "s", "type": "str"}]}, "checker": {"kind": "exact"}})
    }

    #[test]
    fn a_set_is_numbered_from_one_across_its_sections() {
        let problem = |position: u64, slug: &str, status: &str| {
            json!({"position": position, "slug": slug, "difficulty": "easy",
                   "status": status, "starred": false, "best_runtime_ns": null})
        };
        let shown = set(
            &json!({
                "id": "demo", "pack": "starter", "title": "Demo", "description": "Two parts.",
                "counts": {"total": 3, "solved": 1, "attempted": 1,
                           "easy": {"total": 3, "solved": 1}, "medium": {"total": 0, "solved": 0},
                           "hard": {"total": 0, "solved": 0}},
                "sections": [
                    {"title": "Arrays", "problems": [problem(0, "two-sum", "solved")]},
                    {"title": "Trees", "problems": [problem(1, "depth", "attempted"),
                                                    problem(3, "bst", "todo")]},
                ],
            }),
            false,
        );

        assert_eq!(
            shown,
            "  Demo  (demo, starter)\n  Two parts.\n  1/3 solved, 1 tried   Easy 1/3\n\n  \
             Arrays\n    1  ✓  two-sum  Easy\n\n  \
             Trees\n    2  ·  depth    Easy  tried\n    4  ·  bst      Easy"
        );
    }

    fn back(slug: &str, difficulty: &str, day: &str, days: i64) -> Value {
        json!({"problem": {"slug": slug, "difficulty": difficulty}, "day": day, "days": days})
    }

    #[test]
    fn the_reviews_read_as_in_the_plan() {
        let step = |mut review: Value, step: u64, passed: Value| {
            review["step"] = json!(step);
            review["if_passed"] = passed;
            review
        };
        let next = |days: u64| json!({"kind": "next_step", "days": days});
        let shown = reviews(&json!({
            "today": [
                step(back("longest-repeating-character-replacement", "medium", "2026-12-13", -1), 0, next(3)),
                step(back("course-schedule", "medium", "2026-12-14", 0), 2, next(30)),
            ],
            "coming": [
                step(back("merge-intervals", "medium", "2026-12-15", 1), 1, next(7)),
                step(back("valid-anagram", "easy", "2026-12-17", 3), 3, json!({"kind": "mastered"})),
                step(back("two-sum", "easy", "2027-01-04", 21), 3, json!({"kind": "mastered"})),
            ],
            "mastered": [
                {"problem": {"slug": "climbing-stairs", "difficulty": "easy"}, "mastered_on": "2026-12-01"},
            ],
        }));
        assert_eq!(
            shown,
            "To review today\n  \
             longest-repeating-character-replacement  Medium  Day 1   1 day late      if you pass: back in 3 days\n  \
             course-schedule                          Medium  Day 7   today           if you pass: back in 30 days\n\
             Next\n  \
             merge-intervals                          Medium  Day 3   tomorrow        if you pass: back in 7 days\n  \
             valid-anagram                            Easy    Day 30  Thursday        if you pass: mastered\n  \
             two-sum                                  Easy    Day 30  4 January 2027  if you pass: mastered\n\
             Mastered\n  \
             climbing-stairs  Easy  mastered 1 December 2026"
        );
        let late = back("a", "easy", "2026-12-01", -13);
        assert_eq!(review_day(&late), "13 days late");
        let none = reviews(&json!({"today": [], "coming": [], "mastered": []}));
        assert!(none.contains("nothing to review yet"), "{none}");
    }

    #[test]
    fn the_queue_has_the_decks_with_cards_due_among_the_problems() {
        let mut problem = back("two-sum", "easy", "2026-12-16", 0);
        problem["kind"] = json!("problem");
        problem["step"] = json!(1);
        problem["if_passed"] = json!({"kind": "next_step", "days": 7});
        let deck = json!({
            "kind": "deck", "subject": "system-design", "topic": "caching", "name": "Caching",
            "cards": 14, "known": 6, "due": 3, "due_day": "2026-12-14", "due_days": -2,
        });
        let shown = reviews(&json!({
            "queue": [deck, problem.clone()],
            "today": [problem],
            "coming": [],
            "mastered": [],
        }));
        assert_eq!(
            shown,
            "To review today\n  \
             caching  3 cards  6 of 14 known  2 days late  System design: each card on its own\n  \
             two-sum  Easy     Day 3          today        if you pass: back in 7 days"
        );
    }

    #[test]
    fn today_names_the_cards_known_and_the_decks_due() {
        let shown = today(
            &json!({"areas": [
                {"id": "algorithms", "name": "Algorithms", "solved": 2, "total": 9,
                 "solved_this_week": 1, "cards": 0, "cards_known": 0, "steps": []},
                {"id": "system-design", "name": "System design", "solved": 0, "total": 0,
                 "solved_this_week": 0, "cards": 17, "cards_known": 4, "steps": [
                    {"kind": "review", "problems": [], "decks": [
                        {"subject": "system-design", "topic": "caching", "cards": 5,
                         "known": 2, "due": 1, "due_day": "2026-12-16", "due_days": 0},
                    ]},
                ]},
            ]}),
            0,
        );
        assert_eq!(
            shown,
            "Algorithms: 2 of 9 solved, 1 this week\n  nothing to do today\n\n\
             System design: 4 of 17 cards known\n  \
             1. Review: 1 due\n       \
             caching  1 card  2 of 5 known  today  System design: each card on its own"
        );
    }

    #[test]
    fn dates_have_their_name_and_weekday() {
        for (day, name, weekday) in [
            ("2026-12-14", "14 December 2026", "Monday"),
            ("2027-01-01", "1 January 2027", "Friday"),
            ("2028-02-29", "29 February 2028", "Tuesday"),
            ("2028-03-01", "1 March 2028", "Wednesday"),
        ] {
            assert_eq!(date(day), Some((name.to_owned(), weekday)), "{day}");
        }
        assert_eq!(date("soon"), None);
        assert_eq!(date("2026-13-01"), None);
    }

    #[test]
    fn one_review_says_when_it_comes_back_and_why() {
        let now = 20 * 86_400_000;
        let mut one = back("two-sum", "easy", "2027-01-04", 3);
        one["state"] = "coming".into();
        one["solved_at"] = json!(now);
        one["solve_time_seconds"] = json!(1120);
        one["struggles"] = json!(["solution", "slow"]);
        assert_eq!(
            review(&one, now),
            "  two-sum comes back in 3 days, on 4 January 2027\n  last solved just now in 18:40, \
             with a struggle: the solution was opened, it took long"
        );
        one["step"] = json!(2);
        one["if_passed"] = json!({"kind": "next_step", "days": 30});
        assert!(review(&one, now).contains("\n  on Day 7; if you pass: back in 30 days\n"));
        let mut mastered = back("two-sum", "easy", "", 0);
        mastered["state"] = "finished".into();
        mastered["mastered_on"] = "2026-12-01".into();
        assert_eq!(
            review(&mastered, now),
            "  two-sum is mastered since 1 December 2026: it does not come back"
        );
        one["by_hand"] = true.into();
        one["state"] = "never".into();
        assert!(review(&one, now).starts_with("  two-sum never comes back (set by hand)"));
    }

    #[test]
    fn the_path_reads_group_by_group_with_the_current_topic_marked() {
        let topic = |number: u64,
                     name: &str,
                     group: Value,
                     state: &str,
                     parts: &[bool],
                     solved: u64,
                     total: u64| {
            let read = !parts.is_empty() && parts.iter().all(|&r| r);
            json!({"number": number, "slug": name.to_lowercase(), "name": name, "group": group,
                   "state": state, "solved": solved, "total": total,
                   "lesson": {"read": read, "minutes": 8,
                              "parts": parts.iter().map(|&r| json!({"read": r})).collect::<Vec<_>>()}})
        };
        let found = json!({"done": 1, "total": 4, "current": "trees", "topics": [
            topic(1, "Big-O", json!("Foundations"), "done", &[true], 0, 0),
            topic(2, "Trees", json!("Data structures"), "in_progress", &[true, false], 1, 5),
            topic(3, "Tries", json!("Data structures"), "not_started", &[false], 0, 3),
            topic(4, "Notes", json!("Extras"), "not_started", &[], 0, 2),
        ]});
        assert_eq!(
            path(&found),
            "  Learning path: 1 of 4 topics done, now 2. Trees\n\n  \
             Foundations\n  \
             ✓  1. Big-O  done         lesson read      8 min  no problems\n\n  \
             Data structures\n  \
             ▶  2. Trees  in progress  lesson 1/2 read  8 min  1/5 solved\n  \
             ·  3. Tries  not started  lesson not read  8 min  0/3 solved\n\n  \
             Extras\n  \
             ·  4. Notes  not started  no lesson               0/2 solved"
        );
    }

    #[test]
    fn a_path_without_groups_has_no_headings_and_without_topics_says_so() {
        let found = json!({"done": 0, "total": 1, "current": "a", "topics": [
            {"number": 1, "slug": "a", "name": "A", "group": null, "state": "not_started",
             "solved": 0, "total": 0, "lesson": {"read": false, "minutes": 0, "parts": []}}]});
        let shown = path(&found);
        assert!(
            shown.starts_with("  Learning path: 0 of 1 topics done, now 1. A\n\n"),
            "{shown}"
        );
        assert_eq!(shown.lines().count(), 3);
        assert_eq!(
            path(&json!({"topics": [], "current": null, "done": 0, "total": 0})),
            "  there is no learning path: no pack has one"
        );
    }

    #[test]
    fn a_subject_other_than_algorithms_is_named_and_subjects_read_one_a_line() {
        let found = json!({"subject": "system-design", "done": 0, "total": 0, "topics": [],
                           "current": null});
        assert_eq!(
            path(&found),
            "  there is no learning path of System design: no pack has one"
        );
        let found = json!([
            {"id": "algorithms", "name": "Algorithms", "packs": ["starter", "neetcode-150"],
             "topics": 20, "topics_done": 2, "pages": 74, "pages_read": 9, "problems": 150,
             "solved": 12},
            {"id": "system-design", "name": "System design", "packs": ["system-design"],
             "topics": 4, "topics_done": 0, "pages": 11, "pages_read": 1, "problems": 0,
             "solved": 0},
        ]);
        let shown = subjects(&found);
        let lines: Vec<&str> = shown.lines().collect();
        assert_eq!(lines.len(), 2, "{shown}");
        assert!(
            lines[0].starts_with(
                "  Algorithms     algorithms     2 of 20 topics done, 9 of 74 pages read, 12 of \
                 150 problems solved  packs: starter, neetcode-150"
            ),
            "{shown}"
        );
        assert!(
            lines[1].starts_with(
                "  System design  system-design  0 of 4 topics done, 1 of 11 pages read  "
            ),
            "{shown}"
        );
        assert!(lines[1].ends_with("  packs: system-design"), "{shown}");
    }

    /// The plan's `morecode run longest-substring sol.py`.
    #[test]
    fn a_failing_run_reads_as_in_the_plan() {
        let case = |index: u64, name: &str, verdict: &str, output: i64| {
            json!({"index": index, "name": name, "verdict": verdict, "input": ["abba"],
                   "output": output, "expected": 2, "message": "expected 2", "stdout": "",
                   "stderr": ""})
        };
        let judged = Judged {
            queued: json!({"id": 1}),
            cases: vec![
                case(0, "pack:1", "accepted", 2),
                case(3, "pack:4", "wrong_answer", 3),
            ],
            finished: json!({"verdict": "wrong_answer", "passed": 3, "total": 4,
                             "runtime_ns": 38_000_000, "memory_bytes": null, "submission": 5}),
        };

        assert_eq!(
            result("longest-substring", &substring(), &judged, None),
            "  Wrong answer  3/4 cases   38 ms\n  \
             case 4  s = \"abba\"   got 3   expected 2\n  \
             keep it: morecode case keep longest-substring 4"
        );
    }

    #[test]
    fn a_design_problems_wrong_answer_names_the_call() {
        let problem = json!({"signature": {"params": [{"name": "calls", "type": "list[call]"}]},
                             "checker": {"kind": "exact"},
                             "design": [{"name": "getMin", "returns": "int", "params": []}]});
        let case = json!({"index": 0, "name": "pack:1", "verdict": "wrong_answer",
                          "input": [[["push", -3], ["getMin"]]], "output": [null, -2],
                          "expected": [null, -3], "message": "call 2, getMin(): expected -3, got -2",
                          "stdout": "", "stderr": ""});

        assert!(
            failing(&case, &problem).ends_with("call 2, getMin(): expected -3, got -2"),
            "{}",
            failing(&case, &problem)
        );
    }

    /// The plan's `morecode submit longest-substring sol.py`.
    #[test]
    fn an_accepted_submit_shows_its_metrics_and_the_time_taken() {
        let judged = Judged {
            queued: json!({"id": 1}),
            cases: Vec::new(),
            finished: json!({"verdict": "accepted", "passed": 11, "total": 11,
                             "runtime_ns": 41_000_000, "memory_bytes": 14_890_000}),
        };

        assert_eq!(
            result("longest-substring", &substring(), &judged, Some(1122)),
            "  Accepted  11/11 cases   41 ms   14.2 MB\n  solved in 18:42"
        );
    }

    /// A Submit whose comparison with the reference differs from a plain one in `with`.
    fn compared(verdict: &str, with: Value) -> Judged {
        let mut comparison = json!({
            "reference_runtime_ns": 1_990_000, "reference_memory_bytes": 1 << 20, "ratio": 1.2,
            "time_factor": 50.0, "extra_memory_bytes": 100 << 20, "too_slow": false,
            "too_much_memory": false, "faster_approach": false, "stopped": false,
        });
        for (name, value) in with.as_object().unwrap() {
            comparison[name] = value.clone();
        }
        Judged {
            queued: json!({"id": 1}),
            cases: Vec::new(),
            finished: json!({"verdict": verdict, "passed": 48, "total": 48,
                             "runtime_ns": 1_690_000_000, "memory_bytes": 184 << 20,
                             "ref_ratio": comparison["ratio"], "comparison": comparison}),
        }
    }

    #[test]
    fn a_solution_that_works_but_costs_too_much_says_so_and_what_to_look_for() {
        let shown = |verdict, with| {
            result(
                "longest-substring",
                &substring(),
                &compared(verdict, with),
                None,
            )
        };
        assert_eq!(
            shown("too_slow", json!({"ratio": 851.6, "too_slow": true})),
            "  Works, but too slow  48/48 cases   1.7 s   184.0 MB\n  \
             Your logic is right: every case gave the correct answer. It is not accepted because \
             it takes 852× the CPU time of the reference solution (limit 50×).\n  \
             Look for an approach that does less work."
        );
        let memory = shown("too_much_memory", json!({"too_much_memory": true}));
        assert!(
            memory.starts_with("  Works, but uses too much memory  48/48 cases")
                && memory.contains(
                    "because it uses 183.0 MB more memory than the reference solution (limit \
                     100.0 MB)."
                )
                && memory.ends_with("Look for an approach that keeps less at once."),
            "{memory}"
        );
        let both = shown(
            "too_slow_and_too_much_memory",
            json!({"ratio": 164.0, "too_slow": true, "too_much_memory": true}),
        );
        assert!(
            both.contains("takes 164× the CPU time")
                && both.contains(" and uses 183.0 MB more")
                && both.ends_with("that does less work and keeps less at once."),
            "{both}"
        );
        let tip = shown("accepted", json!({"ratio": 12.9, "faster_approach": true}));
        assert!(
            tip.ends_with(
                "\n  13× the reference\n  There is probably a faster approach: this one takes 13× \
                 the CPU time of the reference solution."
            ),
            "{tip}"
        );
        let stopped = shown(
            "time_limit",
            json!({"ratio": 5025.0, "too_slow": true, "stopped": true}),
        );
        assert!(
            stopped.starts_with("  Too slow to finish  ")
                && !stopped.contains("right")
                && stopped.ends_with(
                    "Stopped at 5025× the CPU time of the reference solution, which finishes \
                     every case in 2.0 ms."
                ),
            "{stopped}"
        );
    }

    /// The plan's `1.2× the reference · solved in 18:42`.
    #[test]
    fn a_compared_submit_says_how_it_stands_to_the_reference() {
        let judged = |ratio: f64| Judged {
            queued: json!({"id": 1}),
            cases: Vec::new(),
            finished: json!({"verdict": "accepted", "passed": 11, "total": 11,
                             "runtime_ns": 41_000_000, "memory_bytes": 14_890_000,
                             "ref_ratio": ratio}),
        };
        let first = "  Accepted  11/11 cases   41 ms   14.2 MB\n";

        assert_eq!(
            result("longest-substring", &substring(), &judged(1.2), Some(1122)),
            format!("{first}  1.2× the reference · solved in 18:42")
        );
        assert_eq!(
            result("longest-substring", &substring(), &judged(0.04), None),
            format!("{first}  0.04× the reference")
        );
    }

    #[test]
    fn the_history_compares_what_was_compared() {
        let submission = |id: u64, mode: &str, ratio: Option<f64>| {
            json!({"id": id, "slug": "two-sum", "mode": mode, "verdict": "accepted",
                   "passed": 3, "total": 3, "runtime_ns": 41_000_000, "memory_kb": 14_540,
                   "ref_ratio": ratio, "created_at": 0})
        };
        let found = json!([
            submission(2, "submit", Some(1.2)),
            submission(1, "run", None)
        ]);

        assert_eq!(
            history(&found, 90_000),
            "  #2  two-sum  submit  Accepted  3/3  41 ms  14.2 MB  1.2× ref  1 min ago\n  \
             #1  two-sum  run     Accepted  3/3  41 ms  14.2 MB            1 min ago"
        );
    }

    #[test]
    fn today_shows_the_steps_of_each_area_in_order() {
        let problem =
            |slug: &str, difficulty: &str| json!({"slug": slug, "difficulty": difficulty});
        let shown = today(
            &json!({"areas": [{
                "id": "algorithms", "name": "Algorithms",
                "solved": 12, "total": 150, "solved_this_week": 3,
                "steps": [
                    {"kind": "review", "estimate_seconds": 1500, "problems": [
                        {"problem": problem("two-sum", "easy"), "day": "2026-12-16", "days": 0,
                         "step": 1, "if_passed": {"kind": "next_step", "days": 7}},
                        {"problem": problem("3sum", "medium"), "day": "2026-12-15", "days": -1,
                         "step": 3, "if_passed": {"kind": "mastered"}},
                    ]},
                    {"kind": "continue", "problem": problem("coin-change", "medium"),
                     "draft_saved_at": 1_000_000, "last_worked_at": 1_000_000,
                     "usual_seconds": 1860},
                    {"kind": "next_topic", "topic": "Two Pointers",
                     "solved": 1, "total": 5,
                     "lesson": {"slug": "two-pointers", "title": "Two pointers"}},
                ],
            }]}),
            1_000_000 + 3 * 3_600_000,
        );
        assert_eq!(
            shown,
            "Algorithms: 12 of 150 solved, 3 this week\n  \
             1. Review: 2 due, about 25 min\n       \
             two-sum  Easy    Day 3   today       if you pass: back in 7 days\n       \
             3sum     Medium  Day 30  1 day late  if you pass: mastered\n  \
             2. Continue: coin-change (Medium), draft saved 3 h ago, usually 31:00\n  \
             3. Next topic: Two Pointers, 1 of 5 solved\n       \
             read first: Two pointers  (morecode wiki two-pointers)"
        );
        let nothing = today(
            &json!({"areas": [{"name": "Algorithms", "solved": 0, "total": 0,
                               "solved_this_week": 0, "steps": []}]}),
            0,
        );
        assert_eq!(
            nothing,
            "Algorithms: 0 of 0 solved, 0 this week\n  nothing to do today"
        );
    }

    #[test]
    fn stats_show_the_solved_counts_the_last_weeks_and_the_ranked_topics() {
        assert_eq!(stats(&json!({"solved": 0})), "Nothing solved yet.");
        let shown = stats(&json!({
            "solved": 42,
            "total": 152,
            "by_difficulty": {
                "easy": {"solved": 18, "total": 29},
                "medium": {"solved": 22, "total": 102},
                "hard": {"solved": 2, "total": 21},
            },
            "weeks": [
                {"start": "2026-09-28", "new": 2, "reviewed": 0},
                {"start": "2026-12-14", "new": 1, "reviewed": 1},
            ],
            "topics": [
                {"name": "Sliding Window", "solved": 5, "total": 6,
                 "right_first_time": 2, "usual_time_seconds": 1860.0, "ranked": true},
                {"name": "Graphs", "solved": 4, "total": 13,
                 "right_first_time": 2, "usual_time_seconds": 1650.0, "ranked": true},
                {"name": "Arrays", "solved": 1, "total": 2,
                 "right_first_time": 1, "usual_time_seconds": null, "ranked": false},
            ],
        }));
        assert_eq!(
            shown,
            "Solved 42 of 152   Easy 18 of 29   Medium 22 of 102   Hard 2 of 21\n\n\
             Last 12 weeks        New   Reviewed\n  \
             28 Sep               2          0\n  \
             this week            1          1\n\n\
             Topics to work on  Solved   Right first time  Usual time\n  \
             Sliding Window   5 of 6   2 of 5            31:00\n  \
             Graphs           4 of 13  2 of 4            27:30\n\
             Not ranked yet (under three solved): Arrays"
        );
    }

    fn agents_answer(link: bool, last_use: Value) -> Value {
        let mut answer = json!({
            "setup": [
                {"agent": "claude-code", "name": "Claude Code", "steps": [
                    {"what": "For every project:", "kind": "command", "text": "claude mcp add x"}]},
                {"agent": "other", "name": "Other", "steps": [
                    {"what": "In its JSON:", "kind": "json", "text": "{\n  \"a\": 1\n}"}]},
            ],
            "last_use": last_use,
        });
        if link {
            answer["link"] = json!(["mkdir -p ~/.local/bin", "ln -sf '/a.AppImage' ~/x"]);
        }
        answer
    }

    #[test]
    fn the_setup_of_each_agent_then_the_last_use() {
        let used = json!({"client": "claude-code", "tool": "list_problems", "at": 0});
        assert_eq!(
            agents(&agents_answer(false, used), None, 3 * 60_000),
            "Claude Code\n  For every project:\n    claude mcp add x\n\n\
             Other\n  In its JSON:\n    {\n      \"a\": 1\n    }\n\n\
             Last used by an agent 3 min ago: claude-code, calling list_problems"
        );
    }

    #[test]
    fn the_appimage_link_comes_first_and_one_agent_is_alone() {
        let answer = agents_answer(true, Value::Null);
        assert_eq!(
            agents(&answer, None, 0),
            "First, link this AppImage as the `morecode` command:\n    \
             mkdir -p ~/.local/bin\n    ln -sf '/a.AppImage' ~/x\n\n\
             Claude Code\n  For every project:\n    claude mcp add x\n\n\
             Other\n  In its JSON:\n    {\n      \"a\": 1\n    }\n\n\
             No agent has used MoreCode yet."
        );
        assert_eq!(
            agents(&answer, Some("claude-code"), 0),
            "Claude Code\n  For every project:\n    claude mcp add x"
        );
    }

    #[test]
    fn the_machine_says_what_it_has_and_what_runs_may_take() {
        let answer = json!({"cores": 8, "memory_mb": 16384, "workers": 4, "memory_budget_mb": 4096,
            "load": {"running": 1, "queued": 2}, "data_dir": "/data",
            "sandbox": {"report": "sandbox: full\n"}});
        assert_eq!(
            machine(&answer),
            "  8 cores · 16384 MB of memory\n  \
             up to 4 runs at once, in 4096 MB; a Submit runs alone\n  \
             1 running, 2 queued\n  your data is in /data\nsandbox: full"
        );
    }

    #[test]
    fn the_problem_list_reads_as_in_the_plan() {
        let problem = |slug: &str, difficulty: &str, status: &str, ns: Option<u64>| {
            json!({"slug": slug, "difficulty": difficulty, "status": status,
                   "starred": false, "best_runtime_ns": ns})
        };
        let found = json!([
            problem("longest-substring", "medium", "solved", Some(41_000_000)),
            problem("minimum-window", "hard", "attempted", None),
            problem("sliding-window-maximum", "hard", "todo", None),
        ]);

        assert_eq!(
            problems(&found, false),
            "  ✓  longest-substring       Medium  41 ms\n  \
             ·  minimum-window          Hard    tried\n  \
             ·  sliding-window-maximum  Hard"
        );
    }

    #[test]
    fn long_values_are_cut_between_characters() {
        let shown = short(&json!("é".repeat(200)));

        assert_eq!(shown.chars().count(), SHOWN + 1);
        assert!(shown.ends_with('…'));
    }

    #[test]
    fn times_are_written_for_their_size() {
        assert_eq!(runtime(12_000), "12 µs");
        assert_eq!(runtime(420_000), "0.4 ms");
        assert_eq!(runtime(41_000_000), "41 ms");
        assert_eq!(runtime(1_250_000_000), "1.2 s");
        assert_eq!(clock(59), "00:59");
        assert_eq!(clock(3723), "1:02:03");
        assert_eq!(ago(0, 90_000), "1 min ago");
        assert_eq!(ago(0, 3 * 86_400_000), "3 days ago");
    }

    #[test]
    fn diagnostics_give_their_line_and_column_and_their_fix() {
        // `𝑥` is two of the units a span counts in, and one column.
        let code = "x = 1\ny = '𝑥'; import os\n";
        let answer = json!({"diagnostics": [
            {"code": "F401", "message": "unused import", "span": {"from": 23, "to": 25},
             "fix": {"message": "Remove it", "applicability": "safe", "edits": []}},
            {"code": "F821", "message": "undefined", "span": {"from": 0, "to": 1}, "fix": null},
        ]});

        assert_eq!(
            diagnostics(&answer, "sol.py", code),
            "sol.py:2:17: F401 unused import\n  fix: Remove it\nsol.py:1:1: F821 undefined"
        );
        assert_eq!(
            diagnostics(&json!({"diagnostics": []}), "sol.py", code),
            "  no problem found"
        );
    }

    #[test]
    fn a_problem_says_how_many_cases_a_submit_checks() {
        let of = |cases: u64| {
            json!({"title": "Two Sum", "slug": "two-sum", "difficulty": "easy", "status": "todo",
                "topics": [], "statement": "", "case_count": cases,
                "signature": {"class": "Solution", "method": "twoSum", "params": [], "returns": "int"}})
        };
        assert!(problem(&of(1), false, false, false).contains("Easy · not started · 1 case\n"));
        assert!(problem(&of(42), false, false, false).contains("Easy · not started · 42 cases\n"));
    }

    #[test]
    fn a_problem_shows_what_the_user_writes() {
        let param = |name: &str, ty: &str| json!({"name": name, "type": ty});
        let method = json!({"signature": {"class": "Solution", "method": "twoSum",
            "params": [param("nums", "list[int]"), param("target", "int")], "returns": "list[int]"}});
        assert_eq!(
            interface(&method),
            "Solution.twoSum(nums: list[int], target: int) -> list[int]"
        );
        let design = json!({
            "signature": {"class": "LRUCache", "method": "__init__",
                "params": [param("capacity", "int"), param("calls", "list[call]")], "returns": "None"},
            "design": [
                {"name": "get", "params": [param("key", "int")], "returns": "int"},
                {"name": "put", "params": [param("key", "int"), param("value", "int")], "returns": "None"},
            ],
        });
        assert_eq!(
            interface(&design),
            "LRUCache(capacity: int), then the calls in `calls`, each one of:\n  \
             get(key: int) -> int\n  put(key: int, value: int) -> None"
        );
        let round_trip = json!({
            "signature": {"class": "Codec", "method": "serialize",
                "params": [param("root", "TreeNode")], "returns": "str"},
            "round_trip": {"decode": "deserialize"},
        });
        assert_eq!(
            interface(&round_trip),
            "Codec.serialize(root: TreeNode) -> str\nCodec.deserialize(data: str) -> TreeNode, so \
             that deserialize(serialize(root)) == root"
        );
    }
}
