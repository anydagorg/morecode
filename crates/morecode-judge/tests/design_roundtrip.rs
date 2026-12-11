//! Property tests for design problems and round trips: a call sequence survives encoding and
//! decoding, a design case's other spellings read as its canonical form, and `meta.toml` with
//! `[design]` or `[round_trip]` survives a write and a read.

mod deep;
mod design_common;

use design_common::{call, design, finite_f64, params, value_of, value_type};
use morecode_judge::pack::{
    CALLS, CONSTRUCTOR, Case, Checker, Difficulty, Limits, Meta, Param, ReturnType, RoundTrip,
    Signature, Value, ValueType, encode_calls, encode_results,
};
use proptest::collection::vec;
use proptest::prelude::*;
use serde_json::Value as Json;

/// Writes canonical JSON of type `ty` as a pack author may: integral floats as integers, and
/// trees with trailing `null`s.
fn loosen(ty: &ValueType, json: &Json) -> Json {
    match (ty, json) {
        (ValueType::Float, Json::Number(n)) => match n.as_f64() {
            Some(x) if x.fract() == 0.0 && x.abs() < 9e15 => Json::from(x as i64),
            _ => json.clone(),
        },
        (ValueType::List(item), Json::Array(items)) => {
            Json::Array(items.iter().map(|j| loosen(item, j)).collect())
        }
        (ValueType::TreeNode, Json::Array(nodes)) if !nodes.is_empty() => {
            let mut nodes = nodes.clone();
            nodes.push(Json::Null);
            Json::Array(nodes)
        }
        _ => json.clone(),
    }
}

/// A design problem's meta, and a case of it: constructor arguments, calls and results.
fn design_case() -> impl Strategy<
    Value = (
        Meta,
        Vec<Value>,
        Vec<morecode_judge::pack::Call>,
        Vec<Option<Value>>,
    ),
> {
    (design(), params(0..3)).prop_flat_map(|(design, init)| {
        let init_values: Vec<BoxedStrategy<Value>> = init.iter().map(|p| value_of(&p.ty)).collect();
        let calls = vec(call(&design), 0..8);
        let meta = Meta::parse(&format!(
            "title = \"T\"\ndifficulty = \"Easy\"\n[signature]\nclass = \"C\"\n\
             method = \"{CONSTRUCTOR}\"\nparams = []\nreturns = \"None\"\n"
        ))
        .map(|mut meta| {
            meta.signature.params = init;
            meta.design = Some(design);
            meta
        })
        .unwrap();
        (Just(meta), init_values, calls).prop_map(|(meta, init, calls)| {
            let (calls, results) = calls.into_iter().unzip();
            (meta, init, calls, results)
        })
    })
}

fn signature(method: &str, params: Vec<Param>, returns: ReturnType) -> Signature {
    Signature {
        class: "C".to_owned(),
        method: method.to_owned(),
        params,
        returns,
    }
}

/// A meta with `[design]` or with `[round_trip]`.
fn class_meta() -> impl Strategy<Value = Meta> {
    let design = (params(0..3), design()).prop_map(|(init, design)| {
        (
            signature(CONSTRUCTOR, init, ReturnType::None),
            Some(design),
            None,
        )
    });
    let round_trip = (value_type(), value_type()).prop_map(|(ty, encoded)| {
        let param = Param {
            name: "x".to_owned(),
            ty,
        };
        (
            signature("encode", vec![param], ReturnType::Value(encoded)),
            None,
            Some(RoundTrip {
                decode: "decode".to_owned(),
            }),
        )
    });
    (
        prop_oneof![design, round_trip],
        prop_oneof![
            Just(Checker::Exact),
            finite_f64().prop_map(|tolerance| Checker::Float {
                tolerance,
                relative: false
            }),
        ],
    )
        .prop_map(|((signature, design, round_trip), checker)| Meta {
            title: "T".to_owned(),
            difficulty: Difficulty::Medium,
            topics: vec!["Design".to_owned()],
            video: None,
            examples: Vec::new(),
            signature,
            checker,
            limits: Limits::default(),
            design,
            round_trip,
        })
}

proptest! {
    #![proptest_config(deep::cases(256))]

    #[test]
    fn call_sequences_round_trip_through_json((meta, _, calls, _) in design_case()) {
        let design = meta.design.as_ref().unwrap();
        let json = encode_calls(&calls);
        let decoded = design.decode_calls(&json);
        prop_assert_eq!(decoded.as_ref(), Ok(&calls), "{}", json);
        prop_assert_eq!(encode_calls(&decoded.unwrap()), json.clone());

        // Through the text of a case file too, where floats could lose bits.
        let text = serde_json::to_string(&json).unwrap();
        let reparsed: Json = serde_json::from_str(&text).unwrap();
        prop_assert_eq!(design.decode_calls(&reparsed), Ok(calls));
    }

    #[test]
    fn design_cases_read_in_canonical_form((meta, init, calls, results) in design_case()) {
        let design = meta.design.as_ref().unwrap();
        let mut args: Vec<Json> = init.iter().map(Value::encode).collect();
        args.push(encode_calls(&calls));
        let expected = encode_results(&results);
        let canonical = Case { args: args.clone(), expected: expected.clone() };

        // The canonical case reads as itself, and its typed values are the ones it was made of.
        prop_assert_eq!(canonical.canonical(&meta), Ok(canonical.clone()));
        let typed = canonical.decode(&meta).unwrap();
        prop_assert_eq!(&typed.args, &init);
        prop_assert_eq!(&typed.calls, &calls);
        prop_assert_eq!(typed.results.as_ref(), Some(&results));

        // Another spelling of each value reads as the canonical case.
        let loose_args: Vec<Json> = meta
            .signature
            .params
            .iter()
            .zip(&args)
            .map(|(p, json)| loosen(&p.ty, json))
            .chain([calls
                .iter()
                .map(|call| {
                    let method = design.method(&call.method).unwrap();
                    std::iter::once(Json::from(call.method.as_str()))
                        .chain(method.params.iter().zip(&call.args).map(|(p, v)| loosen(&p.ty, &v.encode())))
                        .collect::<Json>()
                })
                .collect()])
            .collect();
        let loose_expected: Json = calls
            .iter()
            .zip(&results)
            .map(|(call, result)| {
                let method = design.method(&call.method).unwrap();
                match (method.returns.value(), result) {
                    (Some(ty), Some(value)) => loose(ty, value),
                    _ => Json::Null,
                }
            })
            .collect();
        let loose_case = Case { args: loose_args, expected: loose_expected };
        prop_assert_eq!(loose_case.canonical(&meta), Ok(canonical));
    }

    #[test]
    fn class_meta_toml_round_trips(meta in class_meta()) {
        let text = meta.to_toml();
        let parsed = Meta::parse(&text);
        prop_assert!(parsed.is_ok(), "{text}\n{parsed:?}");
        prop_assert_eq!(parsed.unwrap(), meta);
    }
}

