## Recursion

From each index, try every landing spot and keep the best: one jump plus the answer from there.
The same indices are solved again and again.

- Time: O(2^n) in the worst case
- Space: O(n)

## Dynamic programming

Let `dp[i]` be the fewest jumps from index `i` to the end. The last index needs none. Filling the
table from right to left, `dp[i]` is one more than the smallest value among the indices that `i`
can reach. This is fast enough for these limits.

```python
class Solution:
    def jump(self, nums: list[int]) -> int:
        n = len(nums)
        dp = [n] * n
        dp[-1] = 0
        for i in range(n - 2, -1, -1):
            for j in range(i + 1, min(n, i + nums[i] + 1)):
                dp[i] = min(dp[i], dp[j] + 1)
        return dp[0]
```

- Time: O(n · m), where `m` is the largest jump
- Space: O(n)

## Greedy layers

The indices reachable with exactly `k` jumps form a range, much like a level of a breadth-first
search. Walk through the list while tracking the farthest index seen. On reaching the end of the
current range, take one more jump and stretch the range to that farthest index.

```python
class Solution:
    def jump(self, nums: list[int]) -> int:
        jumps = end = farthest = 0
        for i in range(len(nums) - 1):
            farthest = max(farthest, i + nums[i])
            if i == end:
                jumps += 1
                end = farthest
        return jumps
```

- Time: O(n)
- Space: O(1)
