//! The visuals of a wiki page: the example pack has one of each kind, and what is wrong with one is
//! said by `pack::validate` while its page still loads.

use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use morecode_judge::pack::{
    self, Picture, Visual, read_visual, replace_visuals, visual_references,
};
use proptest::prelude::*;
use serde_json::{Value as Json, json};
use tempfile::TempDir;

fn example() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/example")
}

/// The files of the example pack's visuals, by name.
fn fixtures() -> Vec<(String, String)> {
    let mut files: Vec<(String, String)> = fs::read_dir(example().join("wiki/visuals"))
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .map(|path| {
            let name = path.file_stem().unwrap().to_str().unwrap().to_owned();
            (name, fs::read_to_string(path).unwrap())
        })
        .collect();
    files.sort();
    files
}

fn fixture(name: &str) -> Json {
    let files = fixtures();
    let (_, text) = files.iter().find(|(found, _)| found == name).unwrap();
    serde_json::from_str(text).unwrap()
}

/// What is wrong with the fixture `name` after `change`.
fn reasons(name: &str, change: impl FnOnce(&mut Json)) -> Vec<String> {
    let mut json = fixture(name);
    change(&mut json);
    Visual::parse(&json.to_string()).err().unwrap_or_default()
}

fn kind(picture: &Picture) -> &'static str {
    match picture {
        Picture::Array(_) => "array",
        Picture::Row(_) => "row",
        Picture::Table(_) => "table",
        Picture::Graph(graph) if graph.calls.is_some() => "graph with calls",
        Picture::Graph(_) => "graph",
        Picture::Scene(_) => "scene",
        Picture::Bars(_) => "bars",
        Picture::Records(_) => "records",
        Picture::Ring(_) => "ring",
        Picture::Curves(_) => "curves",
        Picture::Plot(_) => "plot",
        Picture::Matrix(_) => "matrix",
    }
}

#[test]
fn the_example_pack_shows_one_of_each_kind() {
    let pack = pack::load(&example()).unwrap_or_else(|found| panic!("{found:#?}"));
    let mut animated = BTreeSet::new();
    let mut still = BTreeSet::new();
    let mut shown = BTreeSet::new();
    for page in &pack.wiki {
        for reference in visual_references(&page.body) {
            assert!(
                reference.alone && !reference.label.is_empty(),
                "{reference:?}"
            );
            match read_visual(&example().join("wiki"), &reference.path).unwrap() {
                Visual::Player(player) => {
                    animated.extend(player.steps.iter().map(|step| kind(&step.picture)));
                }
                Visual::Still(drawing) => still.extend(
                    drawing
                        .columns
                        .iter()
                        .flat_map(|column| column.pictures.iter().map(kind)),
                ),
            }
            shown.insert(reference.path);
        }
    }
    assert_eq!(
        animated,
        BTreeSet::from([
            "array",
            "row",
            "table",
            "graph",
            "graph with calls",
            "scene",
            "ring",
            "plot",
            "matrix"
        ])
    );
    assert_eq!(
        still,
        BTreeSet::from([
            "array", "graph", "bars", "records", "curves", "plot", "matrix"
        ])
    );
    // No fixture is left out of the pages.
    assert_eq!(shown.len(), fixtures().len());
}

#[test]
fn the_example_of_the_documentation_is_valid() {
    let document = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../docs/architecture/content.md");
    let document = fs::read_to_string(document).unwrap();
    let (_, section) = document.split_once("\n### Visuals\n").unwrap();
    let (_, example) = section.split_once("```json\n").unwrap();
    let (example, _) = example.split_once("```").unwrap();
    assert!(matches!(Visual::parse(example), Ok(Visual::Player(_))));
}

