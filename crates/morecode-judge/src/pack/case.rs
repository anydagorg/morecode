//! `tests/NNN.json`: one case, `{"args": [...], "expected": ...}`.

use serde::{Deserialize, Serialize};
use serde_json::Value as Json;

use super::meta::Meta;
use super::value::Value;

/// One case file as JSON, before it is checked against a signature.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Case {
    /// One JSON value per parameter, in order.
    pub args: Vec<Json>,
    /// The expected return value; for `in-place`, the argument's value after the call; for
    /// `custom`, any JSON that `check.py` understands.
    pub expected: Json,
}

/// A case whose values have been checked against the signature.
#[derive(Debug, Clone, PartialEq)]
pub struct TypedCase {
    /// One value per parameter.
    pub args: Vec<Value>,
    /// The expected value, or `None` under the `custom` checker, whose `expected` stays raw JSON
    /// in [`Case::expected`].
    pub expected: Option<Value>,
}

impl Case {
    /// Parses a case file.
    pub fn parse(text: &str) -> Result<Case, serde_json::Error> {
        serde_json::from_str(text)
    }

    /// Checks this case against a problem's signature and checker, and reads its values.
    ///
    /// The error names the first problem: a wrong number of arguments, or the argument (by index
    /// and name) or `expected` value that does not match its type.
    pub fn decode(&self, meta: &Meta) -> Result<TypedCase, String> {
        let params = &meta.signature.params;
        if self.args.len() != params.len() {
            let names: Vec<&str> = params.iter().map(|p| p.name.as_str()).collect();
            return Err(format!(
                "has {} argument{} but the signature takes {} ({})",
                self.args.len(),
                if self.args.len() == 1 { "" } else { "s" },
                params.len(),
                names.join(", ")
            ));
        }
        let args = params
            .iter()
            .zip(&self.args)
            .enumerate()
            .map(|(i, (param, json))| {
                Value::decode(&param.ty, json)
                    .map_err(|e| format!("args[{i}] (`{}`, {}): {e}", param.name, param.ty))
            })
            .collect::<Result<_, _>>()?;
        let expected = meta
            .expected_type()
            .map(|ty| {
                Value::decode(ty, &self.expected).map_err(|e| format!("expected ({ty}): {e}"))
            })
            .transpose()?;
        Ok(TypedCase { args, expected })
    }
}
