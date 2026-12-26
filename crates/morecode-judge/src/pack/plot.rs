//! Points on a plane: data in up to three groups, lines through them, and the side of a boundary
//! that belongs to each group. From one step to the next a point or a line slides to its new place.

use std::collections::BTreeSet;
use std::ops::RangeInclusive;

use serde::{Deserialize, Serialize};

use super::scene::Spot;
use super::visual::{Found, Mark};

const GROUPS: RangeInclusive<usize> = 0..=3;
const POINTS: RangeInclusive<usize> = 0..=60;
const LINES: RangeInclusive<usize> = 0..=30;
const LINE_POINTS: RangeInclusive<usize> = 2..=120;
/// Of all the lines of a picture together.
const ALL_LINE_POINTS: usize = 800;
const AREAS: RangeInclusive<usize> = 0..=6;
const AREA_POINTS: RangeInclusive<usize> = 3..=120;
/// The labels of points and the names of lines.
const TEXTS: usize = 12;
const NAME: usize = 12;
const AXIS: usize = 20;
const GROUP: usize = 16;
/// Of `from` and `to` as they are written, with commas from 10,000.
const NUMBER: usize = 6;
/// How much longer one axis may be than the other with `equal`.
const ASPECT: RangeInclusive<f64> = 0.5..=2.0;

/// The drawing on a narrow page, in pixels, as `Plot.tsx` has it: its width, the room beside and
/// over the axes for their numbers and names, the most the axes may be high, and how long they are
/// across for each one up without `equal`.
const WIDTH: f64 = 320.0;
const LEFT: f64 = 50.0;
const RIGHT: f64 = 14.0;
const TOP: f64 = 30.0;
const HIGHEST: f64 = 300.0;
const SHAPE: f64 = 4.0 / 3.0;
/// The half of a point, a big one and the end of a line; a letter of a label, a label's height, and
/// the least room between two.
const DOT: f64 = 4.5;
const BIG: f64 = 8.0;
const END: f64 = 3.0;
/// How far the ring of a marked point reaches past it.
const RING: f64 = 6.0;
const LETTER: f64 = 7.0;
const LINE_HEIGHT: f64 = 14.0;
const GAP: f64 = 2.0;
/// From the end of a line to the middle of a name that is over or under it.
const CLEAR: f64 = 13.0;
/// From a point or its ring to a label over or under it, and the room a label keeps from a line.
const OVER: f64 = 3.0;
const TOUCH: f64 = 1.0;

/// Up to three groups of points, each with a shape and a fill of its own, lines and areas, on a pair
/// of axes that may begin below 0. Points, lines and areas are matched from one step to the next by
/// their place in their list, so a point keeps its place in `points` while it moves.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PlotPicture {
    pub across: PlotAxis,
    pub up: PlotAxis,
    /// Whether one step across is as long as one step up, as a circle or a right angle needs.
    #[serde(default)]
    pub equal: bool,
    /// Their names, in order: the first is filled circles, the second open squares and the third
    /// filled triangles.
    #[serde(default)]
    pub groups: Vec<String>,
    #[serde(default)]
    pub points: Vec<PlotPoint>,
    #[serde(default)]
    pub lines: Vec<PlotLine>,
    /// Drawn behind everything else, in order.
    #[serde(default)]
    pub areas: Vec<PlotArea>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PlotAxis {
    /// What it measures: `size`.
    pub name: String,
    /// Where it begins, at the bottom or the left, and where it ends.
    pub from: f64,
    pub to: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PlotPoint {
    pub x: f64,
    pub y: f64,
    /// The name of its group; without one it is a plain grey dot.
    #[serde(default)]
    pub group: Option<String>,
    /// Written beside it, or where a line goes through that, over it, under it or on its other side.
    #[serde(default)]
    pub label: Option<String>,
    /// Drawn larger: the center of a cluster.
    #[serde(default)]
    pub big: bool,
    #[serde(default)]
    pub mark: Option<Mark>,
}

/// Points joined in order, which may go any way and stop anywhere.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PlotLine {
    pub points: Vec<Spot>,
    /// Written at its last point: beside it on the right, or where the right has no room over a line
    /// that rises to it and under one that falls.
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub dashed: bool,
    /// The last point is joined to the first.
    #[serde(default)]
    pub closed: bool,
    /// An arrow head at the last point.
    #[serde(default)]
    pub arrow: bool,
    #[serde(default)]
    pub mark: Option<Mark>,
}