#[test]
fn a_wrong_visual_is_reported_on_its_page_which_still_loads() {
    let tmp = TempDir::new().unwrap();
    let dir = tmp.path().join("drawn");
    fs::create_dir_all(dir.join("problems")).unwrap();
    fs::create_dir_all(dir.join("wiki/visuals")).unwrap();
    let manifest = "format = 1\nname = \"drawn\"\nversion = \"0.1.0\"\nlicence = \"MIT\"\n";
    fs::write(dir.join("pack.toml"), manifest).unwrap();
    let mut wrong = fixture("longest-window");
    wrong["steps"][1]["lines"] = json!([40]);
    fs::write(dir.join("wiki/visuals/wrong.json"), wrong.to_string()).unwrap();
    fs::write(dir.join("wiki/visuals/cut.json"), "{\"steps\": [").unwrap();
    fs::write(dir.join("wiki/big.json"), " ".repeat(256 * 1024 + 1)).unwrap();
    let body = "![A](visuals/wrong.json)\n\n![B](visuals/cut.json)\n\n![C](big.json)\n\n\
                ![D](gone.json)\n\n![E](../pack.json)\n\n- ![F](visuals/wrong.json)\n\n\
                ![](visuals/wrong.json)\n\n![web](https://example.org/a.json)\n";
    let page = format!("+++\ntitle = \"Drawn\"\ntopics = []\n+++\n\n{body}");
    fs::write(dir.join("wiki/drawn.md"), page).unwrap();

    let found: Vec<String> = pack::validate(&dir)
        .iter()
        // This pack has no problem, which is another finding.
        .filter(|found| found.path.starts_with("wiki"))
        .map(ToString::to_string)
        .collect();
    assert_eq!(
        found,
        [
            "wiki/drawn.md: visual `../pack.json`: leaves its directory",
            "wiki/drawn.md: visual `big.json`: is over the 262144 byte (256 KiB) limit",
            "wiki/drawn.md: visual `gone.json`: missing",
            "wiki/drawn.md: visual `visuals/cut.json`: EOF while parsing a list at line 1 column 11",
            "wiki/drawn.md: visual `visuals/wrong.json`: has no label; write what it shows between \
             the brackets",
            "wiki/drawn.md: visual `visuals/wrong.json`: must be a paragraph of its own, outside \
             lists and quotes",
            "wiki/drawn.md: visual `visuals/wrong.json`: step 2: lines has 40; the code has lines \
             1 to 10",
        ]
    );
    let (pack, _) = pack::load_partial(&dir).unwrap();
    assert_eq!(pack.wiki.len(), 1);
    assert!(pack::load_wiki_page(&dir, "drawn").is_ok());
}

#[test]
fn what_is_wrong_is_said_with_its_step() {
    let window = |change: fn(&mut Json)| reasons("longest-window", change);
    let step = |change: fn(&mut Json)| reasons("longest-window", |v| change(&mut v["steps"][2]));
    assert_eq!(window(|_| ()), [""; 0]);
    assert_eq!(
        window(|v| *v = json!({"caption": "x"})),
        ["has neither `steps` (an animation) nor `columns` (a still drawing)"]
    );
    assert_eq!(
        window(|v| v["steps"] = json!([])),
        ["steps: 0 steps, expected 2 to 60"]
    );
    assert!(window(|v| v["speed"] = json!(2))[0].contains("unknown field `speed`"));
    assert!(step(|s| s["picture"]["kind"] = json!("heap"))[0].contains("unknown variant `heap`"));
    assert!(step(|s| s["picture"]["run"] = json!("x"))[0].contains("unknown field `run`"));
    assert_eq!(
        step(|s| s["say"] = json!("Take `a")),
        ["step 3: say has a ` that is not closed"]
    );
    assert_eq!(
        step(|s| s["lines"] = json!([4, 4])),
        ["step 3: lines has 4 twice"]
    );
    assert_eq!(
        step(|s| s["lines"] = json!([])),
        ["step 3: lines is empty; say which lines of the code it is about"]
    );
    assert_eq!(
        step(|s| s["picture"]["window"]["last"] = json!(6)),
        ["step 3: window is from 0 to 6; the cells are 0 to 5"]
    );
    assert_eq!(
        step(|s| s["picture"]["pointers"]["left"] = json!(9)),
        ["step 3: the pointer `left` is at 9, which is no cell"]
    );
    assert_eq!(
        step(|s| s["picture"]["marks"] = json!({"6": "bad"})),
        ["step 3: marks names `6`, which is not in the picture"]
    );
    assert_eq!(
        step(|s| {
            s["picture"]["cells"].as_array_mut().unwrap().pop();
        }),
        [
            "step 3: its picture has not the same kind and number of cells as step 1's, so the \
          drawing would jump"
        ]
    );
    assert_eq!(
        step(|s| s["picture"]["cells"][0] = json!("sixteen")),
        [
            "step 3: cells: 6 across with up to 7 characters each do not fit a narrow page; \
          6 × (7 + 1) is over 36"
        ]
    );

    let row =
        |change: fn(&mut Json)| reasons("fewest-coins", |v| change(&mut v["steps"][1]["picture"]));
    assert_eq!(
        row(|p| p["arrows"][0]["from"] = json!("7")),
        ["step 2: an arrow names `7`, which is not in the picture"]
    );
    assert_eq!(
        row(|p| p["arrows"][0]["from"] = json!("1")),
        ["step 2: an arrow goes from `1` to itself"]
    );
    let table = |change: fn(&mut Json)| {
        reasons("common-letters", |v| change(&mut v["steps"][1]["picture"]))
    };
    assert_eq!(
        table(|p| {
            p["cells"][1].as_array_mut().unwrap().pop();
        }),
        ["step 2: cells is not 4 rows of 6, as `rows` and `cols` name them"]
    );
    assert_eq!(
        table(|p| p["arrows"][0]["label"] = json!("+1")),
        ["step 2: an arrow of a `table` has no label"]
    );
    let tree = |change: fn(&mut Json)| {
        reasons("repeated-calls", |v| {
            change(&mut v["columns"][0]["pictures"][0])
        })
    };
    assert_eq!(
        tree(|p| p["edges"][0]["to"] = json!("x")),
        ["column 1, picture 1: the edge `n0-x` joins a node that is not there"]
    );
    assert_eq!(
        tree(|p| p["nodes"][1]["x"] = json!(3)),
        ["column 1, picture 1: nodes `n1` and `n2` are in one row and less than 1 apart"]
    );
    assert_eq!(
        tree(|p| p["nodes"][1]["x"] = json!(9)),
        [
            "column 1, picture 1: node `n1` is at 9, 1; x goes from 0 to 7 and y from 0 to 5",
            "column 1, picture 1: nodes: 8 across with up to 7 characters each do not fit a \
             narrow page; 8 × (7 + 1) is over 40",
        ]
    );
    assert_eq!(
        reasons("fewest-steps", |v| {
            for step in v["steps"].as_array_mut().unwrap() {
                step["picture"]["nodes"][3]["y"] = json!(0);
                step["picture"]["edges"][0]["to"] = json!("D");
                step["picture"]["nodes"][0]["y"] = json!(0);
                step["picture"]["marks"] = json!({});
                step["picture"]["labels"] = json!({});
            }
        })
        .first()
        .unwrap(),
        "step 1: the edge `A-D` runs over the node `B`; move one of them"
    );
}

