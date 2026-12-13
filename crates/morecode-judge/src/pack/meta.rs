//! `problems/<slug>/meta.toml`: what a problem is called, how it is called, and how it is judged.

use serde::{Deserialize, Serialize};

use super::design::{CONSTRUCTOR, Design, RoundTrip};
use super::types::{ReturnType, ValueType};

/// The contents of a problem's `meta.toml`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Meta {
    /// The display title, e.g. `Two Sum`.
    pub title: String,
    /// How hard the problem is.
    pub difficulty: Difficulty,
    /// Topic names, in the pack's vocabulary (the starter pack uses NeetCode's roadmap names),
    /// each once. The first is the problem's main topic; the others follow.
    #[serde(default)]
    pub topics: Vec<String>,
    /// A link to a video walkthrough, shown as a link; never fetched.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub video: Option<String>,
    /// The case numbers (`tests/NNN.json`) shown as examples. Empty means the first three.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub examples: Vec<u32>,
    /// The method the user writes. For a design problem, the class's constructor (`__init__`);
    /// for a round trip, the encoding method.
    pub signature: Signature,
    /// How an output is compared with the expected one. Defaults to `exact`.
    #[serde(default)]
    pub checker: Checker,
    /// Time and memory limits. Every field has a default.
    #[serde(default)]
    pub limits: Limits,
    /// A design problem: the methods its cases call on one instance of the class, after the
    /// constructor that `signature` describes.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub design: Option<Design>,
    /// A round trip: the method that decodes what `signature`'s method encodes.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub round_trip: Option<RoundTrip>,
}

impl Meta {
    /// Parses `meta.toml` text. Unknown keys are an error, so a typo does not pass silently.
    pub fn parse(text: &str) -> Result<Meta, toml::de::Error> {
        toml::from_str(text)
    }

    /// Writes this as `meta.toml` text that [`Meta::parse`] reads back equal.
    pub fn to_toml(&self) -> String {
        toml::to_string(self).expect("a Meta always serialises to TOML")
    }

    /// The type of a case's `expected` value: the in-place argument's type for `in-place`, the
    /// return type otherwise, and the one parameter's type for a round trip. `None` for `custom`,
    /// whose `expected` is any JSON given to `check.py` as is, for a design problem, whose
    /// `expected` is a list with each call's result ([`Design::decode_results`]), and when the type
    /// is missing because the meta is invalid.
    pub fn expected_type(&self) -> Option<&ValueType> {
        if self.design.is_some() {
            return None;
        }
        if self.round_trip.is_some() {
            return match self.signature.params.as_slice() {
                [param] => Some(&param.ty),
                _ => None,
            };
        }
        match &self.checker {
            Checker::Custom => None,
            Checker::InPlace { arg } => self.signature.param(arg).map(|p| &p.ty),
            _ => self.signature.returns.value(),
        }
    }

