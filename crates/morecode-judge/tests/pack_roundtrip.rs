//! Property tests: `meta.toml` and case values survive a write and a read unchanged, and a case
//! value's other spellings read as its canonical form.

mod deep;
mod node_values;

use morecode_judge::pack::{
    Checker, Difficulty, Limits, Manifest, Meta, Param, ReturnType, Signature, Source, Subject,
    Value, ValueType,
};
use proptest::collection::vec;
use proptest::option;
use proptest::prelude::*;
use serde_json::Value as Json;

fn finite_f64() -> impl Strategy<Value = f64> {
    any::<f64>().prop_filter("JSON and TOML values here are finite", |x| x.is_finite())
}

/// Any string, control characters included (newlines, tabs, NUL, DEL…), which `any::<String>()`
/// never generates: TOML and JSON must escape them.
fn text() -> impl Strategy<Value = String> {
    vec(any::<char>(), 0..16).prop_map(String::from_iter)
}

/// Every signature type: the leaves and `list[T]` nested up to three deep.
fn value_type() -> impl Strategy<Value = ValueType> {
    prop_oneof![
        Just(ValueType::Int),
        Just(ValueType::Float),
        Just(ValueType::Bool),
        Just(ValueType::Str),
        Just(ValueType::ListNode),
        Just(ValueType::TreeNode),
        Just(ValueType::CyclicListNode),
        Just(ValueType::RandomListNode),
        Just(ValueType::GraphNode),
    ]
    .prop_recursive(3, 16, 1, |inner| inner.prop_map(ValueType::list))
}

/// A parameter's or the return's type: any value type, or `TreeNode in <param>`.
fn param_type() -> impl Strategy<Value = ValueType> {
    prop_oneof![
        4 => value_type(),
        1 => identifier().prop_map(ValueType::NodeIn),
    ]
}

/// Turns any sequence into a valid, canonical level-order tree: a present root, nothing past the
/// last open child slot, and no trailing `None`.
fn level_order(mut nodes: Vec<Option<i64>>) -> Vec<Option<i64>> {
    if let Some(root) = nodes.first_mut() {
        root.get_or_insert(0);
    }
    let mut open_slots = 1usize;
    let mut len = 0;
    for node in &nodes {
        if open_slots == 0 {
            break;
        }
        open_slots -= 1;
        if node.is_some() {
            open_slots += 2;
        }
        len += 1;
    }
    nodes.truncate(len);
    while let Some(None) = nodes.last() {
        nodes.pop();
    }
    nodes
}

fn value_of(ty: &ValueType) -> BoxedStrategy<Value> {
    match ty {
        ValueType::Int => any::<i64>().prop_map(Value::Int).boxed(),
        ValueType::Float => finite_f64().prop_map(Value::Float).boxed(),
        ValueType::Bool => any::<bool>().prop_map(Value::Bool).boxed(),
        ValueType::Str => text().prop_map(Value::Str).boxed(),
        ValueType::List(item) => vec(value_of(item), 0..4).prop_map(Value::List).boxed(),
        ValueType::ListNode => vec(any::<i64>(), 0..8).prop_map(Value::ListNode).boxed(),
        ValueType::TreeNode => vec(option::of(any::<i64>()), 0..24)
            .prop_map(|nodes| Value::TreeNode(level_order(nodes)))
            .boxed(),
        ValueType::CyclicListNode => node_values::cyclic_list(8).boxed(),
        ValueType::RandomListNode => node_values::random_list(8).boxed(),
        ValueType::GraphNode => node_values::graph(8).boxed(),
        // Read alone, a node of a tree is the value it is written as.
        ValueType::NodeIn(_) => any::<i64>().prop_map(Value::Int).boxed(),
    }
}

fn typed_value() -> impl Strategy<Value = (ValueType, Value)> {
    param_type().prop_flat_map(|ty| {
        let values = value_of(&ty);
        (Just(ty), values)
    })
}

/// Writes `json`, a canonical value of type `ty`, the other ways a pack author may: integral
/// floats as integers, and trees with `extra` trailing `null`s.
fn loosen(ty: &ValueType, json: &Json, extra: usize) -> Json {
    match (ty, json) {
        (ValueType::Float, Json::Number(n)) => match n.as_f64() {
            Some(x) if x.fract() == 0.0 && x.abs() < 9e15 => Json::from(x as i64),
            _ => json.clone(),
        },
        (ValueType::List(item), Json::Array(items)) => {
            Json::Array(items.iter().map(|j| loosen(item, j, extra)).collect())
        }
        (ValueType::TreeNode, Json::Array(nodes)) if !nodes.is_empty() => {
            let mut nodes = nodes.clone();
            nodes.extend(std::iter::repeat_n(Json::Null, extra));
            Json::Array(nodes)
        }
        // A list without a cycle, written as the object with `pos` -1.
        (ValueType::CyclicListNode, Json::Array(_)) => {
            serde_json::json!({ "values": json, "pos": -1 })
        }
        _ => json.clone(),
    }
}

/// Python's keywords, which the format refuses as a name (`pack::meta::is_identifier`).
const KEYWORDS: &[&str] = &[
    "False", "None", "True", "and", "as", "assert", "async", "await", "break", "class", "continue",
    "def", "del", "elif", "else", "except", "finally", "for", "from", "global", "if", "import",
    "in", "is", "lambda", "nonlocal", "not", "or", "pass", "raise", "return", "try", "while",
    "with", "yield",
];

