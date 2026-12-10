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
    /// On failure, returns every finding: a wrong number of arguments, and each argument (by
    /// index and name) and the `expected` value that does not match its type, each at the first
    /// place in that value where it goes wrong.
    pub fn decode(&self, meta: &Meta) -> Result<TypedCase, Vec<String>> {
        let mut errors = Vec::new();
        let params = &meta.signature.params;
        let mut args = Vec::with_capacity(params.len());
        if self.args.len() != params.len() {
            let names: Vec<&str> = params.iter().map(|p| p.name.as_str()).collect();
            errors.push(format!(
                "has {} argument{} but the signature takes {} ({})",
                self.args.len(),
                if self.args.len() == 1 { "" } else { "s" },
                params.len(),
                names.join(", ")
            ));
        } else {
            for (i, (param, json)) in params.iter().zip(&self.args).enumerate() {
                match Value::decode(&param.ty, json) {
                    Ok(value) => args.push(value),
                    Err(e) => {
                        errors.push(format!("args[{i}] (`{}`, {}): {e}", param.name, param.ty))
                    }
                }
            }
        }
        let expected = match meta.expected_type() {
            None => None,
            Some(ty) => match Value::decode(ty, &self.expected) {
                Ok(value) => Some(value),
                Err(e) => {
                    errors.push(format!("expected ({ty}): {e}"));
                    None
                }
            },
        };
        if errors.is_empty() {
            Ok(TypedCase { args, expected })
        } else {
            Err(errors)
        }
    }

    /// This case in canonical form: [`decode`](Case::decode)d and written back with
    /// [`Value::encode`] (floats with a fractional part, trees without trailing `null`s). Under the
    /// `custom` checker, `expected` stays as written.
    pub fn canonical(&self, meta: &Meta) -> Result<Case, Vec<String>> {
        let typed = self.decode(meta)?;
        Ok(Case {
            args: typed.args.iter().map(Value::encode).collect(),
            expected: typed
                .expected
                .as_ref()
                .map_or_else(|| self.expected.clone(), Value::encode),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn meta(params: &str, returns: &str, checker: &str) -> Meta {
        Meta::parse(&format!(
            "title = \"T\"\ndifficulty = \"Easy\"\n[signature]\nmethod = \"f\"\n\
             returns = \"{returns}\"\nparams = [{params}]\n[checker]\n{checker}\n"
        ))
        .unwrap()
    }

    #[test]
    fn decode_reports_every_bad_value() {
        let meta = meta(
            r#"{ name = "a", type = "int" }, { name = "b", type = "str" }"#,
            "list[int]",
            r#"kind = "exact""#,
        );
        let case = Case::parse(r#"{"args": ["x", 1], "expected": [1, "y"]}"#).unwrap();
        assert_eq!(
            case.decode(&meta).unwrap_err(),
            [
                "args[0] (`a`, int): expected int, found a string",
                "args[1] (`b`, str): expected str, found an integer",
                "expected (list[int]): at [1]: expected int, found a string",
            ]
        );
        let case = Case::parse(r#"{"args": [1], "expected": "z"}"#).unwrap();
        assert_eq!(case.decode(&meta).unwrap_err().len(), 2);
    }

    #[test]
    fn canonical_rewrites_values_but_not_custom_expected() {
        let meta_float = meta(
            r#"{ name = "root", type = "TreeNode" }"#,
            "list[float]",
            r#"kind = "float""#,
        );
        let case = Case::parse(r#"{"args": [[1, 2, null]], "expected": [1, 2]}"#).unwrap();
        let canonical = case.canonical(&meta_float).unwrap();
        assert_eq!(canonical.args, [json!([1, 2])]);
        assert_eq!(
            serde_json::to_string(&canonical.expected).unwrap(),
            "[1.0,2.0]"
        );

        let meta_custom = meta(
            r#"{ name = "root", type = "TreeNode" }"#,
            "list[float]",
            r#"kind = "custom""#,
        );
        let canonical = case.canonical(&meta_custom).unwrap();
        assert_eq!(canonical.args, [json!([1, 2])]);
        assert_eq!(serde_json::to_string(&canonical.expected).unwrap(), "[1,2]");
    }
}
