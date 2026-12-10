//! Typed case values: the JSON in a case file, checked against a [`ValueType`].
//!
//! [`Value::decode`] reads JSON as a given type and [`Value::encode`] writes it back. For every
//! value, `decode(ty, encode(v)) == v` and `encode(decode(ty, json)) == json` when `json` came from
//! `encode`.

use std::fmt;

use serde_json::Value as Json;

use super::types::ValueType;

/// A case value whose shape matches a [`ValueType`].
#[derive(Debug, Clone, PartialEq)]
pub enum Value {
    /// An `int`.
    Int(i64),
    /// A `float`; always finite, since JSON cannot hold anything else.
    Float(f64),
    /// A `bool`.
    Bool(bool),
    /// A `str`.
    Str(String),
    /// A `list[T]`.
    List(Vec<Value>),
    /// A `ListNode`: the values from head to tail. Empty is `None`.
    ListNode(Vec<i64>),
    /// A `TreeNode` in level order, `None` for a missing child. Empty is `None`.
    ///
    /// Valid when the root is present and every entry has a parent slot: missing nodes have no
    /// children written. Trailing `None`s are allowed and kept.
    TreeNode(Vec<Option<i64>>),
}

/// JSON that does not match the expected type, with where in the value it failed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DecodeError {
    /// Where in the value, e.g. `[2][0]`; empty for the value itself.
    pub at: String,
    /// What was wrong.
    pub reason: String,
}

impl fmt::Display for DecodeError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        if self.at.is_empty() {
            f.write_str(&self.reason)
        } else {
            write!(f, "at {}: {}", self.at, self.reason)
        }
    }
}

impl std::error::Error for DecodeError {}

impl DecodeError {
    fn new(reason: impl Into<String>) -> Self {
        DecodeError {
            at: String::new(),
            reason: reason.into(),
        }
    }

    fn inside(mut self, index: usize) -> Self {
        self.at = format!("[{index}]{}", self.at);
        self
    }
}

fn kind(json: &Json) -> &'static str {
    match json {
        Json::Null => "null",
        Json::Bool(_) => "a bool",
        Json::Number(n) if n.is_i64() || n.is_u64() => "an integer",
        Json::Number(_) => "a float",
        Json::String(_) => "a string",
        Json::Array(_) => "an array",
        Json::Object(_) => "an object",
    }
}

fn mismatch(ty: &ValueType, json: &Json) -> DecodeError {
    DecodeError::new(format!("expected {ty}, found {}", kind(json)))
}

fn decode_int(json: &Json) -> Result<i64, DecodeError> {
    match json {
        Json::Number(n) => n.as_i64().ok_or_else(|| {
            if n.is_u64() {
                DecodeError::new(format!("{n} does not fit in a 64-bit int"))
            } else {
                mismatch(&ValueType::Int, json)
            }
        }),
        _ => Err(mismatch(&ValueType::Int, json)),
    }
}

fn array<'a>(ty: &ValueType, json: &'a Json) -> Result<&'a [Json], DecodeError> {
    json.as_array()
        .map(Vec::as_slice)
        .ok_or_else(|| mismatch(ty, json))
}

impl Value {
    /// Reads `json` as a value of type `ty`.
    ///
    /// A `float` accepts a JSON integer (`2` reads as `2.0`); an `int` does not accept a float.
    pub fn decode(ty: &ValueType, json: &Json) -> Result<Value, DecodeError> {
        match ty {
            ValueType::Int => decode_int(json).map(Value::Int),
            ValueType::Float => json
                .as_f64()
                .filter(|_| json.is_number())
                .map(Value::Float)
                .ok_or_else(|| mismatch(ty, json)),
            ValueType::Bool => json
                .as_bool()
                .map(Value::Bool)
                .ok_or_else(|| mismatch(ty, json)),
            ValueType::Str => json
                .as_str()
                .map(|s| Value::Str(s.to_owned()))
                .ok_or_else(|| mismatch(ty, json)),
            ValueType::List(item) => array(ty, json)?
                .iter()
                .enumerate()
                .map(|(i, j)| Value::decode(item, j).map_err(|e| e.inside(i)))
                .collect::<Result<_, _>>()
                .map(Value::List),
            ValueType::ListNode => array(ty, json)?
                .iter()
                .enumerate()
                .map(|(i, j)| decode_int(j).map_err(|e| e.inside(i)))
                .collect::<Result<_, _>>()
                .map(Value::ListNode),
            ValueType::TreeNode => {
                let nodes = array(ty, json)?
                    .iter()
                    .enumerate()
                    .map(|(i, j)| match j {
                        Json::Null => Ok(None),
                        _ => decode_int(j).map(Some).map_err(|e| e.inside(i)),
                    })
                    .collect::<Result<Vec<_>, _>>()?;
                check_level_order(&nodes)?;
                Ok(Value::TreeNode(nodes))
            }
        }
    }

