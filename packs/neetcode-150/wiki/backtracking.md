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

Build an answer one choice at a time. When there is nothing left to choose, or no way on, take the
last choice back and try the next one.

## What does your problem ask?

![A group of items, an order of items and a path on a board](visuals/backtrack-which.json)

- Every group of items, whatever their order, or every way to cut a text: [Subsets](wiki:subsets)
- Every order, or one item for each place: [Permutations](wiki:permutations)
- A path or pieces on a grid that block squares: [Search on a board](wiki:backtracking-search-on-a-board)

## Three steps, every time

![The choices behind all subsets and all orders of 1, 2 and 3](visuals/choice-trees.json)

1. **Choose**: add an item to the partial answer.
2. **Explore**: call yourself for what comes next.
3. **Undo**: take the item out again, so that the next choice starts from the same place.

Here they find the subsets in the drawing:

```python example
def subsets(items: list[int]) -> list[list[int]]:
    found, chosen = [], []

    def explore(start: int) -> None:
        found.append(chosen.copy())  # every partial answer is one
        for i in range(start, len(items)):
            chosen.append(items[i])  # 1. choose
            explore(i + 1)  # 2. explore: only later items
            chosen.pop()  # 3. undo

    explore(0)
    return found


subsets([1, 2, 3])
# [[], [1], [1, 2], [1, 2, 3], [1, 3], [2], [2, 3], [3]]
```

> **More detail.**
>
> There is one partial answer, and all calls share it. That saves a copy at each step, and it is why
> the undo is needed.
>
> For the same reason, keep `chosen.copy()` when an answer is complete: the list itself is empty
> again at the end.

## Why the input is small

The number of answers grows fast: 2ⁿ subsets, n! orders. So such problems have a small n, around 20
or less.

What you can do is **cut**: leave a branch as soon as it can't give an answer. A check before the
call saves everything below it.

> **More detail.**
>
> Each answer is up to n long, so writing them down takes O(n × 2ⁿ) or O(n × n!). Nobody can do
> better, as that is the size of the result.

## When it does not fit

If only the number of answers is asked, or the best one, don't list them. Many branches then ask the
same smaller question: use [dynamic programming](wiki:1-d-dynamic-programming).
