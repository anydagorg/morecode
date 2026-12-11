## Take it or skip it

At each position, either take the candidate again (and stay on it) or move on to the next one. Each
path through these choices gives a different combination. Stop when the total reaches or passes
`target`, or when the candidates run out.

```python
class Solution:
    def combinationSum(self, candidates: list[int], target: int) -> list[list[int]]:
        found: list[list[int]] = []
        chosen: list[int] = []

        def decide(i: int, remaining: int) -> None:
            if remaining == 0:
                found.append(chosen.copy())
                return
            if i == len(candidates) or remaining < 0:
                return
            chosen.append(candidates[i])
            decide(i, remaining - candidates[i])
            chosen.pop()
            decide(i + 1, remaining)

        decide(0, target)
        return found
```

- Time: O(2^(t/m)), where `t` is `target` and `m` the smallest candidate
- Space: O(t/m), not counting the answer

## Sorted backtracking

Sort the candidates and loop over the possible next numbers, starting at the one used last. As soon
as a number is larger than the amount still missing, all the later ones are too, so the loop ends
without trying them.

```python
class Solution:
    def combinationSum(self, candidates: list[int], target: int) -> list[list[int]]:
        ordered = sorted(candidates)
        found: list[list[int]] = []
        chosen: list[int] = []

        def extend(start: int, remaining: int) -> None:
            if remaining == 0:
                found.append(chosen.copy())
                return
            for i in range(start, len(ordered)):
                if ordered[i] > remaining:
                    break
                chosen.append(ordered[i])
                extend(i, remaining - ordered[i])
                chosen.pop()

        extend(0, target)
        return found
```

- Time: O(2^(t/m)) in the worst case, with much less work in practice
- Space: O(t/m), not counting the answer
