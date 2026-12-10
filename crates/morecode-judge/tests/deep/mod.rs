//! The case counts of the property tests: each test's own, small enough for the fast tier, unless
//! `PROPTEST_CASES` is set, as the nightly workflow does. A plain `with_cases` would override the
//! variable.

use proptest::prelude::ProptestConfig;

/// `fast` cases, or `PROPTEST_CASES`.
pub fn cases(fast: u32) -> ProptestConfig {
    let config = ProptestConfig::default();
    match std::env::var_os("PROPTEST_CASES") {
        Some(_) => config,
        None => ProptestConfig {
            cases: fast,
            ..config
        },
    }
}
