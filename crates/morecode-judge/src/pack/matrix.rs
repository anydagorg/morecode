//! Grids of numbers, shaded by them: an image, a filter and what comes out of it; the weights of
//! attention between the words of a sentence; the grids of a product. A window over some cells moves
//! from one step to the next.

use std::collections::{BTreeMap, BTreeSet};
use std::ops::RangeInclusive;

use serde::{Deserialize, Serialize};

use super::visual::{Found, Mark};

const GRIDS: RangeInclusive<usize> = 1..=3;
const ROWS: RangeInclusive<usize> = 1..=12;
const COLS: RangeInclusive<usize> = 1..=12;
/// The signs a grid may be followed by: times, a filter that slides over it, equals, then, plus.
const SIGNS: [&str; 5] = ["×", "∗", "=", "→", "+"];
const TITLE: usize = 16;
/// The name of a row or a column.
const NAME: usize = 8;
/// A number written in a cell, and an end of the key.
const NUMBER: usize = 6;

/// The picture on a narrow page, in pixels, as `Matrix.tsx` has it: the grids are one under the
/// other, each as wide as the page lets it be.
const WIDTH: f64 = 320.0;
const MARGIN: f64 = 4.0;
/// A cell is at most this wide and high, so that a small grid is small, unless its texts need more.
const CELL: f64 = 40.0;
/// A letter, and the room around a text.
const LETTER: f64 = 7.0;
const AROUND: f64 = 6.0;
const NAME_AROUND: f64 = 4.0;
/// Over a grid: its title, and the names of its columns; under it, its key; between two, the sign.
const TITLE_HEIGHT: f64 = 22.0;
const NAMES_HEIGHT: f64 = 22.0;
const KEY_HEIGHT: f64 = 26.0;
const SIGN_HEIGHT: f64 = 28.0;
/// The room a key's two ends need under its bar, besides their letters.
const KEY_AROUND: f64 = 8.0;
/// The most the pictures may be high on a narrow page.
const HIGHEST: f64 = 720.0;

/// One to three grids with a sign between each two, drawn side by side where there is room and one
/// under the other where there is not. Every step of an animation has the same grids, with the same
/// names, titles and sizes: their numbers and shades, their window and their marks change.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MatrixPicture {
    pub grids: Vec<MatrixGrid>,
    /// Between the grids, so one fewer than they are: `×`, `∗`, `=`, `→` or `+`.
    #[serde(default)]
    pub signs: Vec<String>,
}

/// Rows of cells, each shaded by its number. A cell's key in `marks` is `row,column`, from 0.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MatrixGrid {
    /// Written over it: `image`.
    #[serde(default)]
    pub title: Option<String>,
    /// A name beside each row, or none at all: an image has none.
    #[serde(default)]
    pub rows: Vec<String>,
    /// A name over each column, or none at all.
    #[serde(default)]
    pub cols: Vec<String>,
    /// Row by row; `null` is a hidden cell, as a mask hides it.
    pub cells: Vec<Vec<Option<MatrixCell>>>,
    /// A frame over some cells, which slides to its place of the next step.
    #[serde(default)]
    pub window: Option<MatrixWindow>,
    #[serde(default)]
    pub marks: BTreeMap<String, Mark>,
    /// A bar under the grid from the lightest shade to the darkest, with what each end is.
    #[serde(default)]
    pub key: Option<MatrixKey>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MatrixCell {
    /// From 0, the paper, to 1, the ink: where its number is between the least and the most the
    /// grid has.
    pub shade: f64,
    /// The number, written in the cell; a cell with none is only its shade.
    #[serde(default)]
    pub text: Option<String>,
}

/// The cells from `row` and `col`, `rows` of them down and `cols` across.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MatrixWindow {
    pub row: u32,
    pub col: u32,
    pub rows: u32,
    pub cols: u32,
    /// Whether it breaks the rule now.
    #[serde(default)]
    pub broken: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct MatrixKey {
    /// The number of the lightest shade, and of the darkest.
    pub low: String,
    pub high: String,
}