#[test]
fn what_is_wrong_in_a_ring_is_said() {
    let ring =
        |change: fn(&mut Json)| reasons("key-ring", |v| change(&mut v["steps"][1]["picture"]));
    assert_eq!(ring(|_| ()), [""; 0]);
    assert_eq!(
        ring(|p| p["keys"][0]["to"] = json!(100)),
        ["step 2: 100 is no place on the ring; they are 0 to 99"]
    );
    assert_eq!(
        ring(|p| p["keys"][0]["to"] = json!(10)),
        ["step 2: a key or an arc ends where it begins"]
    );
    assert_eq!(
        ring(|p| p["gone"] = json!(["6"])),
        ["step 2: gone names `6`, which is not in the picture"]
    );
    assert_eq!(
        ring(|p| p["title"] = json!("the key number 10")),
        ["step 2: title, `the key number 10`, is over 12 characters"]
    );
    assert_eq!(
        ring(|p| p["size"] = json!(1))[0],
        "step 2: size is 1, expected 2 to 1000000"
    );
    // The last server and the first are neighbours too.
    let close = reasons("key-ring", |v| {
        for step in v["steps"].as_array_mut().unwrap() {
            step["picture"]["nodes"][4]["at"] = json!(97);
        }
    });
    assert_eq!(
        close[0],
        "step 1: the nodes at 97 and 0 are drawn over each other; leave 6 between them"
    );
    // A server is where it was in the step before, or it would jump.
    assert_eq!(ring(|p| p["nodes"][1]["at"] = json!(30)).len(), 1);
}

#[test]
fn what_is_wrong_with_curves_is_said() {
    let curves = |change: fn(&mut Json)| {
        reasons("pairs-or-lookups", |v| {
            change(&mut v["columns"][0]["pictures"][0])
        })
    };
    let last = |line: &mut Json, to: Json| {
        *line["points"].as_array_mut().unwrap().last_mut().unwrap() = to
    };
    assert_eq!(curves(|_| ()), [""; 0]);
    assert_eq!(
        curves(|p| p["up"]["most"] = json!(0)),
        ["column 1, picture 1: the axis `steps` ends at 0"]
    );
    assert_eq!(
        curves(|p| p["lines"][1]["name"] = json!("O(n²)")),
        ["column 1, picture 1: two lines are named `O(n²)`"]
    );
    assert_eq!(
        reasons("pairs-or-lookups", |v| last(
            &mut v["columns"][0]["pictures"][0]["lines"][1],
            json!({"x": 15, "y": 15})
        )),
        ["column 1, picture 1: the line `O(n)` ends before the last of `items`, and below the top"]
    );
    assert_eq!(
        reasons("pairs-or-lookups", |v| last(
            &mut v["columns"][0]["pictures"][0]["lines"][1],
            json!({"x": 9, "y": 100})
        )),
        [
            "column 1, picture 1: the lines `O(n)` and `O(n²)` leave at the top so close that \
             their names meet"
        ]
    );
    assert_eq!(
        curves(|p| p["lines"][0]["points"][1]["x"] = json!(0)),
        ["column 1, picture 1: the line `O(n²)` does not go on to the right"]
    );
    assert_eq!(
        curves(|p| p["lines"][0]["points"][1]["y"] = json!(-1)),
        ["column 1, picture 1: the line `O(n²)` leaves the axes"]
    );
}

