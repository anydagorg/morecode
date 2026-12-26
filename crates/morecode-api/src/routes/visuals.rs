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

/// An animation to step through, beside the code it explains when there is some.
#[derive(Serialize, ToSchema)]
struct VisualPlayer {
    /// `null` when it is not about code: it then plays by itself once, when it is reached.
    code: Option<String>,
    /// At least two. Each has the whole of its picture.
    steps: Vec<VisualStep>,
}

#[derive(Serialize, ToSchema)]
struct VisualStep {
    /// The caption: text with `` `code` `` and `**strong**` in it.
    say: String,
    /// The lines of the code it is about, from 1; none without code.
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
    /// Under the pictures, as a caption is written.
    note: Option<String>,
}

#[derive(Serialize, ToSchema)]
#[serde(tag = "kind", rename_all = "lowercase")]
enum Picture {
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

/// Flat parts joined by wires, in a wide layout and a narrow one.
#[derive(Serialize, ToSchema)]
struct ScenePicture {
    wide: SceneLayout,
    /// `null` when the wide one is for every width.
    narrow: Option<SceneLayout>,
    parts: Vec<ScenePart>,
    wires: Vec<SceneWire>,
    /// By part or wire `id`.
    marks: BTreeMap<String, Mark>,
    /// By part: how many of a cache's three slots hold something, or whether a block is full.
    filled: BTreeMap<String, u32>,
    /// By part: what just happened there.
    badges: BTreeMap<String, SceneTag>,
    /// By part: what it holds.
    values: BTreeMap<String, SceneTag>,
    /// The wires whose arrow points from their end to their start.
    back: Vec<String>,
    /// The wires that are not there at this moment.
    hidden: Vec<String>,
    /// What travels, all at once, before the picture is as it says.
    moves: Vec<SceneMove>,
}

#[derive(Serialize, ToSchema)]
struct ScenePart {
    id: String,
    icon: Icon,
    name: Option<String>,
    note: Option<String>,
    number: Option<u32>,
    /// Whether it has a small cache of its own at its corner.
    caches: bool,
    /// Whether the name is a figure, drawn large.
    big: bool,
}

/// `block` is a box of the size its place gives, and `none` is words alone.
#[derive(Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
enum Icon {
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
    Block,
    None,
}

#[derive(Serialize, ToSchema)]
struct SceneWire {
    id: String,
    label: Option<String>,
    number: Option<u32>,
    /// Set when its width says how much goes through it.
    width: Option<u32>,
    /// Whether it has no arrow head.
    plain: bool,
}

/// Where everything is, in pixels from the top left.
#[derive(Serialize, ToSchema)]
struct SceneLayout {
    width: f64,
    height: f64,
    /// By part: all of them.
    places: BTreeMap<String, ScenePlace>,
    /// By wire. One that is left out is not drawn in this layout.
    routes: BTreeMap<String, SceneRoute>,
}

#[derive(Serialize, ToSchema)]
struct ScenePlace {
    /// Of its middle.
    x: f64,
    y: f64,
    scale: f64,
    /// Of a block: its width and height.
    size: Option<Spot>,
    /// Whether its words are beside it, rather than under it.
    beside: bool,
    /// The middle of its badge, from its own.
    badge: Option<Spot>,
    /// The middle of its value, from its own.
    value: Option<Spot>,
}

#[derive(Serialize, ToSchema)]
struct Spot {
    x: f64,
    y: f64,
}

#[derive(Serialize, ToSchema)]
struct SceneRoute {
    /// From its start to its end, with the corners between.
    points: Vec<Spot>,
    /// Where its label starts, on the label's base line.
    label: Option<Spot>,
}

#[derive(Serialize, ToSchema)]
struct SceneTag {
    text: String,
    mark: Option<Mark>,
}

/// Something that travels along wires, one after the other.
#[derive(Serialize, ToSchema)]
struct SceneMove {
    along: Vec<SceneHop>,
    tag: Option<String>,
    /// Whether it comes back the same way.
    round: bool,
    /// Milliseconds, when the length of the way does not say them.
    ms: Option<u32>,
}

#[derive(Serialize, ToSchema)]
struct SceneHop {
    wire: String,
    /// Whether it goes from the end of the wire to its start.
    back: bool,
}

/// Numbers to compare, drawn to scale.
#[derive(Serialize, ToSchema)]
struct BarsPicture {
    bars: Vec<PictureBar>,
}

#[derive(Serialize, ToSchema)]
struct PictureBar {
    name: String,
    icon: Option<Icon>,
    value: f64,
    /// The value as it is written.
    text: String,
    mark: Option<Mark>,
}

/// The rows of a table, with one column looked at.
#[derive(Serialize, ToSchema)]
struct RecordsPicture {
    cols: Vec<String>,
    rows: Vec<Vec<String>>,
    /// The index of the column looked at.
    focus: Option<u32>,
    /// By the index of a row.
    marks: BTreeMap<String, Mark>,
    /// By the index of a row: what happened to it.
    notes: BTreeMap<String, String>,
}

/// A few lines on one pair of axes, both from 0. A line's name is written where it ends.
#[derive(Serialize, ToSchema)]
struct CurvesPicture {
    across: Axis,
    up: Axis,
    lines: Vec<Curve>,
}

#[derive(Serialize, ToSchema)]
struct Axis {
    /// What it counts.
    name: String,
    /// Where it ends.
    most: f64,
}

#[derive(Serialize, ToSchema)]
struct Curve {
    name: String,
    /// In what the axes count. It ends at the last `across`, or at the top.
    points: Vec<Spot>,
    mark: Option<Mark>,
}

/// Points on a plane in up to three groups, lines through them and areas behind them, on axes that
/// may begin below 0. A point, a line and an area are matched to those of the step before by their
/// place in their list, and slide from where they were.
#[derive(Serialize, ToSchema)]
struct PlotPicture {
    across: PlotAxis,
    up: PlotAxis,
    /// Whether one step across is as long as one step up.
    equal: bool,
    /// In order: filled circles, open squares, filled triangles.
    groups: Vec<String>,
    points: Vec<PlotPoint>,
    lines: Vec<PlotLine>,
    /// Behind the rest, in order.
    areas: Vec<PlotArea>,
}

#[derive(Serialize, ToSchema)]
struct PlotAxis {
    /// What it measures.
    name: String,
    /// Where it begins, at the bottom or the left.
    from: f64,
    to: f64,
}

#[derive(Serialize, ToSchema)]
struct PlotPoint {
    x: f64,
    y: f64,
    /// One of `groups`; `null` is a plain dot.
    group: Option<String>,
    /// Written beside it.
    label: Option<String>,
    /// Drawn larger: the center of a cluster.
    big: bool,
    mark: Option<Mark>,
}

/// Points joined in order.
#[derive(Serialize, ToSchema)]
struct PlotLine {
    points: Vec<Spot>,
    /// Written at its last point.
    name: Option<String>,
    dashed: bool,
    /// The last point is joined to the first.
    closed: bool,
    /// An arrow head at the last point.
    arrow: bool,
    mark: Option<Mark>,
}

/// Filled as its group's points are, or lightly grey without one.
#[derive(Serialize, ToSchema)]
struct PlotArea {
    /// Its corners, in order.
    points: Vec<Spot>,
    group: Option<String>,
}

/// Up to three grids of numbers, shaded by them, with a sign between each two. A cell's key in a
/// grid's `marks` is `row,column`, from 0. Every step of an animation has the same grids, with the
/// same titles, names, sizes and keys.
#[derive(Serialize, ToSchema)]
struct MatrixPicture {
    grids: Vec<MatrixGrid>,
    /// One fewer than the grids: `×`, `∗`, `=`, `→` or `+`.
    signs: Vec<String>,
}

#[derive(Serialize, ToSchema)]
struct MatrixGrid {
    /// Written over it.
    title: Option<String>,
    /// A name beside each row, or none at all.
    rows: Vec<String>,
    /// A name over each column, or none at all.
    cols: Vec<String>,
    /// Row by row; `null` is a hidden cell, as a mask hides it.
    cells: Vec<Vec<Option<MatrixCell>>>,
    /// A frame over some cells, which slides to its place of the next step.
    window: Option<MatrixWindow>,
    marks: BTreeMap<String, Mark>,
    /// A bar from the lightest shade to the darkest, with what each end is.
    key: Option<MatrixKey>,
}

#[derive(Serialize, ToSchema)]
struct MatrixCell {
    /// From 0, the paper, to 1, the ink.
    shade: f64,
    /// The number, written in the cell.
    text: Option<String>,
}

/// The cells from `row` and `col`, `rows` down and `cols` across.
#[derive(Serialize, ToSchema)]
struct MatrixWindow {
    row: u32,
    col: u32,
    rows: u32,
    cols: u32,
    /// Whether it breaks the rule now.
    broken: bool,
}

#[derive(Serialize, ToSchema)]
struct MatrixKey {
    /// The number of the lightest shade, and of the darkest.
    low: String,
    high: String,
}

/// Servers at their places on a hash ring, from 0 at the top to `size`, clockwise.
#[derive(Serialize, ToSchema)]
struct RingPicture {
    size: u32,
    nodes: Vec<RingNode>,
    keys: Vec<RingKey>,
    /// Stretches of the circle in the colour of a mark.
    arcs: Vec<RingArc>,
    /// By the `id` of a node.
    marks: BTreeMap<String, Mark>,
    /// The nodes that failed, crossed through.
    gone: Vec<String>,
    /// The nodes that are not there yet.
    hidden: Vec<String>,
    /// Written large in the middle, and `note` under it.
    title: Option<String>,
    note: Option<String>,
}

#[derive(Serialize, ToSchema)]
struct RingNode {
    id: String,
    /// Written in its box.
    name: String,
    at: u32,
}

/// A key at its place. With `to` it first walks there, clockwise.
#[derive(Serialize, ToSchema)]
struct RingKey {
    at: u32,
    to: Option<u32>,
}

/// Clockwise, past the top where `to` is before `from`.
#[derive(Serialize, ToSchema)]
struct RingArc {
    from: u32,
    to: u32,
    mark: Mark,
}

fn all<A, B: From<A>>(of: Vec<A>) -> Vec<B> {
    of.into_iter().map(Into::into).collect()
}

fn by_key<A, B: From<A>>(of: BTreeMap<String, A>) -> BTreeMap<String, B> {
    of.into_iter().map(|(key, one)| (key, one.into())).collect()
}

fn marks(of: BTreeMap<String, pack::Mark>) -> BTreeMap<String, Mark> {
    by_key(of)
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
            note: of.note,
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
            pack::Picture::Scene(scene) => Self::Scene(Box::new(ScenePicture {
                wide: scene.wide.into(),
                narrow: scene.narrow.map(Into::into),
                parts: all(scene.parts),
                wires: all(scene.wires),
                marks: marks(scene.marks),
                filled: scene.filled,
                badges: by_key(scene.badges),
                values: by_key(scene.values),
                back: scene.back,
                hidden: scene.hidden,
                moves: all(scene.moves),
            })),
            pack::Picture::Bars(bars) => Self::Bars(BarsPicture {
                bars: all(bars.bars),
            }),
            pack::Picture::Records(records) => Self::Records(RecordsPicture {
                cols: records.cols,
                rows: records.rows,
                focus: records.focus,
                marks: marks(records.marks),
                notes: records.notes,
            }),
            pack::Picture::Curves(curves) => Self::Curves(CurvesPicture {
                across: curves.across.into(),
                up: curves.up.into(),
                lines: all(curves.lines),
            }),
            pack::Picture::Plot(plot) => Self::Plot(Box::new((*plot).into())),
            pack::Picture::Matrix(matrix) => Self::Matrix(matrix.into()),
            pack::Picture::Ring(ring) => Self::Ring(RingPicture {
                size: ring.size,
                nodes: all(ring.nodes),
                keys: all(ring.keys),
                arcs: all(ring.arcs),
                marks: marks(ring.marks),
                gone: ring.gone,
                hidden: ring.hidden,
                title: ring.title,
                note: ring.note,
            }),
        }
    }
}

