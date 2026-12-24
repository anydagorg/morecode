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

## What does your problem ask?

![A matrix before and after a quarter turn, and a number as digits and as powers](visuals/math-which-one.json)

- Turn, walk around or rewrite a matrix, often without a second one: [Matrices in
  place](wiki:matrices-in-place)
- Work on a number digit by digit, or on one too large to handle at once: [Digits and
  powers](wiki:digits-and-powers)

## In the code

One line says where a thing is. `4072` is 4 thousands, no hundreds, 7 tens and 2 ones.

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

> **More detail.**
>
> A matrix takes **O(rows × cols) time**, since every cell has to be read. A number `n` has about log
> n digits, so a walk over them takes **O(log n)**.
>
> Do a small one on paper first: a 3 × 3 matrix, or a number of three digits. Write the index beside
> each step. Then try the odd shapes: one row, one column, a single cell, the number 0.

## Points in a plane

Some problems give points and ask for a shape. Choose the points that **fix** the shape, work out
where the others must be, and look them up.

![Two opposite corners of a square, and the two corners that follow from them](visuals/math-square-corners.json)

> **More detail.**
>
> Don't try every group of four points. For a square with upright sides, the opposite corners `(x, y)`
> and `(a, b)` give the others: `(x, b)` and `(a, y)`.
>
> So for one corner, go through all the points as the opposite corner. Keep those that are as far
> across as they are up, but not 0. Count the other two in a [hash
> map](wiki:counting-and-grouping). That is O(n) for each question.

## Common mistakes

- Mixing up row and column. Use `r` and `c`, not `i` and `j`, and always in that order.
- `/` gives a float, which is not exact for large numbers. Use `//` for whole numbers.
- In Python `-7 // 10` is `-1` and `-7 % 10` is `3`. Take the sign off first and put it back at the end.
