"""The array: a reader looks at every value, a writer marks the end of what stays."""

from visuals import array, play, show


def squeeze(nums):
    write = 1
    show(
        f"Keep one of each value, without a second list. The first, `{nums[0]}`, always stays. "
        "Green is what you keep, and `write` is the next free place.",
        draw(nums, write),
    )
    for read in range(1, len(nums)):
        new = nums[read] != nums[write - 1]  # hide
        if not new:  # hide
            show(
                f"Read `{nums[read]}`. It is equal to the last value kept, so leave it out: only `read` moves on.",
                draw(nums, write, read),
                at=["for read", "if nums"],
            )
        else:
            over = nums[write]  # hide
            show(
                f"Read `{nums[read]}`. The last value kept is `{nums[write - 1]}`, so this one is new.",
                draw(nums, write, read),
                at=["for read", "if nums"],
            )
        if nums[read] != nums[write - 1]:
            nums[write] = nums[read]
            write += 1
            show(
                f"Write `{nums[read]}` over the `{over}` at `write`, and move `write` on. That `{over}` was "
                f"read already, so nothing is lost.",
                draw(nums, write, read),
                at=["nums[write] =", "write +="],
            )
    return write


def draw(nums, write, read=None):
    """What is before the writer is the answer so far."""
    return array(nums, write=write, read=read, now=read, done=range(write))


nums = [2, 2, 5, 5, 5, 7, 9]
before = list(nums)
size = play(squeeze, nums)
assert nums[:size] == sorted(set(before))
show(
    f"The first {size} places, in green, are the answer: {', '.join(map(str, nums[: size - 1]))} and "
    f"{nums[size - 1]}. What comes after them is left over and does not count.",
    array(nums, done=range(size)),
)
