//! The types a method signature may use, written the way Python writes them.
//!
//! The grammar is deliberately small:
//!
//! ```text
//! value  := "int" | "float" | "bool" | "str" | "ListNode" | "TreeNode" | "list[" value "]"
//! return := value | "None"
//! ```
//!
//! `list[T]` nests, so `list[list[int]]` and `list[ListNode]` are valid. `None` is only a return
//! type, for methods that change an argument in place.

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
            "unknown type `{}` (expected int, float, bool, str, ListNode, TreeNode or list[T])",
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
        }
    }
}

impl FromStr for ValueType {
    type Err = UnknownType;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        let unknown = || UnknownType {
            text: text.to_owned(),
        };
        match text.trim() {
            "int" => Ok(ValueType::Int),
            "float" => Ok(ValueType::Float),
            "bool" => Ok(ValueType::Bool),
            "str" => Ok(ValueType::Str),
            "ListNode" => Ok(ValueType::ListNode),
            "TreeNode" => Ok(ValueType::TreeNode),
            other => other
                .strip_prefix("list[")
                .and_then(|rest| rest.strip_suffix(']'))
                .ok_or_else(unknown)?
                .parse()
                .map(ValueType::list)
                .map_err(|_| unknown()),
        }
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
    }

    #[test]
    fn display_is_the_inverse_of_parse() {
        let ty = ValueType::list(ValueType::list(ValueType::Float));
        assert_eq!(ty.to_string(), "list[list[float]]");
        assert_eq!(ty.to_string().parse(), Ok(ty));
    }
}
