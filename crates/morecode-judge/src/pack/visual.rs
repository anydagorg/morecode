//! The visuals a wiki page shows: animations to step through and still drawings. A visual is a
//! JSON file of plain data that the page names as it names an image, `![label](visuals/x.json)`.
//! Nothing in it is run: the app draws it.
//!
//! An animation ([`Player`]) has its steps and the code it explains, or no code when it is about a
//! system; a step has a caption, the lines of the code it is about and the whole [`Picture`] at that
//! moment, so a step never depends on the one before it. A [`Still`] has a caption and pictures side by side. Both draw with the
//! same [`Picture`]s and the same [`Mark`]s.
//!
//! `docs/architecture/content.md`, "Visuals", describes the format and how one is recorded from
//! running code. Every size is bounded so that a drawing stays legible at 320 pixels wide.

use std::collections::{BTreeMap, BTreeSet};
use std::ops::{Range, RangeInclusive};
use std::path::Path;

use pulldown_cmark::{Event, Options, Parser, Tag, TagEnd};
use serde::{Deserialize, Serialize};

use super::curves::CurvesPicture;
use super::image::{plain_path, read_bounded, regular_file};
use super::matrix::MatrixPicture;
use super::plot::PlotPicture;
use super::ring::RingPicture;
use super::scene::{BarsPicture, RecordsPicture, ScenePicture};

/// The largest visual a pack may ship.
pub const MAX_VISUAL_BYTES: u64 = 256 << 10;

const STEPS: RangeInclusive<usize> = 2..=60;
/// Of an animation without code, which plays by itself.
const PLAIN_STEPS: RangeInclusive<usize> = 2..=12;
const CODE_LINES: RangeInclusive<usize> = 1..=30;
const CODE_WIDTH: usize = 80;
const CAPTION: usize = 240;
const FACTS: usize = 4;
/// A fact, a label, a pointer's name, …: what is written beside a drawing.
const FACT: usize = 24;
const LABEL: usize = 16;
const NOTE: usize = 120;
const POINTER: usize = 8;
const POINTERS: usize = 4;
const CELLS: RangeInclusive<usize> = 1..=16;
const TABLE_ROWS: RangeInclusive<usize> = 1..=9;
const TABLE_COLS: RangeInclusive<usize> = 1..=12;
const NODES: RangeInclusive<usize> = 1..=20;
const EDGES: usize = 30;
const MAX_X: f64 = 7.0;
const MAX_Y: u32 = 5;
const CALLS: usize = 8;
const COLUMNS: RangeInclusive<usize> = 1..=3;
const PICTURES: RangeInclusive<usize> = 1..=4;

/// The room across the narrowest page, in characters: `things × (longest text + 1)` is at most
/// this for a row of cells, a table's columns and a graph's columns.
const ROW_ROOM: usize = 36;
const TABLE_ROOM: usize = 28;
const GRAPH_ROOM: usize = 40;

/// What a page shows in place of an image whose file is a `.json`.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(untagged)]
pub enum Visual {
    Player(Player),
    Still(Still),
}

/// An animation: its steps, and the code they are about.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Player {
    /// Left out when it is not about code.
    #[serde(default)]
    pub code: Option<String>,
    pub steps: Vec<Step>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Step {
    /// The caption: text with `` `code` `` and `**strong**` in it.
    pub say: String,
    /// The lines of the code this step is about, from 1; none without code.
    #[serde(default)]
    pub lines: Vec<u32>,
    /// Values worth watching, written under the picture.
    #[serde(default)]
    pub facts: Vec<Fact>,
    pub picture: Picture,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Fact {
    pub name: String,
    pub value: String,
}

/// A drawing that does not move.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Still {
    pub caption: String,
    /// Side by side where there is room.
    pub columns: Vec<Column>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Column {
    #[serde(default)]
    pub title: Option<String>,
    /// From top to bottom.
    pub pictures: Vec<Picture>,
    /// Under the pictures, as a caption is written.
    #[serde(default)]
    pub note: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Picture {
    Array(ArrayPicture),
    Row(RowPicture),
    Table(TablePicture),
    Graph(GraphPicture),
    Scene(Box<ScenePicture>),
    Bars(BarsPicture),
    Records(RecordsPicture),
    Ring(RingPicture),
    Curves(CurvesPicture),
    Plot(Box<PlotPicture>),
    Matrix(MatrixPicture),
}

/// What a cell, a node, an edge or an arrow is at this moment. Each has one colour everywhere.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mark {
    /// Worked on now.
    Now,
    /// Begun and not finished.
    Open,
    /// Finished, or the answer.
    Done,
    /// Breaks the rule.
    Bad,
}

/// Cells in a row with a window over them and pointers to them. A cell's key in `marks` is its
/// index, from 0.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ArrayPicture {
    pub cells: Vec<String>,
    #[serde(default)]
    pub window: Option<Window>,
    /// The index each name points to.
    #[serde(default)]
    pub pointers: BTreeMap<String, u32>,
    #[serde(default)]
    pub marks: BTreeMap<String, Mark>,
}

