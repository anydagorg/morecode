"""A still drawing: what each of the three techniques searches in, one to a column."""

from visuals import array, column, still

nums, turned, speeds = [2, 4, 5, 8, 9], [6, 8, 9, 1, 3], [1, 2, 3, 4, 5]
piles, hours = [5, 8, 3], 6
enough = [sum(-(-pile // speed) for pile in piles) <= hours for speed in speeds]
cut = turned.index(min(turned))
assert nums == sorted(nums) and turned[cut:] + turned[:cut] == sorted(turned)
assert enough == [False, False, True, True, True]

still(
    "Find the picture that looks like your question. Green is the answer.",
    column(
        array(nums, done=nums.index(5)),
        title="Find a boundary",
        note="The list is sorted. Where is 5?",
    ),
    column(
        array(turned, done=turned.index(1)),
        title="Rotated arrays",
        note="It was cut and swapped. Where is 1?",
    ),
    column(
        array(speeds, done=enough.index(True), bad=[i for i, ok in enumerate(enough) if not ok]),
        title="Search on the answer",
        note="No list. Which guess is enough first?",
    ),
)