impl MatrixGrid {
    fn row_count(&self) -> usize {
        self.cells.len()
    }

    fn col_count(&self) -> usize {
        self.cells.first().map_or(0, Vec::len)
    }

    /// What must stay the same from one step to the next.
    fn same_shape(&self, other: &Self) -> bool {
        self.title == other.title
            && self.rows == other.rows
            && self.cols == other.cols
            && self.row_count() == other.row_count()
            && self.col_count() == other.col_count()
            && self.key == other.key
    }

    fn texts(&self) -> impl Iterator<Item = &str> {
        self.cells
            .iter()
            .flatten()
            .flatten()
            .filter_map(|cell| cell.text.as_deref())
    }

    fn check(&self, found: &mut Found, which: &str) {
        let (rows, cols) = (self.row_count(), self.col_count());
        found.count(&format!("{which}: rows"), "row", rows, &ROWS);
        found.count(&format!("{which}: columns"), "column", cols, &COLS);
        if self.cells.iter().any(|row| row.len() != cols) {
            found.say(format!("{which}: the rows of `cells` are not all as long"));
            return;
        }
        if let Some(title) = &self.title {
            found.text("a title", title, TITLE);
        }
        for (what, names, count) in [("rows", &self.rows, rows), ("cols", &self.cols, cols)] {
            if !names.is_empty() && names.len() != count {
                found.say(format!(
                    "{which}: {} names in `{what}` for {count}; give one for each, or none",
                    names.len()
                ));
            }
            for name in names {
                found.text("a name", name, NAME);
            }
        }
        for cell in self.cells.iter().flatten().flatten() {
            if !(0.0..=1.0).contains(&cell.shade) {
                found.say(format!(
                    "{which}: a shade is {}; it goes from 0, the paper, to 1, the ink",
                    cell.shade
                ));
            }
            if let Some(text) = &cell.text {
                found.text("a number", text, NUMBER);
            }
        }
        if let Some(key) = &self.key {
            found.text("the low end of a key", &key.low, NUMBER);
            found.text("the high end of a key", &key.high, NUMBER);
        }
        self.check_window(found, which);
        let keys: BTreeSet<String> = (0..rows)
            .flat_map(|i| (0..cols).map(move |j| format!("{i},{j}")))
            .collect();
        found.marks(&self.marks, &keys);
        for key in self.marks.keys().filter(|key| keys.contains(*key)) {
            if let Some((i, j)) = key.split_once(',')
                && let (Ok(i), Ok(j)) = (i.parse::<usize>(), j.parse::<usize>())
                && self.cells[i][j].is_none()
            {
                found.say(format!("{which}: the cell {key} is hidden, and has a mark"));
            }
        }
    }

    fn check_window(&self, found: &mut Found, which: &str) {
        let Some(window) = self.window else { return };
        let (rows, cols) = (self.row_count(), self.col_count());
        let inside =
            |from: u32, size: u32, most: usize| size >= 1 && from as usize + size as usize <= most;
        if !(inside(window.row, window.rows, rows) && inside(window.col, window.cols, cols)) {
            found.say(format!(
                "{which}: the window of {} × {} at {},{} is not inside its {rows} × {cols} cells",
                window.rows, window.cols, window.row, window.col
            ));
        }
    }

    /// The width of the names of its rows on a narrow page.
    fn side(&self) -> f64 {
        let longest = self.rows.iter().map(|name| chars(name)).fold(0.0, f64::max);
        if longest > 0.0 {
            longest * LETTER + 10.0
        } else {
            0.0
        }
    }

