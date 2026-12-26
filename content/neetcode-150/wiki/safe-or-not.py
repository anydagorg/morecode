"""A still drawing: the same rule, largest first, on a problem where it is right and one where it is not."""

from itertools import combinations

from visuals import array, column, still

nums = [4, 6, 5, 1]


def largest_first(allowed):
    """Two places: each time the largest number that may still be taken."""
    first = max(range(len(nums)), key=lambda i: nums[i])
    second = max((i for i in range(len(nums)) if i != first and allowed(first, i)), key=lambda i: nums[i])
    return sorted([first, second])


def best(allowed):
    pairs = [pair for pair in combinations(range(len(nums)), 2) if allowed(*pair)]
    return list(max(pairs, key=total))


def total(pair):
    return sum(nums[i] for i in pair)


def any_two(i, j):
    return True


def apart(i, j):
    return abs(i - j) > 1


right, wrong, better = largest_first(any_two), largest_first(apart), best(apart)
assert right == best(any_two) and total(wrong) < total(better)
first, second = (nums[i] for i in right)
low, high = (nums[i] for i in better)
assert (first, second) == (6, 5) and [nums[i] for i in wrong] == [6, 1]
still(
    "Pick two numbers with the largest sum, the largest number first.",
    column(array(nums, done=right), title="Any two", note=f"`{first} + {second} = {total(right)}`. The best."),
    column(
        array(nums, bad=wrong),
        array(nums, done=better),
        title="No two neighbours",
        note=f"`6 + 1 = {total(wrong)}`, but `{low} + {high} = {total(better)}`.",
    ),
)