/// The cells from `first` to `last`, both included.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Window {
    pub first: u32,
    pub last: u32,
    /// Whether it breaks the rule now.
    #[serde(default)]
    pub broken: bool,
}

/// A table of one row: a value in each cell, what the cell stands for under it, and arrows over
/// it. A cell's key in `marks` and in an arrow is its index, from 0.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RowPicture {
    /// `null` is not filled in yet.
    pub cells: Vec<Option<String>>,
    /// One under each cell.
    pub names: Vec<String>,
    /// What the values are, said under the picture: `coins needed`.
    pub top: String,
    /// What the names are: `amount`.
    pub below: String,
    #[serde(default)]
    pub marks: BTreeMap<String, Mark>,
    #[serde(default)]
    pub arrows: Vec<Arrow>,
}

/// A table of two sides. A cell's key in `marks` and in an arrow is `row,column`, from 0.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct TablePicture {
    /// A name beside each row; an empty one is the row of the base case.
    pub rows: Vec<String>,
    /// A name over each column, as `rows`.
    pub cols: Vec<String>,
    /// Row by row; `null` is not filled in yet.
    pub cells: Vec<Vec<Option<String>>>,
    #[serde(default)]
    pub marks: BTreeMap<String, Mark>,
    #[serde(default)]
    pub arrows: Vec<Arrow>,
}

/// From a cell that is used to the cell that uses it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Arrow {
    pub from: String,
    pub to: String,
    /// Only over a [`RowPicture`].
    #[serde(default)]
    pub label: Option<String>,
    /// Without one it was looked at, and not chosen.
    #[serde(default)]
    pub mark: Option<Mark>,
}

