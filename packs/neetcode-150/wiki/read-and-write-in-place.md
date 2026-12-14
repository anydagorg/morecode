+++
title = "Read and write in place"
topics = ["Two Pointers"]
order = 2
problems = ["remove-duplicates-from-sorted-array", "sort-colors"]
+++

Two pointers start at the same end. The reader looks at every item. The writer marks where the next
one to keep goes.

![Keeping one of each value in a sorted list, without a second list](visuals/read-and-write.json)

The writer can never overtake the reader, because it moves only when the reader has found something.
So it only writes over items that were read already, and nothing is lost.

## Use it when

- The problem says "in place", or allows only O(1) extra memory.
- Some items stay and the others go, and those that stay keep their order.
- The list has to be split into a few parts, such as small, middle and large.

When you may use a second list, build that: `[x for x in nums if keep(x)]` is shorter and harder to
get wrong.

## Template

```python
def keep_at_most(nums: list[int], most: int) -> int:
    """Keep at most `most` of each value of a sorted list. Gives how many items stay."""
    write = 0
    for x in nums:
        if write < most or nums[write - most] != x:
            nums[write] = x
            write += 1
    return write  # the answer is nums[:write]


def three_parts(nums: list[int], middle: int) -> None:
    """Put what is smaller than `middle` first and what is larger last."""
    low, i, high = 0, 0, len(nums) - 1
    while i <= high:
        if nums[i] < middle:
            nums[low], nums[i] = nums[i], nums[low]
            low += 1
            i += 1
        elif nums[i] > middle:
            nums[i], nums[high] = nums[high], nums[i]
            high -= 1  # i stays: what came back is new
        else:
            i += 1
```

One of each, as in the animation:

```python example
nums = [2, 2, 5, 5, 5, 7, 9]
size = keep_at_most(nums, 1)
nums[:size]  # [2, 5, 7, 9]
```

`keep_at_most` looks back from the writer, not from the reader. If the value `most` places back is
equal to `x`, there are enough of them already.

`three_parts` has a writer at each end. *Sort Colors* is `three_parts(nums, 1)`. What lies between
`low` and `i` is always equal to `middle`, so a swap with `low` brings back something that was
looked at. A swap with `high` brings back something new.

## Cost

**O(n) time, O(1) space.** The reader visits each item once, and each visit writes at most once.

## Common mistakes

- Removing items from the list while you go over it. `nums.pop(i)` moves all that follow, so it is
  O(n) each time, and the loop skips an item.
- Comparing with `nums[read - 1]` when more than one copy may stay. Compare with what was **kept**.
- Moving `i` on after a swap with `high`.
- Reading the leftovers. Only the first `write` places count.
