"""A still drawing: two pairs that cross, which a count of each kind does not see."""

from visuals import array, column, still

text, at = "([)]", 2
assert text.count("(") == text.count(")") and text.count("[") == text.count("]")

waiting = [i for i in range(at) if text[i] in "(["]
top = waiting[-1]
assert text[at] == ")" and text[top] == "[" != "("

still(
    "`)` comes in, while `[` is still open. These two pairs cross.",
    column(
        array(text, bad=[0, at]),
        title="Counting: sees no mistake",
        note="One `(`, one `)`: looks fine.",
    ),
    column(
        array(text, now=at, open=top),
        title="Looking at the top: sees it",
        note="`[` is on top. `)` does not fit.",
    ),
)