fn identifier() -> impl Strategy<Value = String> {
    "[A-Za-z_][A-Za-z0-9_]{0,12}".prop_filter("a Python keyword, or `self`", |name| {
        name != "self" && !KEYWORDS.contains(&name.as_str())
    })
}

fn signature() -> impl Strategy<Value = Signature> {
    (
        identifier(),
        identifier(),
        vec((identifier(), param_type()), 0..5),
        option::of(param_type()),
    )
        .prop_map(|(class, method, params, returns)| Signature {
            class,
            method,
            params: params
                .into_iter()
                .map(|(name, ty)| Param { name, ty })
                .collect(),
            returns: returns.map_or(ReturnType::None, ReturnType::Value),
        })
}

fn checker() -> impl Strategy<Value = Checker> {
    prop_oneof![
        Just(Checker::Exact),
        Just(Checker::Unordered),
        Just(Checker::UnorderedNested),
        (finite_f64(), any::<bool>()).prop_map(|(tolerance, relative)| Checker::Float {
            tolerance,
            relative
        }),
        identifier().prop_map(|arg| Checker::InPlace { arg }),
        Just(Checker::Custom),
    ]
}

fn meta() -> impl Strategy<Value = Meta> {
    (
        text(),
        prop_oneof![
            Just(Difficulty::Easy),
            Just(Difficulty::Medium),
            Just(Difficulty::Hard)
        ],
        vec(text(), 0..4),
        option::of(text()),
        vec(any::<u32>(), 0..4),
        signature(),
        checker(),
        (finite_f64(), any::<u32>(), any::<u32>()),
    )
        .prop_map(
            |(title, difficulty, topics, video, examples, signature, checker, limits)| Meta {
                title,
                difficulty,
                topics,
                video,
                examples,
                signature,
                checker,
                limits: Limits {
                    time_factor: limits.0,
                    memory_mb: limits.1,
                    extra_memory_mb: limits.2,
                },
                // Design problems and round trips: `design_roundtrip.rs`.
                design: None,
                round_trip: None,
            },
        )
}

fn manifest() -> impl Strategy<Value = Manifest> {
    (
        any::<u32>(),
        (text(), text(), text()),
        vec(text(), 0..4),
        vec((text(), text(), text(), option::of(text())), 0..3),
        prop::sample::select(Subject::ALL.to_vec()),
    )
        .prop_map(
            |(format, (name, version, licence), problems, sources, subject)| Manifest {
                format,
                name,
                version,
                licence,
                subject,
                problems,
                sources: sources
                    .into_iter()
                    .map(|(name, url, licence, provides)| Source {
                        name,
                        url,
                        licence,
                        provides,
                    })
                    .collect(),
            },
        )
}

proptest! {
    #![proptest_config(deep::cases(512))]

    #[test]
    fn meta_toml_round_trips(meta in meta()) {
        let text = meta.to_toml();
        let parsed = Meta::parse(&text);
        prop_assert!(parsed.is_ok(), "{text}\n{parsed:?}");
        prop_assert_eq!(parsed.unwrap(), meta);
    }

    #[test]
    fn pack_toml_round_trips(manifest in manifest()) {
        let text = manifest.to_toml();
        let parsed = Manifest::parse(&text);
        prop_assert!(parsed.is_ok(), "{text}\n{parsed:?}");
        prop_assert_eq!(parsed.unwrap(), manifest);
    }

    #[test]
    fn other_spellings_read_as_the_canonical_value((ty, value) in typed_value(), extra in 1..4usize) {
        let canonical = value.encode();
        let loose = loosen(&ty, &canonical, extra);
        let decoded = Value::decode(&ty, &loose);
        prop_assert_eq!(decoded.as_ref(), Ok(&value), "{} as {}", loose, ty);
        prop_assert_eq!(decoded.unwrap().encode(), canonical);
    }

    #[test]
    fn case_values_round_trip_through_json((ty, value) in typed_value()) {
        let json = value.encode();
        let decoded = Value::decode(&ty, &json);
        prop_assert_eq!(decoded.as_ref(), Ok(&value), "{} as {}", json, ty);
        prop_assert_eq!(decoded.unwrap().encode(), json.clone());

        // Through the text of a case file too, which is where floats could lose bits.
        let text = serde_json::to_string(&json).unwrap();
        let reparsed: serde_json::Value = serde_json::from_str(&text).unwrap();
        prop_assert_eq!(Value::decode(&ty, &reparsed), Ok(value));
    }
}

#[test]
fn every_leaf_type_is_generated() {
    // The property above is only as good as its generator: make sure it reaches each leaf.
    use proptest::strategy::ValueTree;
    use proptest::test_runner::TestRunner;
    let mut runner = TestRunner::deterministic();
    let mut seen = std::collections::HashSet::new();
    for _ in 0..500 {
        let mut ty = value_type().new_tree(&mut runner).unwrap().current();
        while let ValueType::List(item) = ty {
            ty = *item;
        }
        seen.insert(ty.to_string());
    }
    assert_eq!(seen.len(), 9, "{seen:?}");
    let node_in = (0..100).any(|_| {
        matches!(
            param_type().new_tree(&mut runner).unwrap().current(),
            ValueType::NodeIn(_)
        )
    });
    assert!(node_in, "TreeNode in <param> is never generated");
}
