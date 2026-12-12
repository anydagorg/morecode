"""The table of one row: the best run that ends at each number."""

from visuals import play, row, show


def longest_rising(nums):
    best = []
    for i, x in enumerate(nums):
        before = 0
        for j in range(i):
            if nums[j] < x:
                before = max(before, best[j])
        smaller = [j for j in range(i) if nums[j] < x]  # hide
        if smaller:  # hide
            show(
                f"Which runs can {x} go on from? Those that end with a smaller number: "
                f"{words([nums[j] for j in smaller])}.",
                draw(nums, best, now=i, arrows=[(j, i) for j in smaller]),
                at=["for j", "if nums", "before = max"],
            )
        best.append(before + 1)
        if smaller:  # hide
            pick = max(smaller, key=lambda j: best[j])  # hide
            show(
                f"The longest of them ends with {nums[pick]} and has {best[pick]} "
                f"number{'s' if best[pick] > 1 else ''}. With {x} that makes {best[i]}.",
                draw(
                    nums,
                    best,
                    now=i,
                    arrows=[(j, i, None, "now" if j == pick else None) for j in smaller],
                ),
                at="best.append",
            )
        else:
            show(
                f"{x} is the first number, so it is a run of 1 by itself."
                if i == 0
                else f"Nothing before {x} is smaller, so it can only start a run of its own: 1.",
                draw(nums, best, now=i),
                at="best.append",
            )
    longest_rising.best = best  # hide
    return max(best)


def words(numbers):
    *most, last = map(str, numbers)
    return f"{', '.join(most)} and {last}" if most else last


def draw(nums, best, **state):
    cells = best + [None] * (len(nums) - len(best))
    return row(cells, "longest run ending here", "number", names=nums, **state)


nums = [3, 8, 4, 1, 5, 2]
answer = play(longest_rising, nums)
best = longest_rising.best

path = [best.index(answer)]
while best[path[-1]] > 1:
    i = path[-1]
    path.append(next(j for j in range(i) if nums[j] < nums[i] and best[j] == best[i] - 1))
path.reverse()
show(
    f"The answer is the largest cell, {answer}, not the last one. The run is "
    f"{words([nums[i] for i in path])}, in green. Always taking the next larger "
    "number gives 3 and 8, a run of only 2.",
    draw(nums, best, done=path, arrows=[(a, b, None, "done") for a, b in zip(path, path[1:])]),
)
