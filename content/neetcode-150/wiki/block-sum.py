"""The array: a window that keeps its width, one item in and one item out."""

from visuals import array, play, show


def best_block(nums, k):
    total = sum(nums[:k])
    best = total
    show(
        f"Add up the first {k} numbers once: {total}. This is the only block that is added up in full.",
        array(nums, (0, k - 1)),
        total=total,
        best=best,
    )
    best_block.window = (0, k - 1)  # hide
    for right in range(k, len(nums)):
        before = total  # hide
        total += nums[right]
        show(
            f"`{nums[right]}` comes in: {sum_of(before, nums[right])} = {total}. "
            f"For a moment the window is one too wide.",
            array(nums, (right - k, right), now=right, new=right, old=right - k),
            total=total,
            best=best,
        )
        before = total  # hide
        total -= nums[right - k]
        more = total > best  # hide
        best = max(best, total)
        if more:  # hide
            best_block.window = (right - k + 1, right)  # hide
        show(
            f"`{nums[right - k]}` goes out: {sum_of(before, -nums[right - k])} = {total}"
            f"{', the best so far' if more else f'. The best stays {best}'}.",
            array(nums, (right - k + 1, right)),
            total=total,
            best=best,
        )
    return best


def sum_of(a, b):
    return f"{a} {'+' if b >= 0 else '-'} {abs(b)}"


nums, k = [4, -1, 2, 6, -3, 5, 1], 3
best = play(best_block, nums, k)
first, last = best_block.window
assert sum(nums[first : last + 1]) == best
show(
    f"The best block is {', '.join(map(str, nums[first:last]))} and {nums[last]}, in green: they "
    f"add up to {best}. Each slide cost one addition and one subtraction, however wide the block is.",
    array(nums, done=range(first, last + 1)),
    best=best,
)