#[test]
fn what_is_wrong_with_a_plot_is_said() {
    let plot = |change: fn(&mut Json)| {
        reasons("two-sides", |v| change(&mut v["columns"][0]["pictures"][0]))
    };
    let at = "column 1, picture 1: ";
    assert_eq!(plot(|_| ()), [""; 0]);
    assert_eq!(
        plot(|p| p["up"]["to"] = json!(0)),
        [format!(
            "{at}the axis `hours of sleep` goes from 0 to 0; it must end after it begins"
        )]
    );
    assert_eq!(
        plot(|p| p["across"]["from"] = json!(-0.0001)),
        [format!(
            "{at}the axis `hours of study` has -0.0001 at an end, over 6 characters written"
        )]
    );
    assert_eq!(
        plot(|p| p["points"][2]["x"] = json!(-0.5)),
        [format!(
            "{at}point 3, at -0.5, {}, is outside the axes",
            fixture("two-sides")["columns"][0]["pictures"][0]["points"][2]["y"]
        )]
    );
    assert_eq!(
        plot(|p| p["points"][0]["group"] = json!("absent")),
        [format!("{at}the group `absent` is not in `groups`")]
    );
    let renamed = plot(|p| p["groups"][1] = json!("passed"));
    assert_eq!(renamed[0], format!("{at}two groups are named `passed`"));
    assert!(
        renamed[1..]
            .iter()
            .all(|reason| *reason == format!("{at}the group `failed` is not in `groups`"))
    );
    assert_eq!(
        plot(|p| p["groups"] = json!(["a", "b", "c", "d"]))[0],
        format!("{at}groups: 4 groups, expected 0 to 3")
    );
    assert_eq!(
        plot(|p| p["points"] = json!((0..61).map(|_| json!({"x": 1, "y": 1})).collect::<Vec<_>>())),
        [format!("{at}points: 61 points, expected 0 to 60")]
    );
    assert_eq!(
        plot(|p| p["lines"][0]["points"][1]["y"] = json!(11)),
        [format!("{at}line 1 leaves the axes")]
    );
    assert_eq!(
        plot(|p| {
            p["lines"][0]["closed"] = json!(true);
            p["lines"][0]["arrow"] = json!(true);
            p["lines"][0]["name"] = json!("edge");
        }),
        [
            format!("{at}the line `edge` is closed, and has no end for an arrow"),
            format!("{at}the line `edge` is closed, and has under 3 points"),
        ]
    );
    assert_eq!(
        plot(|p| p["areas"][0]["points"][0]["y"] = json!(-1)),
        [format!("{at}area 1 leaves the axes")]
    );
    assert_eq!(
        plot(|p| {
            p["points"] = json!([]);
            p["lines"] = json!([]);
        }),
        [format!("{at}has neither points nor lines")]
    );
    // Two labels a little apart meet on a narrow page; farther apart they do not.
    let labelled = |apart: f64| {
        let mut json = fixture("two-sides");
        let p = &mut json["columns"][0]["pictures"][0];
        p["points"][0] = json!({"x": 1, "y": 5, "label": "king"});
        p["points"][1] = json!({"x": 1, "y": 5.0 + apart, "label": "queen"});
        Visual::parse(&json.to_string()).err().unwrap_or_default()
    };
    assert_eq!(
        labelled(0.3),
        [format!(
            "{at}`king` and `queen` are written over each other on a page 320 px wide"
        )]
    );
    assert_eq!(labelled(1.0), [""; 0]);
    // A line through a point moves its label over it, where it meets the one there.
    let through = |line: Json| {
        let mut json = fixture("two-sides");
        let p = &mut json["columns"][0]["pictures"][0];
        p["points"] =
            json!([{"x": 1, "y": 5, "label": "king"}, {"x": 1, "y": 6.3, "label": "queen"}]);
        p["lines"] = line;
        Visual::parse(&json.to_string()).err().unwrap_or_default()
    };
    assert_eq!(through(json!([])), [""; 0]);
    assert_eq!(
        through(json!([{"points": [{"x": 0, "y": 5}, {"x": 6, "y": 5}]}])),
        [format!(
            "{at}`king` and `queen` are written over each other on a page 320 px wide"
        )]
    );
    // A label with no room on the right is written on the left.
    let mut json = fixture("two-sides");
    let p = &mut json["columns"][0]["pictures"][0];
    p["points"][0] = json!({"x": 6, "y": 5, "label": "far right"});
    p["points"][1] = json!({"x": 5, "y": 5, "label": "near"});
    assert_eq!(
        Visual::parse(&json.to_string()).err().unwrap_or_default(),
        [format!(
            "{at}`far right` and `near` are written over each other on a page 320 px wide"
        )]
    );
    // Two lines end together on the right: the name of one that rises is over it, and the name of one
    // that falls under it, so they meet only when both rise.
    let named = |second: f64| {
        let mut json = fixture("two-sides");
        let p = &mut json["columns"][0]["pictures"][0];
        p["points"] = json!([]);
        p["lines"] = json!([
            {"points": [{"x": 0, "y": 2}, {"x": 6, "y": 5}], "name": "validation"},
            {"points": [{"x": 0, "y": second}, {"x": 6, "y": 5}], "name": "training"},
        ]);
        Visual::parse(&json.to_string()).err().unwrap_or_default()
    };
    assert_eq!(named(9.0), [""; 0]);
    assert_eq!(
        named(1.0),
        [format!(
            "{at}`validation` and `training` are written over each other on a page 320 px wide"
        )]
    );
}

