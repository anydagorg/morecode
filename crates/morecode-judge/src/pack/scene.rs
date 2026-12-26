//! The [pictures](super::visual::Picture) that explain a system rather than an algorithm: a
//! [scene](ScenePicture) of flat parts joined by wires, [bars](BarsPicture) drawn to scale, and
//! [records](RecordsPicture), the rows of a table.
//!
//! A scene says where everything is, in a wide layout and in a narrow one, so that what is drawn on
//! top of something else is found here and not by a reader. The sizes below are the drawing's own:
//! `ui/src/screens/wiki/visual/sceneGeometry.ts` has the same ones.

use std::collections::{BTreeMap, BTreeSet};
use std::ops::RangeInclusive;

use serde::{Deserialize, Serialize};

use super::visual::{Found, Mark};

const PARTS: RangeInclusive<usize> = 1..=16;
const WIRES: usize = 24;
const NAME: usize = 24;
const NOTE: usize = 24;
const TAG: usize = 16;
const SLOTS: u32 = 3;
const HOPS: RangeInclusive<usize> = 1..=6;
const MOVES: usize = 8;
const MOVE_MS: RangeInclusive<u32> = 300..=4000;
const WIDE: RangeInclusive<f64> = 160.0..=760.0;
/// What a page 320 px wide can show with its text still legible.
const NARROW: RangeInclusive<f64> = 160.0..=360.0;
const HEIGHT: RangeInclusive<f64> = 40.0..=480.0;
const BARS: RangeInclusive<usize> = 1..=6;
const RECORDS: RangeInclusive<usize> = 1..=8;
const RECORD_COLS: RangeInclusive<usize> = 2..=5;
/// The room across the narrowest page for a row of records, in characters.
const RECORD_ROOM: usize = 36;

