## Brute force

Try every start position and extend the run to the right, keeping a running total. The answer is the
largest total seen.

```python
class Solution:
    def maxSubArray(self, nums: list[int]) -> int:
        best = nums[0]
        for i in range(len(nums)):
            total = 0
            for j in range(i, len(nums)):
                total += nums[j]
                best = max(best, total)
        return best
```

- Time: O(n²)
- Space: O(1)

## Divide and conquer

The best run lies entirely in the left half, entirely in the right half, or crosses the middle. The
crossing case is the best run ending just before the middle plus the best run starting at it.

```python
class Solution:
    def maxSubArray(self, nums: list[int]) -> int:
        def best(lo: int, hi: int) -> int:
            if lo == hi:
                return nums[lo]
            mid = (lo + hi) // 2
            left = right = float("-inf")
            total = 0
            for i in range(mid, lo - 1, -1):
                total += nums[i]
                left = max(left, total)
            total = 0
            for i in range(mid + 1, hi + 1):
                total += nums[i]
                right = max(right, total)
            return max(best(lo, mid), best(mid + 1, hi), left + right)

        return best(0, len(nums) - 1)
```

- Time: O(n log n)
- Space: O(log n) for the recursion

## Kadane's algorithm

Let `current` be the largest sum of a run that ends at the element being read. A run ending here is
either that element alone or the best run ending just before it, extended by one. The answer is the
largest `current` of the whole pass.

```python
class Solution:
    def maxSubArray(self, nums: list[int]) -> int:
        best = current = nums[0]
        for x in nums[1:]:
            current = max(current + x, x)
            best = max(best, current)
        return best
```

- Time: O(n)
- Space: O(1) (the slice `nums[1:]` is a copy; iterate by index to avoid it)
