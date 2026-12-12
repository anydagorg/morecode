//! `tests/NNN.json`: one case, `{"args": [...], "expected": ...}`.

use serde::{Deserialize, Serialize};
use serde_json::Value as Json;

use super::design::{CALLS, CALLS_TYPE, Call, encode_calls, encode_results};
use super::meta::{Meta, Signature};
use super::types::ValueType;
use super::value::{Value, count_in_tree};

/// One case file as JSON, before it is checked against a signature.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Case {
    /// One JSON value per parameter, in order. For a design problem, the constructor's arguments
    /// and then the calls ([`Meta::case_inputs`]).
    pub args: Vec<Json>,
    /// The expected return value; for `in-place`, the argument's value after the call; for
    /// `custom`, any JSON that `check.py` understands; for a design problem, each call's result;
    /// for a round trip, the argument itself.
    pub expected: Json,
}

impl Signature {
    /// Checks `args` against the parameters and reads them: one value per parameter, in order.
    ///
    /// On failure, returns every finding: a wrong number of arguments, or each argument (by index
    /// and name) that does not match its type, at the first place in it where it goes wrong. A
    /// `TreeNode in <param>` argument must be the value of exactly one node of that argument.
    pub fn decode_args(&self, args: &[Json]) -> Result<Vec<Value>, Vec<String>> {
        let params = &self.params;
        if args.len() != params.len() {
            let names: Vec<&str> = params.iter().map(|p| p.name.as_str()).collect();
            return Err(vec![format!(
                "has {} argument{} but the signature takes {} ({})",
                args.len(),
                if args.len() == 1 { "" } else { "s" },
                params.len(),
                names.join(", ")
            )]);
        }
        let mut values = Vec::with_capacity(params.len());
        let mut errors = Vec::new();
        for (i, (param, json)) in params.iter().zip(args).enumerate() {
            match Value::decode(&param.ty, json) {
                Ok(value) => values.push(value),
                Err(e) => errors.push(format!("args[{i}] (`{}`, {}): {e}", param.name, param.ty)),
            }
        }
        if errors.is_empty() {
            for (i, param) in params.iter().enumerate() {
                if let Err(e) = self.node_in_args(&param.ty, &values[i], &values) {
                    errors.push(format!("args[{i}] (`{}`, {}): {e}", param.name, param.ty));
                }
            }
        }
        if errors.is_empty() {
            Ok(values)
        } else {
            Err(errors)
        }
    }
}

impl Signature {
    /// Checks that `value`, of type `ty`, is the value of exactly one node of the tree it is in,
    /// when `ty` is `TreeNode in <param>`; `args` are the decoded arguments. Other types pass.
    pub fn node_in_args(
        &self,
        ty: &ValueType,
        value: &Value,
        args: &[Value],
    ) -> Result<(), String> {
        let (Some(tree), Value::Int(v)) = (ty.node_in(), value) else {
            return Ok(());
        };
        let nodes = self
            .params
            .iter()
            .position(|p| p.name == tree)
            .and_then(|i| args.get(i));
        let Some(Value::TreeNode(nodes)) = nodes else {
            return Err(format!("`{tree}` is not a TreeNode parameter"));
        };
        match count_in_tree(nodes, *v) {
            1 => Ok(()),
            0 => Err(format!("{v} is not the value of a node of `{tree}`")),
            n => Err(format!(
                "{v} is the value of {n} nodes of `{tree}`; it must name exactly one"
            )),
        }
    }
}

/// A case whose values have been checked against the signature.
#[derive(Debug, Clone, PartialEq)]
pub struct TypedCase {
    /// One value per parameter; for a design problem, per parameter of the constructor.
    pub args: Vec<Value>,
    /// The expected value, or `None` under the `custom` checker, whose `expected` stays raw JSON
    /// in [`Case::expected`], for a design problem (see [`TypedCase::calls`]), and when no
    /// expected value was given.
    pub expected: Option<Value>,
    /// A design problem's calls, in order; empty for any other problem.
    pub calls: Vec<Call>,
    /// A design problem's expected results, one per call (`None` for a method that returns
    /// `None`); `None` for any other problem, and when no expected value was given.
    pub results: Option<Vec<Option<Value>>>,
}

