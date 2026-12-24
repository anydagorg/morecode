"""A still drawing: the first of two equal numbers has to be held, or a triple is lost."""

from visuals import array, column, still

nums = sorted([2, -4, -1, 5, -4, -1])


def triples(skip):
    found = []
    for i, x in enumerate(nums):
        if skip(i):
            continue
        found += [
            (i, j, k)
            for j in range(i + 1, len(nums))
            for k in range(j + 1, len(nums))
            if x + nums[j] + nums[k] == 0
        ]
    return found


wrong = triples(lambda i: i + 1 < len(nums) and nums[i] == nums[i + 1])
good = triples(lambda i: i > 0 and nums[i] == nums[i - 1])
i, lost = 2, (2, 3, 4)
assert [nums[at] for at in lost] == [-1, -1, 2]
assert lost in good and lost not in wrong
assert nums[i] == nums[i + 1] and nums[i] != nums[i - 1]

still(
    "`i` is at the first `-1`. It starts the triple `-1, -1, 2`, so it has to be held.",
    column(
        array(nums, bad=i, i=i),
        title="Skip if equal to the next",
        note="It is skipped, and the triple is lost.",
    ),
    column(
        array(nums, done=list(lost), i=i),
        title="Skip if equal to the one before",
        note="It is held, and the triple is found.",
    ),
)