/// A tree or a graph. The key of a node in `marks` and `labels` is its `id`, and that of an edge
/// is `from-to` as `edges` has it. The edges of an animation's steps may differ; its nodes may not.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct GraphPicture {
    pub nodes: Vec<Node>,
    pub edges: Vec<Edge>,
    /// Whether the edges have arrow heads.
    #[serde(default)]
    pub directed: bool,
    #[serde(default)]
    pub marks: BTreeMap<String, Mark>,
    /// Text beside a node or an edge.
    #[serde(default)]
    pub labels: BTreeMap<String, String>,
    /// The calls that wait for an answer, the first one first; left out when the picture is not
    /// about calls.
    #[serde(default)]
    pub calls: Option<Vec<String>>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Node {
    /// Letters, digits and `_`.
    pub id: String,
    pub text: String,
    /// The column, from 0; it may be between two.
    pub x: f64,
    /// The row, from 0 at the top.
    pub y: u32,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Edge {
    pub from: String,
    pub to: String,
}

impl Edge {
    fn key(&self) -> String {
        format!("{}-{}", self.from, self.to)
    }
}

impl Visual {
    /// Reads a visual's JSON; on failure, every reason it is wrong.
    pub fn parse(text: &str) -> Result<Self, Vec<String>> {
        let one = |error: serde_json::Error| vec![error.to_string()];
        let json: serde_json::Value = serde_json::from_str(text).map_err(one)?;
        let (visual, errors) = if json.get("steps").is_some() {
            let player: Player = serde_json::from_str(text).map_err(one)?;
            let errors = player.errors();
            (Self::Player(player), errors)
        } else if json.get("columns").is_some() {
            let still: Still = serde_json::from_str(text).map_err(one)?;
            let errors = still.errors();
            (Self::Still(still), errors)
        } else {
            return Err(vec![
                "has neither `steps` (an animation) nor `columns` (a still drawing)".to_owned(),
            ]);
        };
        if errors.is_empty() {
            Ok(visual)
        } else {
            Err(errors)
        }
    }
}

impl Player {
    fn errors(&self) -> Vec<String> {
        let mut found = Found::default();
        let code = self.code.as_deref().unwrap_or_default();
        let lines = code.lines().count();
        if self.code.is_some() {
            found.count("code", "line", lines, &CODE_LINES);
        }
        for (n, line) in (1..).zip(code.lines()) {
            if line.chars().count() > CODE_WIDTH || line.chars().any(char::is_control) {
                found.say(format!(
                    "code: line {n} is over {CODE_WIDTH} characters or has a tab"
                ));
            }
        }
        let most = if self.code.is_some() {
            &STEPS
        } else {
            &PLAIN_STEPS
        };
        found.count("steps", "step", self.steps.len(), most);
        for (n, step) in (1..).zip(&self.steps) {
            found.at = format!("step {n}: ");
            found.caption("say", &step.say);
            let mut seen = BTreeSet::new();
            for &line in &step.lines {
                if self.code.is_none() {
                    found.say(format!("lines has {line}, and there is no code"));
                } else if line == 0 || line as usize > lines {
                    found.say(format!("lines has {line}; the code has lines 1 to {lines}"));
                } else if !seen.insert(line) {
                    found.say(format!("lines has {line} twice"));
                }
            }
            if step.lines.is_empty() && self.code.is_some() {
                found.say("lines is empty; say which lines of the code it is about".to_owned());
            }
            if step.facts.len() > FACTS {
                found.say(format!("has over {FACTS} facts"));
            }
            for fact in &step.facts {
                found.text("a fact's name", &fact.name, FACT);
                found.text("a fact's value", &fact.value, FACT);
            }
            step.picture.check(&mut found);
            if let Some(first) = self.steps.first()
                && !step.picture.same_shape(&first.picture)
            {
                found.say(format!(
                    "its picture has not the same {} as step 1's, so the drawing would jump",
                    first.picture.shape()
                ));
            }
        }
        found.errors
    }
}

impl Still {
    fn errors(&self) -> Vec<String> {
        let mut found = Found::default();
        found.caption("caption", &self.caption);
        found.count("columns", "column", self.columns.len(), &COLUMNS);
        for (c, column) in (1..).zip(&self.columns) {
            found.at = format!("column {c}: ");
            if let Some(title) = &column.title {
                found.text("title", title, 2 * FACT);
            }
            if let Some(note) = &column.note {
                found.said("note", note, NOTE);
            }
            found.count("pictures", "picture", column.pictures.len(), &PICTURES);
            for (p, picture) in (1..).zip(&column.pictures) {
                found.at = format!("column {c}, picture {p}: ");
                picture.check(&mut found);
            }
        }
        found.errors
    }
}

impl Picture {
    fn check(&self, found: &mut Found) {
        match self {
            Self::Array(array) => array.check(found),
            Self::Row(row) => row.check(found),
            Self::Table(table) => table.check(found),
            Self::Graph(graph) => graph.check(found),
            Self::Scene(scene) => scene.check(found),
            Self::Bars(bars) => bars.check(found),
            Self::Records(records) => records.check(found),
            Self::Ring(ring) => ring.check(found),
            Self::Curves(curves) => curves.check(found),
            Self::Plot(plot) => plot.check(found),
            Self::Matrix(matrix) => matrix.check(found),
        }
    }

    /// What must stay the same from one step to the next, so that only its state changes.
    fn shape(&self) -> &'static str {
        match self {
            Self::Array(_) => "kind and number of cells",
            Self::Row(_) => "kind, number of cells, `names`, `top` and `below`",
            Self::Table(_) => "kind, `rows` and `cols`",
            Self::Graph(_) => "kind, `nodes` and `directed`, with or without `calls`",
            Self::Scene(_) => "kind, `wide`, `narrow`, `parts` and `wires`",
            Self::Bars(_) => "kind and names",
            Self::Records(_) => "kind, `cols` and number of rows",
            Self::Ring(_) => "kind, `size` and `nodes`",
            Self::Curves(_) => "kind, axes and names",
            Self::Plot(_) => "kind, axes, `equal` and `groups`",
            Self::Matrix(_) => "kind, `signs`, and the titles, names, sizes and keys of the grids",
        }
    }

    fn same_shape(&self, other: &Self) -> bool {
        match (self, other) {
            (Self::Array(a), Self::Array(b)) => a.cells.len() == b.cells.len(),
            (Self::Row(a), Self::Row(b)) => {
                a.cells.len() == b.cells.len()
                    && a.names == b.names
                    && a.top == b.top
                    && a.below == b.below
            }
            (Self::Table(a), Self::Table(b)) => a.rows == b.rows && a.cols == b.cols,
            (Self::Graph(a), Self::Graph(b)) => {
                a.nodes == b.nodes
                    && a.directed == b.directed
                    && a.calls.is_some() == b.calls.is_some()
            }
            (Self::Scene(a), Self::Scene(b)) => a.same_shape(b),
            (Self::Bars(a), Self::Bars(b)) => a.same_shape(b),
            (Self::Records(a), Self::Records(b)) => a.same_shape(b),
            (Self::Ring(a), Self::Ring(b)) => a.same_shape(b),
            (Self::Curves(a), Self::Curves(b)) => a.same_shape(b),
            (Self::Plot(a), Self::Plot(b)) => a.same_shape(b),
            (Self::Matrix(a), Self::Matrix(b)) => a.same_shape(b),
            _ => false,
        }
    }
}

