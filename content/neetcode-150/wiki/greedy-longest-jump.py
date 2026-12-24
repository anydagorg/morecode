"""A still drawing: the longest jump lands on a bad place, a shorter one on a better place."""

from visuals import array, column, still

nums = [2, 4, 1, 1, 3, 1, 1, 1]
last = len(nums) - 1


def walk(choose):
    """The places you land on, from the first to the last."""
    path = [0]
    while path[-1] < last:
        at = path[-1]
        path.append(choose(range(at + 1, min(at + nums[at], last) + 1)))
    return path


def reach(i):
    return min(i + nums[i], last)


longest = walk(max)
furthest = walk(lambda places: last if last in places else max(places, key=reach))
assert longest == [0, 2, 3, 4, 7] and furthest == [0, 1, 4, 7]
assert reach(longest[2]) < last == reach(furthest[2])


def next_places(i):
    return (i + 1, reach(i))


still(
    "Where you stand after one jump, and after two. The frame is what the next jump can reach.",
    column(
        *(array(nums, next_places(i), bad=i) for i in longest[1:3]),
        title="Always the longest jump",
        note=f"{len(longest) - 1} jumps to the last place.",
    ),
    column(
        *(array(nums, next_places(i), done=i) for i in furthest[1:3]),
        title="To the place that reaches furthest",
        note=f"{len(furthest) - 1} jumps to the last place.",
    ),
)
