"""A still drawing: with `<=` one of two equal values waits, and the first `pop` takes it."""

from collections import deque
from operator import le, lt

from visuals import array, column, still

nums, k = [5, 5, 1, 2], 3


def line(sent_away):
    """The values that wait once the last one came in and the first one went out."""
    waiting = deque()
    for x in nums:
        while waiting and sent_away(waiting[-1], x):
            waiting.pop()
        waiting.append(x)
    if waiting[0] == nums[0]:
        waiting.popleft()
    return list(waiting)


window = (1, k)
wrong, good = line(le), line(lt)
assert (wrong, good) == ([2], [5, 2])
assert good[0] == max(nums[1:]) != wrong[0]

still(
    "The first `5` goes out, and the second is still in the window. Below it, the line that waits.",
    column(
        array(nums, window, out=0),
        array(wrong, bad=0, front=0),
        title="With <= only one 5 waited",
        note="`pop` took it. The front says `2`.",
    ),
    column(
        array(nums, window, out=0),
        array(good, done=0, front=0),
        title="With < both waited",
        note="`pop` took one. The front says `5`.",
    ),
)
