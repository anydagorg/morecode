"""A still drawing: what is wrong in the middle stays wrong in every wider piece."""

from visuals import array, column, still

s = "abbac"


def grown(left, right, done=None):
    """The piece from `left` to `right`, broken when its middle two letters differ."""
    a = (left + right) // 2
    broken = s[a] != s[a + 1]
    piece = s[left : right + 1]
    assert broken == (piece != piece[::-1])
    return array(s, (left, right), broken, done=done, bad=[a, a + 1] if broken else None)


still(
    "A wider piece keeps its middle. When the middle is wrong, no wider piece can be right.",
    column(
        grown(2, 3),
        grown(1, 4),
        title="The middle differs: stop",
        note="`b a` is wrong, so `b b a c` is too.",
    ),
    column(
        grown(1, 2),
        grown(0, 3, done=range(4)),
        title="The middle is right: go on",
        note="Only the two `a` are left to check.",
    ),
)
