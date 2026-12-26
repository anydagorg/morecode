"""A still drawing: when one half is much longer, the tops are not the middle."""

from heapq import heappop, heappush
from statistics import median

from visuals import array, column, still

nums = [2, 9, 8, 5, 3]
in_order = sorted(nums)


def halves(balance):
    """How many numbers the smaller half holds, and the median the tops give."""
    low, high = [], []  # low holds negatives
    for x in nums:
        if not low or x <= -low[0]:
            heappush(low, -x)
        else:
            heappush(high, x)
        if balance and len(low) > len(high) + 1:
            heappush(high, -heappop(low))
        if balance and len(high) > len(low):
            heappush(low, -heappop(high))
    top = -low[0]
    assert sorted(-x for x in low) == in_order[: len(low)]
    return len(low), top if len(low) > len(high) else (top + high[0]) / 2


(short, wrong), (even, good) = halves(False), halves(True)
assert (short, wrong) == (1, 2.5) and (even, good) == (3, 5)
assert good == median(nums) != wrong

still(
    "The same five numbers, with the smaller half in the frame. The marked tops give the median.",
    column(
        array(in_order, (0, short - 1), bad=[short - 1, short]),
        title=f"Halves of {short} and {len(nums) - short}",
        note=f"(2 + 3) / 2 = {wrong}. Not the middle.",
    ),
    column(
        array(in_order, (0, even - 1), done=even - 1),
        title=f"Halves of {even} and {len(nums) - even}",
        note=f"The extra one is on top: {good}.",
    ),
)
