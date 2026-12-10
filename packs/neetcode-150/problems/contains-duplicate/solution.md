## Brute force

Compare every pair of positions `i < j` and return `True` as soon as two values are equal.

- Time: O(n²)
- Space: O(1)

## Sorting

After sorting, equal values sit next to each other, so one pass comparing neighbours finds a
repeat.

```python
class Solution:
    def containsDuplicate(self, nums: list[int]) -> bool:
        nums = sorted(nums)
        return any(a == b for a, b in zip(nums, nums[1:]))
```

- Time: O(n log n)
- Space: O(n) for the sorted copy

## Hash set

Keep the values seen so far in a set. A value that is already in it is a repeat; checking and
adding are O(1) on average.

```python
class Solution:
    def containsDuplicate(self, nums: list[int]) -> bool:
        seen: set[int] = set()
        for x in nums:
            if x in seen:
                return True
            seen.add(x)
        return False
```

- Time: O(n)
- Space: O(n)

The same idea in one line is `len(set(nums)) < len(nums)`, which always reads the whole list
instead of stopping at the first repeat.
