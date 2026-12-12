+++
title = "Backtracking"
topics = ["Backtracking"]
overview = "Hit a dead end, turn back"
problems = [
  "subsets",
  "combination-sum",
  "permutations",
  "letter-combinations-of-a-phone-number",
  "subsets-ii",
  "combination-sum-ii",
  "palindrome-partitioning",
  "word-search",
  "n-queens",
]
+++

Build an answer one choice at a time: **choose, explore, undo**. It is a depth-first walk over the
tree of partial answers, cutting off branches that cannot work.

## Signals

- "Return **all** subsets, permutations, combinations, partitions or placements."
- The constraints are tiny (n around 20 or less).
- A choice restricts the later ones, and a wrong one must be taken back.

If you only need a count or a best value, look at
[dynamic programming](wiki:1-d-dynamic-programming).

## Template

```python
def subsets(items: list[int]) -> list[list[int]]:
    items = sorted(items)  # so equal items sit together
    found: list[list[int]] = []
    chosen: list[int] = []

    def explore(start: int) -> None:
        found.append(chosen.copy())
        for i in range(start, len(items)):
            if i > start and items[i] == items[i - 1]:
                continue  # the same choice at the same depth
            chosen.append(items[i])
            explore(i + 1)
            chosen.pop()

    explore(0)
    return found
```

Variations: record only complete answers; pass `i` instead of `i + 1` to reuse an item; loop over
every unused item for permutations; stop early when the target is overshot.

## Cost

Exponential by nature: **O(n · 2ⁿ)** for subsets, **O(n · n!)** for permutations. Space is O(n) for
the path, plus the output.

## Common mistakes

- Appending `chosen` itself instead of a copy.
- Undoing on one branch but not another (an early `return` between choose and undo).
- Duplicate answers from equal items: sort, then skip a repeat at the same depth.
- Checking validity only at the end, when the branch could have been cut at once.
- On a grid, forgetting to unmark the cell on the way back.