    /// Every rule this meta breaks on its own, as reasons; empty when it is valid.
    ///
    /// Rules that need the rest of the problem (case numbers in `examples`, `check.py`) are
    /// checked by [`validate`](super::validate).
    pub fn errors(&self) -> Vec<String> {
        let mut errors = Vec::new();
        let sig = &self.signature;
        if self.title.trim().is_empty() {
            errors.push("title is empty".to_owned());
        }
        for (i, topic) in self.topics.iter().enumerate() {
            if topic.trim().is_empty() {
                errors.push("a topic is empty".to_owned());
            } else if self.topics[..i].contains(topic) {
                errors.push(format!("topic `{topic}` is listed twice"));
            }
        }
        if let Some(url) = &self.video
            && !(url.starts_with("https://") || url.starts_with("http://"))
        {
            errors.push(format!("video `{url}` is not an http(s) URL"));
        }
        for (what, name) in [("class", &sig.class), ("method", &sig.method)] {
            if !is_identifier(name) {
                errors.push(format!(
                    "signature {what} `{name}` is not a Python identifier"
                ));
            }
        }
        params_errors(&sig.params, &mut errors);
        if self.design.is_some() || self.round_trip.is_some() {
            self.class_errors(&mut errors);
        }
        errors.extend(sig.node_errors());
        // What the checker compares: the return value, or a round trip's decoded value. A design
        // problem's results are checked by `class_errors`.
        let decoded;
        let returns = match (&self.round_trip, sig.params.as_slice()) {
            (Some(_), [param]) => {
                decoded = ReturnType::Value(param.ty.clone());
                &decoded
            }
            _ => &sig.returns,
        };
        let skip_checker =
            self.design.is_some() || (self.round_trip.is_some() && sig.params.len() != 1);
        match &self.checker {
            _ if skip_checker => {}
            Checker::Exact => {}
            Checker::Unordered => {
                if returns.value().and_then(ValueType::list_item).is_none() {
                    errors.push(format!(
                        "checker `unordered` needs a list return, not {returns}"
                    ));
                }
            }
            Checker::UnorderedNested => {
                let nested = returns
                    .value()
                    .and_then(ValueType::list_item)
                    .and_then(ValueType::list_item);
                if nested.is_none() {
                    errors.push(format!(
                        "checker `unordered-nested` needs a list[list[T]] return, not {returns}"
                    ));
                }
            }
            Checker::Float {
                tolerance,
                relative: _,
            } => {
                if !(tolerance.is_finite() && *tolerance > 0.0) {
                    errors.push(format!(
                        "float tolerance {tolerance} is not a positive number"
                    ));
                }
                if !returns.value().is_some_and(ValueType::contains_float) {
                    errors.push(format!(
                        "checker `float` needs a float return, not {returns}"
                    ));
                }
            }
            Checker::InPlace { arg } => {
                if sig.param(arg).is_none() {
                    errors.push(format!(
                        "checker `in-place` names `{arg}`, which is not a parameter"
                    ));
                }
                if *returns != ReturnType::None {
                    errors.push(format!(
                        "checker `in-place` needs a None return, not {returns}"
                    ));
                }
            }
            Checker::Custom => {}
        }
        if !skip_checker
            && *returns == ReturnType::None
            && !matches!(self.checker, Checker::InPlace { .. } | Checker::Custom)
        {
            errors.push(format!(
                "a None return needs the `in-place` or `custom` checker, not `{}`",
                self.checker.kind()
            ));
        }
        let limits = &self.limits;
        if !(limits.time_factor.is_finite() && limits.time_factor > 0.0) {
            errors.push(format!(
                "time_factor {} is not a positive number",
                limits.time_factor
            ));
        }
        if limits.memory_mb == 0 {
            errors.push("memory_mb is 0".to_owned());
        }
        errors
    }

