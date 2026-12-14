+++
title = "Ranges"
topics = ["2-D Dynamic Programming"]
order = 4
problems = ["burst-balloons"]
+++

A smaller problem is a piece of the row, from `i` to `j`. Choose one item in it that splits the
piece in two, and both parts are shorter ranges that you have already solved.

![The most points for every range of four balloons](visuals/balloon-ranges.json)

The hard part is which item to choose. For balloons it is the one that bursts **last**, not first:

![Bursting 5 first joins the two sides, bursting it last keeps them apart](visuals/last-balloon.json)

The two parts must be separate questions. Only then can you add their answers.

## Use it when

- You take a row apart or join it piece by piece, and the **order** changes the result.
- What a step is worth depends on its neighbours at that moment.
- The question is about what is between two ends, such as the longest palindrome you get by leaving
  letters out. There a cell looks at the ranges without its first letter, its last, or both.

For palindromes in one piece, [grow from the centre](wiki:palindromes) instead: that needs no table.

## Template

The recursion says the same as the table, and you need not think about the order. It is
somewhat slower, as every range it looks at is a call.

```python
from functools import cache


def best_order(row: list[int]) -> int:
    """The most points from bursting every balloon of `row`."""
    walls = [1, *row, 1]  # what stands outside counts as 1

    @cache
    def best(left: int, right: int) -> int:
        """The most from those strictly between two that are still there."""
        most = 0  # nothing between them
        for last in range(left + 1, right):
            points = walls[left] * walls[last] * walls[right]
            most = max(most, best(left, last) + points + best(last, right))
        return most

    return best(0, len(walls) - 1)
```

The four balloons of the drawings:

```python example
best_order([2, 3, 5, 1])  # 50: burst 3, 2, 1, then 5
```

For another problem, change what `last` means and what it is worth. For a stick to cut, it is the
**first** cut, and it costs the length of the piece: after it, the two parts are apart for good.

## Cost

**O(n³) time**: about n² / 2 ranges, with up to n ways to split each. O(n²) space. So expect `n` to
be a few hundred at most.

## Common mistakes

- Choosing the first item when its going away joins the two sides. Ask: after this choice, can one
  part still change the other?
- Filling the table from the first row down. A range needs those that start **after** it, so begin
  with the last start, as in the animation, or go from short ranges to long ones.
- Mixing up two meanings of a range. In the animation its ends are part of it, in the template they
  are not. Choose one and write it down.
- Always bursting the smallest balloon next. In the animation that gives 31 instead of 50.
