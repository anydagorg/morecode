//! What a user did some days ago, written into a data directory before its server starts.

use std::path::Path;
use std::sync::Arc;
use std::time::{SystemTime, UNIX_EPOCH};

use morecode_core::progress;
use morecode_core::store::{DataDir, ManualClock, Mode, NewSubmission, Store};

/// Each slug solved that many days ago, in 18:40 for Two Sum. `draft` is left in Two Sum's editor.
pub fn solved(home: &Path, days_ago: &[(&str, i64)], draft: &str) {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap();
    let now = i64::try_from(now.as_millis()).unwrap();
    for (slug, days) in days_ago {
        let clock = Arc::new(ManualClock::new(now - days * 86_400_000));
        let store = Store::open_with_clock(DataDir::new(home), clock).unwrap();
        let new = NewSubmission {
            slug: (*slug).into(),
            language: progress::LANGUAGE.into(),
            mode: Mode::Submit,
            code: "pass".into(),
            verdict: progress::ACCEPTED.into(),
            passed: 1,
            total: 1,
            runtime_ns: None,
            memory_kb: None,
            ref_ratio: None,
            error: None,
            // Over an easy one's 15 minutes.
            elapsed_seconds: (*slug == "two-sum").then_some(1120),
        };
        progress::record_submission(&store, &new, &[]).unwrap();
        progress::save_draft(&store, "two-sum", draft).unwrap();
    }
}