    /// The rules of a design problem (`[design]`) and of a round trip (`[round_trip]`).
    fn class_errors(&self, errors: &mut Vec<String>) {
        let sig = &self.signature;
        // The harness checks node identity only for a single method's arguments and return, so a
        // design problem or a round trip refuses the types that carry it, wherever they are.
        let kind = if self.design.is_some() {
            "a design problem"
        } else {
            "a round trip"
        };
        let methods = self.design.iter().flat_map(|d| &d.methods);
        let typed = sig
            .params
            .iter()
            .map(|p| (format!("parameter `{}`", p.name), &p.ty))
            .chain(sig.returns.value().map(|ty| ("the return".to_owned(), ty)))
            .chain(methods.flat_map(|m| {
                m.params
                    .iter()
                    .map(|p| (format!("parameter `{}` of `{}`", p.name, m.name), &p.ty))
                    .chain(
                        m.returns
                            .value()
                            .map(|ty| (format!("the return of `{}`", m.name), ty)),
                    )
            }));
        for (what, ty) in typed {
            if ty.carries_identity() {
                errors.push(format!(
                    "{what} is `{ty}`, which carries node identity: {kind} takes ListNode and \
                     TreeNode, not CyclicListNode, RandomListNode, GraphNode or TreeNode in <param>"
                ));
            }
        }
        if let Some(design) = &self.design {
            if self.round_trip.is_some() {
                errors.push("a problem has `[design]` or `[round_trip]`, not both".to_owned());
            }
            if sig.method != CONSTRUCTOR || sig.returns != ReturnType::None {
                errors.push(format!(
                    "a design problem's signature is its constructor: method = \"{CONSTRUCTOR}\" \
                     and returns = \"None\", not `{}` returning {}",
                    sig.method, sig.returns
                ));
            }
            if design.methods.is_empty() {
                errors.push("design has no methods".to_owned());
            }
            for (i, method) in design.methods.iter().enumerate() {
                let name = &method.name;
                if !is_identifier(name) || name.starts_with("__") {
                    errors.push(format!(
                        "design method `{name}` is not a Python identifier for a plain method"
                    ));
                }
                if design.methods[..i].iter().any(|m| m.name == *name) {
                    errors.push(format!("design method `{name}` appears twice"));
                }
                params_errors(&method.params, errors);
            }
            match &self.checker {
                Checker::Exact => {}
                Checker::Float { tolerance, .. } => {
                    if !(tolerance.is_finite() && *tolerance > 0.0) {
                        errors.push(format!(
                            "float tolerance {tolerance} is not a positive number"
                        ));
                    }
                    let any_float = design
                        .methods
                        .iter()
                        .any(|m| m.returns.value().is_some_and(ValueType::contains_float));
                    if !any_float {
                        errors.push(
                            "checker `float` needs a design method that returns a float".to_owned(),
                        );
                    }
                }
                other => errors.push(format!(
                    "checker `{}` does not fit a design problem, which takes `exact` or `float`",
                    other.kind()
                )),
            }
        }
        if let Some(round_trip) = &self.round_trip {
            if sig.params.len() != 1 {
                errors.push(format!(
                    "a round trip's signature is its encoding method, which takes one \
                     parameter, not {}",
                    sig.params.len()
                ));
            }
            if sig.returns == ReturnType::None {
                errors.push(
                    "a round trip's encoding method must return what it encodes to, not None"
                        .to_owned(),
                );
            }
            let decode = &round_trip.decode;
            if !is_identifier(decode) || decode.starts_with("__") {
                errors.push(format!(
                    "round_trip decode `{decode}` is not a Python identifier for a plain method"
                ));
            } else if *decode == sig.method {
                errors.push(format!(
                    "round_trip decode `{decode}` is the encoding method; name the other one"
                ));
            }
            if matches!(self.checker, Checker::InPlace { .. } | Checker::Custom) {
                errors.push(format!(
                    "checker `{}` does not fit a round trip, which compares the decoded value",
                    self.checker.kind()
                ));
            }
        }
    }
}

/// The rules every parameter list follows: usable names, each once.
fn params_errors(params: &[Param], errors: &mut Vec<String>) {
    for (i, param) in params.iter().enumerate() {
        if !is_identifier(&param.name) || param.name == "self" {
            errors.push(format!(
                "parameter `{}` is not a usable Python name",
                param.name
            ));
        }
        if params[..i].iter().any(|p| p.name == param.name) {
            errors.push(format!("parameter `{}` appears twice", param.name));
        }
    }
}

/// How hard a problem is.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
pub enum Difficulty {
    /// `Easy`.
    Easy,
    /// `Medium`.
    Medium,
    /// `Hard`.
    Hard,
}

/// The method the user writes: `class <class>: def <method>(self, <params>) -> <returns>`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Signature {
    /// The class name. Defaults to `Solution`.
    #[serde(default = "default_class")]
    pub class: String,
    /// The method name, as Python writes it (`twoSum`).
    pub method: String,
    /// The parameters after `self`, in order. A case's `args` has one value per parameter.
    pub params: Vec<Param>,
    /// The return type; `None` for an in-place method.
    pub returns: ReturnType,
}

impl Signature {
    /// The parameter with this name.
    pub fn param(&self, name: &str) -> Option<&Param> {
        self.params.iter().find(|p| p.name == name)
    }

    /// The types of the parameters, then the returned one (unless it is `None`).
    pub fn types(&self) -> impl Iterator<Item = &ValueType> {
        self.params
            .iter()
            .map(|p| &p.ty)
            .chain(self.returns.value())
    }