/// Flat parts joined by wires. The key of a part or of a wire in `marks` is its `id`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ScenePicture {
    pub wide: Layout,
    /// For a narrow page; the wide one is used there too when there is none.
    #[serde(default)]
    pub narrow: Option<Layout>,
    pub parts: Vec<ScenePart>,
    #[serde(default)]
    pub wires: Vec<SceneWire>,
    #[serde(default)]
    pub marks: BTreeMap<String, Mark>,
    /// How many of the three slots of a cache hold something, or whether a block is full (1).
    #[serde(default)]
    pub filled: BTreeMap<String, u32>,
    /// What just happened at a part: `miss`.
    #[serde(default)]
    pub badges: BTreeMap<String, Tag>,
    /// What a part holds: `old.jpg`.
    #[serde(default)]
    pub values: BTreeMap<String, Tag>,
    /// The wires whose arrow points from their end to their start.
    #[serde(default)]
    pub back: Vec<String>,
    /// The wires that are not there at this moment.
    #[serde(default)]
    pub hidden: Vec<String>,
    /// What travels before the picture is as it says; all of them at once.
    #[serde(default)]
    pub moves: Vec<Move>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ScenePart {
    pub id: String,
    pub icon: Icon,
    #[serde(default)]
    pub name: Option<String>,
    /// Under the name, smaller.
    #[serde(default)]
    pub note: Option<String>,
    /// Its place in an order, drawn at its corner.
    #[serde(default)]
    pub number: Option<u32>,
    /// Whether it has a small cache of its own at its corner.
    #[serde(default)]
    pub caches: bool,
    /// Whether the name is a figure, drawn large: `200M`.
    #[serde(default)]
    pub big: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Icon {
    Server,
    Database,
    Cache,
    Browser,
    Phone,
    Balancer,
    Queue,
    Person,
    File,
    Table,
    Clock,
    Shield,
    Cdn,
    Key,
    /// A box of the size its place gives, with its name and its value inside.
    Block,
    /// Words alone.
    None,
}

impl Icon {
    /// Half its width and half its height, at scale 1.
    fn half(self) -> (f64, f64) {
        match self {
            Self::Server => (26.0, 32.0),
            Self::Database => (26.0, 31.0),
            Self::Cache => (30.0, 30.0),
            Self::Browser => (34.0, 26.0),
            Self::Phone => (17.0, 31.0),
            Self::Balancer => (35.0, 28.0),
            Self::Queue => (36.0, 16.0),
            Self::Person => (17.0, 30.0),
            Self::File => (20.0, 28.0),
            Self::Table => (32.0, 24.0),
            Self::Clock => (27.0, 27.0),
            Self::Shield => (24.0, 31.0),
            Self::Cdn => (28.0, 28.0),
            Self::Key => (29.0, 13.0),
            Self::Block | Self::None => (0.0, 0.0),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct SceneWire {
    pub id: String,
    #[serde(default)]
    pub label: Option<String>,
    /// Its place in an order, before the label.
    #[serde(default)]
    pub number: Option<u32>,
    /// How wide it is, when its width says how much goes through it.
    #[serde(default)]
    pub width: Option<u32>,
    /// Whether it has no arrow head.
    #[serde(default)]
    pub plain: bool,
    /// The parts it goes behind.
    #[serde(default)]
    pub through: Vec<String>,
}

/// Where everything is, in pixels from the top left.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Layout {
    pub width: f64,
    pub height: f64,
    /// By part: all of them.
    pub places: BTreeMap<String, Place>,
    /// By wire. A narrow layout may leave one out, which is then not drawn there.
    #[serde(default)]
    pub routes: BTreeMap<String, Route>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Place {
    /// Of its middle.
    pub x: f64,
    pub y: f64,
    #[serde(default = "one")]
    pub scale: f64,
    /// Of a block.
    #[serde(default)]
    pub size: Option<Spot>,
    /// Whether its words are beside it, rather than under it.
    #[serde(default)]
    pub beside: bool,
    /// Where the middle of its badge is, from its own.
    #[serde(default)]
    pub badge: Option<Spot>,
    /// Where the middle of its value is, from its own.
    #[serde(default)]
    pub value: Option<Spot>,
}

fn one() -> f64 {
    1.0
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Spot {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Route {
    /// From its start to its end, with the corners between.
    pub points: Vec<Spot>,
    /// Where its label starts, on the label's base line.
    #[serde(default)]
    pub label: Option<Spot>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Tag {
    pub text: String,
    #[serde(default)]
    pub mark: Option<Mark>,
}

/// Something that travels along wires, one after the other.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Move {
    pub along: Vec<Hop>,
    /// What it is, written beside it.
    #[serde(default)]
    pub tag: Option<String>,
    /// Whether it comes back the same way.
    #[serde(default)]
    pub round: bool,
    /// How long it takes, in milliseconds, when the length of the way does not say it.
    #[serde(default)]
    pub ms: Option<u32>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Hop {
    pub wire: String,
    /// Whether it goes from the end of the wire to its start.
    #[serde(default)]
    pub back: bool,
}

/// Numbers side by side, drawn to scale.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct BarsPicture {
    pub bars: Vec<Bar>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Bar {
    pub name: String,
    #[serde(default)]
    pub icon: Option<Icon>,
    /// Its length, in whatever all of them are measured in.
    pub value: f64,
    /// The value as it is written: `50 ms`.
    pub text: String,
    #[serde(default)]
    pub mark: Option<Mark>,
}

/// The rows of a table, with one column looked at. A row's key in `marks` and `notes` is its index,
/// from 0.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RecordsPicture {
    pub cols: Vec<String>,
    pub rows: Vec<Vec<String>>,
    /// The index of the column looked at.
    #[serde(default)]
    pub focus: Option<u32>,
    #[serde(default)]
    pub marks: BTreeMap<String, Mark>,
    /// What happened to a row: `dropped`.
    #[serde(default)]
    pub notes: BTreeMap<String, String>,
}

/// A rectangle something is drawn in, with what it is.
struct Taken<'a> {
    part: &'a str,
    what: &'static str,
    left: f64,
    top: f64,
    right: f64,
    bottom: f64,
}

impl Taken<'_> {
    fn meets(&self, other: &Self) -> bool {
        self.left < other.right
            && other.left < self.right
            && self.top < other.bottom
            && other.top < self.bottom
    }

    /// Whether the line from `a` to `b`, `half` wide to each side, goes through it.
    fn crossed(&self, a: Spot, b: Spot, half: f64) -> bool {
        // Clips the line to the rectangle, side by side.
        let (dx, dy) = (b.x - a.x, b.y - a.y);
        let (mut from, mut to) = (0.0_f64, 1.0_f64);
        for (step, low, high) in [
            (dx, self.left - half - a.x, self.right + half - a.x),
            (dy, self.top - half - a.y, self.bottom + half - a.y),
        ] {
            if step == 0.0 {
                if low >= 0.0 || high <= 0.0 {
                    return false;
                }
            } else {
                let (near, far) = (low / step, high / step);
                from = from.max(near.min(far));
                to = to.min(near.max(far));
            }
        }
        from < to
    }

    fn describe(&self) -> String {
        format!("the {} of `{}`", self.what, self.part)
    }
}

/// The width of `text`, `each` pixels a character.
fn wide(text: &str, each: f64) -> f64 {
    text.chars().count() as f64 * each
}

/// The widths of a character: of the drawing's text, of a note, of a numbered part's name and of a
/// large one. The first two are a monospaced font's, the others are the widest it comes to.
const TEXT: f64 = 7.8;
const SMALL: f64 = 7.2;
const STRONG: f64 = 8.6;
const LARGE: f64 = 15.0;

/// What the part draws in this layout.
fn taken<'a>(part: &'a ScenePart, place: &Place, picture: &ScenePicture) -> Vec<Taken<'a>> {
    let (half_w, half_h) = match (part.icon, place.size) {
        (Icon::Block, Some(size)) => (size.x / 2.0, size.y / 2.0),
        _ => {
            let (w, h) = part.icon.half();
            (w * place.scale, h * place.scale)
        }
    };
    let id = part.id.as_str();
    let around = |what, x: f64, y: f64, w: f64, h: f64| Taken {
        part: id,
        what,
        left: x - w / 2.0,
        top: y - h / 2.0,
        right: x + w / 2.0,
        bottom: y + h / 2.0,
    };
    let mut found = Vec::new();
    if part.icon != Icon::None {
        found.push(around(
            "drawing",
            place.x,
            place.y,
            2.0 * half_w,
            2.0 * half_h,
        ));
    }
    if part.icon != Icon::Block {
        let each = match part {
            ScenePart { big: true, .. } => LARGE,
            ScenePart {
                number: Some(_), ..
            } => STRONG,
            _ => TEXT,
        };
        let name = part.name.as_deref().map(|name| wide(name, each));
        let note = part.note.as_deref().map(|note| wide(note, SMALL));
        let widest = name.unwrap_or(0.0).max(note.unwrap_or(0.0));
        let lines = f64::from(u8::from(name.is_some()) + u8::from(note.is_some()));
        if lines > 0.0 {
            // The first line's base line is 15 px under the drawing, and the next one 17 px on.
            found.push(if place.beside {
                Taken {
                    part: id,
                    what: "text",
                    left: place.x + half_w + 10.0,
                    top: place.y - 9.0 * lines,
                    right: place.x + half_w + 10.0 + widest,
                    bottom: place.y + 9.0 * lines,
                }
            } else {
                let top = place.y
                    + if part.icon == Icon::None {
                        -10.0
                    } else {
                        34.0 * place.scale + 4.0
                    };
                Taken {
                    part: id,
                    what: "text",
                    left: place.x - widest / 2.0,
                    top,
                    right: place.x + widest / 2.0,
                    bottom: top + 15.0 + 17.0 * (lines - 1.0),
                }
            });
        }
    }
    if part.number.is_some() {
        let x = place.x - 36.0 * place.scale - 8.0;
        found.push(around("number", x, place.y - 20.0, 16.0, 16.0));
    }
    if let (Some(badge), Some(at)) = (picture.badges.get(id), place.badge) {
        let sign = if badge.mark.is_some() { 16.0 } else { 0.0 };
        let w = wide(&badge.text, TEXT) + 16.0 + sign;
        found.push(around("badge", place.x + at.x, place.y + at.y, w, 21.0));
    }
    if part.icon != Icon::Block
        && let (Some(value), Some(at)) = (picture.values.get(id), place.value)
    {
        let w = wide(&value.text, TEXT) + 14.0;
        found.push(around("value", place.x + at.x, place.y + at.y, w, 22.0));
    }
    found
}

/// Whether two lines run on top of each other for more than a corner.
fn along(a: (Spot, Spot), b: (Spot, Spot)) -> bool {
    let shared = |a: (f64, f64), b: (f64, f64)| {
        a.0.max(a.1).min(b.0.max(b.1)) - a.0.min(a.1).max(b.0.min(b.1))
    };
    let level = |s: (Spot, Spot)| (s.0.y - s.1.y).abs() < 1.0;
    let upright = |s: (Spot, Spot)| (s.0.x - s.1.x).abs() < 1.0;
    (level(a)
        && level(b)
        && (a.0.y - b.0.y).abs() < 4.0
        && shared((a.0.x, a.1.x), (b.0.x, b.1.x)) > 8.0)
        || (upright(a)
            && upright(b)
            && (a.0.x - b.0.x).abs() < 4.0
            && shared((a.0.y, a.1.y), (b.0.y, b.1.y)) > 8.0)
}

fn lines(route: &Route) -> impl Iterator<Item = (Spot, Spot)> + '_ {
    route
        .points
        .iter()
        .copied()
        .zip(route.points.iter().copied().skip(1))
}

impl ScenePicture {
    pub(super) fn same_shape(&self, other: &Self) -> bool {
        self.wide == other.wide
            && self.narrow == other.narrow
            && self.parts == other.parts
            && self.wires == other.wires
    }

    pub(super) fn check(&self, found: &mut Found) {
        found.count("parts", "part", self.parts.len(), &PARTS);
        if self.wires.len() > WIRES {
            found.say(format!("has over {WIRES} wires"));
            return;
        }
        let mut parts = BTreeSet::new();
        let mut wires = BTreeSet::new();
        for part in &self.parts {
            found.id("part", &part.id);
            if !parts.insert(part.id.clone()) {
                found.say(format!("two parts have the id `{}`", part.id));
            }
            for (what, text, most) in [("name", &part.name, NAME), ("note", &part.note, NOTE)] {
                if let Some(text) = text {
                    found.text(&format!("the {what} of `{}`", part.id), text, most);
                }
            }
            if part.icon == Icon::None && part.name.is_none() && part.note.is_none() {
                found.say(format!("`{}` has neither a drawing nor words", part.id));
            }
        }
        for wire in &self.wires {
            found.id("wire", &wire.id);
            if parts.contains(&wire.id) || !wires.insert(wire.id.clone()) {
                found.say(format!("two things have the id `{}`", wire.id));
            }
            if let Some(label) = &wire.label {
                found.text(&format!("the label of `{}`", wire.id), label, NAME);
            }
            if wire.width.is_some_and(|width| !(1..=40).contains(&width)) {
                found.say(format!("`{}` is not 1 to 40 wide", wire.id));
            }
            for part in &wire.through {
                found.known("through", part, &parts);
            }
        }
        found.marks(&self.marks, &parts.union(&wires).cloned().collect());
        for (part, &slots) in &self.filled {
            found.known("filled", part, &parts);
            if slots > SLOTS {
                found.say(format!("`{part}` has {slots} slots filled of {SLOTS}"));
            }
        }
        for (what, tags) in [("badges", &self.badges), ("values", &self.values)] {
            for (part, tag) in tags {
                found.known(what, part, &parts);
                found.text(&format!("one of the {what}"), &tag.text, TAG);
            }
        }
        for (what, names) in [("back", &self.back), ("hidden", &self.hidden)] {
            for wire in names {
                found.known(what, wire, &wires);
            }
        }
        if self.moves.len() > MOVES {
            found.say(format!("has over {MOVES} moves"));
        }
        for one in &self.moves {
            found.count("along", "wire", one.along.len(), &HOPS);
            for hop in &one.along {
                found.known("a move", &hop.wire, &wires);
                if self.hidden.contains(&hop.wire) {
                    found.say(format!("a move goes along `{}`, which is hidden", hop.wire));
                }
            }
            if let Some(tag) = &one.tag {
                found.text("a move's tag", tag, TAG);
            }
            if one.ms.is_some_and(|ms| !MOVE_MS.contains(&ms)) {
                found.say(format!(
                    "a move takes {} to {} ms",
                    MOVE_MS.start(),
                    MOVE_MS.end()
                ));
            }
        }
        self.check_layout("wide", &self.wide, &WIDE, found);
        if let Some(narrow) = &self.narrow {
            self.check_layout("narrow", narrow, &NARROW, found);
        }
    }

    fn check_layout(
        &self,
        name: &str,
        layout: &Layout,
        across: &RangeInclusive<f64>,
        found: &mut Found,
    ) {
        let mut say = |reason: String| found.say(format!("{name}: {reason}"));
        if !across.contains(&layout.width) || !HEIGHT.contains(&layout.height) {
            say(format!(
                "is {} × {}; the width goes from {} to {} and the height from {} to {}",
                layout.width,
                layout.height,
                across.start(),
                across.end(),
                HEIGHT.start(),
                HEIGHT.end()
            ));
        }
        for id in layout.places.keys() {
            if !self.parts.iter().any(|part| part.id == *id) {
                say(format!("places names `{id}`, which is no part"));
            }
        }
        for id in layout.routes.keys() {
            if !self.wires.iter().any(|wire| wire.id == *id) {
                say(format!("routes names `{id}`, which is no wire"));
            }
        }

        let mut boxes = Vec::new();
        for part in &self.parts {
            let id = &part.id;
            let Some(place) = layout.places.get(id) else {
                say(format!("`{id}` has no place"));
                continue;
            };
            if !(0.2..=2.0).contains(&place.scale) {
                say(format!("the scale of `{id}` is not 0.2 to 2"));
            }
            if (part.icon == Icon::Block) != place.size.is_some() {
                say(format!("`{id}`: a block has a size, and nothing else does"));
            }
            if self.badges.contains_key(id) && place.badge.is_none() {
                say(format!("`{id}` has a badge and no place for it"));
            }
            if part.icon != Icon::Block && self.values.contains_key(id) && place.value.is_none() {
                say(format!("`{id}` has a value and no place for it"));
            }
            boxes.extend(taken(part, place, self));
        }

        let mut drawn = Vec::new();
        for wire in &self.wires {
            let id = &wire.id;
            let Some(route) = layout.routes.get(id) else {
                let moves = self.moves.iter().flat_map(|one| &one.along);
                if name == "wide" || moves.clone().any(|hop| hop.wire == *id) {
                    say(format!("`{id}` has no route"));
                }
                continue;
            };
            if !(2..=6).contains(&route.points.len()) {
                say(format!("the route of `{id}` has not 2 to 6 points"));
            }
            if self.hidden.contains(id) {
                continue;
            }
            if let Some(label) = &wire.label {
                match route.label {
                    None => say(format!("`{id}` has a label and no place for it")),
                    Some(at) => boxes.push(Taken {
                        part: id,
                        what: "label",
                        left: at.x - if wire.number.is_some() { 22.0 } else { 0.0 },
                        top: at.y - 11.0,
                        right: at.x + wide(label, TEXT),
                        bottom: at.y + 4.0,
                    }),
                }
            }
            drawn.push((wire, route));
        }

        for (n, a) in boxes.iter().enumerate() {
            if a.left < 0.0 || a.top < 0.0 || a.right > layout.width || a.bottom > layout.height {
                say(format!("{} leaves the scene", a.describe()));
            }
            for b in &boxes[n + 1..] {
                // A badge or a number sits on the corner of its own part.
                let own = a.part == b.part && a.what == "drawing" && b.what != "text";
                if !own && a.meets(b) {
                    say(format!("{} is over {}", b.describe(), a.describe()));
                }
            }
        }
        for (n, (wire, route)) in drawn.iter().enumerate() {
            let half = f64::from(wire.width.unwrap_or(2)) / 2.0;
            for taken in &boxes {
                let behind = wire.through.iter().any(|part| part == taken.part);
                // A label may be written on a wire wide enough to hold it.
                let inside = taken.part == wire.id && half >= 9.0;
                if !behind && !inside && lines(route).any(|(a, b)| taken.crossed(a, b, half)) {
                    say(format!(
                        "the wire `{}` runs over {}",
                        wire.id,
                        taken.describe()
                    ));
                }
            }
            let out = |spot: &Spot| {
                !(0.0..=layout.width).contains(&spot.x) || !(0.0..=layout.height).contains(&spot.y)
            };
            if route.points.iter().any(out) {
                say(format!("the wire `{}` leaves the scene", wire.id));
            }
            for (other, its) in &drawn[n + 1..] {
                if lines(route).any(|a| lines(its).any(|b| along(a, b))) {
                    say(format!(
                        "the wires `{}` and `{}` run on top of each other",
                        wire.id, other.id
                    ));
                }
            }
        }
    }
}

impl BarsPicture {
    pub(super) fn same_shape(&self, other: &Self) -> bool {
        let names = |of: &Self| {
            of.bars
                .iter()
                .map(|bar| bar.name.clone())
                .collect::<Vec<_>>()
        };
        names(self) == names(other)
    }

    pub(super) fn check(&self, found: &mut Found) {
        found.count("bars", "bar", self.bars.len(), &BARS);
        for bar in &self.bars {
            found.text("a bar's name", &bar.name, 2 * NAME);
            found.text("a bar's text", &bar.text, TAG);
            if bar.value < 0.0 {
                found.say(format!("the bar `{}` is below 0", bar.name));
            }
            if matches!(bar.icon, Some(Icon::Block | Icon::None)) {
                found.say(format!(
                    "the bar `{}` has an icon that draws nothing",
                    bar.name
                ));
            }
        }
        if self.bars.iter().all(|bar| bar.value == 0.0) {
            found.say("every bar is 0".to_owned());
        }
    }
}

impl RecordsPicture {
    pub(super) fn same_shape(&self, other: &Self) -> bool {
        self.cols == other.cols && self.rows.len() == other.rows.len()
    }

    pub(super) fn check(&self, found: &mut Found) {
        let cols = self.cols.len();
        found.count("cols", "column", cols, &RECORD_COLS);
        found.count("rows", "row", self.rows.len(), &RECORDS);
        for name in &self.cols {
            found.text("a column's name", name, NAME);
        }
        for cell in self.rows.iter().flatten() {
            found.plain("a cell", cell);
        }
        if self.rows.iter().any(|row| row.len() != cols) {
            found.say(format!("a row has not {cols} cells, as `cols` has"));
            return;
        }
        let across: usize = (0..cols)
            .map(|c| {
                let texts = self.rows.iter().map(|row| &row[c]).chain([&self.cols[c]]);
                texts.map(|text| text.chars().count()).max().unwrap_or(0) + 2
            })
            .sum();
        if across > RECORD_ROOM {
            found.say(format!(
                "its columns take {across} characters, two between them included; a narrow page \
                 has room for {RECORD_ROOM}"
            ));
        }
        if self.focus.is_some_and(|c| c as usize >= cols) {
            found.say("focus is no column".to_owned());
        }
        let keys = (0..self.rows.len()).map(|row| row.to_string()).collect();
        found.marks(&self.marks, &keys);
        for (row, note) in &self.notes {
            found.known("notes", row, &keys);
            found.text("a note", note, TAG);
        }
    }
}
