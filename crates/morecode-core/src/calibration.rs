//! What calibration measured (D7), kept in the settings.
//!
//! The judge measures ([`morecode_judge::calibration`]) and works the time limits out; this only
//! stores its data and gives it back. The machine's part is one setting, [`CALIBRATION_KEY`], and
//! each problem's reference time one more, so timing a single problem is a single write.

use std::collections::BTreeMap;

use morecode_judge::calibration::{Calibration, ReferenceTime};

use crate::store::{Result, Store};

/// The settings key of the machine's calibration (its environment and speed).
pub const CALIBRATION_KEY: &str = "calibration";

/// The settings key of a problem's reference time is this followed by its slug.
pub const REFERENCE_KEY_PREFIX: &str = "reference_time.";

/// The stored calibration with every reference time; `None` when there is none, or it is from a
/// build that wrote it another way. Whether it is current is
/// [`Calibration::is_current`]'s to say.
pub fn load(store: &Store) -> Result<Option<Calibration>> {
    let settings = store.settings()?;
    let Some(mut calibration) = settings
        .iter()
        .find(|(key, _)| key == CALIBRATION_KEY)
        .and_then(|(_, value)| serde_json::from_str::<Calibration>(value).ok())
    else {
        return Ok(None);
    };
    calibration.problems = settings
        .iter()
        .filter_map(|(key, value)| {
            let slug = key.strip_prefix(REFERENCE_KEY_PREFIX)?;
            let time = serde_json::from_str(value).ok()?;
            Some((slug.to_owned(), time))
        })
        .collect();
    Ok(Some(calibration))
}

/// The stored calibration of the machine and when it was kept ([`save`]), in milliseconds since
/// the Unix epoch, without the reference times; `None` where [`load`] gives `None`. A problem
/// timed later ([`save_reference`]) does not move the time.
pub fn latest(store: &Store) -> Result<Option<(Calibration, i64)>> {
    let stored = store.setting_with_time(CALIBRATION_KEY)?;
    Ok(stored.and_then(|(value, at)| Some((serde_json::from_str(&value).ok()?, at))))
}

/// The stored reference time of `slug`, with or without a calibration of the machine. Whether it
/// still applies is [`ReferenceTime::is_for`]'s to say.
pub fn reference(store: &Store, slug: &str) -> Result<Option<ReferenceTime>> {
    let value = store.setting(&format!("{REFERENCE_KEY_PREFIX}{slug}"))?;
    Ok(value.and_then(|value| serde_json::from_str(&value).ok()))
}

/// Keep a calibration, in one transaction. It replaces everything measured before: reference
/// times of problems it does not have are forgotten, so each is timed again when it is next
/// needed.
pub fn save(store: &Store, calibration: &Calibration) -> Result<()> {
    let machine = Calibration {
        problems: BTreeMap::new(),
        ..calibration.clone()
    };
    let values: Vec<(String, String)> =
        std::iter::once((CALIBRATION_KEY.to_owned(), json(&machine)))
            .chain(
                calibration
                    .problems
                    .iter()
                    .map(|(slug, time)| (format!("{REFERENCE_KEY_PREFIX}{slug}"), json(time))),
            )
            .collect();
    let values: Vec<(&str, &str)> = values
        .iter()
        .map(|(key, value)| (key.as_str(), value.as_str()))
        .collect();
    store.set_settings_replacing(REFERENCE_KEY_PREFIX, &values)
}

/// Keep one problem's reference time, measured since the last calibration.
pub fn save_reference(store: &Store, slug: &str, time: &ReferenceTime) -> Result<()> {
    store.set_setting(&format!("{REFERENCE_KEY_PREFIX}{slug}"), &json(time))
}

fn json(value: &impl serde::Serialize) -> String {
    serde_json::to_string(value).expect("calibration data always serialises to JSON")
}