    /// What is wrong with the node types of this signature: a `TreeNode in <param>` whose
    /// `<param>` is not a `TreeNode` parameter, and both `RandomListNode` and `GraphNode`, which
    /// are both `Node` to the solution.
    fn node_errors(&self) -> Vec<String> {
        let mut errors = Vec::new();
        let named = self
            .params
            .iter()
            .map(|p| (format!("parameter `{}`", p.name), &p.ty))
            .chain(self.returns.value().map(|ty| ("the return".to_owned(), ty)));
        for (what, ty) in named {
            if let Some(tree) = ty.node_in()
                && self.param(tree).is_none_or(|p| p.ty != ValueType::TreeNode)
            {
                errors.push(format!(
                    "{what} is `{ty}`, but `{tree}` is not a TreeNode parameter"
                ));
            }
        }
        let uses = |node: ValueType| self.types().any(|ty| ty.contains(&node));
        if uses(ValueType::RandomListNode) && uses(ValueType::GraphNode) {
            errors.push(
                "a signature cannot use both RandomListNode and GraphNode: both are the class \
                 `Node` to the solution"
                    .to_owned(),
            );
        }
        errors
    }
}

fn default_class() -> String {
    "Solution".to_owned()
}

/// One parameter of the method.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Param {
    /// The parameter's name.
    pub name: String,
    /// The parameter's type.
    #[serde(rename = "type")]
    pub ty: ValueType,
}

/// How an output is compared with the expected value. Written as a `[checker]` table whose `kind`
/// is one of `exact`, `unordered`, `unordered-nested`, `float`, `in-place` or `custom`.
///
/// Each kind takes only its own keys: `tolerance` and `relative` belong to `float`, `arg` to
/// `in-place`, and any other key is an error.
#[derive(Debug, Clone, PartialEq, Default, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "kebab-case", try_from = "RawChecker")]
pub enum Checker {
    /// Equal as JSON values.
    #[default]
    Exact,
    /// The same multiset of top-level items, in any order.
    Unordered,
    /// Each inner list sorted, then the same multiset of inner lists.
    UnorderedNested,
    /// Floats equal within a tolerance, everything else exact.
    Float {
        /// The allowed difference. Defaults to `1e-5`.
        tolerance: f64,
        /// `false` (default): `|output - expected| <= tolerance`.
        /// `true`: `|output - expected| <= tolerance * |expected|`.
        relative: bool,
    },
    /// The method returns `None`; the named argument, after the call, is compared exactly with
    /// `expected`.
    InPlace {
        /// The parameter that the method changes.
        arg: String,
    },
    /// The problem's `check.py` decides.
    Custom,
}

impl Checker {
    /// The `kind` string, as written in `meta.toml`.
    pub fn kind(&self) -> &'static str {
        match self {
            Checker::Exact => "exact",
            Checker::Unordered => "unordered",
            Checker::UnorderedNested => "unordered-nested",
            Checker::Float { .. } => "float",
            Checker::InPlace { .. } => "in-place",
            Checker::Custom => "custom",
        }
    }
}

/// A `[checker]` table as written, before its keys are matched to its kind. Serde's
/// `deny_unknown_fields` does not reach the unit variants of an internally tagged enum, so
/// [`Checker`] is read through this flat struct instead.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct RawChecker {
    kind: String,
    tolerance: Option<f64>,
    relative: Option<bool>,
    arg: Option<String>,
}

impl TryFrom<RawChecker> for Checker {
    type Error = String;

