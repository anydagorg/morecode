"""A still drawing: the questions of the topic, told apart by what the answer looks like."""

from itertools import pairwise

from visuals import array, column, still

values, picks = [6, 7, 6, 1, 2, 9], [0, 2, 5]
assert all(b - a > 1 for a, b in pairwise(picks)), "no two neighbours"
nums, run = [3, 8, 4, 1, 5, 2], [0, 2, 4]
assert all(nums[a] < nums[b] for a, b in pairwise(run)), "the run rises"
amounts, coins = list(range(7)), [1, 3, 4]
stops = [0, 3, 6]
assert all(b - a in coins for a, b in pairwise(stops)) and 6 not in coins, "two coins, not one"
s, first, last = "abbac", 0, 3
assert s[first : last + 1] == s[first : last + 1][::-1]

still(
    "Find the picture that looks like your question.",
    column(
        array(values, done=picks),
        array(nums, done=run),
        title="Pick items in order",
        note="Above: no two neighbours. Below: each larger than the last.",
    ),
    column(
        array(amounts, done=stops),
        array(s, (first, last), done=range(first, last + 1)),
        title="Build it up, piece by piece",
        note="Above: reach 6 in the fewest steps. Below: the same both ways.",
    ),
)
