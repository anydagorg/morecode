//! The types a method signature may use, written the way Python writes them.
//!
//! The grammar is deliberately small:
//!
//! ```text
//! value  := "int" | "float" | "bool" | "str" | "ListNode" | "TreeNode"
//!         | "CyclicListNode" | "RandomListNode" | "GraphNode" | "list[" value "]"
//! param  := value | "TreeNode in " name
//! return := param | "None"
//! ```
//!
//! `list[T]` nests, so `list[list[int]]` and `list[ListNode]` are valid. `None` is only a return
//! type, for methods that change an argument in place. `TreeNode in root` is a node of the
//! `TreeNode` parameter `root`, written in a case as its value; it is never inside a list.
//! The three node types after `TreeNode` carry node identity: a cycle, random pointers, a graph.

use std::fmt;
use std::str::FromStr;

use serde::{Deserialize, Deserializer, Serialize, Serializer};

/// The type of a parameter, of a list element, or of a returned value.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub enum ValueType {
    /// A Python `int`, carried as a 64-bit signed integer.
    Int,
    /// A Python `float`; always finite.
    Float,
    /// A Python `bool`.
    Bool,
    /// A Python `str`.
    Str,
    /// `list[T]`, a JSON array whose items are all of type `T`.
    List(Box<ValueType>),
    /// A singly linked list of `int`s, written in JSON as the array of its values; `[]` is `None`.
    ListNode,
    /// A binary tree of `int`s, written in JSON in level order with `null` holes; `[]` is `None`.
    TreeNode,
    /// A `ListNode` whose tail may link back to an earlier node: `[1, 2]` without a cycle, or
    /// `{"values": [3, 2, 0, -4], "pos": 1}` when the tail links back to the node at `pos`.
    CyclicListNode,
    /// A linked list whose nodes also have a `random` pointer, written as `[[val, random], …]`
    /// with `random` the index of the node it points to, or `null`; `[]` is `None`.
    RandomListNode,
    /// A graph given by its node 1, written as an adjacency list: entry `i` (from 1) lists the
    /// values of node `i`'s neighbours, and node `i`'s value is `i`; `[]` is `None`.
    GraphNode,
    /// A node of the `TreeNode` parameter named here, written in a case as that node's value,
    /// which must be the value of exactly one of its nodes. A parameter's or the return's type
    /// only, never a list's item.
    NodeIn(String),
}

impl ValueType {
    /// `list[item]`.
    pub fn list(item: ValueType) -> Self {
        ValueType::List(Box::new(item))
    }

    /// Whether this type is a `float` or contains one (`list[float]`, `list[list[float]]`, …).
    pub fn contains_float(&self) -> bool {
        match self {
            ValueType::Float => true,
            ValueType::List(item) => item.contains_float(),
            _ => false,
        }
    }

    /// The parameter this is a node of, for `TreeNode in <param>`.
    pub fn node_in(&self) -> Option<&str> {
        match self {
            ValueType::NodeIn(param) => Some(param),
            _ => None,
        }
    }

    /// Whether this type is, or contains, one whose value the method must copy rather than
    /// return: a `RandomListNode` or a `GraphNode` (Copy List with Random Pointer, Clone Graph).
    /// The harness rejects a returned value of these types that shares a node with an argument.
    pub fn contains_copy(&self) -> bool {
        match self {
            ValueType::RandomListNode | ValueType::GraphNode => true,
            ValueType::List(item) => item.contains_copy(),
            _ => false,
        }
    }

    /// Whether this type is, or contains, one that carries node identity: `CyclicListNode`,
    /// `RandomListNode`, `GraphNode` or `TreeNode in <param>`. A design problem and a round trip
    /// take none of them.
    pub fn carries_identity(&self) -> bool {
        match self {
            ValueType::CyclicListNode
            | ValueType::RandomListNode
            | ValueType::GraphNode
            | ValueType::NodeIn(_) => true,
            ValueType::List(item) => item.carries_identity(),
            _ => false,
        }
    }

    /// Whether this type is `ty` or contains it.
    pub fn contains(&self, ty: &ValueType) -> bool {
        self == ty || self.list_item().is_some_and(|item| item.contains(ty))
    }

    /// The item type when this is `list[T]`.
    pub fn list_item(&self) -> Option<&ValueType> {
        match self {
            ValueType::List(item) => Some(item),
            _ => None,
        }
    }
}

/// What a method returns: a value, or `None` for a method that changes an argument in place.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub enum ReturnType {
    /// The method returns `None`; the checker reads an argument instead.
    None,
    /// The method returns a value of this type.
    Value(ValueType),
}

impl ReturnType {
    /// The returned value's type, unless the method returns `None`.
    pub fn value(&self) -> Option<&ValueType> {
        match self {
            ReturnType::None => None,
            ReturnType::Value(ty) => Some(ty),
        }
    }
}

/// A type string that is not in the grammar.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UnknownType {
    /// The text that failed to parse.
    pub text: String,
}

impl fmt::Display for UnknownType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "unknown type `{}` (expected int, float, bool, str, ListNode, TreeNode, \
             CyclicListNode, RandomListNode, GraphNode, list[T] or TreeNode in <param>)",
            self.text
        )
    }
}