    fn try_from(raw: RawChecker) -> Result<Self, Self::Error> {
        let RawChecker {
            kind,
            tolerance,
            relative,
            arg,
        } = raw;
        let checker = match kind.as_str() {
            "exact" => Checker::Exact,
            "unordered" => Checker::Unordered,
            "unordered-nested" => Checker::UnorderedNested,
            "float" => Checker::Float {
                tolerance: tolerance.unwrap_or(DEFAULT_TOLERANCE),
                relative: relative.unwrap_or(false),
            },
            "in-place" => Checker::InPlace {
                arg: arg
                    .clone()
                    .ok_or("checker `in-place` needs `arg`, the parameter it changes")?,
            },
            "custom" => Checker::Custom,
            other => {
                return Err(format!(
                    "unknown checker kind `{other}` (expected exact, unordered, \
                     unordered-nested, float, in-place or custom)"
                ));
            }
        };
        let stray = [
            ("tolerance", tolerance.is_some(), "float"),
            ("relative", relative.is_some(), "float"),
            ("arg", arg.is_some(), "in-place"),
        ]
        .into_iter()
        .find(|&(_, present, owner)| present && owner != kind);
        match stray {
            Some((key, _, owner)) => Err(format!(
                "checker `{kind}` takes no `{key}` (only `{owner}` does)"
            )),
            None => Ok(checker),
        }
    }
}

/// The tolerance of the `float` checker when `meta.toml` gives none.
pub const DEFAULT_TOLERANCE: f64 = 1e-5;

/// Time and memory limits for one run.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Limits {
    /// How many times the reference solution's CPU time a solution may take before it is too slow
    /// (D7). Defaults to [`TIME_FACTOR`](crate::comparison::TIME_FACTOR).
    #[serde(default = "default_time_factor")]
    pub time_factor: f64,
    /// The memory limit in MiB. Defaults to `256`.
    #[serde(default = "default_memory_mb")]
    pub memory_mb: u32,
    /// How much more memory than the reference solution a solution may use, in MiB, before it is
    /// too much. Defaults to [`EXTRA_MEMORY_MB`](crate::comparison::EXTRA_MEMORY_MB).
    #[serde(default = "default_extra_memory_mb")]
    pub extra_memory_mb: u32,
}

impl Default for Limits {
    fn default() -> Self {
        Limits {
            time_factor: default_time_factor(),
            memory_mb: default_memory_mb(),
            extra_memory_mb: default_extra_memory_mb(),
        }
    }
}

fn default_time_factor() -> f64 {
    crate::comparison::TIME_FACTOR
}

fn default_memory_mb() -> u32 {
    256
}

fn default_extra_memory_mb() -> u32 {
    crate::comparison::EXTRA_MEMORY_MB
}

const PYTHON_KEYWORDS: &[&str] = &[
    "False", "None", "True", "and", "as", "assert", "async", "await", "break", "class", "continue",
    "def", "del", "elif", "else", "except", "finally", "for", "from", "global", "if", "import",
    "in", "is", "lambda", "nonlocal", "not", "or", "pass", "raise", "return", "try", "while",
    "with", "yield",
];

/// Whether `name` is an ASCII Python identifier that is not a keyword.
pub(crate) fn is_identifier(name: &str) -> bool {
    let mut chars = name.chars();
    chars
        .next()
        .is_some_and(|c| c.is_ascii_alphabetic() || c == '_')
        && chars.all(|c| c.is_ascii_alphanumeric() || c == '_')
        && !PYTHON_KEYWORDS.contains(&name)
}

#[cfg(test)]
mod tests {
    use super::*;

    const TWO_SUM: &str = r#"
title = "Two Sum"
difficulty = "Easy"
topics = ["Arrays & Hashing"]

[signature]
method = "twoSum"
returns = "list[int]"
params = [
  { name = "nums", type = "list[int]" },
  { name = "target", type = "int" },
]

[checker]
kind = "unordered"
"#;

    #[test]
    fn parses_with_defaults() {
        let meta = Meta::parse(TWO_SUM).unwrap();
        assert_eq!(meta.signature.class, "Solution");
        assert_eq!(meta.signature.params[1].ty, ValueType::Int);
        assert_eq!(meta.checker, Checker::Unordered);
        assert_eq!(meta.limits, Limits::default());
        assert!(meta.errors().is_empty(), "{:?}", meta.errors());
        assert_eq!(Meta::parse(&meta.to_toml()).unwrap(), meta);
    }