impl ArrayPicture {
    fn check(&self, found: &mut Found) {
        let cells = self.cells.len();
        found.count("cells", "cell", cells, &CELLS);
        found.room("cells", cells, self.cells.iter(), ROW_ROOM);
        for cell in &self.cells {
            found.plain("a cell", cell);
        }
        let is_cell = |index: u32| (index as usize) < cells;
        if let Some(window) = self.window
            && !(window.first <= window.last && is_cell(window.last))
        {
            found.say(format!(
                "window is from {} to {}; the cells are 0 to {}",
                window.first,
                window.last,
                cells.saturating_sub(1)
            ));
        }
        if self.pointers.len() > POINTERS {
            found.say(format!("has over {POINTERS} pointers"));
        }
        for (name, &index) in &self.pointers {
            found.text("a pointer's name", name, POINTER);
            if !is_cell(index) {
                found.say(format!(
                    "the pointer `{name}` is at {index}, which is no cell"
                ));
            }
        }
        found.marks(&self.marks, &indices(cells));
    }
}

impl RowPicture {
    fn check(&self, found: &mut Found) {
        let cells = self.cells.len();
        found.count("cells", "cell", cells, &CELLS);
        let texts = self.cells.iter().flatten().chain(&self.names);
        found.room("cells", cells, texts, ROW_ROOM);
        for cell in self.cells.iter().flatten() {
            found.plain("a cell", cell);
        }
        for name in &self.names {
            found.plain("a name", name);
        }
        if self.names.len() != cells {
            found.say(format!("has {} names for {cells} cells", self.names.len()));
        }
        found.text("top", &self.top, FACT);
        found.text("below", &self.below, FACT);
        let keys = indices(cells);
        found.marks(&self.marks, &keys);
        found.arrows(&self.arrows, &keys, true);
    }
}

impl TablePicture {
    fn check(&self, found: &mut Found) {
        let (rows, cols) = (self.rows.len(), self.cols.len());
        found.count("rows", "row", rows, &TABLE_ROWS);
        found.count("cols", "column", cols, &TABLE_COLS);
        let texts = self.cells.iter().flatten().flatten().chain(&self.cols);
        found.room("cols", cols, texts, TABLE_ROOM);
        for name in self.rows.iter().chain(&self.cols) {
            found.plain("a name", name);
        }
        for name in &self.rows {
            if name.chars().count() > 3 {
                found.say(format!("the row name `{name}` is over 3 characters"));
            }
        }
        for cell in self.cells.iter().flatten().flatten() {
            found.plain("a cell", cell);
        }
        if self.cells.len() != rows || self.cells.iter().any(|row| row.len() != cols) {
            found.say(format!(
                "cells is not {rows} rows of {cols}, as `rows` and `cols` name them"
            ));
        }
        let keys = (0..rows)
            .flat_map(|i| (0..cols).map(move |j| format!("{i},{j}")))
            .collect();
        found.marks(&self.marks, &keys);
        found.arrows(&self.arrows, &keys, false);
    }
}

