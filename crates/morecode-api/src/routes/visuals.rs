//! The visuals of a wiki page, as the app draws them: the pack's data, checked when it was read.

use std::collections::BTreeMap;

use morecode_judge::pack;
use serde::Serialize;
use utoipa::ToSchema;

/// A visual of a page: the data to draw, or why there is none.
#[derive(Serialize, ToSchema)]
pub(crate) struct PageVisual {
    visual: Option<Visual>,
    /// What is wrong with the pack's file, when there is nothing to draw.
    error: Option<String>,
}

impl From<Result<pack::Visual, String>> for PageVisual {
    fn from(of: Result<pack::Visual, String>) -> Self {
        match of {
            Ok(visual) => Self {
                visual: Some(visual.into()),
                error: None,
            },
            Err(error) => Self {
                visual: None,
                error: Some(error),
            },
        }
    }
}

#[derive(Serialize, ToSchema)]
#[serde(untagged)]
enum Visual {
    Player(VisualPlayer),
    Still(VisualStill),
}

/// An animation to step through, beside the code it explains.
#[derive(Serialize, ToSchema)]
struct VisualPlayer {
    code: String,
    /// At least two. Each has the whole of its picture.
    steps: Vec<VisualStep>,
}

#[derive(Serialize, ToSchema)]
struct VisualStep {
    /// The caption: text with `` `code` `` in it.
    say: String,
    /// The lines of the code it is about, from 1.
    lines: Vec<u32>,
    /// Values written under the picture.
    facts: Vec<VisualFact>,
    picture: Picture,
}

#[derive(Serialize, ToSchema)]
struct VisualFact {
    name: String,
    value: String,
}

/// A drawing that does not move.
#[derive(Serialize, ToSchema)]
struct VisualStill {
    caption: String,
    /// Side by side where there is room.
    columns: Vec<VisualColumn>,
}

#[derive(Serialize, ToSchema)]
struct VisualColumn {
    title: Option<String>,
    /// From top to bottom.
    pictures: Vec<Picture>,
}

#[derive(Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "lowercase")]
enum Picture {
    Array(ArrayPicture),
    Row(RowPicture),
    Table(TablePicture),
    Graph(GraphPicture),
}

/// `now` is worked on now, `open` is begun, `done` is finished or the answer, `bad` breaks the
/// rule.
#[derive(Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
enum Mark {
    Now,
    Open,
    Done,
    Bad,
}

/// Cells in a row, under a window and pointers.
#[derive(Serialize, ToSchema)]
struct ArrayPicture {
    cells: Vec<String>,
    window: Option<PictureWindow>,
    /// The index each name points to.
    pointers: BTreeMap<String, u32>,
    /// By index.
    marks: BTreeMap<String, Mark>,
}

/// The cells from `first` to `last`, both included.
#[derive(Serialize, ToSchema)]
struct PictureWindow {
    first: u32,
    last: u32,
    broken: bool,
}

/// A table of one row.
#[derive(Serialize, ToSchema)]
struct RowPicture {
    /// `null` is not filled in yet.
    cells: Vec<Option<String>>,
    /// One under each cell.
    names: Vec<String>,
    /// What the values are.
    top: String,
    /// What the names are.
    below: String,
    /// By index.
    marks: BTreeMap<String, Mark>,
    arrows: Vec<PictureArrow>,
}

/// A table of two sides.
#[derive(Serialize, ToSchema)]
struct TablePicture {
    /// An empty name is the row of the base case.
    rows: Vec<String>,
    /// As `rows`.
    cols: Vec<String>,
    /// `null` is not filled in yet.
    cells: Vec<Vec<Option<String>>>,
    /// By `row,column`.
    marks: BTreeMap<String, Mark>,
    arrows: Vec<PictureArrow>,
}

/// From a cell that is used to the one that uses it, each by its key in `marks`.
#[derive(Serialize, ToSchema)]
struct PictureArrow {
    from: String,
    to: String,
    label: Option<String>,
    /// `null` when it was looked at and not chosen.
    mark: Option<Mark>,
}