#[test]
fn a_plot_with_equal_steps_is_not_too_long_one_way() {
    let mut json = fixture("k-means");
    for step in json["steps"].as_array_mut().unwrap() {
        step["picture"]["up"]["to"] = json!(30);
    }
    assert_eq!(
        Visual::parse(&json.to_string()).err().unwrap_or_default()[0],
        "step 1: with `equal`, `x` is 0.33 times as long as `y`; it may be from 0.5 to 2"
    );
    // Every step has the axes and the groups of the first.
    let mut json = fixture("k-means");
    json["steps"][2]["picture"]["groups"] = json!(["A", "B", "Z"]);
    assert!(
        Visual::parse(&json.to_string()).unwrap_err().contains(
            &"step 3: its picture has not the same kind, axes, `equal` and `groups` as \
                        step 1's, so the drawing would jump"
                .to_owned()
        )
    );
}

/// What is wrong with the first picture of the `attention` still after `change`.
fn matrix(change: fn(&mut Json)) -> Vec<String> {
    reasons("attention", |v| change(&mut v["columns"][0]["pictures"][0]))
}

#[test]
fn what_is_wrong_with_a_matrix_is_said() {
    let at = "column 1, picture 1: ";
    assert_eq!(matrix(|_| ()), [""; 0]);
    assert_eq!(
        matrix(|m| m["signs"] = json!(["="])),
        [format!(
            "{at}has 1 signs for 1 grids; there is one between each two"
        )]
    );
    assert_eq!(
        matrix(|m| {
            let one = m["grids"][0].clone();
            m["grids"].as_array_mut().unwrap().push(one);
            m["signs"] = json!(["÷"]);
        }),
        [format!(
            "{at}the sign `÷` is none of `×`, `∗`, `=`, `→`, `+`"
        )]
    );
    assert_eq!(
        matrix(|m| m["grids"] = json!([])),
        [format!("{at}grids: 0 grids, expected 1 to 3")]
    );
    assert_eq!(
        matrix(|m| m["grids"][0]["rows"] = json!(["a", "b"])),
        [format!(
            "{at}grid 1: 2 names in `rows` for 6; give one for each, or none"
        )]
    );
    assert_eq!(
        matrix(|m| m["grids"][0]["cells"][1][1]["shade"] = json!(1.5)),
        [format!(
            "{at}grid 1: a shade is 1.5; it goes from 0, the paper, to 1, the ink"
        )]
    );
    assert_eq!(
        matrix(|m| m["grids"][0]["cells"][1] = json!([null])),
        [format!(
            "{at}grid 1: the rows of `cells` are not all as long"
        )]
    );
    assert_eq!(
        matrix(|m| m["grids"][0]["window"] = json!({"row": 4, "col": 0, "rows": 3, "cols": 2})),
        [format!(
            "{at}grid 1: the window of 3 × 2 at 4,0 is not inside its 6 × 6 cells"
        )]
    );
    assert_eq!(
        matrix(|m| m["grids"][0]["marks"] = json!({"0,1": "now", "9,9": "done"})),
        [format!(
            "{at}marks names `9,9`, which is not in the picture"
        )]
    );
    assert_eq!(
        matrix(|m| m["grids"][0]["cells"][0][1] = json!(null)),
        [""; 0]
    );
    assert_eq!(
        matrix(|m| {
            m["grids"][0]["cells"][0][1] = json!(null);
            m["grids"][0]["marks"] = json!({"0,1": "now"});
        }),
        [format!(
            "{at}grid 1: the cell 0,1 is hidden, and has a mark"
        )]
    );
    // What is written must fit a cell of a page 320 px wide, which is as wide as it needs to be.
    let written = |text: &str| {
        reasons("attention", |v| {
            v["columns"][0]["pictures"][0]["grids"][0]["cells"][0][0]["text"] = json!(text);
        })
    };
    assert_eq!(written("−0.12"), [""; 0]);
    assert_eq!(
        written("−0.1255"),
        [format!("{at}a number, `−0.1255`, is over 6 characters")]
    );
    // Six columns of 6 characters are 48 px each and the page leaves 312 minus the row names: here
    // with names of 8 characters the grid does not fit.
    let crowded = matrix(|m| {
        let long = json!(vec!["abcdefgh"; 6]);
        m["grids"][0]["rows"] = long.clone();
        m["grids"][0]["cols"] = long;
    });
    assert_eq!(crowded.len(), 1);
    assert!(
        crowded[0].starts_with(&format!(
            "{at}grid 1: its 6 columns are 41 px wide on a page 320 px wide, and what is written in and over them needs 60 px;"
        )),
        "{crowded:?}"
    );
    // A key's two ends are written under its bar, which is as wide as the grid.
    let keyed = matrix(|m| {
        m["grids"][0]["cols"] = json!([]);
        m["grids"][0]["rows"] = json!([]);
        m["grids"][0]["cells"] = json!([[{"shade": 0}]]);
        m["grids"][0]["key"] = json!({"low": "−1.234", "high": "1.2345"});
    });
    assert_eq!(keyed.len(), 1, "{keyed:?}");
    assert!(
        keyed[0].starts_with(&format!("{at}grid 1: its key is 40 px wide")),
        "{keyed:?}"
    );
}