impl From<pack::Axis> for Axis {
    fn from(of: pack::Axis) -> Self {
        Self {
            name: of.name,
            most: of.most,
        }
    }
}

impl From<pack::Curve> for Curve {
    fn from(of: pack::Curve) -> Self {
        Self {
            name: of.name,
            points: all(of.points),
            mark: of.mark.map(Into::into),
        }
    }
}

impl From<pack::MatrixPicture> for MatrixPicture {
    fn from(of: pack::MatrixPicture) -> Self {
        Self {
            grids: all(of.grids),
            signs: of.signs,
        }
    }
}

impl From<pack::MatrixGrid> for MatrixGrid {
    fn from(of: pack::MatrixGrid) -> Self {
        Self {
            title: of.title,
            rows: of.rows,
            cols: of.cols,
            cells: of
                .cells
                .into_iter()
                .map(|row| row.into_iter().map(|cell| cell.map(Into::into)).collect())
                .collect(),
            window: of.window.map(Into::into),
            marks: by_key(of.marks),
            key: of.key.map(Into::into),
        }
    }
}

impl From<pack::MatrixCell> for MatrixCell {
    fn from(of: pack::MatrixCell) -> Self {
        Self {
            shade: of.shade,
            text: of.text,
        }
    }
}

impl From<pack::MatrixWindow> for MatrixWindow {
    fn from(of: pack::MatrixWindow) -> Self {
        Self {
            row: of.row,
            col: of.col,
            rows: of.rows,
            cols: of.cols,
            broken: of.broken,
        }
    }
}

