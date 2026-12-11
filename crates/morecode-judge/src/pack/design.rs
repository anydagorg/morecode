//! Design problems and round trips: a class driven by more than one method.
//!
//! A **design problem** (Min Stack, LRU Cache) is a class the case drives through a sequence of
//! calls. `[signature]` is its constructor (`method = "__init__"`, `returns = "None"`) and
//! `[design]` lists the other methods:
//!
//! ```toml
//! [design]
//! methods = [
//!   { name = "push", params = [{ name = "val", type = "int" }], returns = "None" },
//!   { name = "getMin", returns = "int" },
//! ]
//! ```
//!
//! A case's `args` are the constructor's arguments followed by `calls`, the sequence of calls,
//! each `[method, arg, …]`; its `expected` is the list of results, one per call, `null` for a
//! method that returns `None`:
//!
//! ```json
//! {"args": [[["push", -2], ["push", 0], ["getMin"]]], "expected": [null, null, -2]}
//! ```
//!
//! A **round trip** (Encode and Decode Strings, Serialize and Deserialize a Binary Tree) is a pair
//! of methods where one undoes the other. `[signature]` is the encoding method, with the one
//! parameter it encodes, and `[round_trip]` names the decoding one, whose types are the reverse:
//!
//! ```toml
//! [round_trip]
//! decode = "deserialize"
//! ```
//!
//! A case is `{"args": [x], "expected": x}`: the judge checks that decoding what the encoding
//! gave returns `x`, so `expected` must equal the argument.
//!
//! [`Design::decode_calls`] and [`encode_calls`] are the call sequence's codec: for every
//! sequence, decoding its encoding gives it back, and encoding a decoded sequence gives its
//! canonical form.

use std::fmt::Write as _;

use serde::{Deserialize, Serialize};
use serde_json::Value as Json;

use super::meta::Param;
use super::types::ReturnType;
use super::value::{DecodeError, Value};

/// The name of a design problem's constructor, which its `[signature]` describes.
pub const CONSTRUCTOR: &str = "__init__";

/// The name of the input that holds a design case's calls, after the constructor's arguments.
pub const CALLS: &str = "calls";

/// The type of [`CALLS`] as it is shown: a list of calls, each `[method, arg, …]`.
pub const CALLS_TYPE: &str = "list[call]";

/// `[design]`: the methods a design problem's cases call.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Design {
    /// The methods a call may name, other than the constructor.
    pub methods: Vec<Method>,
}

/// One method of a design problem's class.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Method {
    /// The method's name, as Python writes it (`getMin`).
    pub name: String,
    /// The parameters after `self`, in order; none when left out.
    #[serde(default)]
    pub params: Vec<Param>,
    /// What it returns; `None` for a method whose result is not checked.
    pub returns: ReturnType,
}

/// `[round_trip]`: the method that undoes `[signature]`'s.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct RoundTrip {
    /// The decoding method's name. It takes what the signature's method returns, and returns a
    /// value of the type of that method's one parameter.
    pub decode: String,
}

/// One call of a design case: a method of the class and its arguments.
#[derive(Debug, Clone, PartialEq)]
pub struct Call {
    /// The method's name.
    pub method: String,
    /// One value per parameter of the method.
    pub args: Vec<Value>,
}

impl Call {
    /// This call as canonical JSON: `["push", -2]`.
    pub fn encode(&self) -> Json {
        std::iter::once(Json::String(self.method.clone()))
            .chain(self.args.iter().map(Value::encode))
            .collect()
    }
}

/// A call sequence as canonical JSON: `[["push", -2], ["getMin"]]`.
pub fn encode_calls(calls: &[Call]) -> Json {
    calls.iter().map(Call::encode).collect()
}

/// A design case's expected results as canonical JSON: each result, or `null` for `None`.
pub fn encode_results(results: &[Option<Value>]) -> Json {
    results
        .iter()
        .map(|result| result.as_ref().map_or(Json::Null, Value::encode))
        .collect()
}

fn error(at: String, reason: impl Into<String>) -> DecodeError {
    DecodeError {
        at,
        reason: reason.into(),
    }
}

