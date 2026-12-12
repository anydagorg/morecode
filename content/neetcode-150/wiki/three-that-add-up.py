"""The array: one number is held, and two ends close in on the numbers after it."""

from visuals import array, play, show


def triples(nums):
    nums.sort()
    found = []
    show(
        "Find every three numbers that add up to 0. Sort them first: then equal numbers are neighbours.",
        array(nums),
        found=0,
    )
    for i, x in enumerate(nums):
        if i > 0 and x == nums[i - 1]:
            show(
                f"This `{x}` is equal to the one before it, so it would only give the same triples again. Skip it.",
                draw(nums, None, bad=i),
                found=len(found),
            )
            continue
        left, right = i + 1, len(nums) - 1
        if left < right:  # hide
            show(
                f"Hold `{x}`, in blue. Two numbers after it must add up to {-x}. Look for them from both ends.",
                draw(nums, i, left, right),
                at=["for i", "left, right ="],
                found=len(found),
            )
        while left < right:
            a, b = nums[left], nums[right]
            total = x + a + b
            if total == 0:
                found.append((x, a, b))
                show(
                    f"{a} + {b} = {a + b}. That makes a triple: {x}, {a} and {b}.",
                    draw(nums, i, left, right, done=[i, left, right]),
                    at=["total = x", "if total == 0", "found.append"],
                    found=len(found),
                )
                left += 1  # go on
                again = left < right and nums[left] == a  # hide
                while left < right and nums[left] == a:
                    left += 1  # past its equals
                if again:  # hide
                    show(
                        f"Move `left` on. The next number is `{a}` again, which would give the same triple, "
                        "so go past it too.",
                        draw(nums, i, left, right),
                        at=["# go on", "nums[left] == a", "# past its equals"],
                        found=len(found),
                    )
            elif total < 0:
                left += 1  # too small
                show(
                    f"{a} + {b} = {a + b}, less than {-x}. `{a}` is too small even with the largest number left, "
                    "so move `left`.",
                    draw(nums, i, left, right),
                    at=["total = x", "elif total < 0", "# too small"],
                    found=len(found),
                )
            else:
                right -= 1
                met = f" The two have met, so `{x}` is finished." if left == right else ""  # hide
                show(
                    f"{a} + {b} = {a + b}, more than {-x}. `{b}` is too large even with the smallest number left, "
                    f"so move `right`.{met}",
                    draw(nums, i, left, right),
                    at=["total = x", "right -="],
                    found=len(found),
                )
    return found


def draw(nums, held, left=None, right=None, **marks):
    return array(nums, left=left, right=right, open=held, **marks)


nums = [2, -4, -1, 5, -4, -1]
found = play(triples, nums)
every = {
    tuple(sorted((a, b, c)))
    for i, a in enumerate(nums)
    for j, b in enumerate(nums[:i])
    for c in nums[:j]
    if a + b + c == 0
}
assert set(found) == every and len(found) == len(every) == 2
places = (0, 2, 5), (2, 3, 4)
assert [tuple(nums[i] for i in triple) for triple in places] == found
first, second = (f"{a}, {b} and {c}" for a, b, c in found)
show(
    f"{len(found)} triples: {first}; {second}. Their numbers are green. The second has two equal "
    "numbers, which is allowed. What is skipped is the same triple twice.",
    array(nums, done={i for triple in places for i in triple}),
    found=len(found),
)