impl From<pack::MatrixKey> for MatrixKey {
    fn from(of: pack::MatrixKey) -> Self {
        Self {
            low: of.low,
            high: of.high,
        }
    }
}

impl From<pack::PlotPicture> for PlotPicture {
    fn from(of: pack::PlotPicture) -> Self {
        Self {
            across: of.across.into(),
            up: of.up.into(),
            equal: of.equal,
            groups: of.groups,
            points: all(of.points),
            lines: all(of.lines),
            areas: all(of.areas),
        }
    }
}

impl From<pack::PlotAxis> for PlotAxis {
    fn from(of: pack::PlotAxis) -> Self {
        Self {
            name: of.name,
            from: of.from,
            to: of.to,
        }
    }
}

impl From<pack::PlotPoint> for PlotPoint {
    fn from(of: pack::PlotPoint) -> Self {
        Self {
            x: of.x,
            y: of.y,
            group: of.group,
            label: of.label,
            big: of.big,
            mark: of.mark.map(Into::into),
        }
    }
}

impl From<pack::PlotLine> for PlotLine {
    fn from(of: pack::PlotLine) -> Self {
        Self {
            points: all(of.points),
            name: of.name,
            dashed: of.dashed,
            closed: of.closed,
            arrow: of.arrow,
            mark: of.mark.map(Into::into),
        }
    }
}