impl std::error::Error for UnknownType {}

impl fmt::Display for ValueType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ValueType::Int => f.write_str("int"),
            ValueType::Float => f.write_str("float"),
            ValueType::Bool => f.write_str("bool"),
            ValueType::Str => f.write_str("str"),
            ValueType::List(item) => write!(f, "list[{item}]"),
            ValueType::ListNode => f.write_str("ListNode"),
            ValueType::TreeNode => f.write_str("TreeNode"),
            ValueType::CyclicListNode => f.write_str("CyclicListNode"),
            ValueType::RandomListNode => f.write_str("RandomListNode"),
            ValueType::GraphNode => f.write_str("GraphNode"),
            ValueType::NodeIn(param) => write!(f, "TreeNode in {param}"),
        }
    }
}

impl FromStr for ValueType {
    type Err = UnknownType;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        let unknown = || UnknownType {
            text: text.to_owned(),
        };
        let text = text.trim();
        if let Some(param) = text.strip_prefix("TreeNode in ") {
            let param = param.trim();
            return if super::meta::is_identifier(param) {
                Ok(ValueType::NodeIn(param.to_owned()))
            } else {
                Err(unknown())
            };
        }
        parse_value(text).ok_or_else(unknown)
    }
}

/// A `value` of the grammar: what a list's item may be, so never `TreeNode in <param>`.
fn parse_value(text: &str) -> Option<ValueType> {
    match text.trim() {
        "int" => Some(ValueType::Int),
        "float" => Some(ValueType::Float),
        "bool" => Some(ValueType::Bool),
        "str" => Some(ValueType::Str),
        "ListNode" => Some(ValueType::ListNode),
        "TreeNode" => Some(ValueType::TreeNode),
        "CyclicListNode" => Some(ValueType::CyclicListNode),
        "RandomListNode" => Some(ValueType::RandomListNode),
        "GraphNode" => Some(ValueType::GraphNode),
        other => other
            .strip_prefix("list[")
            .and_then(|rest| rest.strip_suffix(']'))
            .and_then(parse_value)
            .map(ValueType::list),
    }
}

impl fmt::Display for ReturnType {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ReturnType::None => f.write_str("None"),
            ReturnType::Value(ty) => ty.fmt(f),
        }
    }
}

impl FromStr for ReturnType {
    type Err = UnknownType;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        if text.trim() == "None" {
            Ok(ReturnType::None)
        } else {
            text.parse().map(ReturnType::Value)
        }
    }
}

macro_rules! serde_as_string {
    ($ty:ty) => {
        impl Serialize for $ty {
            fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
                serializer.collect_str(self)
            }
        }

        impl<'de> Deserialize<'de> for $ty {
            fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
                let text = String::deserialize(deserializer)?;
                text.parse().map_err(serde::de::Error::custom)
            }
        }
    };
}

serde_as_string!(ValueType);
serde_as_string!(ReturnType);

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_every_form() {
        assert_eq!("int".parse(), Ok(ValueType::Int));
        assert_eq!(
            "list[list[str]]".parse(),
            Ok(ValueType::list(ValueType::list(ValueType::Str)))
        );
        assert_eq!(
            "list[ListNode]".parse(),
            Ok(ValueType::list(ValueType::ListNode))
        );
        assert_eq!("None".parse(), Ok(ReturnType::None));
        assert_eq!(
            "TreeNode".parse(),
            Ok(ReturnType::Value(ValueType::TreeNode))
        );
    }

    #[test]
    fn rejects_what_is_not_in_the_grammar() {
        for text in [
            "",
            "integer",
            "List[int]",
            "list[]",
            "list[int",
            "list[None]",
            "None",
            "dict",
            "Optional[int]",
        ] {
            assert!(text.parse::<ValueType>().is_err(), "{text:?} parsed");
        }
        assert!("list[None]".parse::<ReturnType>().is_err());
        for text in [
            "list[TreeNode in root]",
            "TreeNode in",
            "TreeNode in 1x",
            "TreeNode in root.left",
            "ListNode in head",
        ] {
            assert!(text.parse::<ValueType>().is_err(), "{text:?} parsed");
        }
    }

    #[test]
    fn parses_the_node_identity_types() {
        for (text, ty) in [
            ("CyclicListNode", ValueType::CyclicListNode),
            ("RandomListNode", ValueType::RandomListNode),
            ("GraphNode", ValueType::GraphNode),
            ("list[GraphNode]", ValueType::list(ValueType::GraphNode)),
            ("TreeNode in root", ValueType::NodeIn("root".into())),
        ] {
            assert_eq!(text.parse(), Ok(ty.clone()));
            assert_eq!(ty.to_string(), text);
        }
        assert_eq!(
            "TreeNode in root".parse(),
            Ok(ReturnType::Value(ValueType::NodeIn("root".into())))
        );
        assert!(ValueType::list(ValueType::RandomListNode).contains_copy());
        assert!(!ValueType::CyclicListNode.contains_copy());
    }

    #[test]
    fn display_is_the_inverse_of_parse() {
        let ty = ValueType::list(ValueType::list(ValueType::Float));
        assert_eq!(ty.to_string(), "list[list[float]]");
        assert_eq!(ty.to_string().parse(), Ok(ty));
    }
}
