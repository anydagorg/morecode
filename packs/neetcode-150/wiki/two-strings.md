+++
title = "Two strings"
topics = ["2-D Dynamic Programming"]
order = 2
problems = [
  "longest-common-subsequence",
  "interleaving-string",
  "edit-distance",
  "distinct-subsequences",
  "regular-expression-matching",
]
+++

Compare the two texts by their beginnings: the first `i` letters of one with the first `j` of the
other. Only the last letter of each is new. What comes before them is a cell you have filled.

![The fewest edits that turn lane into plan](visuals/edit-distance.json)

## Why three cells are enough

![The last letters used up together, or one of them left out](visuals/dp2-last-letters.json)

Use both letters up (the diagonal), or leave one of them out (above, or on the left). No other case
exists, so the best of the three is right. A cell takes a fixed time: **O(n × m) time**.

> **More detail.**
>
> The third case, on the left, adds the `n`: 3 + 1 = 4 edits.
>
> Each row reads only the one above, so O(m) space is enough. To tell **which** letters were used you
> need the whole table: walk back from the corner, as at the end of the animation.

## The example in code

The same three choices, as a function that asks about shorter beginnings:

```python example
from functools import cache


def fewest_edits(a: str, b: str) -> int:
    """The fewest letters to change, remove or add."""

    @cache
    def edits(i: int, j: int) -> int:
        """From the first `i` letters of `a` to the first `j` of `b`."""
        if i == 0 or j == 0:
            return i + j  # only add, or only remove
        if a[i - 1] == b[j - 1]:
            return edits(i - 1, j - 1)  # equal: nothing to do
        change = edits(i - 1, j - 1)
        remove = edits(i - 1, j)
        add = edits(i, j - 1)
        return 1 + min(change, remove, add)

    return edits(len(a), len(b))


fewest_edits("lane", "plan")  # 2: add a p, remove the e
```

## Use it when

- Two texts or lists are compared, matched or mixed.
- The **order** of the letters counts.
- Letters may be skipped, added or changed.

> **More detail.**
>
> For the longest part that is in one piece, a cell only looks at the diagonal, and is 0 when the
> letters differ.
>
> If order does not count, compare [letter counts](wiki:counting-and-grouping).

## Template

Two more questions for the same table, each with one row kept:

```python
def longest_common(a: str, b: str) -> int:
    """The length of the longest text you get from both by leaving letters out."""
    best = [0] * (len(b) + 1)  # one row: for the part of `a` read so far
    for x in a:
        above = best  # the row for one letter less
        best = [0]
        for j, y in enumerate(b, 1):
            if x == y:
                best.append(above[j - 1] + 1)  # use both
            else:
                best.append(max(above[j], best[j - 1]))  # leave one out
    return best[-1]


def ways_to_pick(text: str, word: str) -> int:
    """In how many ways you can leave letters out of `text` and get `word`."""
    ways = [1] + [0] * len(word)  # one way to get the empty word: leave all out
    for x in text:
        for j in range(len(word), 0, -1):  # backwards: read the row above
            if word[j - 1] == x:
                ways[j] += ways[j - 1]
    return ways[-1]
```

> **More detail.**
>
> The same table answers more questions.
>
> **Is `c` a mix of `a` and `b`?** After `i` and `j` letters you are at place `i + j` of `c`, so two
> numbers still say it all.
>
> **Does a pattern with `x*` match?** The star has two choices: match nothing, so step over both signs
> of the pattern, or match one letter and stay at the star.

## Common mistakes

![Four letters compared in place, and the same letters moved by one](visuals/dp2-place-by-place.json)

- Mixing up letters and cells. The last of the first `i` letters is `a[i - 1]`.
- Leaving the first row and column at 0 when they should count up, as they do for edits.