/// A shape filled in the manner of a group, or lightly grey without one.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct PlotArea {
    /// Its corners, in order.
    pub points: Vec<Spot>,
    #[serde(default)]
    pub group: Option<String>,
}

/// How many characters `Plot.tsx` writes the end of an axis with: commas from 10,000, as 2026 may be
/// a year.
fn written_length(end: f64) -> usize {
    let commas = match end.abs() {
        size if size >= 1e4 => (size.log10().floor() as usize) / 3,
        _ => 0,
    };
    end.to_string().chars().count() + commas
}

/// A text as it is drawn on a narrow page: from `left` to `right` and `top` to `bottom`.
struct Written<'a> {
    text: &'a str,
    left: f64,
    right: f64,
    top: f64,
    bottom: f64,
}

impl PlotPicture {
    pub(super) fn same_shape(&self, other: &Self) -> bool {
        self.across == other.across
            && self.up == other.up
            && self.equal == other.equal
            && self.groups == other.groups
    }

    pub(super) fn check(&self, found: &mut Found) {
        if !self.check_axes(found) {
            return;
        }
        found.count("groups", "group", self.groups.len(), &GROUPS);
        let mut groups = BTreeSet::new();
        for name in &self.groups {
            found.text("a group's name", name, GROUP);
            if !groups.insert(name.as_str()) {
                found.say(format!("two groups are named `{name}`"));
            }
        }
        let group = |found: &mut Found, name: &Option<String>| {
            if let Some(name) = name
                && !groups.contains(name.as_str())
            {
                found.say(format!("the group `{name}` is not in `groups`"));
            }
        };
        if self.points.is_empty() && self.lines.is_empty() {
            found.say("has neither points nor lines".to_owned());
        }
        found.count("points", "point", self.points.len(), &POINTS);
        for (n, point) in (1..).zip(&self.points) {
            if !self.inside(point.x, point.y) {
                found.say(format!(
                    "point {n}, at {}, {}, is outside the axes",
                    point.x, point.y
                ));
            }
            group(found, &point.group);
            if let Some(label) = &point.label {
                found.text("a point's label", label, NAME);
            }
        }
        found.count("lines", "line", self.lines.len(), &LINES);
        let mut all = 0;
        for (n, line) in (1..).zip(&self.lines) {
            let what = line
                .name
                .as_ref()
                .map_or_else(|| format!("line {n}"), |name| format!("the line `{name}`"));
            found.count(
                &format!("the points of {what}"),
                "point",
                line.points.len(),
                &LINE_POINTS,
            );
            all += line.points.len();
            if line.points.iter().any(|p| !self.inside(p.x, p.y)) {
                found.say(format!("{what} leaves the axes"));
            }
            if line.closed && line.arrow {
                found.say(format!("{what} is closed, and has no end for an arrow"));
            }
            if line.closed && line.points.len() < 3 {
                found.say(format!("{what} is closed, and has under 3 points"));
            }
            if let Some(name) = &line.name {
                found.text("a line's name", name, NAME);
            }
        }
        if all > ALL_LINE_POINTS {
            found.say(format!(
                "its lines have {all} points together, over {ALL_LINE_POINTS}"
            ));
        }
        found.count("areas", "area", self.areas.len(), &AREAS);
        for (n, area) in (1..).zip(&self.areas) {
            found.count(
                &format!("the corners of area {n}"),
                "corner",
                area.points.len(),
                &AREA_POINTS,
            );
            if area.points.iter().any(|p| !self.inside(p.x, p.y)) {
                found.say(format!("area {n} leaves the axes"));
            }
            group(found, &area.group);
        }
        self.check_texts(found);
    }

