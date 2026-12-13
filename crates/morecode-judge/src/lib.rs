//! The pack format, case codecs, harness, checkers, sandbox and runtime resolution.
//!
//! Knows nothing about HTTP or SQLite. [`Judge::run`] is the Run and Submit pipeline that joins them.

pub mod check;
pub mod comparison;
pub mod harness;
pub mod pack;
pub mod pipeline;
pub mod ruff;
pub mod runtime;
pub mod sandbox;

pub use pipeline::{Event, Judge, Mode, Request, Summary, Verdict};
