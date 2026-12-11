//! Typed case values: the JSON in a case file, checked against a [`ValueType`].
//!
//! [`Value::decode`] reads JSON as a given type and [`Value::encode`] writes it back in canonical
//! form. For every value, `decode(ty, encode(v)) == v`, and `encode(decode(ty, json)) == json` when
//! `json` is canonical (it came from `encode`). Two spellings of one value have one canonical form:
//! a `float` is written with a fractional part (`[1, 2]` as `list[float]` is `[1.0, 2.0]`), a
//! `TreeNode` has no trailing `null`s (`[1, 2, null]` is `[1, 2]`), and a `CyclicListNode` without
//! a cycle is the array of its values (`{"values": [1, 2], "pos": -1}` is `[1, 2]`).
//!
//! `TreeNode in <param>` reads as the [`Value::Int`] it is written as; that the value is one of
//! the tree's is checked with the other arguments, by
//! [`Signature::decode_args`](super::Signature::decode_args).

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
    /// children written. A decoded tree has no trailing `None`s: they are dropped on reading.
    TreeNode(Vec<Option<i64>>),
    /// A `CyclicListNode`: the values from head to tail, and the index of the node the tail links
    /// back to, if it does.
    CyclicListNode {
        /// The values, from head to tail. Empty is `None`, and has no cycle.
        values: Vec<i64>,
        /// The index in `values` of the node the tail's `next` is, or `None` for no cycle.
        pos: Option<usize>,
    },
    /// A `RandomListNode`: each node's value and the index of the node its `random` points to.
    /// Empty is `None`.
    RandomListNode(Vec<(i64, Option<usize>)>),
    /// A `GraphNode`: entry `i` lists the values of node `i + 1`'s neighbours, in order (values
    /// run from 1, so entry `i` is the node whose value is `i + 1`). Empty is `None`. Every node
    /// can be reached from node 1, which is the node the method gets.
    GraphNode(Vec<Vec<usize>>),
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

/// `2^63`: the first integer past `i64::MAX`, exactly representable as an `f64`.
const TWO_POW_63: f64 = 9_223_372_036_854_775_808.0;

fn decode_int(json: &Json) -> Result<i64, DecodeError> {
    match json {
        Json::Number(n) => n.as_i64().ok_or_else(|| {
            // An integer literal past `u64` reaches us as an `f64`; one with no fractional part
            // and outside the `i64` range was meant as an integer, so name the range.
            let too_big = n.is_u64()
                || n.as_f64()
                    .is_some_and(|x| x.fract() == 0.0 && x.abs() >= TWO_POW_63);
            if too_big {
                DecodeError::new(format!(
                    "{n} is outside the 64-bit int range ({} to {})",
                    i64::MIN,
                    i64::MAX
                ))
            } else {
                mismatch(&ValueType::Int, json)
            }
        }),
        _ => Err(mismatch(&ValueType::Int, json)),
    }
}

/// An index into a structure of `len` items, from a JSON integer.
fn decode_index(json: &Json, len: usize, what: &str) -> Result<usize, DecodeError> {
    let n = decode_int(json)?;
    usize::try_from(n).ok().filter(|&i| i < len).ok_or_else(|| {
        DecodeError::new(if len == 0 {
            format!("{what} {n} points into an empty list")
        } else {
            format!("{what} {n} is not an index from 0 to {}", len - 1)
        })
    })
}

fn array<'a>(ty: &ValueType, json: &'a Json) -> Result<&'a [Json], DecodeError> {
    json.as_array()
        .map(Vec::as_slice)
        .ok_or_else(|| mismatch(ty, json))
}

