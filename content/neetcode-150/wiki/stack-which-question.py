"""A still drawing: the question of each technique, with what is settled and what still waits."""

from visuals import column, row, still

brackets = list("([]{")
opened, pairs = [], []
for i, c in enumerate(brackets):
    if c in "([{":
        opened.append(i)
    else:
        pairs.append((opened.pop(), i))
assert (pairs, opened) == ([(1, 2)], [0, 3])

nums = [9, 4, 6, 2]
smaller, larger = [], []
for i, x in enumerate(nums):
    while smaller and nums[smaller[-1]] < x:
        larger.append((smaller.pop(), i))
    smaller.append(i)
assert (larger, smaller) == ([(1, 2)], [0, 2, 3])

tokens = [8, 5, 2, "-"]
numbers, used = [], []
for i, token in enumerate(tokens):
    if token == "-":
        used += [(numbers.pop(), i), (numbers.pop(), i)]
    numbers.append(i)  # an operator's place holds its result
assert (used, numbers) == ([(2, 3), (1, 3)], [0, 3])

still(
    "An arc joins what is settled. Marked is what still waits on the stack.",
    column(
        row(brackets, "bracket", "place", arrows=pairs, open=opened),
        title="Matching pairs",
        note="Does each one close in order?",
    ),
    column(
        row(nums, "value", "place", arrows=larger, open=smaller),
        title="Monotonic stack",
        note="What is the next larger value?",
    ),
    column(
        row(tokens, "token", "place", arrows=used, open=numbers),
        title="Evaluating expressions",
        note="What is the formula worth?",
    ),
)
