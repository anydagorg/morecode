//! A few lines on one pair of axes: how fast each of some costs grows.

use std::collections::BTreeSet;
use std::ops::RangeInclusive;

use serde::{Deserialize, Serialize};

use super::scene::Spot;
use super::visual::{Found, Mark};

const LINES: RangeInclusive<usize> = 1..=6;
const POINTS: RangeInclusive<usize> = 2..=60;
const NAME: usize = 12;
/// The axes on a narrow page are this wide, a letter of a name takes this much of it, and this is
/// left between two names, in pixels (`Curves.tsx`).
const WIDTH: f64 = 196.0;
const LETTER: f64 = 8.5;
const GAP: f64 = 6.0;

/// Both axes begin at 0. A line ends at the last `across`, or at the top where it leaves the
/// picture, and its name is written at that end.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CurvesPicture {
    pub across: Axis,
    pub up: Axis,
    pub lines: Vec<Curve>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Axis {
    /// What it counts: `items`.
    pub name: String,
    /// Where it ends.
    pub most: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Curve {
    pub name: String,
    pub points: Vec<Spot>,
    #[serde(default)]
    pub mark: Option<Mark>,
}

impl CurvesPicture {
    pub(super) fn same_shape(&self, other: &Self) -> bool {
        let names = |of: &Self| {
            of.lines
                .iter()
                .map(|line| line.name.clone())
                .collect::<Vec<_>>()
        };
        self.across == other.across && self.up == other.up && names(self) == names(other)
    }

    pub(super) fn check(&self, found: &mut Found) {
        for axis in [&self.across, &self.up] {
            found.text("an axis's name", &axis.name, NAME);
            if axis.most <= 0.0 {
                found.say(format!("the axis `{}` ends at {}", axis.name, axis.most));
                return;
            }
        }
        found.count("lines", "line", self.lines.len(), &LINES);
        let mut names = BTreeSet::new();
        for line in &self.lines {
            found.text("a line's name", &line.name, NAME);
            if !names.insert(&line.name) {
                found.say(format!("two lines are named `{}`", line.name));
            }
            self.check_points(line, found);
        }
        let mut tops: Vec<(f64, &str)> = self
            .lines
            .iter()
            .filter_map(|line| Some((line.points.last()?, line.name.as_str())))
            .filter(|(end, _)| end.y >= self.up.most)
            .map(|(end, name)| (end.x / self.across.most, name))
            .collect();
        tops.sort_by(|a, b| a.0.total_cmp(&b.0));
        let half = |name: &str| name.chars().map(|_| LETTER / 2.0).sum::<f64>();
        for pair in tops.windows(2) {
            let room = half(pair[0].1) + half(pair[1].1) + GAP;
            if (pair[1].0 - pair[0].0) * WIDTH < room {
                found.say(format!(
                    "the lines `{}` and `{}` leave at the top so close that their names meet",
                    pair[0].1, pair[1].1
                ));
            }
        }
    }

    fn check_points(&self, line: &Curve, found: &mut Found) {
        let name = &line.name;
        found.count(
            &format!("the points of `{name}`"),
            "point",
            line.points.len(),
            &POINTS,
        );
        let (across, up) = (0.0..=self.across.most, 0.0..=self.up.most);
        if line
            .points
            .iter()
            .any(|p| !across.contains(&p.x) || !up.contains(&p.y))
        {
            found.say(format!("the line `{name}` leaves the axes"));
        }
        if line.points.windows(2).any(|two| two[1].x <= two[0].x) {
            found.say(format!("the line `{name}` does not go on to the right"));
        }
        if let Some(end) = line.points.last()
            && end.x < self.across.most
            && end.y < self.up.most
        {
            found.say(format!(
                "the line `{name}` ends before the last of `{}`, and below the top",
                self.across.name
            ));
        }
    }
}