#[test]
fn a_cell_is_as_wide_as_the_longest_text_needs_where_the_page_has_room() {
    // Four columns and rows named with 8 characters, and numbers of 6: 61 px each, 60 needed.
    let names = json!(["longname", "abcdefgh", "12345678", "wwwwwwww"]);
    let cells = json!(vec![vec![json!({"shade": 0.5, "text": "−0.125"}); 4]; 4]);
    let grid = json!({"rows": names, "cols": names, "cells": cells,
        "key": {"low": "−1", "high": "1"}});
    let picture = json!({"kind": "matrix", "grids": [grid]});
    let still = |picture: &Json| {
        json!({"caption": "Big.", "columns": [{"pictures": [picture]}]}).to_string()
    };
    assert_eq!(
        Visual::parse(&still(&picture)).err().unwrap_or_default(),
        [""; 0]
    );
    // A fifth column is one too many for 8-character names: 49 px, 60 needed.
    let mut wide = picture;
    for row in wide["grids"][0]["cells"].as_array_mut().unwrap() {
        row.as_array_mut().unwrap().push(json!({"shade": 0}));
    }
    wide["grids"][0]["cols"]
        .as_array_mut()
        .unwrap()
        .push(json!("abcdefgh"));
    let reasons = Visual::parse(&still(&wide)).err().unwrap_or_default();
    assert!(
        reasons[0].contains("its 5 columns are 49 px wide"),
        "{reasons:?}"
    );
}

#[test]
fn a_matrix_keeps_its_grids_from_step_to_step() {
    let mut json = fixture("slide-filter");
    json["steps"][3]["picture"]["grids"][1]["title"] = json!("kernel");
    assert!(Visual::parse(&json.to_string()).unwrap_err().contains(
        &"step 4: its picture has not the same kind, `signs`, and the titles, names, sizes and \
          keys of the grids as step 1's, so the drawing would jump"
            .to_owned()
    ));
    // Their numbers, window and marks may change: the fixture's steps do.
    assert!(Visual::parse(&fixture("slide-filter").to_string()).is_ok());
}

/// What is wrong with the scene of the example pack after `change` of its layout `name` in every
/// step, so that the steps keep one shape.
fn scene(name: &str, change: impl Fn(&mut Json)) -> Vec<String> {
    let mut found = reasons("cache-miss", |v| {
        for step in v["steps"].as_array_mut().unwrap() {
            change(&mut step["picture"][name]);
        }
    });
    // One step says it as well as another.
    found.retain(|reason| reason.starts_with("step 2: "));
    found
}

#[test]
fn an_animation_without_code_has_no_lines_and_few_steps() {
    let miss = |change: fn(&mut Json)| reasons("cache-miss", change);
    assert_eq!(miss(|_| ()), [""; 0]);
    assert_eq!(
        miss(|v| v["steps"][0]["lines"] = json!([1])),
        ["step 1: lines has 1, and there is no code"]
    );
    assert_eq!(
        miss(|v| {
            let step = v["steps"][0].clone();
            v["steps"] = json!(vec![step; 13]);
        }),
        ["steps: 13 steps, expected 2 to 12"]
    );
    assert_eq!(
        miss(|v| v["steps"][0]["say"] = json!("A **miss")),
        ["step 1: say has a ** that is not closed"]
    );
    // Two stars in code are a power.
    assert_eq!(miss(|v| v["steps"][0]["say"] = json!("`2 ** 3`")), [""; 0]);
}

#[test]
fn what_a_scene_draws_over_something_else_is_found_in_each_layout() {
    assert_eq!(
        scene("wide", |l| l["places"]["cache"]["y"] = json!(150)),
        [
            "step 2: wide: the drawing of `db` is over the drawing of `cache`",
            "step 2: wide: the drawing of `db` is over the text of `cache`",
            "step 2: wide: the text of `db` is over the text of `cache`",
        ]
    );
    assert_eq!(
        scene("narrow", |l| l["places"]["app"]["x"] = json!(10)),
        [
            "step 2: narrow: the drawing of `app` leaves the scene",
            "step 2: narrow: the text of `app` leaves the scene",
        ]
    );
    assert_eq!(
        scene("wide", |l| l["routes"]["ask"]["points"] =
            json!([{"x": 10, "y": 120}, {"x": 300, "y": 120}])),
        ["step 2: wide: the wire `ask` runs over the drawing of `app`"]
    );
    assert_eq!(
        scene("wide", |l| l["routes"]["ask"] = l["routes"]["read"].clone()),
        ["step 2: wide: the wires `ask` and `read` run on top of each other"]
    );
    assert_eq!(
        scene("narrow", |l| l["width"] = json!(700)),
        [
            "step 2: narrow: is 700 × 330; the width goes from 160 to 360 and the height from 40 to 480"
        ]
    );
    assert_eq!(
        scene("wide", |l| {
            l["places"].as_object_mut().unwrap().remove("db");
        }),
        ["step 2: wide: `db` has no place"]
    );
}

