+++
title = "Math and geometry"
topics = ["Math & Geometry"]
overview = "Shapes, angles and numbers"
problems = [
  "happy-number",
  "plus-one",
  "rotate-image",
  "set-matrix-zeroes",
  "spiral-matrix",
  "powx-n",
  "multiply-strings",
  "detect-squares",
]
+++

These problems need little theory and careful indices. Write down where a cell goes or what a digit
is worth, and the code follows from it.

![A matrix before and after a quarter turn, and a number as digits](visuals/cells-and-digits.json)

## What does your problem ask?

- To turn, walk around or rewrite a matrix, often without a second one: [Matrices in
  place](wiki:matrices-in-place)
- To work on a number digit by digit, or on one too large to handle at once: [Digits and
  powers](wiki:digits-and-powers)

## In the code

Both drawings, each from one line that says where a thing is:

```python example
def turned(grid: list[str]) -> list[str]:
    """The same letters after a quarter turn to the right."""
    n = len(grid)
    result = [[""] * n for _ in range(n)]
    for r in range(n):
        for c in range(n):
            result[c][n - 1 - r] = grid[r][c]  # row 0 is the last column
    return ["".join(row) for row in result]


def digit(number: int, worth: int) -> int:
    # drop the digits after it, then those before it
    return number // worth % 10


turned(["abc", "def", "ghi"])  # ["gda", "heb", "ifc"]
digit(4072, 10)  # 7: the tens
```

## Points in a plane

Some problems give points and ask for a shape. Don't try every group of four. Choose the points that
**fix** the shape, work out where the others must be, and look them up.

For a square with upright sides, two opposite corners fix it. If they are `(x, y)` and `(a, b)`, the
others are `(x, b)` and `(a, y)`.

So for one corner, go through all the points as the opposite corner. Keep those that are as far
across as they are up, but not 0, and count the other two in a [hash
map](wiki:counting-and-grouping). That is O(n) for each question.

## Work on a small one first

Take a 3 × 3 matrix or a number of three digits and do it on paper. Write the index beside each
step. Then try the odd shapes: one row, one column, a single cell, the number 0.

## Cost

A matrix takes **O(rows × cols) time**, since every cell has to be read. A number `n` has about log
n digits, so a walk over them takes **O(log n)**.

## Common mistakes

- Mixing up row and column. Use `r` and `c`, not `i` and `j`, and always in that order.
- `/` gives a float, which is not exact for large numbers. Use `//` for whole numbers.
- `-7 // 10` is `-1` and `-7 % 10` is `3` in Python. Take the sign off first and put it back at the
  end.
