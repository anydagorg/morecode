"""A still drawing: a number that is kept before it looks finds itself."""

from visuals import column, row, still

nums, target = [4, 9, 1, 5, 3, 6], 8


def kept(before_looking):
    """The places in the dictionary at the moment the first number looks for its partner."""
    return [i if before_looking and i == 0 else "" for i in range(len(nums))]


assert target - nums[0] == nums[0] and nums.count(nums[0]) == 1, "it needs itself, and there is one"

still(
    f"`4` needs `4` to make {target}, and there is only one. This is the dictionary when it looks.",
    column(
        row(kept(True), "place", "number", names=nums, bad=0),
        title="Keep it, then look",
        note="`4` finds itself: a wrong pair.",
    ),
    column(
        row(kept(False), "place", "number", names=nums),
        title="Look, then keep it",
        note="The dictionary is empty: no pair yet.",
    ),
)
