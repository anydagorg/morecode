"""A still drawing: a palindrome of even length has its centre between two letters."""

from visuals import array, column, still

s = "abbac"


def widest(left, right):
    while left >= 0 and right < len(s) and s[left] == s[right]:
        left, right = left - 1, right + 1
    return s[left + 1 : right]


assert max(len(widest(i, i)) for i in range(len(s))) == 1, "no letter is a centre of more"
assert widest(1, 2) == "abba"

still(
    "The centre is marked. `abba` has no middle letter, so no centre on a letter can find it.",
    column(
        array(s, (0, 2), True, now=1, bad=[0, 2]),
        title="Centres on letters only",
        note="`a` and `b` differ. The best is 1 letter.",
    ),
    column(
        array(s, (0, 3), now=[1, 2], done=[0, 3]),
        title="Centres between letters too",
        note="From `b b` it grows to 4 letters.",
    ),
)