impl Value {
    /// Reads `json` as a value of type `ty`.
    ///
    /// A `float` accepts a JSON integer (`2` reads as `2.0`); an `int` does not accept a float, nor
    /// an integer outside the 64-bit range. A `TreeNode`'s trailing `null`s are dropped.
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
                let mut nodes = array(ty, json)?
                    .iter()
                    .enumerate()
                    .map(|(i, j)| match j {
                        Json::Null => Ok(None),
                        _ => decode_int(j).map(Some).map_err(|e| e.inside(i)),
                    })
                    .collect::<Result<Vec<_>, _>>()?;
                if let Some(None) = nodes.first() {
                    return Err(DecodeError::new(
                        "a tree's root cannot be null; write [] for an empty tree",
                    ));
                }
                while let Some(None) = nodes.last() {
                    nodes.pop();
                }
                check_level_order(&nodes)?;
                Ok(Value::TreeNode(nodes))
            }
            ValueType::CyclicListNode => decode_cyclic_list(json),
            ValueType::RandomListNode => {
                let items = array(ty, json)?;
                items
                    .iter()
                    .enumerate()
                    .map(|(i, item)| decode_random_node(item, items.len()).map_err(|e| e.inside(i)))
                    .collect::<Result<_, _>>()
                    .map(Value::RandomListNode)
            }
            ValueType::GraphNode => decode_graph(ty, json),
            ValueType::NodeIn(_) => decode_int(json).map(Value::Int),
        }
    }

    /// Writes this value as canonical JSON.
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
            Value::CyclicListNode { values, pos } => {
                let values = Json::Array(values.iter().map(|&v| Json::from(v)).collect());
                match pos {
                    None => values,
                    Some(pos) => serde_json::json!({ "values": values, "pos": pos }),
                }
            }
            Value::RandomListNode(nodes) => Json::Array(
                nodes
                    .iter()
                    .map(|&(val, random)| {
                        Json::Array(vec![Json::from(val), random.map_or(Json::Null, Json::from)])
                    })
                    .collect(),
            ),
            Value::GraphNode(adjacency) => Json::Array(
                adjacency
                    .iter()
                    .map(|neighbours| {
                        Json::Array(neighbours.iter().map(|&n| Json::from(n)).collect())
                    })
                    .collect(),
            ),
        }
    }
}

/// `[v, …]` (no cycle) or `{"values": [v, …], "pos": p}`, `p` being `-1` (no cycle) or the index
/// of the node the tail links back to.
fn decode_cyclic_list(json: &Json) -> Result<Value, DecodeError> {
    let ints = |items: &[Json]| -> Result<Vec<i64>, DecodeError> {
        items
            .iter()
            .enumerate()
            .map(|(i, j)| decode_int(j).map_err(|e| e.inside(i)))
            .collect()
    };
    let shape = || {
        DecodeError::new(format!(
            "expected CyclicListNode, found {}; write [1, 2] or {{\"values\": [1, 2], \"pos\": 0}}",
            kind(json)
        ))
    };
    match json {
        Json::Array(items) => Ok(Value::CyclicListNode {
            values: ints(items)?,
            pos: None,
        }),
        Json::Object(object) => {
            if let Some(key) = object.keys().find(|k| *k != "values" && *k != "pos") {
                return Err(DecodeError::new(format!(
                    "unknown key `{key}` (a CyclicListNode has `values` and `pos`)"
                )));
            }
            let (Some(values), Some(pos)) = (object.get("values"), object.get("pos")) else {
                return Err(DecodeError::new(
                    "a CyclicListNode object needs both `values` and `pos`",
                ));
            };
            let values = ints(values.as_array().ok_or_else(|| {
                DecodeError::new(format!(
                    "`values`: expected an array, found {}",
                    kind(values)
                ))
            })?)
            .map_err(|e| DecodeError {
                at: e.at,
                reason: format!("`values`: {}", e.reason),
            })?;
            let pos = if decode_int(pos).ok() == Some(-1) {
                None
            } else {
                Some(
                    decode_index(pos, values.len(), "`pos`").map_err(|e| DecodeError {
                        reason: format!("{} (or -1 for no cycle)", e.reason),
                        ..e
                    })?,
                )
            };
            Ok(Value::CyclicListNode { values, pos })
        }
        _ => Err(shape()),
    }
}

/// `[val, random]`: `random` is `null` or the index of a node of a list of `len`.
fn decode_random_node(json: &Json, len: usize) -> Result<(i64, Option<usize>), DecodeError> {
    match json.as_array().map(Vec::as_slice) {
        Some([val, random]) => {
            let val = decode_int(val).map_err(|e| e.inside(0))?;
            let random = match random {
                Json::Null => None,
                _ => Some(decode_index(random, len, "random").map_err(|e| e.inside(1))?),
            };
            Ok((val, random))
        }
        _ => Err(DecodeError::new(format!(
            "expected a node [val, random], found {}",
            match json {
                Json::Array(items) => format!("an array of {}", items.len()),
                _ => kind(json).to_owned(),
            }
        ))),
    }
}

