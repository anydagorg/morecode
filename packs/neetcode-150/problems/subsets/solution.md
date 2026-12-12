## Iteration

Start with the list holding only the empty subset. For each value, every subset built so far stays
as it is and also appears once more with that value added, so the collection doubles.

```python
class Solution:
    def subsets(self, nums: list[int]) -> list[list[int]]:
        result: list[list[int]] = [[]]
        for x in nums:
            result += [subset + [x] for subset in result]
        return result
```

- Time: O(n · 2^n)
- Space: O(n · 2^n) for the output

## Backtracking

Walk a decision tree: at position `i`, either take `nums[i]` or leave it. Each leaf, reached when
`i` passes the last value, is one subset. Copy `chosen` there, since it keeps changing afterwards.

```python
class Solution:
    def subsets(self, nums: list[int]) -> list[list[int]]:
        result: list[list[int]] = []
        chosen: list[int] = []

        def backtrack(i: int) -> None:
            if i == len(nums):
                result.append(chosen.copy())
                return
            chosen.append(nums[i])
            backtrack(i + 1)
            chosen.pop()
            backtrack(i + 1)

        backtrack(0)
        return result
```

- Time: O(n · 2^n)
- Space: O(n) besides the output

## Bit masks

The numbers from `0` to `2^n - 1` list every pattern of `n` yes-or-no choices: bit `i` of the mask
says whether `nums[i]` is in the subset.

```python
class Solution:
    def subsets(self, nums: list[int]) -> list[list[int]]:
        n = len(nums)
        return [[nums[i] for i in range(n) if mask >> i & 1] for mask in range(1 << n)]
```

- Time: O(n · 2^n)
- Space: O(1) besides the output
