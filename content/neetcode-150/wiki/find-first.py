"""The array: the range that can hold the answer is halved until one place is left."""

from visuals import array, play, show


def first_at_least(nums, target):
    low, high = 0, len(nums)
    show(
        f"Where is the first number that is at least {target}? The frame holds every place that can be the answer. "
        "`end` stands for: there is none.",
        draw(nums, low, high),
        at="low, high =",
        **facts(low, high),
    )
    while low < high:
        middle = (low + high) // 2
        x = nums[middle]  # hide
        yes = x >= target  # hide
        two = high - low == 1  # hide
        show(
            f"{'Two places are left. ' if two else ''}The middle of {low} and {high} is {middle}"
            f"{', rounded down' if (low + high) % 2 else ''}. Is `{x}` at least {target}? {'Yes' if yes else 'No'}.",
            draw(nums, low, high, middle),
            at=["while low", "middle ="],
            **facts(low, high),
        )
        if nums[middle] >= target:
            high = middle
            show(
                f"So the first one is here or before it. This `{x}` may be the answer itself, so it stays in the frame: "
                f"`high` moves to {middle}, not to {middle - 1}.",
                draw(nums, low, high),
                at=["if nums", "high = middle"],
                **facts(low, high),
            )
        else:
            low = middle + 1
            stuck = " Moving it only to the middle would change nothing, and the loop would never end."  # hide
            show(
                f"So `{x}` and all before it are too small, and `low` moves past them, to {low}.{stuck if two else ''}",
                draw(nums, low, high),
                at=["low = middle + 1"],
                **facts(low, high),
            )
    return low


def draw(nums, low, high, middle=None):
    return array([*nums, "end"], (low, high), now=middle, low=low, high=high)


def facts(low, high):
    return {"low": low, "high": high}


nums, target = [1, 3, 3, 5, 6, 6, 6, 9], 6
answer = play(first_at_least, nums, target)
assert answer == nums.index(target)
show(
    f"One place is left, so it is the answer: index {answer}, in green. The middle was this very place in the first "
    "step, so a search that throws the middle away would have lost it.",
    array([*nums, "end"], done=answer),
    low=answer,
    high=answer,
)
