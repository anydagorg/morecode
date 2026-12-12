+++
title = "Binary search"
topics = ["Binary Search"]
overview = "Half is thrown away each time"
problems = [
  "binary-search",
  "search-a-2d-matrix",
  "koko-eating-bananas",
  "find-minimum-in-rotated-sorted-array",
  "search-in-rotated-sorted-array",
  "time-based-key-value-store",
  "median-of-two-sorted-arrays",
]
+++

Halve the range that can still hold the answer. It needs an order, not a sorted list: any yes/no
question that is false up to some point and true from there on will do.

## Signals

- The input is sorted, or sorted and then rotated.
- The statement asks for O(log n).
- "The smallest speed (capacity, size) that is enough": you can check a candidate quickly, and a
  larger one is never worse. Search over the **answers**.

## Template

```python
def first_true(low: int, high: int, ok) -> int:
    """The smallest x in [low, high] with ok(x), or high when none below it has."""
    while low < high:
        middle = (low + high) // 2
        if ok(middle):
            high = middle
        else:
            low = middle + 1
    return low


def find(nums: list[int], target: int) -> int:
    low, high = 0, len(nums) - 1
    while low <= high:
        middle = (low + high) // 2
        if nums[middle] == target:
            return middle
        if nums[middle] < target:
            low = middle + 1
        else:
            high = middle - 1
    return -1
```

In a plain sorted list, [`bisect`](wiki:python-for-interviews#heapq-and-bisect) does this for you.

## Cost

**O(log n) steps, O(1) space.** When each check scans the input, searching the answers is
O(n log m), where m is the size of the answer range.

## Common mistakes

- Mixing the two shapes: `low < high` goes with `high = middle`; `low <= high` goes with
  `middle - 1` and `middle + 1`.
- `low = middle` with a rounded-down middle loops for ever on a range of two.
- Bounds that miss the answer. Check what the smallest and largest candidates really are.
- In a rotated list, deciding which half is sorted with `<` where a half of one element needs `<=`.
