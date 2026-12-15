+++
title = "Rotated arrays"
topics = ["Binary Search"]
order = 2
problems = ["find-minimum-in-rotated-sorted-array", "search-in-rotated-sorted-array"]
+++

A sorted list was cut, and its two pieces changed places. Look at the middle: the cut is on one side
of it, so the other side is still in order. And a part that is in order can tell you whether the
value is in it.

![Finding 1 in a rotated list, by asking the part that is in order](visuals/search-rotated.json)

To see which side is in order, compare the middle with the first number. If the first is not larger,
nothing was cut between them.

## The example in code

```python example
def search(nums: list[int], target: int) -> int:
    """The place of `target`, or -1."""
    low, high = 0, len(nums) - 1
    while low <= high:
        middle = (low + high) // 2
        if nums[middle] == target:
            return middle
        if nums[low] <= nums[middle]:  # in order up to the middle
            go_left = nums[low] <= target < nums[middle]
        else:  # in order from the middle on
            go_left = not nums[middle] < target <= nums[high]
        if go_left:
            high = middle - 1
        else:
            low = middle + 1
    return -1


search([11, 12, 15, 1, 2, 4, 5, 6, 8], 1)  # 3
```

## Use it when

- A sorted list was "rotated" or "shifted", or it goes up, drops once, and goes up again.
- All values are different. With repeats, such as `1 1 0 1`, the first, the middle and the last can
  all be equal, and then you can't tell where the cut is.

When nothing was rotated, [find a boundary](wiki:find-a-boundary).

## Template

There is a second way: find the cut first. Then the list is in order again, if you start reading
there and go round.

```python
def find_cut(nums: list[int]) -> int:
    """The place of the smallest number."""
    low, high = 0, len(nums) - 1
    while low < high:
        middle = (low + high) // 2
        if nums[middle] > nums[high]:
            low = middle + 1  # the drop is after the middle
        else:
            high = middle  # the middle may be the smallest
    return low


def find_rotated(nums: list[int], target: int) -> int:
    """The place of `target`, or -1."""
    n, cut = len(nums), find_cut(nums)
    low, high = 0, n - 1
    while low <= high:
        middle = (low + high) // 2
        place = (cut + middle) % n  # go round at the end
        if nums[place] == target:
            return place
        if nums[place] < target:
            low = middle + 1
        else:
            high = middle - 1
    return -1
```

`find_cut` looks for a [boundary](wiki:find-a-boundary). "Is it at most the last number?" is no for
the first piece and yes for the second, so the first yes is the smallest.

## Cost

**O(log n) time, O(1) space.** Two searches, one after the other, are still O(log n).

## Common mistakes

- `nums[low] < nums[middle]` in the animation's version. With two numbers left, the middle **is**
  the first. `<` would say that the other side is in order, and throw away the `1`.
- Comparing the middle with the first number to find the smallest. In a list that was not rotated,
  the first is the smallest, and the search runs away from it. Compare with the last.
- Mixing two loops. `low < high` goes with `high = middle`. `low <= high` goes with `middle - 1`, or
  it never ends.
