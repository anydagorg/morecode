//! What the checker tests share.

use morecode_judge::pack::{Meta, Problem};

/// A problem with one parameter per `(name, type)`, a return type and a `[checker]` body.
pub fn problem(params: &[(&str, &str)], returns: &str, checker: &str) -> Problem {
    let params: Vec<String> = params
        .iter()
        .map(|(name, ty)| format!("{{ name = \"{name}\", type = \"{ty}\" }}"))
        .collect();
    let meta = Meta::parse(&format!(
        "title = \"T\"\ndifficulty = \"Easy\"\n[signature]\nmethod = \"f\"\n\
         returns = \"{returns}\"\nparams = [{}]\n[checker]\n{checker}\n",
        params.join(", ")
    ))
    .unwrap();
    assert!(meta.errors().is_empty(), "{:?}", meta.errors());
    Problem {
        slug: "t".to_owned(),
        meta,
        statement: String::new(),
        hints: Vec::new(),
        solution: String::new(),
        reference: String::new(),
        starter: String::new(),
        check: None,
        cases: Vec::new(),
    }
}
