+++
title = "Read and write in place"
topics = ["Two Pointers"]
order = 2
problems = ["remove-duplicates-from-sorted-array", "sort-colors"]
+++

Two pointers start at the same end. The reader looks at every item. The writer marks where the next
one to keep goes.

![Keeping one of each value in a sorted list, without a second list](visuals/read-and-write.json)

## Why it writes over

![One number taken out of the list, beside one number written over it](visuals/pointers-one-write.json)

The reader visits each item once, and each visit writes at most once: **O(n) time, O(1) space**.
The writer never overtakes the reader, so it only writes over what was read already. Nothing is lost.

## Use it when

- The problem says "in place", or allows only O(1) extra memory.
- Some items stay and the others go, and those that stay keep their order.
- The list has to be split into a few parts, such as small, middle and large.

> **More detail.**
>
> When you may use a second list, build that: `[x for x in nums if keep(x)]` is shorter and harder to
> get wrong.
>
> The writer can't overtake, because it moves only when the reader has found something to keep.

## Template

`keep_at_most` has one writer. `three_parts` has one at each end, and *Sort Colors* is
`three_parts(nums, 1)`.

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

> **More detail.**
>
> `keep_at_most` looks back from the writer, not from the reader. If the value `most` places back is
> equal to `x`, there are enough of them already.
>
> In `three_parts`, what lies between `low` and `i` is always equal to `middle`. So a swap with `low`
> brings back something that was looked at. A swap with `high` brings back something new.

## Common mistakes

![After a swap with the far end, i moves on or stays](visuals/pointers-swapped-in.json)

- `nums.pop(i)` while you go over the list. It is O(n) each time, and the loop skips an item.
- Comparing with `nums[read - 1]` when more than one copy may stay. Compare with what was **kept**.
- Reading the leftovers. Only the first `write` places count.