impl From<pack::PlotArea> for PlotArea {
    fn from(of: pack::PlotArea) -> Self {
        Self {
            points: all(of.points),
            group: of.group,
        }
    }
}

impl From<pack::RingNode> for RingNode {
    fn from(of: pack::RingNode) -> Self {
        Self {
            id: of.id,
            name: of.name,
            at: of.at,
        }
    }
}

impl From<pack::RingKey> for RingKey {
    fn from(of: pack::RingKey) -> Self {
        Self {
            at: of.at,
            to: of.to,
        }
    }
}

impl From<pack::RingArc> for RingArc {
    fn from(of: pack::RingArc) -> Self {
        Self {
            from: of.from,
            to: of.to,
            mark: of.mark.into(),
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

impl From<pack::Icon> for Icon {
    fn from(of: pack::Icon) -> Self {
        match of {
            pack::Icon::Server => Self::Server,
            pack::Icon::Database => Self::Database,
            pack::Icon::Cache => Self::Cache,
            pack::Icon::Browser => Self::Browser,
            pack::Icon::Phone => Self::Phone,
            pack::Icon::Balancer => Self::Balancer,
            pack::Icon::Queue => Self::Queue,
            pack::Icon::Person => Self::Person,
            pack::Icon::File => Self::File,
            pack::Icon::Table => Self::Table,
            pack::Icon::Clock => Self::Clock,
            pack::Icon::Shield => Self::Shield,
            pack::Icon::Cdn => Self::Cdn,
            pack::Icon::Key => Self::Key,
            pack::Icon::Block => Self::Block,
            pack::Icon::None => Self::None,
        }
    }
}

impl From<pack::ScenePart> for ScenePart {
    fn from(of: pack::ScenePart) -> Self {
        Self {
            id: of.id,
            icon: of.icon.into(),
            name: of.name,
            note: of.note,
            number: of.number,
            caches: of.caches,
            big: of.big,
        }
    }
}

impl From<pack::SceneWire> for SceneWire {
    fn from(of: pack::SceneWire) -> Self {
        Self {
            id: of.id,
            label: of.label,
            number: of.number,
            width: of.width,
            plain: of.plain,
        }
    }
}

impl From<pack::Layout> for SceneLayout {
    fn from(of: pack::Layout) -> Self {
        Self {
            width: of.width,
            height: of.height,
            places: by_key(of.places),
            routes: by_key(of.routes),
        }
    }
}

impl From<pack::Place> for ScenePlace {
    fn from(of: pack::Place) -> Self {
        Self {
            x: of.x,
            y: of.y,
            scale: of.scale,
            size: of.size.map(Into::into),
            beside: of.beside,
            badge: of.badge.map(Into::into),
            value: of.value.map(Into::into),
        }
    }
}

impl From<pack::Spot> for Spot {
    fn from(of: pack::Spot) -> Self {
        Self { x: of.x, y: of.y }
    }
}

impl From<pack::Route> for SceneRoute {
    fn from(of: pack::Route) -> Self {
        Self {
            points: all(of.points),
            label: of.label.map(Into::into),
        }
    }
}

impl From<pack::Tag> for SceneTag {
    fn from(of: pack::Tag) -> Self {
        Self {
            text: of.text,
            mark: of.mark.map(Into::into),
        }
    }
}

impl From<pack::Move> for SceneMove {
    fn from(of: pack::Move) -> Self {
        Self {
            along: all(of.along),
            tag: of.tag,
            round: of.round,
            ms: of.ms,
        }
    }
}

impl From<pack::Hop> for SceneHop {
    fn from(of: pack::Hop) -> Self {
        Self {
            wire: of.wire,
            back: of.back,
        }
    }
}

impl From<pack::Bar> for PictureBar {
    fn from(of: pack::Bar) -> Self {
        Self {
            name: of.name,
            icon: of.icon.map(Into::into),
            value: of.value,
            text: of.text,
            mark: of.mark.map(Into::into),
        }
    }
}