fn loose(ty: &ValueType, value: &Value) -> Json {
    loosen(ty, &value.encode())
}

#[test]
fn a_design_case_names_what_is_wrong() {
    let meta = Meta::parse(
        r#"
        title = "LRU"
        difficulty = "Medium"
        [signature]
        class = "LRUCache"
        method = "__init__"
        params = [{ name = "capacity", type = "int" }]
        returns = "None"
        [design]
        methods = [
          { name = "get", params = [{ name = "key", type = "int" }], returns = "int" },
          { name = "put", params = [{ name = "key", type = "int" }, { name = "value", type = "int" }], returns = "None" },
        ]
        "#,
    )
    .unwrap();
    assert_eq!(meta.errors(), Vec::<String>::new());
    let wrong = |text: &str| {
        let case = Case::parse(text).unwrap();
        case.decode(&meta).unwrap_err()
    };
    assert_eq!(
        wrong(r#"{"args": [[["put", 1, 1]]], "expected": [null]}"#),
        ["has 1 argument but the design takes 2 (capacity, calls)"]
    );
    assert_eq!(
        wrong(r#"{"args": ["2", [["put", 1, 1], ["get", "1"]]], "expected": [null, 1]}"#),
        [
            "args[0] (`capacity`, int): expected int, found a string",
            "args[1] (`calls`): at [1][1]: argument `key` (int): expected int, found a string",
        ]
    );
    assert_eq!(
        wrong(r#"{"args": [2, [["put", 1, 1], ["get", 1]]], "expected": [null]}"#),
        [
            "expected (one result per call): 1 result for 2 calls; there is one per call, null \
             for a method that returns None"
        ]
    );
    assert_eq!(
        meta.case_inputs()
            .iter()
            .map(|i| format!("{}: {}", i.name, i.ty))
            .collect::<Vec<_>>(),
        ["capacity: int", &format!("{CALLS}: list[call]")]
    );
}

#[test]
fn a_round_trip_expects_its_argument_back() {
    let meta = Meta::parse(
        r#"
        title = "Codec"
        difficulty = "Hard"
        [signature]
        class = "Codec"
        method = "serialize"
        params = [{ name = "root", type = "TreeNode" }]
        returns = "str"
        [round_trip]
        decode = "deserialize"
        "#,
    )
    .unwrap();
    assert_eq!(meta.errors(), Vec::<String>::new());
    assert_eq!(meta.expected_type(), Some(&ValueType::TreeNode));
    let case = Case::parse(r#"{"args": [[1, 2, null]], "expected": [1, 2]}"#).unwrap();
    assert_eq!(
        case.canonical(&meta).unwrap(),
        Case::parse(r#"{"args": [[1, 2]], "expected": [1, 2]}"#).unwrap()
    );
    let case = Case::parse(r#"{"args": [[1, 2]], "expected": [1]}"#).unwrap();
    assert_eq!(
        case.decode(&meta).unwrap_err(),
        ["expected: a round trip gives back what it was given, so expected must equal `root`"]
    );
}

#[test]
fn meta_rules_for_designs_and_round_trips() {
    let errors = |text: &str| Meta::parse(text).unwrap().errors();
    let base = "title = \"T\"\ndifficulty = \"Easy\"\n";
    assert_eq!(
        errors(&format!(
            "{base}[signature]\nmethod = \"make\"\nparams = []\nreturns = \"int\"\n\
             [checker]\nkind = \"unordered\"\n[design]\nmethods = [{{ name = \"__len__\", returns = \"int\" }}, \
             {{ name = \"a\", returns = \"int\" }}, {{ name = \"a\", returns = \"None\" }}]\n"
        )),
        [
            "a design problem's signature is its constructor: method = \"__init__\" and returns \
             = \"None\", not `make` returning int",
            "design method `__len__` is not a Python identifier for a plain method",
            "design method `a` appears twice",
            "checker `unordered` does not fit a design problem, which takes `exact` or `float`",
        ]
    );
    assert_eq!(
        errors(&format!(
            "{base}[signature]\nmethod = \"enc\"\nparams = []\nreturns = \"None\"\n\
             [checker]\nkind = \"custom\"\n[round_trip]\ndecode = \"enc\"\n"
        )),
        [
            "a round trip's signature is its encoding method, which takes one parameter, not 0",
            "a round trip's encoding method must return what it encodes to, not None",
            "round_trip decode `enc` is the encoding method; name the other one",
            "checker `custom` does not fit a round trip, which compares the decoded value",
        ]
    );
}
