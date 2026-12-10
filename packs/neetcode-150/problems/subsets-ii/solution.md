## Brute force

Try every take-or-leave pattern over the sorted list, and collect the results as tuples in a set,
which removes the repeats.

```python
class Solution:
    def subsetsWithDup(self, nums: list[int]) -> list[list[int]]:
        nums.sort()
        found: set[tuple[int, ...]] = {()}
        for x in nums:
            found |= {subset + (x,) for subset in found}
        return [list(subset) for subset in found]
```

- Time: O(n · 2^n)
- Space: O(n · 2^n)

## Backtracking that skips repeats

In the sorted list, each call extends the current group with one value from `start` onwards. Trying
the same value twice at the same step would build the same groups twice, so only its first copy is
tried. Later copies can still be added deeper in the recursion.

```python
class Solution:
    def subsetsWithDup(self, nums: list[int]) -> list[list[int]]:
        nums.sort()
        result: list[list[int]] = []
        chosen: list[int] = []

        def backtrack(start: int) -> None:
            result.append(chosen.copy())
            for i in range(start, len(nums)):
                if i > start and nums[i] == nums[i - 1]:
                    continue
                chosen.append(nums[i])
                backtrack(i + 1)
                chosen.pop()

        backtrack(0)
        return result
```

- Time: O(n · 2^n)
- Space: O(n) besides the output

## Counting each value

Group equal values: a group of values is then a choice, for each distinct value, of how many copies
to take, from none to all of them. Every choice gives a different result.

```python
from collections import Counter


class Solution:
    def subsetsWithDup(self, nums: list[int]) -> list[list[int]]:
        result: list[list[int]] = [[]]
        for value, count in Counter(nums).items():
            result = [group + [value] * k for group in result for k in range(count + 1)]
        return result
```

- Time: O(n · 2^n)
- Space: O(n) besides the output
