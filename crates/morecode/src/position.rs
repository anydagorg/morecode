//! Where a lint span starts, for a person: the API counts in UTF-16 code units of the code sent,
//! as the editor does; the CLI and the MCP server give a line and a column.

/// The line and column, both from 1 and the column in characters, of an offset in UTF-16 code
/// units. An offset past the end gives the place just after the last character.
pub fn line_column(code: &str, offset: u64) -> (u64, u64) {
    let (mut units, mut line, mut column) = (0, 1, 1);
    for character in code.chars() {
        if units >= offset {
            break;
        }
        units += character.len_utf16() as u64;
        if character == '\n' {
            line += 1;
            column = 1;
        } else {
            column += 1;
        }
    }
    (line, column)
}

#[cfg(test)]
mod tests {
    use proptest::prelude::*;

    use super::*;

    proptest! {
        /// Whatever precedes a character, its offset gives its line and its place in it.
        #[test]
        fn an_offset_finds_its_character(
            before in "(a|é|€|😀|𝑥|\t|\r|\n){0,40}",
            after in "(b|😀|\n){0,10}",
        ) {
            let offset = before.encode_utf16().count() as u64;
            let line = before.split('\n').count() as u64;
            let column = before.rsplit('\n').next().unwrap().chars().count() as u64 + 1;

            prop_assert_eq!(
                line_column(&format!("{before}{after}"), offset),
                (line, column)
            );
        }
    }
}
