"""A still drawing: a triple is found once when the pair is looked for only after the held number."""

from visuals import array, column, still

nums = [-4, -1, 2, 5]
n = len(nums)
found = [
    (a, b, c)
    for a in range(n)
    for b in range(a + 1, n)
    for c in range(b + 1, n)
    if nums[a] + nums[b] + nums[c] == 0
]
assert found == [(0, 1, 3)], "there is one triple"
triple = found[0]


def hold(held, first):
    """The number held, the others of the triple if they are both from `first` on."""
    others = [i for i in triple if i != held]
    seen = all(i >= first for i in others)
    return array(nums, (first, n - 1), open=held, done=others if seen else None, hold=held), seen


everywhere = [hold(held, 0) for held in triple]
after = [hold(held, held + 1) for held in triple]
assert [seen for _, seen in everywhere] == [True] * 3
assert [seen for _, seen in after] == [True, False, False]

still(
    "`-4 - 1 + 5 = 0`. Hold each of the three in turn. The frame is where you look for the other two.",
    column(
        *(picture for picture, _ in everywhere),
        title="Look everywhere",
        note="The same triple, three times.",
    ),
    column(
        *(picture for picture, _ in after),
        title="Look only after it",
        note="Once, when its first number is held.",
    ),
)