impl GraphPicture {
    fn check(&self, found: &mut Found) {
        found.count("nodes", "node", self.nodes.len(), &NODES);
        if self.edges.len() > EDGES {
            found.say(format!("has over {EDGES} edges"));
            return;
        }
        let mut nodes: BTreeMap<&str, &Node> = BTreeMap::new();
        for node in &self.nodes {
            let id = node.id.as_str();
            found.id("node", id);
            if nodes.insert(id, node).is_some() {
                found.say(format!("two nodes have the id `{id}`"));
            }
            found.text("a node's text", &node.text, LABEL);
            if !(0.0..=MAX_X).contains(&node.x) || node.y > MAX_Y {
                found.say(format!(
                    "node `{id}` is at {}, {}; x goes from 0 to {MAX_X} and y from 0 to {MAX_Y}",
                    node.x, node.y
                ));
            }
        }
        self.check_room(found);

        let mut pairs = BTreeSet::new();
        for edge in &self.edges {
            let key = edge.key();
            let ends = [&edge.from, &edge.to].map(|id| nodes.get(id.as_str()).copied());
            let [Some(from), Some(to)] = ends else {
                found.say(format!("the edge `{key}` joins a node that is not there"));
                continue;
            };
            let (a, b) = (edge.from.as_str(), edge.to.as_str());
            // Two links of a directed graph may go opposite ways; without arrow heads they are one.
            let pair = if self.directed {
                (a, b)
            } else {
                (a.min(b), a.max(b))
            };
            if a == b {
                found.say(format!("the edge `{key}` joins a node to itself"));
            } else if !pairs.insert(pair) {
                found.say(if self.directed {
                    format!("two edges go from `{a}` to `{b}`")
                } else {
                    format!("two edges join `{a}` and `{b}`")
                });
            } else if let Some(over) = self.nodes.iter().find(|n| self.runs_over(from, to, n)) {
                found.say(format!(
                    "the edge `{key}` runs over the node `{}`; move one of them",
                    over.id
                ));
            }
        }

        let mut keys: BTreeSet<String> = self.edges.iter().map(Edge::key).collect();
        keys.extend(nodes.keys().map(|&id| id.to_owned()));
        found.marks(&self.marks, &keys);
        for (key, label) in &self.labels {
            found.known("labels", key, &keys);
            found.text("a label", label, LABEL);
        }
        let calls = self.calls.iter().flatten();
        if calls.clone().count() > CALLS {
            found.say(format!("has over {CALLS} calls"));
        }
        for call in calls {
            found.text("a call", call, LABEL);
        }
    }

    /// Whether the line of the edge from `a` to `b` would be drawn through another node.
    fn runs_over(&self, a: &Node, b: &Node, other: &Node) -> bool {
        if other.id == a.id || other.id == b.id {
            return false;
        }
        if self.directed && a.y == b.y {
            // A link that skips over nodes of its row is drawn as an arc around them.
            return false;
        }
        crosses(a, b, other) || self.directed && skims(a, b, other)
    }

    /// Nodes of one row do not touch, and the widest row fits a narrow page.
    fn check_room(&self, found: &mut Found) {
        for (n, a) in self.nodes.iter().enumerate() {
            for b in &self.nodes[n + 1..] {
                // A little slack: positions are averages written with two decimals.
                if a.y == b.y && (a.x - b.x).abs() < 0.99 {
                    found.say(format!(
                        "nodes `{}` and `{}` are in one row and less than 1 apart",
                        a.id, b.id
                    ));
                }
            }
        }
        let xs = self.nodes.iter().map(|node| node.x);
        let (left, right) = xs.fold((f64::MAX, f64::MIN), |(l, r), x| (l.min(x), r.max(x)));
        // As a whole number of columns; what is out of range has been reported.
        let columns = ((right - left).clamp(0.0, MAX_X).ceil() as usize) + 1;
        found.room(
            "nodes",
            columns,
            self.nodes.iter().map(|node| &node.text),
            GRAPH_ROOM,
        );
    }
}

/// Whether the straight line between `a` and `b` crosses the circle of another node between them.
fn crosses(a: &Node, b: &Node, other: &Node) -> bool {
    let (top, bottom) = if a.y <= b.y { (a, b) } else { (b, a) };
    if other.y < top.y || other.y > bottom.y {
        return false;
    }
    if top.y == bottom.y {
        return a.x.min(b.x) < other.x && other.x < a.x.max(b.x);
    }
    let along = f64::from(other.y - top.y) / f64::from(bottom.y - top.y);
    // On the row of one of its ends the line is at that node, which `check_room` looks at.
    along > 0.0 && along < 1.0 && (top.x + along * (bottom.x - top.x) - other.x).abs() < 0.5
}