    /// How wide and high a cell is, drawn on its own page's width: at most `CELL`, or as much as
    /// what is written in and over it needs, if the page leaves room.
    fn cell(&self) -> f64 {
        let room = WIDTH - 2.0 * MARGIN - self.side();
        (room / self.col_count() as f64)
            .floor()
            .min(CELL.max(self.needs()))
    }

    /// How wide a cell must be for what is written in and over it.
    fn needs(&self) -> f64 {
        let written = self.texts().map(chars).fold(0.0, f64::max);
        let named = self.cols.iter().map(|name| chars(name)).fold(0.0, f64::max);
        let number = if written > 0.0 {
            written * LETTER + AROUND
        } else {
            0.0
        };
        let name = if named > 0.0 {
            named * LETTER + NAME_AROUND
        } else {
            0.0
        };
        number.max(name)
    }

    fn height(&self) -> f64 {
        let title = self.title.as_ref().map_or(0.0, |_| TITLE_HEIGHT);
        let names = if self.cols.is_empty() {
            0.0
        } else {
            NAMES_HEIGHT
        };
        let key = self.key.as_ref().map_or(0.0, |_| KEY_HEIGHT);
        title + names + self.row_count() as f64 * self.cell() + key
    }
}

fn chars(text: &str) -> f64 {
    text.chars().count() as f64
}

impl MatrixPicture {
    pub(super) fn same_shape(&self, other: &Self) -> bool {
        self.signs == other.signs
            && self.grids.len() == other.grids.len()
            && self
                .grids
                .iter()
                .zip(&other.grids)
                .all(|(a, b)| a.same_shape(b))
    }

    pub(super) fn check(&self, found: &mut Found) {
        found.count("grids", "grid", self.grids.len(), &GRIDS);
        let signs = self.grids.len().saturating_sub(1);
        if self.signs.len() != signs {
            found.say(format!(
                "has {} signs for {} grids; there is one between each two",
                self.signs.len(),
                self.grids.len()
            ));
        }
        for sign in &self.signs {
            if !SIGNS.contains(&sign.as_str()) {
                found.say(format!(
                    "the sign `{sign}` is none of {}",
                    SIGNS.map(|sign| format!("`{sign}`")).join(", ")
                ));
            }
        }
        let mut fine = true;
        for (n, grid) in (1..).zip(&self.grids) {
            let before = found.errors();
            grid.check(found, &format!("grid {n}"));
            fine &= found.errors() == before;
        }
        if fine && GRIDS.contains(&self.grids.len()) {
            self.check_room(found);
        }
    }

    /// Whether what is written fits the cells, and the grids one under the other fit the page.
    fn check_room(&self, found: &mut Found) {
        for (n, grid) in (1..).zip(&self.grids) {
            let (cell, needs) = (grid.cell(), grid.needs());
            if cell < needs {
                found.say(format!(
                    "grid {n}: its {} columns are {cell} px wide on a page {WIDTH} px wide, and \
                     what is written in and over them needs {needs} px; use fewer columns or \
                     shorter texts",
                    grid.col_count()
                ));
            }
        }
        for (n, grid) in (1..).zip(&self.grids) {
            if let Some(key) = &grid.key {
                let ends = chars(&key.low) + chars(&key.high);
                let (bar, needs) = (
                    grid.col_count() as f64 * grid.cell(),
                    ends * LETTER + KEY_AROUND,
                );
                if bar < needs {
                    found.say(format!(
                        "grid {n}: its key is {bar} px wide on a page {WIDTH} px wide, and its two \
                         ends need {needs} px; use shorter ends or more columns"
                    ));
                }
            }
        }
        let signs = (self.grids.len() - 1) as f64 * SIGN_HEIGHT;
        let high = self.grids.iter().map(MatrixGrid::height).sum::<f64>() + signs + 2.0 * MARGIN;
        if high > HIGHEST {
            found.say(format!(
                "its grids one under the other are {high} px high on a page {WIDTH} px wide, over \
                 {HIGHEST}; use fewer rows"
            ));
        }
    }
}
