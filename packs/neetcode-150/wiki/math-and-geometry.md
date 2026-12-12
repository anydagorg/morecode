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

Little theory, careful indices: moving around a matrix, often in place, and doing arithmetic digit
by digit.

## Signals

- Rotate, spiral through, or rewrite a matrix, often with O(1) extra space.
- Work on the digits of a number, or on numbers too large for the intended type.
- A repeated operation that must end or cycle: remember the states you have seen.
- A huge exponent: square and halve instead of multiplying one at a time.

## Template

```python
def transpose_in_place(matrix: list[list[int]]) -> None:
    size = len(matrix)  # square
    for r in range(size):
        for c in range(r + 1, size):
            matrix[r][c], matrix[c][r] = matrix[c][r], matrix[r][c]


def neighbours(r: int, c: int, rows: int, cols: int):
    for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        if 0 <= r + dr < rows and 0 <= c + dc < cols:
            yield r + dr, c + dc


def digits(n: int):
    while n:
        n, digit = divmod(n, 10)
        yield digit  # least significant first


def power(base: int, exponent: int, modulus: int) -> int:  # exponent >= 0
    result = 1
    while exponent:
        if exponent & 1:
            result = result * base % modulus
        base = base * base % modulus
        exponent >>= 1
    return result
```

A rotation is a transpose followed by a mirror. For a spiral, keep four bounds (top, bottom, left,
right) and shrink one after walking its side. To mark rows and columns without extra memory, use
the first row and column as the marks, and remember separately whether they needed marking.

## Cost

**O(rows × cols) time** for a matrix, O(1) extra space when done in place. Digit loops and
powers by squaring are O(log n).

## Common mistakes

- Transposing the whole square, which swaps every pair twice and changes nothing.
- A spiral that walks the last row or column a second time when only one is left.
- Writing marks you later read as data.
- `-7 // 10` is `-1` and `-7 % 10` is `3` in Python: handle the sign apart from the digits.
- `/` gives a float; use `//` for integers.
