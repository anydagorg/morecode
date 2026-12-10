## Brute force

Try every pair `i < j` and return `[i + 1, j + 1]` for the one that adds up to `target`.

- Time: O(n²)
- Space: O(1)

## Binary search

For each item, the partner it needs is `target - numbers[i]`. The list is sorted, so search for it
to the right of `i` by bisection.

```python
from bisect import bisect_left


class Solution:
    def twoSum(self, numbers: list[int], target: int) -> list[int]:
        for i, x in enumerate(numbers):
            j = bisect_left(numbers, target - x, i + 1)
            if j < len(numbers) and numbers[j] == target - x:
                return [i + 1, j + 1]
        return []
```

- Time: O(n log n)
- Space: O(1)

## Hash map

Remember the position of every value seen so far and look each partner up. This works on unsorted
lists too, but it uses more than constant memory.

```python
class Solution:
    def twoSum(self, numbers: list[int], target: int) -> list[int]:
        seen: dict[int, int] = {}
        for position, x in enumerate(numbers, 1):
            if target - x in seen:
                return [seen[target - x], position]
            seen[x] = position
        return []
```

- Time: O(n)
- Space: O(n)

## Two pointers

Start with a pointer at each end. If the sum is too small, the left value cannot belong to the pair,
since even the largest remaining partner is not enough: move the left pointer up. If the sum is too
big, the right value cannot belong to it for the same reason: move the right pointer down.

```python
class Solution:
    def twoSum(self, numbers: list[int], target: int) -> list[int]:
        left, right = 0, len(numbers) - 1
        while left < right:
            total = numbers[left] + numbers[right]
            if total < target:
                left += 1
            elif total > target:
                right -= 1
            else:
                return [left + 1, right + 1]
        return []
```

- Time: O(n)
- Space: O(1)