    /// Whether the axes can be drawn, which everything else is placed on.
    fn check_axes(&self, found: &mut Found) -> bool {
        let mut fine = true;
        for axis in [&self.across, &self.up] {
            found.text("an axis's name", &axis.name, AXIS);
            let span = axis.to - axis.from;
            if !(span.is_finite() && span > 0.0) {
                found.say(format!(
                    "the axis `{}` goes from {} to {}; it must end after it begins",
                    axis.name, axis.from, axis.to
                ));
                fine = false;
            }
            for end in [axis.from, axis.to] {
                if written_length(end) > NUMBER {
                    found.say(format!(
                        "the axis `{}` has {end} at an end, over {NUMBER} characters written",
                        axis.name
                    ));
                }
            }
        }
        if fine && self.equal && !ASPECT.contains(&self.aspect()) {
            found.say(format!(
                "with `equal`, `{}` is {:.2} times as long as `{}`; it may be from {} to {}",
                self.across.name,
                self.aspect(),
                self.up.name,
                ASPECT.start(),
                ASPECT.end()
            ));
            fine = false;
        }
        fine
    }

    /// How long the axes are across for each one up.
    fn aspect(&self) -> f64 {
        if self.equal {
            (self.across.to - self.across.from) / (self.up.to - self.up.from)
        } else {
            SHAPE
        }
    }

    fn inside(&self, x: f64, y: f64) -> bool {
        let within = |axis: &PlotAxis, at: f64| {
            let slack = (axis.to - axis.from) * 1e-9;
            at >= axis.from - slack && at <= axis.to + slack
        };
        within(&self.across, x) && within(&self.up, y)
    }

    /// Where `x`, `y` is on a narrow page, in pixels from its top left.
    fn place(&self, x: f64, y: f64) -> (f64, f64) {
        let room = WIDTH - LEFT - RIGHT;
        let aspect = self.aspect();
        let high = (room / aspect).min(HIGHEST);
        let wide = high * aspect;
        let left = LEFT + (room - wide) / 2.0;
        let along = |axis: &PlotAxis, at: f64| (at - axis.from) / (axis.to - axis.from);
        (
            left + along(&self.across, x) * wide,
            TOP + (1.0 - along(&self.up, y)) * high,
        )
    }

    /// Every line, as the places it goes through on a narrow page.
    fn ways(&self) -> Vec<Vec<(f64, f64)>> {
        self.lines
            .iter()
            .map(|line| {
                let first = line.points.first().filter(|_| line.closed);
                line.points
                    .iter()
                    .chain(first)
                    .map(|p| self.place(p.x, p.y))
                    .collect()
            })
            .collect()
    }

