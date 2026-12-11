//! Strategies the design tests share: value types, values, designs and the calls on them.

#![allow(dead_code)]

use morecode_judge::pack::{Call, Design, Method, Param, ReturnType, Value, ValueType};
use proptest::collection::vec;
use proptest::option;
use proptest::prelude::*;
use proptest::sample::SizeRange;

pub fn finite_f64() -> impl Strategy<Value = f64> {
    any::<f64>().prop_filter("JSON values are finite", |x| x.is_finite())
}

pub fn value_type() -> impl Strategy<Value = ValueType> {
    prop_oneof![
        Just(ValueType::Int),
        Just(ValueType::Float),
        Just(ValueType::Bool),
        Just(ValueType::Str),
        Just(ValueType::ListNode),
        Just(ValueType::TreeNode),
    ]
    .prop_recursive(2, 8, 1, |inner| inner.prop_map(ValueType::list))
}

/// A valid, canonical level-order tree from any sequence (as in `pack_roundtrip.rs`).
pub fn level_order(mut nodes: Vec<Option<i64>>) -> Vec<Option<i64>> {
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

pub fn value_of(ty: &ValueType) -> BoxedStrategy<Value> {
    match ty {
        ValueType::Int => any::<i64>().prop_map(Value::Int).boxed(),
        ValueType::Float => finite_f64().prop_map(Value::Float).boxed(),
        ValueType::Bool => any::<bool>().prop_map(Value::Bool).boxed(),
        ValueType::Str => vec(any::<char>(), 0..8)
            .prop_map(|chars| Value::Str(chars.into_iter().collect()))
            .boxed(),
        ValueType::List(item) => vec(value_of(item), 0..3).prop_map(Value::List).boxed(),
        ValueType::ListNode => vec(any::<i64>(), 0..5).prop_map(Value::ListNode).boxed(),
        ValueType::TreeNode => vec(option::of(any::<i64>()), 0..12)
            .prop_map(|nodes| Value::TreeNode(level_order(nodes)))
            .boxed(),
        // A type this test does not know (one added later): no value.
        #[allow(unreachable_patterns)]
        _ => Just(Value::Int(0)).boxed(),
    }
}

pub fn params(size: impl Into<SizeRange>) -> impl Strategy<Value = Vec<Param>> {
    vec(value_type(), size).prop_map(|types| {
        types
            .into_iter()
            .enumerate()
            .map(|(i, ty)| Param {
                name: format!("p{i}"),
                ty,
            })
            .collect()
    })
}

/// A design of one to four methods, with distinct names, any parameters and any return type.
pub fn design() -> impl Strategy<Value = Design> {
    vec((params(0..3), option::of(value_type())), 1..5).prop_map(|methods| Design {
        methods: methods
            .into_iter()
            .enumerate()
            .map(|(i, (params, returns))| Method {
                name: format!("m{i}"),
                params,
                returns: returns.map_or(ReturnType::None, ReturnType::Value),
            })
            .collect(),
    })
}

/// A call of one of the design's methods, with arguments of its types, and a result of its
/// return type (`None` for a method that returns `None`).
pub fn call(design: &Design) -> impl Strategy<Value = (Call, Option<Value>)> + use<> {
    let methods = design.methods.clone();
    (0..methods.len()).prop_flat_map(move |i| {
        let method = methods[i].clone();
        let args: Vec<BoxedStrategy<Value>> =
            method.params.iter().map(|p| value_of(&p.ty)).collect();
        let result = match method.returns.value() {
            Some(ty) => value_of(ty).prop_map(Some).boxed(),
            None => Just(None).boxed(),
        };
        (args, result).prop_map(move |(args, result)| {
            (
                Call {
                    method: method.name.clone(),
                    args,
                },
                result,
            )
        })
    })
}