#[test]
fn what_a_scene_names_is_there() {
    let picture =
        |change: fn(&mut Json)| reasons("cache-miss", |v| change(&mut v["steps"][1]["picture"]));
    assert_eq!(
        picture(|p| p["marks"] = json!({"asks": "now"})),
        ["step 2: marks names `asks`, which is not in the picture"]
    );
    assert_eq!(
        picture(|p| p["hidden"] = json!(["ask"])),
        ["step 2: a move goes along `ask`, which is hidden"]
    );
    assert_eq!(
        picture(|p| p["filled"] = json!({"cache": 4})),
        ["step 2: `cache` has 4 slots filled of 3"]
    );
    assert!(picture(|p| p["parts"][0]["icon"] = json!("robot"))[0].contains("unknown variant"));
    let times = |c: usize, change: fn(&mut Json)| {
        reasons("read-times", |v| {
            change(&mut v["columns"][c]["pictures"][0])
        })
    };
    assert_eq!(
        times(0, |p| p["bars"][1]["value"] = json!(-1)),
        ["column 1, picture 1: the bar `Cache` is below 0"]
    );
    assert_eq!(
        times(1, |p| p["rows"][0] = json!(["feed"])),
        ["column 2, picture 1: a row has not 2 cells, as `cols` has"]
    );
    assert_eq!(
        times(1, |p| p["focus"] = json!(2)),
        ["column 2, picture 1: focus is no column"]
    );
}

/// What is wrong with the list being reversed when its step `step`, from 0, has these edges.
fn linked(step: usize, edges: &[(&str, &str)]) -> Vec<String> {
    reasons("reverse-list", |v| {
        let picture = &mut v["steps"][step]["picture"];
        picture["edges"] = edges
            .iter()
            .map(|(from, to)| json!({"from": from, "to": to}))
            .collect();
        picture["marks"] = json!({});
    })
}

#[test]
fn the_links_of_an_animation_change_and_its_nodes_do_not() {
    // As recorded, a link turns around, and later steps have other edges than the first.
    let steps = fixture("reverse-list")["steps"].as_array().unwrap().clone();
    let first = &steps[0]["picture"]["edges"];
    assert!(steps.iter().any(|step| &step["picture"]["edges"] != first));

    assert_eq!(linked(2, &[]), [""; 0]);
    // Two links may go opposite ways, and one may skip over a node of its row.
    assert_eq!(linked(2, &[("1", "2"), ("2", "1"), ("1", "4")]), [""; 0]);
    assert_eq!(
        linked(2, &[("1", "2"), ("1", "2")]),
        ["step 3: two edges go from `1` to `2`"]
    );
    assert_eq!(
        linked(2, &[("1", "1")]),
        ["step 3: the edge `1-1` joins a node to itself"]
    );
    assert_eq!(
        linked(2, &[("1", "9")]),
        ["step 3: the edge `1-9` joins a node that is not there"]
    );

    let moved = [
        "step 3: its picture has not the same kind, `nodes` and `directed`, with or without \
         `calls` as step 1's, so the drawing would jump",
    ];
    let third =
        |change: fn(&mut Json)| reasons("reverse-list", |v| change(&mut v["steps"][2]["picture"]));
    assert_eq!(third(|p| p["nodes"][3]["x"] = json!(4)), moved);
    assert_eq!(third(|p| p["directed"] = json!(false)), moved);
}

#[test]
fn a_link_may_not_leave_its_row_almost_level() {
    // The last node goes under the others, one row down.
    let under = |x: u32| {
        reasons("reverse-list", |v| {
            for step in v["steps"].as_array_mut().unwrap() {
                let picture = &mut step["picture"];
                picture["nodes"][3]["x"] = json!(x);
                picture["nodes"][3]["y"] = json!(1);
                picture["edges"] = json!([{"from": "4", "to": "1"}]);
                picture["marks"] = json!({});
            }
        })
    };
    assert_eq!(under(1), [""; 0]);
    // Three columns along, it passes `2` when it has risen by a third of a row.
    assert_eq!(
        under(3).first().unwrap(),
        "step 1: the edge `4-1` runs over the node `2`; move one of them"
    );
}