    /// The label of a point at `x`, `y`, clear of every line: beside it, else over it, under it or on
    /// its other side, and beside it again where a line goes through all four.
    fn label<'a>(
        &self,
        text: &'a str,
        (x, y): (f64, f64),
        half: f64,
        ways: &[Vec<(f64, f64)>],
    ) -> Written<'a> {
        let long = text.chars().count() as f64 * LETTER;
        let away = half + 4.0;
        let up = half + OVER + LINE_HEIGHT / 2.0;
        let (right, left) = (x + away, x - away - long);
        let on_right = right + long <= WIDTH - GAP;
        let at = |left: f64, y: f64| Written {
            text,
            left,
            right: left + long,
            top: y - LINE_HEIGHT / 2.0,
            bottom: y + LINE_HEIGHT / 2.0,
        };
        let (low, bottom) = self.place(self.across.from, self.up.from);
        let first = at(if on_right { right } else { left }, y);
        let others = [
            at(x - long / 2.0, y - up),
            at(x - long / 2.0, y + up),
            at(left, y),
        ]
        .into_iter()
        .filter(|one| {
            one.left >= low
                && one.right <= WIDTH - GAP
                && one.top >= TOP - LINE_HEIGHT / 2.0
                && one.bottom <= bottom
        });
        let clear = |one: &Written| {
            !ways
                .iter()
                .any(|way| way.windows(2).any(|part| one.crossed(part[0], part[1])))
        };
        if clear(&first) {
            return first;
        }
        others.into_iter().find(clear).unwrap_or(first)
    }

    /// The labels of points and the names of lines, none over another on a narrow page.
    fn check_texts(&self, found: &mut Found) {
        let ways = self.ways();
        let labels = self.points.iter().filter_map(|point| {
            let half =
                if point.big { BIG } else { DOT } + if point.mark.is_some() { RING } else { 0.0 };
            Some(self.label(
                point.label.as_deref()?,
                self.place(point.x, point.y),
                half,
                &ways,
            ))
        });
        let names = self.lines.iter().filter_map(|line| {
            let (end, rest) = line.points.split_last()?;
            let before = rest.last().unwrap_or(end);
            let (_, bottom) = self.place(end.x, self.up.from);
            let (_, before) = self.place(end.x, before.y);
            let (x, y) = self.place(end.x, end.y);
            Some(name_of_line(line.name.as_deref()?, x, y, before, bottom))
        });
        let texts: Vec<Written> = labels.chain(names).collect();
        if texts.len() > TEXTS {
            found.say(format!(
                "has {} labels and names of lines, over {TEXTS}",
                texts.len()
            ));
            return;
        }
        for (n, a) in texts.iter().enumerate() {
            for b in &texts[n + 1..] {
                let apart = a.left >= b.right + GAP
                    || b.left >= a.right + GAP
                    || a.top >= b.bottom + GAP
                    || b.top >= a.bottom + GAP;
                if !apart {
                    found.say(format!(
                        "`{}` and `{}` are written over each other on a page {WIDTH} px wide",
                        a.text, b.text
                    ));
                }
            }
        }
    }
}

impl Written<'_> {
    /// Whether the straight way from `a` to `b` goes through it, or nearer than `TOUCH`.
    fn crossed(&self, a: (f64, f64), b: (f64, f64)) -> bool {
        let (mut from, mut to) = (0.0_f64, 1.0_f64);
        for (start, way, low, high) in [
            (a.0, b.0 - a.0, self.left - TOUCH, self.right + TOUCH),
            (a.1, b.1 - a.1, self.top - TOUCH, self.bottom + TOUCH),
        ] {
            if way == 0.0 {
                if start < low || start > high {
                    return false;
                }
            } else {
                let (one, two) = ((low - start) / way, (high - start) / way);
                from = from.max(one.min(two));
                to = to.min(one.max(two));
            }
        }
        from <= to
    }
}

/// The name of a line that ends at `x`, `y` and came from the height `before`: on the right of its
/// end, or where the right has no room on the left, clear of the line: over one that rises and under
/// one that falls, unless the axis at `bottom` is there.
fn name_of_line(text: &str, x: f64, y: f64, before: f64, bottom: f64) -> Written<'_> {
    let long = text.chars().count() as f64 * LETTER;
    let away = END + 4.0;
    let on_right = x + away + long <= WIDTH - GAP;
    let left = if on_right { x + away } else { x - away - long };
    let under = before < y && y + CLEAR + LINE_HEIGHT / 2.0 <= bottom;
    let y = match (on_right, under) {
        (true, _) => y,
        (false, true) => y + CLEAR,
        (false, false) => y - CLEAR,
    };
    Written {
        text,
        left,
        right: left + long,
        top: y - LINE_HEIGHT / 2.0,
        bottom: y + LINE_HEIGHT / 2.0,
    }
}
