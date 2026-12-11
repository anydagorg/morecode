//! Where a lint span starts, for a person: the API counts in UTF-16 code units of the code sent,
//! as the editor does; the CLI and the MCP server give a line and a column.

/// The line and column, both from 1 and the column in characters, of an offset in UTF-16 code
/// units. An offset past the end gives the place just after the last character.
///
/// As ruff has it, a line ends at `\n`, `\r\n` or a lone `\r`, and a leading byte order mark takes a
/// code unit but no column.
pub fn line_column(code: &str, offset: u64) -> (u64, u64) {
    let (mut units, mut line, mut column) = (0, 1, 1);
    let mut characters = code.chars().peekable();
    if characters.next_if_eq(&'\u{feff}').is_some() {
        units = 1;
    }
    while units < offset {
        let Some(character) = characters.next() else {
            break;
        };
        units += character.len_utf16() as u64;
        if character == '\n' || (character == '\r' && characters.peek() != Some(&'\n')) {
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

    #[test]
    fn a_leading_byte_order_mark_is_not_a_column() {
        // `os` is at units 8 and 9: the mark is unit 0.
        let code = "\u{feff}import os\n";
        assert_eq!(line_column(code, 8), (1, 8));
        assert_eq!(line_column(code, 1), (1, 1));
        assert_eq!(line_column(code, 0), (1, 1));
        // Anywhere else it is a character like any other.
        assert_eq!(line_column("a\u{feff}b", 2), (1, 3));
        assert_eq!(line_column("a\n\u{feff}b", 3), (2, 2));
    }

    #[test]
    fn a_lone_carriage_return_ends_a_line() {
        assert_eq!(line_column("x = 1\rimport os\r", 13), (2, 8));
        // With a newline after it, the two are one ending.
        assert_eq!(line_column("x = 1\r\nimport os\r\n", 14), (2, 8));
        assert_eq!(line_column("a\r\nb", 2), (1, 3));
        assert_eq!(line_column("a\r\rb", 3), (3, 1));
    }

    proptest! {
        /// Whatever precedes a character, its offset gives its line and its place in it.
        #[test]
        fn an_offset_finds_its_character(
            mark in "\u{feff}?",
            before in "(a|é|€|😀|𝑥|\t|\r|\n){0,40}",
            after in "(b|😀|\r|\n){0,10}",
        ) {
            let offset = (mark.encode_utf16().count() + before.encode_utf16().count()) as u64;
            // Between the two halves of a `\r\n`, the `\r` is still a character of its line.
            let split = before.ends_with('\r') && after.starts_with('\n');
            let text = if split { &before[..before.len() - 1] } else { &before[..] };
            let text = text.replace("\r\n", "\n").replace('\r', "\n");
            let line = text.split('\n').count() as u64;
            let last = text.rsplit('\n').next().unwrap();
            let column = last.chars().count() as u64 + 1 + u64::from(split);

            prop_assert_eq!(
                line_column(&format!("{mark}{before}{after}"), offset),
                (line, column)
            );
        }
    }
}
