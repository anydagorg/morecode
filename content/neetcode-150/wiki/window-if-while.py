"""A still drawing: one letter leaving is not enough, so the window shrinks in a `while`."""

from visuals import array, column, still

s = "abcbad"
assert s[1:4].count("b") == 2, "with `if`, the rule is still broken"
assert len(set(s[2:4])) == 2, "with `while`, it holds"

still(
    "The second `b` came in. One letter leaving is not enough.",
    column(
        array(s, (1, 3), True, bad=[1, 3]),
        title="With if: one leaves",
        note="Two `b` are still inside.",
    ),
    column(
        array(s, (2, 3), done=[2, 3]),
        title="With while: until it holds",
        note="`a` and `b` left. The rule holds.",
    ),
)
