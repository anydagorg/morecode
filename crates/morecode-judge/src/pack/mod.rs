//! Pack format v1: the files a problem pack is made of, their types, and validation.
//!
//! A pack is a directory:
//!
//! ```text
//! <pack>/
//!   pack.toml                  Manifest: format, name, version, licence, subject, problem order,
//!                              sources
//!   problems/<slug>/           optional in a pack that has wiki pages
//!     meta.toml                Meta: title, difficulty, topics, signature, checker, limits, video
//!     problem.md               the statement (no level-1 heading)
//!     hints.md                 `## Hint 1`, `## Hint 2`, …
//!     solution.md              the solution article
//!     reference.py             the reference solution
//!     starter.py               what the editor starts with
//!     check.py                 only with the `custom` checker
//!     tests/001.json, …        Case: {"args": [...], "expected": ...}
//!     *.png, *.svg, …          optional images the Markdown shows, by relative path
//!   wiki/<slug>.md             optional: WikiPage, notes linked from problems and topics
//!   wiki/visuals/*.json        optional: Visual, the animations and drawings the pages show
//!   sets/<id>.toml             optional problem sets: title, description, slugs from any pack
//!   roadmaps/<id>.toml         optional topic graphs: Roadmap
//!   cards/<topic>.toml         optional: a topic's deck of flashcards, DeckFile
//!   quizzes/<slug>.toml        optional quizzes: Quiz, multiple-choice questions on one topic
//! ```
//!
//! A problem is one method called once per case, a design problem (a class driven by a sequence
//! of calls) or a round trip (a method and the one that undoes it): see [`Design`].
//!
//! [`load`] reads a pack and [`validate`] lists everything wrong with one; [`load_partial`] reads
//! what is valid of one, [`load_index`] only what a list of its problems needs, and
//! [`load_problem`] one of its problems. The format is described, with a
//! full example, in `docs/architecture/content.md`.

mod cards;
mod case;
mod curves;
mod design;
mod image;
mod load;
mod manifest;
mod matrix;
mod meta;
mod plot;
mod quiz;
mod ring;
mod roadmap;
mod scene;
mod set;
mod statement;
mod types;
mod value;
mod visual;
mod wiki;

pub use cards::{Card, Deck, DeckFile, topic_slug};
pub use case::{Case, CaseInput, TypedCase};
pub use curves::{Axis, Curve, CurvesPicture};
pub use design::{
    CALLS, CALLS_TYPE, CONSTRUCTOR, Call, Design, Method, RoundTrip, describe_call, encode_calls,
    encode_results,
};
pub use image::{Image, MAX_IMAGE_BYTES, image_references, read_image};
pub use load::{
    Diagnostic, INDEX_FILES, Pack, Problem, ProblemIndex, case_file_name, load, load_index,
    load_partial, load_problem, validate,
};
pub use manifest::{FORMAT, Manifest, Source, Subject, is_slug};
pub use matrix::{MatrixCell, MatrixGrid, MatrixKey, MatrixPicture, MatrixWindow};
pub use meta::{Checker, DEFAULT_TOLERANCE, Difficulty, Limits, Meta, Param, Signature};
pub use plot::{PlotArea, PlotAxis, PlotLine, PlotPicture, PlotPoint};
pub use quiz::{Choice, MAX_CHOICES, MIN_CHOICES, Question, Quiz, QuizFile};
pub use ring::{RingArc, RingKey, RingNode, RingPicture};
pub use roadmap::{Roadmap, RoadmapFile, RoadmapTopic};
pub use scene::{
    Bar, BarsPicture, Hop, Icon, Layout, Move, Place, RecordsPicture, Route, ScenePart,
    ScenePicture, SceneWire, Spot, Tag,
};
pub use set::{ProblemSet, SetSection};
pub use statement::{defines_expected, defines_method, parse_hints, statement_errors};
pub use types::{ReturnType, UnknownType, ValueType};
pub use value::{DecodeError, Value};
pub use visual::{
    ArrayPicture, Arrow, Column, Edge, Fact, GraphPicture, MAX_VISUAL_BYTES, Mark, Node, Picture,
    Player, RowPicture, Step, Still, TablePicture, Visual, VisualReference, Window, read_visual,
    replace_visuals, visual_references,
};
pub use wiki::{WIKI_DIR, WIKI_SCHEME, WikiPage, load_wiki, load_wiki_page, wiki_links};

/// `pack.toml`.
pub const PACK_FILE: &str = "pack.toml";
/// The directory holding one directory per problem.
pub const PROBLEMS_DIR: &str = "problems";
/// The optional directory of problem sets.
pub const SETS_DIR: &str = "sets";
/// A problem's `meta.toml`.
pub const META_FILE: &str = "meta.toml";
/// A problem's statement.
pub const STATEMENT_FILE: &str = "problem.md";
/// A problem's hints.
pub const HINTS_FILE: &str = "hints.md";
/// A problem's solution article.
pub const SOLUTION_FILE: &str = "solution.md";
/// A problem's reference solution.
pub const REFERENCE_FILE: &str = "reference.py";
/// What the editor starts with.
pub const STARTER_FILE: &str = "starter.py";
/// The custom checker, when the checker is `custom`.
pub const CHECK_FILE: &str = "check.py";
/// The directory of case files.
pub const TESTS_DIR: &str = "tests";
/// The optional directory of topic graphs.
pub const ROADMAPS_DIR: &str = "roadmaps";
/// The optional directory of decks of flashcards, one file per topic.
pub const CARDS_DIR: &str = "cards";
/// The optional directory of quizzes.
pub const QUIZZES_DIR: &str = "quizzes";
