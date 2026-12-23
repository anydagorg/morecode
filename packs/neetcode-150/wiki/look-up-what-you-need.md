+++
title = "Look up what you need"
topics = ["Arrays & Hashing"]
order = 1
problems = [
  "contains-duplicate",
  "two-sum",
  "valid-sudoku",
  "longest-consecutive-sequence",
]
+++

Go over the items once and remember each one. For every new item, work out what it needs, and ask
whether that has come by already.

![Finding two numbers that add up to 8, with a dictionary of the numbers seen](visuals/look-for-partner.json)

## Why looking back is enough

![The same pair in both orders: the second number finds the first](visuals/arrays-second-finds-first.json)

Of every pair, one comes second, and by then the first is in the dictionary. So each number asks one
question: **O(n) time**. The dictionary takes **O(n) space**.

## The example in code

```python example
def pair_with_sum(nums: list[int], target: int) -> tuple | None:
    """The places of two numbers that add up to `target`."""
    place = {}  # each number so far, and where it is
    for i, x in enumerate(nums):
        if target - x in place:  # what x needs
            return place[target - x], i
        place[x] = i  # only now, or x could be its own partner
    return None


pair_with_sum([4, 9, 1, 5, 3, 6], 8)  # (3, 4): 5 + 3
```

## Use it when

- You are about to compare every item with every other one.
- The question is about a repeat, or a pair with a given sum or difference.
- You can say exactly what an item needs. "Something larger" is not exact.

> **More detail.**
>
> For "something larger", use [binary search](wiki:find-a-boundary) in a sorted list.
>
> If you need to know how often something occurs, see
> [Counting and grouping](wiki:counting-and-grouping). For a pair in a sorted list, use
> [two pointers](wiki:from-both-ends).

## Template

A `set` is enough when you only ask **whether** something was there. A `dict` also says **where**.

```python
def all_different(keys) -> bool:
    """Whether no key comes twice."""
    seen = set()
    for key in keys:
        if key in seen:
            return False
        seen.add(key)
    return True


def longest_run(nums: list[int]) -> int:
    """The length of the longest run of x, x + 1, x + 2, … in any order."""
    values = set(nums)
    best = 0
    for x in values:
        if x - 1 in values:
            continue  # not the start of a run
        end = x
        while end + 1 in values:
            end += 1
        best = max(best, end - x + 1)
    return best
```

> **More detail.**
>
> For *Valid Sudoku*, give each digit three keys: `("row", r, digit)`, `("column", c, digit)` and
> `("box", r // 3, c // 3, digit)`. The board is valid when all the keys are different.
>
> `longest_run` has two loops and still takes O(n) time and O(n) space. The inner one only runs from
> the start of a run, so each number is counted through once.

## Common mistakes

![The dictionary when 4 looks for its partner: with 4 in it, and still empty](visuals/arrays-own-partner.json)

- `x in some_list` inside the loop. It looks like one lookup, but makes the whole thing O(n²).
- Counting a run from each of its numbers. Without the test for `x - 1`, one long run takes O(n²).
- Going over `nums` and not over `values` in `longest_run`.

> **More detail.**
>
> If the start of a long run is repeated many times in `nums`, the run is counted each time.