impl TypedCase {
    /// The arguments as canonical JSON: for a design problem, the calls last.
    pub fn encode_args(&self, meta: &Meta) -> Vec<Json> {
        let mut args: Vec<Json> = self.args.iter().map(Value::encode).collect();
        if meta.design.is_some() {
            args.push(encode_calls(&self.calls));
        }
        args
    }
}

/// One input of a case, as shown with it: a parameter, or a design problem's `calls`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CaseInput {
    /// The parameter's name, or `calls`.
    pub name: String,
    /// The parameter's type as Python writes it, or `list[call]` for the calls.
    pub ty: String,
}

impl Meta {
    /// What a case's `args` are, in order: the signature's parameters, followed for a design
    /// problem by `calls` (of type `list[call]`, each call `[method, arg, …]`).
    pub fn case_inputs(&self) -> Vec<CaseInput> {
        let mut inputs: Vec<CaseInput> = self
            .signature
            .params
            .iter()
            .map(|p| CaseInput {
                name: p.name.clone(),
                ty: p.ty.to_string(),
            })
            .collect();
        if self.design.is_some() {
            inputs.push(CaseInput {
                name: CALLS.to_owned(),
                ty: CALLS_TYPE.to_owned(),
            });
        }
        inputs
    }

    /// The type of a case's `expected`, as Python writes it: [`Meta::expected_type`], `list` for a
    /// design problem's results, or `any` for `custom`.
    pub fn expected_type_name(&self) -> String {
        match (self.expected_type(), &self.design) {
            (_, Some(_)) => "list".to_owned(),
            (Some(ty), None) => ty.to_string(),
            (None, None) => "any".to_owned(),
        }
    }

    /// Checks a case's `args`, and its `expected` value when there is one, against this problem
    /// and reads them.
    ///
    /// On failure, returns every finding: a wrong number of arguments, and each argument (by
    /// index and name) and the `expected` value that does not match its type, each at the first
    /// place in that value where it goes wrong. A round trip's `expected` must also equal its
    /// argument.
    pub fn decode_case(
        &self,
        args: &[Json],
        expected: Option<&Json>,
    ) -> Result<TypedCase, Vec<String>> {
        let Some(design) = &self.design else {
            return self.decode_method_case(args, expected);
        };
        let params = &self.signature.params;
        let mut errors = Vec::new();
        let mut values = Vec::new();
        let mut calls = None;
        if args.len() == params.len() + 1 {
            match self.signature.decode_args(&args[..params.len()]) {
                Ok(decoded) => values = decoded,
                Err(found) => errors.extend(found),
            }
            match design.decode_calls(&args[params.len()]) {
                Ok(decoded) => calls = Some(decoded),
                Err(e) => errors.push(format!("args[{}] (`{CALLS}`): {e}", params.len())),
            }
        } else {
            let names: Vec<&str> = params
                .iter()
                .map(|p| p.name.as_str())
                .chain([CALLS])
                .collect();
            errors.push(format!(
                "has {} argument{} but the design takes {} ({})",
                args.len(),
                if args.len() == 1 { "" } else { "s" },
                names.len(),
                names.join(", ")
            ));
        }
        let results = match (expected, &calls) {
            (Some(json), Some(calls)) => match design.decode_results(calls, json) {
                Ok(results) => Some(results),
                Err(e) => {
                    errors.push(format!("expected (one result per call): {e}"));
                    None
                }
            },
            _ => None,
        };
        if errors.is_empty() {
            Ok(TypedCase {
                args: values,
                expected: None,
                calls: calls.unwrap_or_default(),
                results,
            })
        } else {
            Err(errors)
        }
    }