/// Whether the line from `a` to `b`, in different rows, leaves one of them so flat that it goes
/// through a node beside it: one in that row, towards the other end, past which the line has not
/// yet dropped by more than a third of a row.
fn skims(a: &Node, b: &Node, other: &Node) -> bool {
    [(a, b), (b, a)].into_iter().any(|(end, far)| {
        let along = (other.x - end.x) / (far.x - end.x);
        other.y == end.y && along > 0.0 && along * f64::from(end.y.abs_diff(far.y)) <= 1.0 / 3.0
    })
}

fn indices(cells: usize) -> BTreeSet<String> {
    (0..cells).map(|index| index.to_string()).collect()
}

/// What is wrong so far, each with where it is.
#[derive(Default)]
pub(super) struct Found {
    at: String,
    errors: Vec<String>,
}

impl Found {
    /// How many reasons there are so far.
    pub(super) fn errors(&self) -> usize {
        self.errors.len()
    }

    pub(super) fn say(&mut self, reason: String) {
        self.errors.push(format!("{}{reason}", self.at));
    }

    pub(super) fn count(&mut self, what: &str, one: &str, n: usize, range: &RangeInclusive<usize>) {
        if !range.contains(&n) {
            let (least, most) = (range.start(), range.end());
            self.say(format!(
                "{what}: {n} {one}{}, expected {least} to {most}",
                if n == 1 { "" } else { "s" }
            ));
        }
    }

    /// Text drawn on one line: no line ends or other control characters.
    pub(super) fn plain(&mut self, what: &str, text: &str) {
        if text.chars().any(char::is_control) {
            self.say(format!("{what} has a line end or a control character"));
        }
    }

    pub(super) fn text(&mut self, what: &str, text: &str, most: usize) {
        self.plain(what, text);
        if text.trim().is_empty() {
            self.say(format!("{what} is empty"));
        } else if text.chars().count() > most {
            self.say(format!("{what}, `{text}`, is over {most} characters"));
        }
    }

    fn caption(&mut self, what: &str, text: &str) {
        self.said(what, text, CAPTION);
    }

    /// A sentence with `` `code` `` and `**strong**` in it.
    fn said(&mut self, what: &str, text: &str, most: usize) {
        self.plain(what, text);
        if text.trim().is_empty() {
            self.say(format!("{what} is empty"));
        } else if text.chars().count() > most {
            self.say(format!("{what} is over {most} characters"));
        }
        if text.matches('`').count() % 2 == 1 {
            self.say(format!("{what} has a ` that is not closed"));
        }
        // Every other piece is code, where two stars are a power.
        let words: String = text.split('`').step_by(2).collect();
        if words.matches("**").count() % 2 == 1 {
            self.say(format!("{what} has a ** that is not closed"));
        }
    }

    pub(super) fn id(&mut self, what: &str, id: &str) {
        if id.is_empty() || !id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_') {
            self.say(format!(
                "the {what} id `{id}` is not letters, digits and `_` alone"
            ));
        }
    }

    /// Whether `across` things of these texts fit a narrow page.
    fn room<'a>(
        &mut self,
        what: &str,
        across: usize,
        texts: impl Iterator<Item = &'a String>,
        room: usize,
    ) {
        let longest = texts.map(|text| text.chars().count()).max().unwrap_or(0);
        if across.saturating_mul(longest + 1) > room {
            self.say(format!(
                "{what}: {across} across with up to {longest} characters each do not fit a narrow \
                 page; {across} × ({longest} + 1) is over {room}"
            ));
        }
    }

    pub(super) fn known(&mut self, what: &str, key: &str, keys: &BTreeSet<String>) {
        if !keys.contains(key) {
            self.say(format!("{what} names `{key}`, which is not in the picture"));
        }
    }

    pub(super) fn marks(&mut self, marks: &BTreeMap<String, Mark>, keys: &BTreeSet<String>) {
        for key in marks.keys() {
            self.known("marks", key, keys);
        }
    }

    fn arrows(&mut self, arrows: &[Arrow], keys: &BTreeSet<String>, labelled: bool) {
        let mut seen = BTreeSet::new();
        for arrow in arrows {
            self.known("an arrow", &arrow.from, keys);
            self.known("an arrow", &arrow.to, keys);
            if arrow.from == arrow.to {
                self.say(format!("an arrow goes from `{}` to itself", arrow.from));
            } else if !seen.insert((&arrow.from, &arrow.to)) {
                self.say(format!(
                    "two arrows go from `{}` to `{}`",
                    arrow.from, arrow.to
                ));
            }
            match &arrow.label {
                Some(_) if !labelled => {
                    self.say("an arrow of a `table` has no label".to_owned());
                }
                Some(label) => self.text("an arrow's label", label, POINTER),
                None => {}
            }
        }
    }
}

