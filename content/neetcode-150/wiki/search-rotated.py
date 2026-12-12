"""The array: one part of a rotated list is always in order, and that part can be asked."""

from visuals import array, play, show


def search(nums, target):
    low, high = 0, len(nums) - 1
    show(
        f"Find {target}. The list was in order, then it was cut and the two pieces changed places. "
        "The frame is where the number can still be.",
        draw(nums, low, high),
    )
    while low <= high:
        mid = (low + high) // 2
        a, b, x = nums[low], nums[high], nums[mid]  # hide
        if x == target:  # hide
            show(
                f"One number is left in the frame, and it is the `{x}` you want: index {mid}.",
                draw(nums, low, high, done=mid),
                at=["mid =", "if nums[mid] == target", "return mid"],
            )
        if nums[mid] == target:
            return mid
        if nums[low] <= nums[mid]:
            alone = low == mid  # hide
            show(
                f"The middle is `{x}`, and it is the first too. One number by itself is also in order, in blue. "
                "This is why the test is `<=` and not `<`."
                if alone
                else f"The middle is `{x}`. The first, `{a}`, is smaller, so the cut is not between them: "
                f"{a} to {x}, in blue, is in order.",
                draw(nums, low, high, now=mid, open=range(low, mid)),
                at=["mid =", "if nums[low] <= nums"],
            )
            if nums[low] <= target < nums[mid]:
                high = mid - 1
            else:
                low = mid + 1  # after it
                show(
                    f"{target} is not {'it' if alone else f'between {a} and {x}'}. So if it is here at all, "
                    "it is after the middle.",
                    draw(nums, low, high),
                    at=["# after it"],
                )
        else:
            show(
                f"The middle is `{x}`. The first, `{a}`, is larger, so the cut is between them. Then nothing is cut "
                f"after the middle: {x} to {b}, in blue, is in order.",
                draw(nums, low, high, now=mid, open=range(mid + 1, high + 1)),
                at=["mid =", "if nums[low] <= nums"],
            )
            if nums[mid] < target <= nums[high]:
                low = mid + 1
            else:
                high = mid - 1  # before it
                show(
                    f"{target} is not between {x} and {b}. So if it is here at all, it is before the middle.",
                    draw(nums, low, high),
                    at=["# before it"],
                )
    return -1


def draw(nums, low, high, **marks):
    return array(nums, (low, high), low=low, high=high, **marks)


nums, target = [11, 12, 15, 1, 2, 4, 5, 6, 8], 1
answer = play(search, nums, target)
cut = nums.index(min(nums))
assert nums[cut:] + nums[:cut] == sorted(nums)
assert answer == nums.index(target) == 3
show(
    f"Index {answer}, in green. Each step first asked which part is in order, and then whether the number "
    "belongs in it. The other part was never looked into.",
    array(nums, done=answer),
)