    fn decode_method_case(
        &self,
        args: &[Json],
        expected: Option<&Json>,
    ) -> Result<TypedCase, Vec<String>> {
        let (args, mut errors) = match self.signature.decode_args(args) {
            Ok(args) => (args, Vec::new()),
            Err(errors) => (Vec::new(), errors),
        };
        let expected = match (self.expected_type(), expected) {
            (Some(ty), Some(json)) => match Value::decode(ty, json) {
                Ok(value) => {
                    // A `TreeNode in <param>` must name exactly one node of that argument's tree.
                    if errors.is_empty()
                        && let Err(e) = self.signature.node_in_args(ty, &value, &args)
                    {
                        errors.push(format!("expected ({ty}): {e}"));
                    }
                    Some(value)
                }
                Err(e) => {
                    errors.push(format!("expected ({ty}): {e}"));
                    None
                }
            },
            _ => None,
        };
        if self.round_trip.is_some()
            && let ([arg], Some(expected)) = (args.as_slice(), &expected)
            && arg != expected
        {
            let name = &self.signature.params[0].name;
            errors.push(format!(
                "expected: a round trip gives back what it was given, so expected must equal \
                 `{name}`"
            ));
        }
        if errors.is_empty() {
            Ok(TypedCase {
                args,
                expected,
                calls: Vec::new(),
                results: None,
            })
        } else {
            Err(errors)
        }
    }

    /// A case's `args`, and its `expected` value when there is one, in canonical form, or every
    /// finding of [`Meta::decode_case`]. Under the `custom` checker, `expected` stays as given.
    pub fn canonical_case(
        &self,
        args: &[Json],
        expected: Option<&Json>,
    ) -> Result<(Vec<Json>, Option<Json>), Vec<String>> {
        let typed = self.decode_case(args, expected)?;
        let expected = match (&typed.results, &typed.expected) {
            (Some(results), _) => Some(encode_results(results)),
            (None, Some(value)) => Some(value.encode()),
            (None, None) => expected.cloned(),
        };
        Ok((typed.encode_args(self), expected))
    }
}

impl Case {
    /// Parses a case file.
    pub fn parse(text: &str) -> Result<Case, serde_json::Error> {
        serde_json::from_str(text)
    }

    /// Checks this case against a problem's signature and checker, and reads its values
    /// ([`Meta::decode_case`]).
    ///
    /// On failure, returns every finding: a wrong number of arguments, and each argument (by
    /// index and name) and the `expected` value that does not match its type, each at the first
    /// place in that value where it goes wrong.
    pub fn decode(&self, meta: &Meta) -> Result<TypedCase, Vec<String>> {
        meta.decode_case(&self.args, Some(&self.expected))
    }

    /// This case in canonical form: [`decode`](Case::decode)d and written back with
    /// [`Value::encode`] (floats with a fractional part, trees without trailing `null`s). Under the
    /// `custom` checker, `expected` stays as written.
    pub fn canonical(&self, meta: &Meta) -> Result<Case, Vec<String>> {
        let (args, expected) = meta.canonical_case(&self.args, Some(&self.expected))?;
        Ok(Case {
            args,
            expected: expected.unwrap_or_else(|| self.expected.clone()),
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
    fn a_node_in_a_tree_is_one_of_its_values() {
        let meta = meta(
            r#"{ name = "root", type = "TreeNode" }, { name = "p", type = "TreeNode in root" }"#,
            "TreeNode in root",
            r#"kind = "exact""#,
        );
        let ok = Case::parse(r#"{"args": [[2, 1, 3], 3], "expected": 2}"#).unwrap();
        assert_eq!(
            ok.decode(&meta).unwrap().args,
            [
                Value::TreeNode(vec![Some(2), Some(1), Some(3)]),
                Value::Int(3)
            ]
        );
        // The expected value is checked only once the arguments are right.
        let case = Case::parse(r#"{"args": [[2, 1, 1], 4], "expected": 1}"#).unwrap();
        assert_eq!(
            case.decode(&meta).unwrap_err(),
            ["args[1] (`p`, TreeNode in root): 4 is not the value of a node of `root`"]
        );
        let case = Case::parse(r#"{"args": [[2, 1, 1], 2], "expected": 1}"#).unwrap();
        assert_eq!(
            case.decode(&meta).unwrap_err(),
            [
                "expected (TreeNode in root): 1 is the value of 2 nodes of `root`; it must name \
              exactly one"
            ]
        );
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
