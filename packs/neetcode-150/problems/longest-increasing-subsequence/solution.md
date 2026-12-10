## Brute force

For each element, either take it (if it is larger than the last one taken) or skip it.

```python
class Solution:
    def lengthOfLIS(self, nums: list[int]) -> int:
        def longest(i: int, last: float) -> int:
            if i == len(nums):
                return 0
            skip = longest(i + 1, last)
            if nums[i] > last:
                return max(skip, 1 + longest(i + 1, nums[i]))
            return skip

        return longest(0, float("-inf"))
```

- Time: O(2ⁿ)
- Space: O(n)

## Dynamic programming

Let `length[i]` be the longest increasing subsequence that ends at element `i`. It extends the best
one ending at an earlier, smaller element.

```python
class Solution:
    def lengthOfLIS(self, nums: list[int]) -> int:
        length = [1] * len(nums)
        for i in range(len(nums)):
            for j in range(i):
                if nums[j] < nums[i]:
                    length[i] = max(length[i], length[j] + 1)
        return max(length)
```

- Time: O(n²)
- Space: O(n)

## Binary search on the smallest endings

Keep `tails[k]`, the smallest value that ends an increasing subsequence of length `k + 1`. It is
always sorted. A new value replaces the first entry that is at least as large, or is appended when
it beats them all. The length of the list is the answer, though the list itself need not be a
subsequence of `nums`.

```python
from bisect import bisect_left


class Solution:
    def lengthOfLIS(self, nums: list[int]) -> int:
        tails: list[int] = []
        for x in nums:
            k = bisect_left(tails, x)
            if k == len(tails):
                tails.append(x)
            else:
                tails[k] = x
        return len(tails)
```

- Time: O(n log n)
- Space: O(n)
