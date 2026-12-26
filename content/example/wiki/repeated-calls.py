"""A still drawing: the calls plain recursion makes, built by making them."""

from collections import Counter

from visuals import Node, column, still, tree


def ways(n):
    """The calls of `ways(n) = ways(n - 1) + ways(n - 2)`, where 1 and 2 answer at once."""
    call = Node(f"ways({n})")
    if n > 2:
        call.left, call.right = ways(n - 1), ways(n - 2)
    return call


calls = tree(ways(5))
times = Counter(call.val for call in calls)
still(
    "Climbing 5 stairs, one or two at a time, by plain recursion. The marked calls are repeats of the "
    "same question. Keep each answer and every question is worked out once.",
    column(calls.draw(open=[call for call in calls if times[call.val] > 1])),
)