/// An adjacency list whose every node can be reached from node 1.
fn decode_graph(ty: &ValueType, json: &Json) -> Result<Value, DecodeError> {
    let lists = array(ty, json)?;
    let n = lists.len();
    let mut adjacency = Vec::with_capacity(n);
    for (i, list) in lists.iter().enumerate() {
        let neighbours = list
            .as_array()
            .ok_or_else(|| {
                DecodeError::new(format!(
                    "expected node {}'s neighbours as an array, found {}",
                    i + 1,
                    kind(list)
                ))
                .inside(i)
            })?
            .iter()
            .enumerate()
            .map(|(k, j)| {
                decode_int(j)
                    .ok()
                    .and_then(|v| usize::try_from(v).ok())
                    .filter(|v| (1..=n).contains(v))
                    .ok_or_else(|| {
                        DecodeError::new(format!(
                            "a neighbour is a node's value, from 1 to {n}; found {j}"
                        ))
                        .inside(k)
                        .inside(i)
                    })
            })
            .collect::<Result<Vec<_>, _>>()?;
        adjacency.push(neighbours);
    }
    if let Some(lost) = unreachable_from_first(&adjacency) {
        return Err(DecodeError::new(format!(
            "node {lost} cannot be reached from node 1, the node the method gets"
        ))
        .inside(lost - 1));
    }
    Ok(Value::GraphNode(adjacency))
}

/// The first node (by value, from 1) that cannot be reached from node 1, if any.
fn unreachable_from_first(adjacency: &[Vec<usize>]) -> Option<usize> {
    if adjacency.is_empty() {
        return None;
    }
    let mut seen = vec![false; adjacency.len()];
    seen[0] = true;
    let mut stack = vec![0];
    while let Some(i) = stack.pop() {
        for &next in &adjacency[i] {
            if !std::mem::replace(&mut seen[next - 1], true) {
                stack.push(next - 1);
            }
        }
    }
    seen.iter().position(|s| !s).map(|i| i + 1)
}

/// How many nodes of a decoded tree hold `value`.
pub(crate) fn count_in_tree(nodes: &[Option<i64>], value: i64) -> usize {
    nodes.iter().filter(|&&n| n == Some(value)).count()
}

