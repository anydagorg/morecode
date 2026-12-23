"""A still drawing: a broken window stays broken when it grows, so its start is finished."""

from visuals import array, column, still

s = "abcbad"


def window(first, last, done=None):
    """The window, broken while the letter `b` is in it twice."""
    twice = [i for i in range(first, last + 1) if s[i] == "b"]
    broken = len(twice) > 1
    assert broken == (len(set(s[first : last + 1])) < last + 1 - first)
    return array(s, (first, last), broken, done=done, bad=twice if broken else None)


still(
    "Once `a b c b` is broken, making it wider can't repair it. Only a later start can.",
    column(window(0, 3), window(0, 4), window(0, 5), title="Same start, wider: still broken"),
    column(
        window(1, 3),
        window(2, 3),
        window(2, 5, done=range(2, 6)),
        title="Next start, until it holds",
    ),
)