/// Reads the visual `reference` of a page, from `dir`, the pack's `wiki/`, or says why it cannot
/// be shown.
pub fn read_visual(dir: &Path, reference: &str) -> Result<Visual, Vec<String>> {
    let read = || {
        let path = regular_file(dir, plain_path(reference)?, MAX_VISUAL_BYTES)?;
        let bytes = read_bounded(&path, MAX_VISUAL_BYTES)?;
        String::from_utf8(bytes).map_err(|_| "is not UTF-8 text".to_owned())
    };
    Visual::parse(&read().map_err(|reason| vec![reason])?)
}

/// Whether an image's destination is a visual: a `.json` of the pack.
pub(super) fn is_visual(reference: &str) -> bool {
    Path::new(reference)
        .extension()
        .is_some_and(|extension| extension.eq_ignore_ascii_case("json"))
        && !reference.contains(':')
}

/// A visual named in Markdown.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct VisualReference {
    /// The path, as written.
    pub path: String,
    /// The image's alternative text: what the visual shows.
    pub label: String,
    /// Whether it is a paragraph of the page by itself, the only place one can be drawn.
    pub alone: bool,
    range: Range<usize>,
}

/// The visuals `markdown` shows, in order, found as CommonMark reads them.
pub fn visual_references(markdown: &str) -> Vec<VisualReference> {
    let options = Options::ENABLE_TABLES
        | Options::ENABLE_STRIKETHROUGH
        | Options::ENABLE_TASKLISTS
        | Options::ENABLE_FOOTNOTES;
    let mut found: Vec<VisualReference> = Vec::new();
    let mut depth = 0usize;
    let mut paragraph = None;
    let mut open = false;
    for (event, range) in Parser::new_ext(markdown, options).into_offset_iter() {
        match event {
            Event::Start(Tag::Paragraph) if depth == 0 => paragraph = Some(range.clone()),
            Event::Start(Tag::Image { ref dest_url, .. }) if is_visual(dest_url) => {
                let text = paragraph.clone().map(|range| markdown[range].trim());
                found.push(VisualReference {
                    path: dest_url.to_string(),
                    label: String::new(),
                    alone: text == Some(markdown[range.clone()].trim()),
                    range,
                });
                open = true;
            }
            Event::End(TagEnd::Image) => open = false,
            Event::End(TagEnd::Paragraph) => paragraph = None,
            Event::Text(ref text) | Event::Code(ref text) if open => {
                if let Some(last) = found.last_mut() {
                    last.label.push_str(text);
                }
            }
            _ => {}
        }
        match event {
            Event::Start(_) => depth += 1,
            Event::End(_) => depth -= 1,
            _ => {}
        }
    }
    found
}

/// `markdown` with each visual that stands alone replaced by what `words` makes of it, for a
/// reader that cannot draw.
pub fn replace_visuals(
    markdown: &str,
    mut words: impl FnMut(&VisualReference) -> String,
) -> String {
    let mut text = String::with_capacity(markdown.len());
    let mut from = 0;
    for visual in visual_references(markdown) {
        if visual.alone {
            text.push_str(&markdown[from..visual.range.start]);
            text.push_str(&words(&visual));
            from = visual.range.end;
        }
    }
    text.push_str(&markdown[from..]);
    text
}

/// What is wrong with the visuals of a page whose `wiki/` is `dir`.
pub(super) fn visual_errors(dir: &Path, markdown: &str) -> Vec<String> {
    let mut errors = Vec::new();
    let mut read = BTreeSet::new();
    for visual in visual_references(markdown) {
        let mut wrong = |reason: String| errors.push(format!("visual `{}`: {reason}", visual.path));
        if !visual.alone {
            wrong("must be a paragraph of its own, outside lists and quotes".to_owned());
        }
        if visual.label.trim().is_empty() {
            wrong("has no label; write what it shows between the brackets".to_owned());
        }
        if read.insert(visual.path.clone())
            && let Err(reasons) = read_visual(dir, &visual.path)
        {
            reasons.into_iter().for_each(wrong);
        }
    }
    errors
}
