## Brute force

Try both taking and leaving each entry of the sorted list, and add every selection that reaches
`target` to a set. It is correct, but with 100 entries the number of selections is far too large.

- Time: O(n · 2^n)
- Space: O(n · 2^n)

## Backtracking that skips repeats

Sort first. Each call picks the next entry from `start` onwards and lowers the remaining sum. Two
things prune the search: an entry equal to the previous one at the same step would repeat its
branch, and an entry above the remaining sum ends the loop, since the rest are no smaller.

```python
class Solution:
    def combinationSum2(self, candidates: list[int], target: int) -> list[list[int]]:
        candidates.sort()
        result: list[list[int]] = []
        chosen: list[int] = []

        def backtrack(start: int, remaining: int) -> None:
            if remaining == 0:
                result.append(chosen.copy())
                return
            for i in range(start, len(candidates)):
                if candidates[i] > remaining:
                    break
                if i > start and candidates[i] == candidates[i - 1]:
                    continue
                chosen.append(candidates[i])
                backtrack(i + 1, remaining - candidates[i])
                chosen.pop()

        backtrack(0, target)
        return result
```

- Time: O(n · 2^n) in the worst case, far less with the pruning
- Space: O(n) besides the output

## Backtracking over distinct values

Count how often each value appears and branch on distinct values only, taking zero or more copies
of each. Repeats cannot arise, so there is nothing to skip.

```python
from collections import Counter


class Solution:
    def combinationSum2(self, candidates: list[int], target: int) -> list[list[int]]:
        counts = sorted(Counter(candidates).items())
        result: list[list[int]] = []
        chosen: list[int] = []

        def backtrack(start: int, remaining: int) -> None:
            if remaining == 0:
                result.append(chosen.copy())
                return
            for i in range(start, len(counts)):
                value, count = counts[i]
                if value > remaining:
                    break
                copies = min(count, remaining // value)
                for k in range(1, copies + 1):
                    chosen.append(value)
                    backtrack(i + 1, remaining - k * value)
                del chosen[-copies:]

        backtrack(0, target)
        return result
```

- Time: O(n log n) to count and sort, then proportional to the combinations explored
- Space: O(n) besides the output