    #[test]
    fn float_checker_defaults_its_tolerance() {
        let text = TWO_SUM
            .replace(r#"kind = "unordered""#, r#"kind = "float""#)
            .replace(r#"returns = "list[int]""#, r#"returns = "float""#);
        let meta = Meta::parse(&text).unwrap();
        assert_eq!(
            meta.checker,
            Checker::Float {
                tolerance: DEFAULT_TOLERANCE,
                relative: false
            }
        );
    }

    #[test]
    fn unknown_type_and_unknown_key_are_parse_errors() {
        let err =
            Meta::parse(&TWO_SUM.replace("list[int]\" },", "list[integer]\" },")).unwrap_err();
        assert!(
            err.message().contains("unknown type `list[integer]`"),
            "{err}"
        );
        let err = Meta::parse(&format!("{TWO_SUM}\n[limits]\ntime = 2\n")).unwrap_err();
        assert!(err.message().contains("unknown field `time`"), "{err}");
    }

    #[test]
    fn every_checker_kind_refuses_a_key_it_does_not_take() {
        for (checker, wanted) in [
            (
                "kind = \"exact\"\ntolerance = 0.5",
                "checker `exact` takes no `tolerance`",
            ),
            ("kind = \"unordered\"\nbogus = 1", "unknown field `bogus`"),
            (
                "kind = \"unordered-nested\"\nrelative = true",
                "checker `unordered-nested` takes no `relative`",
            ),
            (
                "kind = \"float\"\narg = \"nums\"",
                "checker `float` takes no `arg`",
            ),
            (
                "kind = \"in-place\"\narg = \"nums\"\ntolerance = 1.0",
                "checker `in-place` takes no `tolerance`",
            ),
            (
                "kind = \"custom\"\narg = \"nums\"",
                "checker `custom` takes no `arg`",
            ),
            ("kind = \"in-place\"", "checker `in-place` needs `arg`"),
            ("kind = \"fuzzy\"", "unknown checker kind `fuzzy`"),
        ] {
            let text = TWO_SUM.replace("kind = \"unordered\"", checker);
            let err = Meta::parse(&text).unwrap_err();
            assert!(err.message().contains(wanted), "{checker:?}: {err}");
        }
        // Each kind still reads with its own keys.
        let text = TWO_SUM.replace(
            "kind = \"unordered\"",
            "kind = \"float\"\ntolerance = 0.5\nrelative = true",
        );
        assert_eq!(
            Meta::parse(&text).unwrap().checker,
            Checker::Float {
                tolerance: 0.5,
                relative: true
            }
        );
    }

    #[test]
    fn custom_allows_any_return_including_none() {
        for returns in ["None", "int", "list[list[str]]", "TreeNode"] {
            let text = TWO_SUM
                .replace("kind = \"unordered\"", "kind = \"custom\"")
                .replace(
                    "returns = \"list[int]\"",
                    &format!("returns = \"{returns}\""),
                );
            let meta = Meta::parse(&text).unwrap();
            assert!(meta.errors().is_empty(), "{returns}: {:?}", meta.errors());
            assert_eq!(meta.expected_type(), None);
        }
    }

    #[test]
    fn errors_name_each_broken_rule() {
        let text = TWO_SUM
            .replace(
                r#"kind = "unordered""#,
                "kind = \"in-place\"\narg = \"numbers\"",
            )
            .replace(r#"name = "target""#, r#"name = "nums""#);
        let errors = Meta::parse(&text).unwrap().errors();
        assert!(
            errors.contains(&"parameter `nums` appears twice".to_owned()),
            "{errors:?}"
        );
        assert!(
            errors.contains(
                &"checker `in-place` names `numbers`, which is not a parameter".to_owned()
            ),
            "{errors:?}"
        );
        assert!(
            errors.contains(&"checker `in-place` needs a None return, not list[int]".to_owned()),
            "{errors:?}"
        );
    }

    #[test]
    fn topics_keep_their_order_and_each_is_named_once() {
        let with = |topics: &str| {
            Meta::parse(&TWO_SUM.replace(r#"["Arrays & Hashing"]"#, topics)).unwrap()
        };
        let meta = with(r#"["Two Pointers", "Arrays & Hashing"]"#);
        assert_eq!(meta.topics, ["Two Pointers", "Arrays & Hashing"]);
        assert_eq!(meta.errors(), Vec::<String>::new());
        assert_eq!(
            with(r#"["Trees", "Stack", "Trees"]"#).errors(),
            ["topic `Trees` is listed twice"]
        );
    }

    #[test]
    fn node_types_name_what_they_need() {
        let text = TWO_SUM
            .replace("kind = \"unordered\"", "kind = \"exact\"")
            .replace(
                r#"returns = "list[int]""#,
                r#"returns = "TreeNode in nums""#,
            )
            .replace(
                r#"{ name = "target", type = "int" },"#,
                r#"{ name = "p", type = "TreeNode in root" }, { name = "g", type = "GraphNode" },
                   { name = "r", type = "list[RandomListNode]" },"#,
            );
        let errors = Meta::parse(&text).unwrap().errors();
        assert_eq!(
            errors,
            [
                "parameter `p` is `TreeNode in root`, but `root` is not a TreeNode parameter",
                "the return is `TreeNode in nums`, but `nums` is not a TreeNode parameter",
                "a signature cannot use both RandomListNode and GraphNode: both are the class \
                 `Node` to the solution",
            ]
        );
        let lca = TWO_SUM
            .replace("kind = \"unordered\"", "kind = \"exact\"")
            .replace(
                r#"returns = "list[int]""#,
                r#"returns = "TreeNode in root""#,
            )
            .replace(
                r#"{ name = "nums", type = "list[int]" },"#,
                r#"{ name = "root", type = "TreeNode" },"#,
            )
            .replace(
                r#"{ name = "target", type = "int" },"#,
                r#"{ name = "p", type = "TreeNode in root" },"#,
            );
        let meta = Meta::parse(&lca).unwrap();
        assert!(meta.errors().is_empty(), "{:?}", meta.errors());
        assert_eq!(
            meta.expected_type(),
            Some(&ValueType::NodeIn("root".into()))
        );
    }

    #[test]
    fn design_problems_and_round_trips_refuse_node_identity() {
        let design = r#"
title = "Iterator"
difficulty = "Medium"

[signature]
class = "Iterator"
method = "__init__"
params = [{ name = "root", type = "TreeNode" }, { name = "start", type = "TreeNode in root" }]
returns = "None"

[design]
methods = [
  { name = "add", params = [{ name = "graph", type = "GraphNode" }], returns = "None" },
  { name = "chain", returns = "list[CyclicListNode]" },
  { name = "plain", params = [{ name = "head", type = "ListNode" }], returns = "TreeNode" },
]
"#;
        let errors = Meta::parse(design).unwrap().errors();
        let why = "which carries node identity: a design problem takes ListNode and TreeNode, not \
                   CyclicListNode, RandomListNode, GraphNode or TreeNode in <param>";
        assert_eq!(
            errors,
            [
                format!("parameter `start` is `TreeNode in root`, {why}"),
                format!("parameter `graph` of `add` is `GraphNode`, {why}"),
                format!("the return of `chain` is `list[CyclicListNode]`, {why}"),
            ]
        );
        let round_trip = r#"
title = "Codec"
difficulty = "Hard"

[signature]
class = "Codec"
method = "serialize"
params = [{ name = "head", type = "RandomListNode" }]
returns = "str"

[round_trip]
decode = "deserialize"
"#;
        assert_eq!(
            Meta::parse(round_trip).unwrap().errors(),
            [
                "parameter `head` is `RandomListNode`, which carries node identity: a round trip \
                 takes ListNode and TreeNode, not CyclicListNode, RandomListNode, GraphNode or \
                 TreeNode in <param>"
            ]
        );
        let tree = round_trip.replace("RandomListNode", "TreeNode");
        assert!(Meta::parse(&tree).unwrap().errors().is_empty());
    }

    #[test]
    fn identifiers() {
        assert!(is_identifier("twoSum"));
        assert!(is_identifier("_x1"));
        assert!(!is_identifier("1x"));
        assert!(!is_identifier("lambda"));
        assert!(!is_identifier("two-sum"));
        assert!(!is_identifier(""));
    }
}