/// A tree or a graph.
#[derive(Serialize, ToSchema)]
struct GraphPicture {
    nodes: Vec<PictureNode>,
    edges: Vec<PictureEdge>,
    directed: bool,
    /// By node `id` or edge `from-to`.
    marks: BTreeMap<String, Mark>,
    /// The text beside a node or an edge, by the same keys.
    labels: BTreeMap<String, String>,
    /// The calls that wait for an answer, the first one first; `null` when there is nothing to say
    /// about calls.
    calls: Option<Vec<String>>,
}

#[derive(Serialize, ToSchema)]
struct PictureNode {
    id: String,
    text: String,
    /// The column, from 0; it may be between two.
    x: f64,
    /// The row, from 0 at the top.
    y: u32,
}

#[derive(Serialize, ToSchema)]
struct PictureEdge {
    from: String,
    to: String,
}

fn all<A, B: From<A>>(of: Vec<A>) -> Vec<B> {
    of.into_iter().map(Into::into).collect()
}

fn marks(of: BTreeMap<String, pack::Mark>) -> BTreeMap<String, Mark> {
    of.into_iter()
        .map(|(key, mark)| (key, mark.into()))
        .collect()
}

impl From<pack::Visual> for Visual {
    fn from(of: pack::Visual) -> Self {
        match of {
            pack::Visual::Player(player) => Self::Player(VisualPlayer {
                code: player.code,
                steps: all(player.steps),
            }),
            pack::Visual::Still(still) => Self::Still(VisualStill {
                caption: still.caption,
                columns: all(still.columns),
            }),
        }
    }
}

impl From<pack::Step> for VisualStep {
    fn from(of: pack::Step) -> Self {
        Self {
            say: of.say,
            lines: of.lines,
            facts: all(of.facts),
            picture: of.picture.into(),
        }
    }
}

impl From<pack::Fact> for VisualFact {
    fn from(of: pack::Fact) -> Self {
        Self {
            name: of.name,
            value: of.value,
        }
    }
}

impl From<pack::Column> for VisualColumn {
    fn from(of: pack::Column) -> Self {
        Self {
            title: of.title,
            pictures: all(of.pictures),
        }
    }
}

impl From<pack::Mark> for Mark {
    fn from(of: pack::Mark) -> Self {
        match of {
            pack::Mark::Now => Self::Now,
            pack::Mark::Open => Self::Open,
            pack::Mark::Done => Self::Done,
            pack::Mark::Bad => Self::Bad,
        }
    }
}

impl From<pack::Picture> for Picture {
    fn from(of: pack::Picture) -> Self {
        match of {
            pack::Picture::Array(array) => Self::Array(ArrayPicture {
                cells: array.cells,
                window: array.window.map(|window| PictureWindow {
                    first: window.first,
                    last: window.last,
                    broken: window.broken,
                }),
                pointers: array.pointers,
                marks: marks(array.marks),
            }),
            pack::Picture::Row(row) => Self::Row(RowPicture {
                cells: row.cells,
                names: row.names,
                top: row.top,
                below: row.below,
                marks: marks(row.marks),
                arrows: all(row.arrows),
            }),
            pack::Picture::Table(table) => Self::Table(TablePicture {
                rows: table.rows,
                cols: table.cols,
                cells: table.cells,
                marks: marks(table.marks),
                arrows: all(table.arrows),
            }),
            pack::Picture::Graph(graph) => Self::Graph(GraphPicture {
                nodes: all(graph.nodes),
                edges: all(graph.edges),
                directed: graph.directed,
                marks: marks(graph.marks),
                labels: graph.labels,
                calls: graph.calls,
            }),
        }
    }
}

impl From<pack::Arrow> for PictureArrow {
    fn from(of: pack::Arrow) -> Self {
        Self {
            from: of.from,
            to: of.to,
            label: of.label,
            mark: of.mark.map(Into::into),
        }
    }
}

impl From<pack::Node> for PictureNode {
    fn from(of: pack::Node) -> Self {
        Self {
            id: of.id,
            text: of.text,
            x: of.x,
            y: of.y,
        }
    }
}

impl From<pack::Edge> for PictureEdge {
    fn from(of: pack::Edge) -> Self {
        Self {
            from: of.from,
            to: of.to,
        }
    }
}
