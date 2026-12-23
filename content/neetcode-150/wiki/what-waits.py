"""A still drawing: the same stack, with three kinds of things that wait on it."""

from visuals import array, column, still


def waits(title, items, waiting):
    """What was read, with the items that wait marked, and the stack that holds just those."""
    stack = [items[i] for i in waiting]
    return column(
        array(items, open=waiting),
        array(stack, open=range(len(stack)), top=len(stack) - 1),
        title=title,
    )


brackets = list("([]{")
opened = []
for i, c in enumerate(brackets):
    if c in "([{":
        opened.append(i)
    else:
        opened.pop()

nums = [9, 4, 6, 2]
larger = []
for i, x in enumerate(nums):
    while larger and nums[larger[-1]] < x:
        larger.pop()
    larger.append(i)

still(
    "What was read so far, and below it the stack. Marked is what still waits: for its closing bracket, "
    "for a larger number, or for an operator. The next one settled is always the top.",
    waits("Open brackets", brackets, opened),
    waits("No larger number yet", nums, larger),
    waits("Numbers to work with", [8, 5, 2], [0, 1, 2]),
)
