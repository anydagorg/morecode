//! The pack format, case codecs, harness, checkers, sandbox, runtime resolution and calibration.
//!
//! Knows nothing about HTTP or SQLite. [`Judge::run`] is the Run and Submit pipeline that joins
//! them, and [`Judge::calibrate`] measures the machine for its time limits.

pub mod calibration;
pub mod check;
pub mod comparison;
pub mod harness;
pub mod pack;
pub mod pipeline;
pub mod ruff;
pub mod runtime;
pub mod sandbox;

pub use calibration::Calibration;
pub use pipeline::{Event, Judge, Mode, Request, Summary, Verdict};