#[test]
fn visuals_are_found_and_replaced_as_markdown_reads_them() {
    let markdown = "Text ![in a line](a.json).\n\n![The *tall* `tree`](./visuals/b.json)\n\n\
                    ```\n![no](code.json)\n```\n\n![c](c.png)\n\n> ![q](q.json)\n\n  ![last](d.json)";
    let found: Vec<(String, String, bool)> = visual_references(markdown)
        .into_iter()
        .map(|one| (one.path, one.label, one.alone))
        .collect();
    let of = |path: &str, label: &str, alone| (path.to_owned(), label.to_owned(), alone);
    assert_eq!(
        found,
        [
            of("a.json", "in a line", false),
            of("./visuals/b.json", "The tall tree", true),
            of("q.json", "q", false),
            of("d.json", "last", true),
        ]
    );
    assert_eq!(
        replace_visuals(markdown, |one| format!("<{}>", one.label)),
        "Text ![in a line](a.json).\n\n<The tall tree>\n\n```\n![no](code.json)\n```\n\n\
         ![c](c.png)\n\n> ![q](q.json)\n\n  <last>"
    );
}

/// Any JSON, biased towards the names and the values the format knows.
fn any_json() -> impl Strategy<Value = Json> {
    let leaf = prop_oneof![
        Just(Json::Null),
        any::<bool>().prop_map(Json::from),
        (-2i64..20).prop_map(Json::from),
        Just(json!(1e300)),
        "(now|done|0|1|0,1|a|a-b|array|row|table|graph|scene|bars|records|ring|curves|plot|matrix|×|passed|app|ask|cache|`|\\*\\*|é\n)".prop_map(Json::from),
    ];
    let key = "(steps|columns|code|say|lines|facts|picture|pictures|kind|cells|window|first|last|\
                pointers|marks|nodes|edges|id|text|x|y|from|to|rows|cols|names|0|a|\
                parts|wires|wide|narrow|places|routes|points|moves|along|bars|focus|notes|\
                size|at|keys|arcs|gone|hidden|title|note|\
                across|up|lines|most|plot|groups|group|areas|label|big|dashed|closed|arrow|equal|\
                matrix|grids|signs|shade|window|row|col|key|low|high|broken)";
    leaf.prop_recursive(5, 40, 5, move |inner| {
        prop_oneof![
            prop::collection::vec(inner.clone(), 0..5).prop_map(Json::from),
            prop::collection::btree_map(key, inner, 0..5)
                .prop_map(|map| Json::Object(map.into_iter().collect())),
        ]
    })
}

/// Every place in `json`, as a path of keys and indices.
fn places(json: &Json, at: &str, found: &mut Vec<String>) {
    found.push(at.to_owned());
    match json {
        Json::Array(items) => {
            for (i, item) in items.iter().enumerate() {
                places(item, &format!("{at}/{i}"), found);
            }
        }
        Json::Object(fields) => {
            for (name, item) in fields {
                places(item, &format!("{at}/{name}"), found);
            }
        }
        _ => {}
    }
}

proptest! {
    /// Whatever is put anywhere in a visual, reading it gives the visual or reasons, never a panic.
    /// What is read is written and read back as itself.
    #[test]
    fn any_change_is_judged(
        which in any::<prop::sample::Index>(),
        place in any::<prop::sample::Index>(),
        value in any_json(),
    ) {
        let files = fixtures();
        let mut json: Json = serde_json::from_str(&which.get(&files).1).unwrap();
        let mut all = Vec::new();
        places(&json, "", &mut all);
        *json.pointer_mut(place.get(&all)).unwrap() = value;
        match Visual::parse(&json.to_string()) {
            Ok(visual) => {
                let written = serde_json::to_string(&visual).unwrap();
                prop_assert_eq!(Visual::parse(&written), Ok(visual));
            }
            Err(reasons) => prop_assert!(!reasons.is_empty()),
        }
    }

    /// The edges of a later step are checked as those of the first are.
    #[test]
    fn every_step_has_its_edges_checked(
        step in 1usize..14,
        edges in prop::collection::vec(("[1-5]", "[1-5]"), 0..6),
    ) {
        let edges: Vec<(&str, &str)> =
            edges.iter().map(|(a, b)| (a.as_str(), b.as_str())).collect();
        let without = |at: usize| -> Vec<String> {
            let prefix = format!("step {}: ", at + 1);
            linked(at, &edges)
                .iter()
                .map(|reason| reason.strip_prefix(&prefix).unwrap().to_owned())
                .collect()
        };
        prop_assert_eq!(without(step), without(0));
    }

    /// Whatever the Markdown, the visuals found are those replaced, and the rest is kept.
    #[test]
    fn replacing_keeps_the_rest(text in "(!\\[|\\]\\(|\\)|a.json|b.png|`|\n|> |- |x| |é){0,30}") {
        prop_assert_eq!(replace_visuals(&text, |_| String::new()).len() <= text.len(), true);
        let alone = visual_references(&text).iter().filter(|one| one.alone).count();
        let mut seen = 0;
        replace_visuals(&text, |_| { seen += 1; String::new() });
        prop_assert_eq!(seen, alone);
    }
}