    /// Writes this value as JSON.
    ///
    /// A `float` is written with a fractional part or exponent (`2.0`, never `2`), so it reads back
    /// as a float.
    pub fn encode(&self) -> Json {
        match self {
            Value::Int(n) => Json::from(*n),
            Value::Float(x) => Json::from(*x),
            Value::Bool(b) => Json::Bool(*b),
            Value::Str(s) => Json::String(s.clone()),
            Value::List(items) => Json::Array(items.iter().map(Value::encode).collect()),
            Value::ListNode(values) => Json::Array(values.iter().map(|&v| Json::from(v)).collect()),
            Value::TreeNode(nodes) => Json::Array(
                nodes
                    .iter()
                    .map(|node| node.map_or(Json::Null, Json::from))
                    .collect(),
            ),
        }
    }
}

/// Checks a level-order tree: a present root, and no entry without a parent slot.
///
/// Every present node opens two child slots; every entry fills one. An entry with no open slot
/// would be the child of a missing node.
fn check_level_order(nodes: &[Option<i64>]) -> Result<(), DecodeError> {
    if let Some(None) = nodes.first() {
        return Err(DecodeError::new(
            "a tree's root cannot be null; write [] for an empty tree",
        ));
    }
    let mut open_slots: usize = 1;
    for (i, node) in nodes.iter().enumerate() {
        if open_slots == 0 {
            return Err(DecodeError::new(
                "level order has a node below a null; null nodes have no children",
            )
            .inside(i));
        }
        open_slots -= 1;
        if node.is_some() {
            open_slots += 2;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn decode(ty: &str, json: Json) -> Result<Value, DecodeError> {
        Value::decode(&ty.parse().unwrap(), &json)
    }

    #[test]
    fn decodes_nested_lists() {
        assert_eq!(
            decode("list[list[int]]", json!([[1, 2], []])),
            Ok(Value::List(vec![
                Value::List(vec![Value::Int(1), Value::Int(2)]),
                Value::List(vec![]),
            ]))
        );
    }

    #[test]
    fn reports_where_a_nested_value_is_wrong() {
        let err = decode("list[list[int]]", json!([[1], [2, "x"]])).unwrap_err();
        assert_eq!(err.at, "[1][1]");
        assert_eq!(err.to_string(), "at [1][1]: expected int, found a string");
    }

    #[test]
    fn float_accepts_an_integer_but_int_refuses_a_float() {
        assert_eq!(decode("float", json!(2)), Ok(Value::Float(2.0)));
        assert!(decode("int", json!(2.5)).is_err());
        assert_eq!(Value::Float(2.0).encode().to_string(), "2.0");
    }

    #[test]
    fn int_out_of_range_is_named() {
        let err = decode("int", json!(u64::MAX)).unwrap_err();
        assert!(err.reason.contains("does not fit"), "{err}");
    }

    #[test]
    fn trees_accept_level_order_with_holes() {
        assert_eq!(
            decode("TreeNode", json!([1, null, 2, 3])),
            Ok(Value::TreeNode(vec![Some(1), None, Some(2), Some(3)]))
        );
        assert_eq!(decode("TreeNode", json!([])), Ok(Value::TreeNode(vec![])));
        assert!(decode("TreeNode", json!([1, null, 2, null, null])).is_ok());
    }

    #[test]
    fn trees_reject_a_null_root_and_orphans() {
        assert!(decode("TreeNode", json!([null])).is_err());
        let err = decode("TreeNode", json!([1, null, null, 2])).unwrap_err();
        assert_eq!(err.at, "[3]");
    }

    #[test]
    fn linked_lists_are_arrays_of_ints() {
        assert_eq!(
            decode("ListNode", json!([1, 2])),
            Ok(Value::ListNode(vec![1, 2]))
        );
        assert!(decode("ListNode", json!([1, null])).is_err());
    }
}
