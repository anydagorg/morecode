"""Encode and Decode Strings: the inputs of its cases (scripts/content/build_cases.py). No source
has any, so they are all here.
"""

import random

# Characters an encoding is likely to give a meaning of its own, and some far from ASCII.
TRICKY = "#,;:|/\\\"'[]{}()0123456789 \n\t\r\x00\x7féß中😀"
PLAIN = "abcdefghijklmnopqrstuvwxyz"

# The statement's examples, as JSON arguments in the signature's order: cases 1 to n.
EXAMPLES = [
    [["north", "south", "east"]],
    [["a,b", "#4#", ""]],
    [[]],
]


def words(rng, count, longest, alphabet):
    return ["".join(rng.choices(alphabet, k=rng.randint(0, longest))) for _ in range(count)]


def _edges():
    """Inputs of our own: empty strings, would-be separators and escapes, and random lists."""
    yield [[""]]
    yield [["", ""]]
    yield [["", "", "", "x", ""]]
    yield [["#"]]
    yield [["1#a", "2#", "#2"]]
    yield [["10#abcdefghij"]]
    yield [["12", "3", "456"]]
    yield [[",", ",,", ""]]
    yield [["/", "//", "/;", ";/"]]
    yield [["\\", "\\n", "\\\\", '"']]
    yield [['["a", "b"]', "[]", "null"]]
    yield [["line\nbreak", "tab\there", "\r\n", "\x00"]]
    yield [["héllo", "中文", "😀🙂", "Ω≈ç√"]]
    rng = random.Random("morecode:codec:small")
    for count, longest in ((1, 10), (3, 5), (5, 8), (8, 12), (13, 3), (20, 20)):
        yield [words(rng, count, longest, TRICKY)]
        yield [words(rng, count, longest, PLAIN + "#,")]


CASES = list(_edges())


def valid(strs) -> bool:
    """The constraints of problem.md (a lone surrogate is not a character)."""
    return len(strs) <= 200 and all(
        len(s) <= 200 and not any("\ud800" <= c <= "\udfff" for c in s) for s in strs
    )


def large(rng):
    """200 strings of up to 200 characters: letters, tricky characters, and the longest of all."""
    yield [words(rng, 200, 200, PLAIN)]
    yield [words(rng, 200, 200, TRICKY[:30])]
    yield [["".join(rng.choices(PLAIN, k=200)) for _ in range(200)]]
    yield [["#" * 200] * 200]
    yield [[""] * 200]


# A second solution of our own: escape the separator.
ALTERNATIVE = """
class Solution:
    def encode(self, strs):
        return "".join(s.replace("/", "//") + "/;" for s in strs)

    def decode(self, s):
        pieces = re.findall(r"((?:[^/]|//)*)/;", s)
        return [piece.replace("//", "/") for piece in pieces]
"""