/// Checks a level-order tree with a present root: no entry without a parent slot.
///
/// Every present node opens two child slots; every entry fills one. An entry with no open slot
/// would be the child of a missing node.
fn check_level_order(nodes: &[Option<i64>]) -> Result<(), DecodeError> {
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
        let range = "outside the 64-bit int range (-9223372036854775808 to 9223372036854775807)";
        let err = decode("int", json!(u64::MAX)).unwrap_err();
        assert!(err.reason.contains(range), "{err}");
        // Past u64, serde_json reads an integer literal as a float: still name the range.
        for text in [
            "100000000000000000000",
            "-9223372036854775809",
            "[100000000000000000000]",
        ] {
            let json: Json = serde_json::from_str(text).unwrap();
            let ty = if text.starts_with('[') {
                "ListNode"
            } else {
                "int"
            };
            let err = decode(ty, json).unwrap_err();
            assert!(err.reason.contains(range), "{text}: {err}");
        }
        assert_eq!(
            decode("int", json!(2.5)).unwrap_err().reason,
            "expected int, found a float"
        );
        assert_eq!(decode("int", json!(i64::MIN)), Ok(Value::Int(i64::MIN)));
    }

    #[test]
    fn values_read_into_their_canonical_form() {
        let floats = decode("list[float]", json!([1, 2])).unwrap();
        assert_eq!(floats.encode().to_string(), "[1.0,2.0]");
        let tree = decode("TreeNode", json!([1, 2, null])).unwrap();
        assert_eq!(tree, Value::TreeNode(vec![Some(1), Some(2)]));
        assert_eq!(tree.encode(), json!([1, 2]));
    }

    #[test]
    fn trees_accept_level_order_with_holes() {
        assert_eq!(
            decode("TreeNode", json!([1, null, 2, 3])),
            Ok(Value::TreeNode(vec![Some(1), None, Some(2), Some(3)]))
        );
        assert_eq!(decode("TreeNode", json!([])), Ok(Value::TreeNode(vec![])));
        assert_eq!(
            decode("TreeNode", json!([1, null, 2, null, null])),
            Ok(Value::TreeNode(vec![Some(1), None, Some(2)]))
        );
        // Trailing nulls past the last open slot are dropped, not orphans.
        assert_eq!(
            decode("TreeNode", json!([1, null, null, null])),
            Ok(Value::TreeNode(vec![Some(1)]))
        );
    }

    #[test]
    fn trees_reject_a_null_root_and_orphans() {
        assert!(decode("TreeNode", json!([null])).is_err());
        assert!(decode("TreeNode", json!([null, null])).is_err());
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

    fn reason(ty: &str, json: Json) -> String {
        decode(ty, json).unwrap_err().to_string()
    }

    #[test]
    fn cyclic_lists_carry_their_cycle_and_drop_a_missing_one() {
        assert_eq!(
            decode("CyclicListNode", json!({"values": [3, 2, 0, -4], "pos": 1})),
            Ok(Value::CyclicListNode {
                values: vec![3, 2, 0, -4],
                pos: Some(1)
            })
        );
        let plain = decode("CyclicListNode", json!({"pos": -1, "values": [1, 2]})).unwrap();
        assert_eq!(plain, decode("CyclicListNode", json!([1, 2])).unwrap());
        assert_eq!(plain.encode(), json!([1, 2]));
        assert_eq!(
            Value::CyclicListNode {
                values: vec![1],
                pos: Some(0)
            }
            .encode(),
            json!({"values": [1], "pos": 0})
        );
        for (json, wanted) in [
            (
                json!({"values": [1, 2], "pos": 2}),
                "`pos` 2 is not an index from 0 to 1 (or -1 for no cycle)",
            ),
            (
                json!({"values": [], "pos": 0}),
                "`pos` 0 points into an empty list (or -1 for no cycle)",
            ),
            (
                json!({"values": [1]}),
                "a CyclicListNode object needs both `values` and `pos`",
            ),
            (
                json!({"values": [1], "pos": 0, "tail": 1}),
                "unknown key `tail` (a CyclicListNode has `values` and `pos`)",
            ),
            (
                json!({"values": [1, "x"], "pos": 0}),
                "at [1]: `values`: expected int, found a string",
            ),
            (
                json!(3),
                "expected CyclicListNode, found an integer; write [1, 2] or {\"values\": [1, 2], \"pos\": 0}",
            ),
        ] {
            assert_eq!(reason("CyclicListNode", json), wanted);
        }
    }

    #[test]
    fn random_lists_point_inside_themselves() {
        assert_eq!(
            decode("RandomListNode", json!([[7, null], [13, 0], [11, 1]])),
            Ok(Value::RandomListNode(vec![
                (7, None),
                (13, Some(0)),
                (11, Some(1))
            ]))
        );
        assert_eq!(
            decode("RandomListNode", json!([])),
            Ok(Value::RandomListNode(vec![]))
        );
        for (json, wanted) in [
            (
                json!([[1, 2], [2, null]]),
                "at [0][1]: random 2 is not an index from 0 to 1",
            ),
            (
                json!([[1, -1]]),
                "at [0][1]: random -1 is not an index from 0 to 0",
            ),
            (
                json!([[1]]),
                "at [0]: expected a node [val, random], found an array of 1",
            ),
            (
                json!([3]),
                "at [0]: expected a node [val, random], found an integer",
            ),
            (json!([[null, null]]), "at [0][0]: expected int, found null"),
        ] {
            assert_eq!(reason("RandomListNode", json), wanted);
        }
    }

    #[test]
    fn graphs_are_adjacency_lists_reachable_from_node_one() {
        assert_eq!(
            decode("GraphNode", json!([[2, 4], [1, 3], [2, 4], [1, 3]])),
            Ok(Value::GraphNode(vec![
                vec![2, 4],
                vec![1, 3],
                vec![2, 4],
                vec![1, 3]
            ]))
        );
        assert_eq!(
            decode("GraphNode", json!([[]])),
            Ok(Value::GraphNode(vec![vec![]]))
        );
        assert_eq!(decode("GraphNode", json!([])), Ok(Value::GraphNode(vec![])));
        // Directed edges are fine as long as node 1 reaches everything.
        assert!(decode("GraphNode", json!([[2], [3], []])).is_ok());
        for (json, wanted) in [
            (
                json!([[2], [1], []]),
                "at [2]: node 3 cannot be reached from node 1, the node the method gets",
            ),
            (
                json!([[2], [3]]),
                "at [1][0]: a neighbour is a node's value, from 1 to 2; found 3",
            ),
            (
                json!([[0]]),
                "at [0][0]: a neighbour is a node's value, from 1 to 1; found 0",
            ),
            (
                json!([2]),
                "at [0]: expected node 1's neighbours as an array, found an integer",
            ),
        ] {
            assert_eq!(reason("GraphNode", json), wanted);
        }
    }

    #[test]
    fn a_node_in_a_tree_reads_as_its_value() {
        assert_eq!(decode("TreeNode in root", json!(5)), Ok(Value::Int(5)));
        assert!(decode("TreeNode in root", json!(null)).is_err());
        assert!(decode("TreeNode in root", json!([5])).is_err());
    }
}
