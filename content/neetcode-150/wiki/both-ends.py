"""The array: two ends close in, and each move rules out one number for good."""

from visuals import array, play, show


def pair_with_sum(nums, target):
    left, right = 0, len(nums) - 1
    show(
        f"The numbers are sorted, and two of them add up to {target}. Start with the smallest and the largest.",
        draw(nums, left, right),
    )
    while left < right:
        total = nums[left] + nums[right]
        a, b = nums[left], nums[right]  # hide
        how = "found" if total == target else "too small" if total < target else "too large"  # hide
        show(
            f"{a} + {b} = {total}, {how if how != 'found' else 'the sum you want'}.",
            draw(nums, left, right, [left, right], how == "found"),
            at=["while left", "total = nums"],
            total=total,
        )
        if total == target:
            return left, right
        if total < target:
            left += 1
            show(
                f"`{b}` is the largest number left, and even with it `{a}` is too small. So `{a}`, in red, is "
                "ruled out: move `left`.",
                draw(nums, left, right),
                at=["if total <", "left +="],
            )
        else:
            right -= 1
            show(
                f"`{a}` is the smallest number left, and even with it `{b}` is too large. So `{b}`, in red, is "
                "ruled out: move `right`.",
                draw(nums, left, right),
                at="right -=",
            )


def draw(nums, left, right, now=None, found=False):
    """The numbers outside the pointers are ruled out."""
    out = [i for i in range(len(nums)) if i < left or i > right]
    return array(
        nums,
        left=left,
        right=right,
        bad=out,
        now=None if found else now,
        done=now if found else None,
    )


nums, target = [1, 3, 4, 6, 8, 11], 10
answer = play(pair_with_sum, nums, target)
pairs = [(i, j) for j in range(len(nums)) for i in range(j) if nums[i] + nums[j] == target]
assert pairs == [answer]
left, right = answer
show(
    f"{nums[left]} + {nums[right]} = {target}, in green. Each step ruled out one number, in red, so "
    f"{len(nums)} numbers need at most {len(nums) - 1} sums and not all {len(nums) * (len(nums) - 1) // 2} pairs.",
    array(
        nums,
        left=left,
        right=right,
        done=[left, right],
        bad=[i for i in range(len(nums)) if i < left or i > right],
    ),
)