/// `push`, `push or pop`, `push, pop or top`.
fn one_of(names: &[&str]) -> String {
    match names {
        [] => String::new(),
        [one] => (*one).to_owned(),
        [rest @ .., last] => format!("{} or {last}", rest.join(", ")),
    }
}

impl Design {
    /// The method with this name.
    pub fn method(&self, name: &str) -> Option<&Method> {
        self.methods.iter().find(|m| m.name == name)
    }

    /// Reads a call sequence: a JSON array of calls, each `[method, arg, …]` naming one of the
    /// methods, with one argument of the right type per parameter.
    ///
    /// Fails at the first place that does not fit, as [`Value::decode`] does: `at` is the call's
    /// index, then the item's in it (`[2][1]` is call 2's first argument, after the name).
    pub fn decode_calls(&self, json: &Json) -> Result<Vec<Call>, DecodeError> {
        let calls = json.as_array().ok_or_else(|| {
            error(
                String::new(),
                "expected a list of calls, each [method, arg, …]",
            )
        })?;
        calls
            .iter()
            .enumerate()
            .map(|(i, call)| self.decode_call(call).map_err(|e| e.at_call(i)))
            .collect()
    }

    fn decode_call(&self, json: &Json) -> Result<Call, DecodeError> {
        let Some((name, args)) = json.as_array().and_then(|items| items.split_first()) else {
            return Err(error(
                String::new(),
                "a call is [method, arg, …], with the method's name first",
            ));
        };
        let name = name.as_str().ok_or_else(|| {
            error(
                "[0]".to_owned(),
                "a call starts with the method's name, a string",
            )
        })?;
        let method = self.method(name).ok_or_else(|| {
            let names: Vec<&str> = self.methods.iter().map(|m| m.name.as_str()).collect();
            error(
                "[0]".to_owned(),
                format!("unknown method `{name}` (expected {})", one_of(&names)),
            )
        })?;
        if args.len() != method.params.len() {
            let names: Vec<&str> = method.params.iter().map(|p| p.name.as_str()).collect();
            return Err(error(
                String::new(),
                format!(
                    "{name} takes {} argument{} ({}), found {}",
                    method.params.len(),
                    if method.params.len() == 1 { "" } else { "s" },
                    names.join(", "),
                    args.len()
                ),
            ));
        }
        let args = method
            .params
            .iter()
            .zip(args)
            .enumerate()
            .map(|(i, (param, json))| {
                Value::decode(&param.ty, json).map_err(|e| {
                    let place = format!("[{}]{}", i + 1, e.at);
                    error(
                        place,
                        format!("argument `{}` ({}): {}", param.name, param.ty, e.reason),
                    )
                })
            })
            .collect::<Result<_, _>>()?;
        Ok(Call {
            method: name.to_owned(),
            args,
        })
    }

    /// Reads a design case's expected results: one per call, of the called method's return type,
    /// and `null` for a method that returns `None`.
    pub fn decode_results(
        &self,
        calls: &[Call],
        json: &Json,
    ) -> Result<Vec<Option<Value>>, DecodeError> {
        let results = json
            .as_array()
            .ok_or_else(|| error(String::new(), "expected a list of results, one per call"))?;
        if results.len() != calls.len() {
            return Err(error(
                String::new(),
                format!(
                    "{} result{} for {} call{}; there is one per call, null for a method that \
                     returns None",
                    results.len(),
                    if results.len() == 1 { "" } else { "s" },
                    calls.len(),
                    if calls.len() == 1 { "" } else { "s" },
                ),
            ));
        }
        calls
            .iter()
            .zip(results)
            .enumerate()
            .map(|(i, (call, json))| {
                let returns = self
                    .method(&call.method)
                    .map_or(&ReturnType::None, |m| &m.returns);
                match returns.value() {
                    None if json.is_null() => Ok(None),
                    None => Err(error(
                        format!("[{i}]"),
                        format!("the result of {} (None): expected null", call.method),
                    )),
                    Some(ty) => Value::decode(ty, json).map(Some).map_err(|e| {
                        error(
                            format!("[{i}]{}", e.at),
                            format!("the result of {} ({ty}): {}", call.method, e.reason),
                        )
                    }),
                }
            })
            .collect()
    }
}

impl DecodeError {
    /// This error, inside call `index` of a sequence.
    fn at_call(mut self, index: usize) -> Self {
        self.at = format!("[{index}]{}", self.at);
        self
    }
}

/// A call as the user reads it in a reason: `push(-2)`, `get(1)`, cut when long.
pub fn describe_call(call: &Json) -> String {
    const SHOWN: usize = 60;
    let Some((name, args)) = call.as_array().and_then(|items| items.split_first()) else {
        return call.to_string();
    };
    let mut text = name
        .as_str()
        .map_or_else(|| name.to_string(), str::to_owned);
    text.push('(');
    for (i, arg) in args.iter().enumerate() {
        if i > 0 {
            text.push_str(", ");
        }
        let _ = write!(text, "{arg}");
    }
    text.push(')');
    match text.char_indices().nth(SHOWN) {
        Some((end, _)) => format!("{}…)", &text[..end]),
        None => text,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn min_stack() -> Design {
        toml::from_str(
            r#"
            methods = [
              { name = "push", params = [{ name = "val", type = "int" }], returns = "None" },
              { name = "pop", returns = "None" },
              { name = "top", returns = "int" },
              { name = "getMin", returns = "int" },
            ]
            "#,
        )
        .unwrap()
    }

    #[test]
    fn decodes_and_encodes_a_sequence() {
        let design = min_stack();
        let json = json!([["push", -2], ["push", 0], ["getMin"], ["pop"], ["top"]]);
        let calls = design.decode_calls(&json).unwrap();
        assert_eq!(calls[0].args, [Value::Int(-2)]);
        assert_eq!(calls[2].args, []);
        assert_eq!(encode_calls(&calls), json);
        let results = design
            .decode_results(&calls, &json!([null, null, -2, null, -2]))
            .unwrap();
        assert_eq!(results[2], Some(Value::Int(-2)));
        assert_eq!(encode_results(&results), json!([null, null, -2, null, -2]));
    }

    #[test]
    fn says_where_a_call_goes_wrong() {
        let design = min_stack();
        let wrong = |json: Json| design.decode_calls(&json).unwrap_err().to_string();
        assert_eq!(
            wrong(json!({"push": 1})),
            "expected a list of calls, each [method, arg, …]"
        );
        assert_eq!(
            wrong(json!([["push", 1], ["peek"]])),
            "at [1][0]: unknown method `peek` (expected push, pop, top or getMin)"
        );
        assert_eq!(
            wrong(json!([["push"]])),
            "at [0]: push takes 1 argument (val), found 0"
        );
        assert_eq!(
            wrong(json!([["push", "x"]])),
            "at [0][1]: argument `val` (int): expected int, found a string"
        );
        assert_eq!(
            wrong(json!([[], 3])),
            "at [0]: a call is [method, arg, …], with the method's name first"
        );
        assert_eq!(
            wrong(json!([[3]])),
            "at [0][0]: a call starts with the method's name, a string"
        );
    }

    #[test]
    fn says_where_a_result_goes_wrong() {
        let design = min_stack();
        let calls = design
            .decode_calls(&json!([["push", 1], ["getMin"]]))
            .unwrap();
        let wrong = |json: Json| {
            design
                .decode_results(&calls, &json)
                .unwrap_err()
                .to_string()
        };
        assert_eq!(
            wrong(json!([null])),
            "1 result for 2 calls; there is one per call, null for a method that returns None"
        );
        assert_eq!(
            wrong(json!([1, 1])),
            "at [0]: the result of push (None): expected null"
        );
        assert_eq!(
            wrong(json!([null, null])),
            "at [1]: the result of getMin (int): expected int, found null"
        );
    }

    #[test]
    fn describes_a_call_briefly() {
        assert_eq!(describe_call(&json!(["getMin"])), "getMin()");
        assert_eq!(describe_call(&json!(["put", 1, "a"])), "put(1, \"a\")");
        let long = describe_call(&json!(["push", "x".repeat(100)]));
        assert!(long.ends_with("…)") && long.chars().count() == 62, "{long}");
    }
}
